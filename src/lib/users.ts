// lib/users — the people who can log in. One shop per install, so there is no
// shop_id here either. PIN index is an HMAC so login is a single indexed read
// (ADR 0005); the scrypt hash stays the only thing that proves the PIN.
import { randomUUID } from 'node:crypto'
import { AppError, runBatch, sql } from './db'
import { pinIndexOf } from './pin'
import type { Role } from './roles'

export { pinIndexOf }

export interface UserRow {
  id: string
  nama: string
  role: Role
  arsip: boolean
  lastLoginAt: string | null
  createdAt: string
}

/** What a verified session resolves to on every request. Never in the cookie. */
export interface SessionUser {
  uid: string
  nama: string
  role: Role
}

export interface UserInput {
  nama: string
  role: Role
}

interface DbRow {
  id: string
  nama: string
  role: string
  arsip: boolean
  last_login_at?: string | Date | null
  created_at?: string | Date | null
  pin_hash: string
  pin_index: string | null
}

const iso = (v: string | Date | null | undefined): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : String(v)

const toUser = (r: DbRow): UserRow => ({
  id: r.id,
  nama: r.nama,
  role: r.role as Role,
  arsip: r.arsip,
  lastLoginAt: iso(r.last_login_at),
  createdAt: iso(r.created_at) ?? '',
})

export async function listUsers(): Promise<UserRow[]> {
  const rows = (await sql`select id, nama, role, arsip, last_login_at, created_at
                            from users
                           order by arsip, case role when 'pemilik' then 0 when 'admin' then 1 else 2 end,
                                    lower(nama)`) as unknown as DbRow[]
  return rows.map(toUser)
}

/** Per-request read for the session guard (cached by the caller via `cache()`). */
export async function getSessionUser(uid: string): Promise<SessionUser | null> {
  const rows = (await sql`select id, nama, role, arsip from users where id = ${uid}`) as unknown as DbRow[]
  const row = rows[0]
  if (!row || row.arsip) return null
  return { uid: row.id, nama: row.nama, role: row.role as Role }
}

/** Login path: the PIN index finds the row, scrypt proves the PIN. */
export async function findUserByPinIndex(index: string): Promise<{ id: string; pinHash: string } | null> {
  const rows = (await sql`select id, pin_hash from users
                           where pin_index = ${index} and not arsip`) as unknown as DbRow[]
  const row = rows[0]
  return row ? { id: row.id, pinHash: row.pin_hash } : null
}

/** Users migrated from 0.1.0: they have a scrypt hash but no PIN index yet. */
export async function findUsersWithoutPinIndex(): Promise<{ id: string; pinHash: string }[]> {
  const rows = (await sql`select id, pin_hash from users
                           where pin_index is null and not arsip`) as unknown as DbRow[]
  return rows.map((r) => ({ id: r.id, pinHash: r.pin_hash }))
}

/** Backfill after a successful legacy login; also records the login time. */
export async function noteLogin(id: string, index?: string): Promise<void> {
  await runBatch([
    index
      ? sql`update users set pin_index = ${index}, last_login_at = now(), updated_at = now() where id = ${id}`
      : sql`update users set last_login_at = now(), updated_at = now() where id = ${id}`,
  ])
}

export async function createUser(i: UserInput & { pinHash: string; pinIndex: string }): Promise<UserRow> {
  const [rows] = await runBatch([
    sql`insert into users (id, nama, role, pin_hash, pin_index)
        values (${randomUUID()}, ${i.nama}, ${i.role}, ${i.pinHash}, ${i.pinIndex})
        returning id, nama, role, arsip, last_login_at, created_at`,
  ])
  return toUser(rows[0] as unknown as DbRow)
}

export async function updateUser(id: string, i: UserInput): Promise<void> {
  const [rows] = await runBatch([
    // Demoting the last owner would lock the shop out of settings forever.
    sql`select tp_assert(
          ${i.role} = 'pemilik'
          or not exists (select 1 from users where id = ${id} and role = 'pemilik' and not arsip)
          or (select count(*) from users where role = 'pemilik' and not arsip) > 1,
          'PEMILIK_TERAKHIR')`,
    sql`update users set nama = ${i.nama}, role = ${i.role}, updated_at = now()
         where id = ${id}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PENGGUNA_TIDAK_ADA')
}

export async function setUserArchived(id: string, arsip: boolean, actorUid: string): Promise<void> {
  const guards = arsip
    ? [
        sql`select tp_assert(${id} <> ${actorUid}, 'TIDAK_BISA_ARSIP_SENDIRI'),
                   tp_assert(
                     not exists (select 1 from users where id = ${id} and role = 'pemilik' and not arsip)
                     or (select count(*) from users where role = 'pemilik' and not arsip) > 1,
                     'PEMILIK_TERAKHIR')`,
      ]
    : []
  const [rows] = await runBatch([
    ...guards,
    sql`update users set arsip = ${arsip}, updated_at = now()
         where id = ${id}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PENGGUNA_TIDAK_ADA')
}

export async function resetUserPin(id: string, pinHash: string, pinIndex: string): Promise<void> {
  const [rows] = await runBatch([
    sql`update users set pin_hash = ${pinHash}, pin_index = ${pinIndex}, updated_at = now()
         where id = ${id}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PENGGUNA_TIDAK_ADA')
}

/** Own PIN change: the old PIN proves ownership, the row is the target. */
export async function changeOwnPin(id: string, pinHash: string, pinIndex: string): Promise<void> {
  await resetUserPin(id, pinHash, pinIndex)
}

export async function pinHashOf(id: string): Promise<string | null> {
  const rows = (await sql`select pin_hash from users where id = ${id} and not arsip`) as unknown as DbRow[]
  return rows[0]?.pin_hash ?? null
}
