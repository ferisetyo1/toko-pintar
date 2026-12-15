// Users and passwords: email lookup, unique email/name, password hashing, and
// the invariants that stop a shop from losing its last owner.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { PasswordMod, UsersMod } from './_types.ts'
import { db, dbTest } from '../helpers/db.ts'

const sudah = new Set<string>()

async function users(): Promise<UsersMod> {
  return lib<UsersMod>('users')
}

async function passwordLib(): Promise<PasswordMod> {
  return lib<PasswordMod>('password')
}

/** Create a throwaway user; returns its id, email, and password. */
async function buat(o: { nama?: string; role?: 'pemilik' | 'admin' | 'kasir'; email?: string }) {
  const { sql } = await db()
  const u = await users()
  const a = await passwordLib()
  const id = randomUUID().slice(0, 8)
  const email = o.email ?? `uji-${id}@toko.local`
  const nama = o.nama ?? `uji-${id}`
  const password = `rahasia-${id}`
  const row = await u.createUser({
    nama,
    email,
    role: o.role ?? 'kasir',
    passwordHash: await a.hashPassword(password),
  })
  sudah.add(row.id)
  return { id: row.id, email, password, nama, sql }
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

dbTest('a new user is found by email (case-insensitive) and its password verifies', async () => {
  try {
    const u = await users()
    const a = await passwordLib()
    const dibuat = await buat({ role: 'kasir' })
    const found = await u.findUserByEmail(dibuat.email.toUpperCase())
    assert.equal(found?.id, dibuat.id)
    assert.equal(await a.verifyPassword(dibuat.password, found!.passwordHash), true)
    assert.equal(await a.verifyPassword('salah-sekali', found!.passwordHash), false)
  } finally {
    await bersihkan()
  }
})

dbTest('two active users cannot share an email', async () => {
  try {
    const email = `kembar-${randomUUID().slice(0, 8)}@toko.local`
    await buat({ email })
    const code = await gagal(buat({ email: email.toUpperCase() }))
    assert.equal(code, 'EMAIL_DIPAKAI')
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

dbTest('an archived user is no longer found by email', async () => {
  try {
    const u = await users()
    const dibuat = await buat({})
    const lain = await buat({})
    await u.setUserArchived(dibuat.id, true, lain.id)
    assert.equal(await u.findUserByEmail(dibuat.email), null)
    await u.setUserArchived(dibuat.id, false, lain.id)
    assert.equal((await u.findUserByEmail(dibuat.email))?.id, dibuat.id)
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
      await gagal(u.updateUser(pemilik, { nama: 'Tetap Pemilik', email: 'tetap@toko.local', role: 'admin' })),
      'PEMILIK_TERAKHIR',
    )
  } finally {
    await bersihkan()
  }
})

dbTest('resetting a password retires the old one and activates the new one', async () => {
  try {
    const u = await users()
    const a = await passwordLib()
    const dibuat = await buat({})
    const baru = `baru-${randomUUID().slice(0, 8)}`
    await u.resetUserPassword(dibuat.id, await a.hashPassword(baru))
    const found = await u.findUserByEmail(dibuat.email)
    assert.equal(found?.id, dibuat.id)
    assert.equal(await a.verifyPassword(dibuat.password, found!.passwordHash), false)
    assert.equal(await a.verifyPassword(baru, found!.passwordHash), true)
  } finally {
    await bersihkan()
  }
})

dbTest('updating a user changes name, email, and role', async () => {
  try {
    const u = await users()
    const dibuat = await buat({})
    const emailBaru = `ubah-${randomUUID().slice(0, 8)}@toko.local`
    await u.updateUser(dibuat.id, { nama: 'Nama Baru', email: emailBaru, role: 'admin' })
    const rows = (await u.listUsers()).filter((r) => r.id === dibuat.id)
    assert.equal(rows[0]?.email, emailBaru)
    assert.equal(rows[0]?.nama, 'Nama Baru')
    assert.equal(rows[0]?.role, 'admin')
  } finally {
    await bersihkan()
  }
})
