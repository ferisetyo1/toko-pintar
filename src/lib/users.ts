// lib/users — the people who can log in. One shop per install, so there is no
// shop_id here either. Login looks up the active row by email, then scrypt
// proves the password.
import { randomUUID } from 'node:crypto'
import { AppError, runBatch, sql } from './db'
import type { Role } from './roles'

export interface UserRow {
  id: string
  nama: string
  email: string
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
  email: string
  role: Role
}

interface DbRow {
  id: string
  nama: string
  email: string
  role: string
  arsip: boolean
  last_login_at?: string | Date | null
  created_at?: string | Date | null
  password_hash: string
}

const iso = (v: string | Date | null | undefined): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : String(v)

const toUser = (r: DbRow): UserRow => ({
  id: r.id,
  nama: r.nama,
  email: r.email,
  role: r.role as Role,
  arsip: r.arsip,
  lastLoginAt: iso(r.last_login_at),
  createdAt: iso(r.created_at) ?? '',
})

export async function listUsers(): Promise<UserRow[]> {
  const rows = (await sql`select id, nama, email, role, arsip, last_login_at, created_at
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

/** Login path: email finds the active row, scrypt proves the password. */
export async function findUserByEmail(email: string): Promise<{ id: string; passwordHash: string } | null> {
  const rows = (await sql`select id, password_hash from users
                           where lower(email) = lower(${email}) and not arsip`) as unknown as DbRow[]
  const row = rows[0]
  return row ? { id: row.id, passwordHash: row.password_hash } : null
}

/** Records the login time. */
export async function noteLogin(id: string): Promise<void> {
  await runBatch([
    sql`update users set last_login_at = now(), updated_at = now() where id = ${id}`,
  ])
}

export async function createUser(i: UserInput & { passwordHash: string }): Promise<UserRow> {
  const [rows] = await runBatch([
    sql`insert into users (id, nama, email, role, password_hash)
        values (${randomUUID()}, ${i.nama}, ${i.email.toLowerCase()}, ${i.role}, ${i.passwordHash})
        returning id, nama, email, role, arsip, last_login_at, created_at`,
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
    sql`update users set nama = ${i.nama}, email = ${i.email.toLowerCase()}, role = ${i.role},
               updated_at = now()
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

export async function resetUserPassword(id: string, passwordHash: string): Promise<void> {
  const [rows] = await runBatch([
    sql`update users set password_hash = ${passwordHash}, updated_at = now()
         where id = ${id}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PENGGUNA_TIDAK_ADA')
}

/** Own password change: the old password proves ownership, the row is the target. */
export async function changeOwnPassword(id: string, passwordHash: string): Promise<void> {
  await resetUserPassword(id, passwordHash)
}

export async function passwordHashOf(id: string): Promise<string | null> {
  const rows = (await sql`select password_hash from users where id = ${id} and not arsip`) as unknown as DbRow[]
  return rows[0]?.password_hash ?? null
}
