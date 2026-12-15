// lib/roles — the permission matrix. Pure module: no DB, no React, so the
// sidebar (client) and the server guards read the same table (ADR 0005).
export const ROLES = ['pemilik', 'admin', 'kasir'] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  pemilik: 'Pemilik',
  admin: 'Admin',
  kasir: 'Kasir',
}

export type Area =
  | 'dashboard'
  | 'kasir'
  | 'transaksi'
  | 'transaksi.void'
  | 'produk'
  | 'produk.tulis'
  | 'stok'
  | 'stok.tulis'
  | 'kas'
  | 'kasbon'
  | 'member'
  | 'promo'
  | 'laporan'
  | 'pengaturan'
  | 'pengguna'

const ALL: readonly Role[] = ROLES
const OWNER: readonly Role[] = ['pemilik']
const STAFF: readonly Role[] = ['pemilik', 'admin']

/** Read areas are open to every role unless listed here. */
const AREAS: Record<Area, readonly Role[]> = {
  dashboard: STAFF,
  kasir: ALL,
  transaksi: ALL,
  'transaksi.void': STAFF,
  produk: ALL,
  'produk.tulis': STAFF,
  stok: ALL,
  'stok.tulis': STAFF,
  kas: STAFF,
  kasbon: ALL,
  member: ALL,
  promo: STAFF,
  laporan: STAFF,
  pengaturan: OWNER,
  pengguna: OWNER,
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

export function can(role: Role, area: Area): boolean {
  return AREAS[area].includes(role)
}
