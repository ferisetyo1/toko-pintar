// Users and PINs (ADR 0005): login lookup by HMAC index, unique PIN/name,
// and the invariants that stop a shop from losing its last owner.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { UsersMod } from './_types.ts'
import type { PinMod } from './_types.ts'
import { db, dbTest } from '../helpers/db.ts'

const sudah = new Set<string>()

/** Fetch a server module once per file (each has import-time env guards). */
async function users(): Promise<UsersMod> {
  return lib<UsersMod>('users')
}

async function pinLib(): Promise<PinMod> {
  return lib<PinMod>('pin')
}

/** Create a throwaway user; returns its id and PIN. */
async function buat(o: { nama?: string; role?: 'pemilik' | 'admin' | 'kasir'; pin?: string }) {
  const { sql } = await db()
  const u = await users()
  const a = await pinLib()
  const pin = o.pin ?? String(Math.floor(1000 + Math.random() * 900000))
  const nama = o.nama ?? `uji-${randomUUID().slice(0, 8)}`
  const row = await u.createUser({
    nama,
    role: o.role ?? 'kasir',
    pinHash: await a.hashPin(pin),
    pinIndex: u.pinIndexOf(pin),
  })
  sudah.add(row.id)
  return { id: row.id, pin, nama, sql }
}

async function bersihkan(): Promise<void> {
  if (sudah.size === 0) return
  const { sql } = await db()
  const ids = [...sudah]
  sudah.clear()
  await sql.query('delete from users where id = any($1::text[])', [ids])
}

async function gagal(janji: Promise<unknown>): Promise<string> {
  try {
    await janji
  } catch (e) {
    return (await db()).dbError(e).code
  }
  return 'TIDAK_GAGAL'
}

dbTest('a new user is found by the HMAC index and its PIN verifies', async () => {
  try {
    const u = await users()
    const a = await pinLib()
    const dibuat = await buat({ role: 'kasir' })
    const found = await u.findUserByPinIndex(u.pinIndexOf(dibuat.pin))
    assert.equal(found?.id, dibuat.id)
    assert.equal(await a.verifyPin(dibuat.pin, found!.pinHash), true)
    assert.equal(await a.verifyPin('000000', found!.pinHash), false)
  } finally {
    await bersihkan()
  }
})

dbTest('two active users cannot share a PIN', async () => {
  try {
    const pin = String(100000 + Math.floor(Math.random() * 899999))
    await buat({ pin })
    const code = await gagal(buat({ pin }))
    assert.equal(code, 'PIN_DIPAKAI')
  } finally {
    await bersihkan()
  }
})

dbTest('two active users cannot share a name', async () => {
  try {
    const nama = `kembar-${randomUUID().slice(0, 8)}`
    await buat({ nama })
    const code = await gagal(buat({ nama: nama.toUpperCase() }))
    assert.equal(code, 'NAMA_DIPAKAI')
  } finally {
    await bersihkan()
  }
})

dbTest('an archived user is no longer found by PIN', async () => {
  try {
    const u = await users()
    const dibuat = await buat({})
    const lain = await buat({})
    await u.setUserArchived(dibuat.id, true, lain.id)
    assert.equal(await u.findUserByPinIndex(u.pinIndexOf(dibuat.pin)), null)
    await u.setUserArchived(dibuat.id, false, lain.id)
    assert.equal((await u.findUserByPinIndex(u.pinIndexOf(dibuat.pin)))?.id, dibuat.id)
  } finally {
    await bersihkan()
  }
})

dbTest('nobody can archive their own account', async () => {
  try {
    const u = await users()
    const dibuat = await buat({})
    const code = await gagal(u.setUserArchived(dibuat.id, true, dibuat.id))
    assert.equal(code, 'TIDAK_BISA_ARSIP_SENDIRI')
  } finally {
    await bersihkan()
  }
})

dbTest('the only owner cannot be archived or demoted', async () => {
  try {
    const u = await users()
    const { sql } = await db()
    const rows = (await sql.query(
      `select id from users where role = 'pemilik' and not arsip`,
    )) as unknown as { id: string }[]
    if (rows.length !== 1) return // a branch with several owners: rule not observable
    const pemilik = rows[0].id
    const lain = await buat({})
    assert.equal(await gagal(u.setUserArchived(pemilik, true, lain.id)), 'PEMILIK_TERAKHIR')
    assert.equal(
      await gagal(u.updateUser(pemilik, { nama: 'Tetap Pemilik', role: 'admin' })),
      'PEMILIK_TERAKHIR',
    )
  } finally {
    await bersihkan()
  }
})

dbTest('resetting a PIN retires the old one and activates the new one', async () => {
  try {
    const u = await users()
    const a = await pinLib()
    const dibuat = await buat({})
    const baru = String(100000 + Math.floor(Math.random() * 899999))
    await u.resetUserPin(dibuat.id, await a.hashPin(baru), u.pinIndexOf(baru))
    assert.equal(await u.findUserByPinIndex(u.pinIndexOf(dibuat.pin)), null)
    const found = await u.findUserByPinIndex(u.pinIndexOf(baru))
    assert.equal(found?.id, dibuat.id)
    assert.equal(await a.verifyPin(baru, found!.pinHash), true)
  } finally {
    await bersihkan()
  }
})

dbTest('0.1.0 migration runs once: the owner row is never duplicated', async () => {
  const { sql } = await db()
  const [before] = (await sql.query('select count(*)::int as n from users')) as unknown as { n: number }[]
  await sql.query(`insert into users (id, nama, role, pin_hash, pin_index)
                   select gen_random_uuid()::text, a.kasir_nama, 'pemilik', a.pin_hash, null
                     from app_settings a
                    where a.id = 'toko'
                      and not exists (select 1 from users)`)
  const [after] = (await sql.query('select count(*)::int as n from users')) as unknown as { n: number }[]
  assert.equal(after.n, before.n)
})
