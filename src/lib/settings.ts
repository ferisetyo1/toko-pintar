// lib/settings — the one shop row. `id = 'toko'` is the whole tenancy story
// (ADR 0002): no shop_id anywhere else, and the row's absence is what keeps
// /setup open.
import { cache } from 'react'
import { AppError, runBatch, sql } from './db'

export interface Settings {
  id: string
  namaToko: string
  alamat: string
  telepon: string
  kasirNama: string
  pinHash: string
  ppnAktif: boolean
  ppnPersen: number
  strukFooter: string
  /** '58' or '80' mm thermal paper. */
  strukLebar: '58' | '80'
  izinkanStokMinus: boolean
  zonaWaktu: string
  updatedAt: string
}

export interface SettingsInput {
  namaToko: string
  alamat: string
  telepon: string
  kasirNama: string
  ppnAktif: boolean
  ppnPersen: number
  strukFooter: string
  /** '58' or '80' mm thermal paper. */
  strukLebar: '58' | '80'
  izinkanStokMinus: boolean
}

interface SettingsRow {
  id: string
  nama_toko: string
  alamat: string
  telepon: string
  kasir_nama: string
  pin_hash: string
  ppn_aktif: boolean
  ppn_persen: number
  struk_footer: string
  struk_lebar: string
  izinkan_stok_minus: boolean
  zona_waktu: string
  updated_at: string | Date
}

function toSettings(row: SettingsRow): Settings {
  return {
    id: row.id,
    namaToko: row.nama_toko,
    alamat: row.alamat,
    telepon: row.telepon,
    kasirNama: row.kasir_nama,
    pinHash: row.pin_hash,
    ppnAktif: row.ppn_aktif,
    ppnPersen: row.ppn_persen,
    strukFooter: row.struk_footer,
    strukLebar: row.struk_lebar === '58' ? '58' : '80',
    izinkanStokMinus: row.izinkan_stok_minus,
    zonaWaktu: row.zona_waktu,
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? ''),
  }
}

const SELECT = sql`select * from app_settings where id = 'toko'`

/** One read per request: the layout guard and the page share it. */
export const getSettings = cache(async (): Promise<Settings | null> => {
  const rows = (await SELECT) as unknown as SettingsRow[]
  return rows[0] ? toSettings(rows[0]) : null
})

/** For `(app)` pages: a configured shop or a redirect to /setup. */
export async function requireSettings(): Promise<Settings> {
  const settings = await getSettings()
  if (!settings) throw new AppError('SETUP_DITUTUP', 'Toko belum disiapkan. Buka /setup.')
  return settings
}

export async function needsSetup(): Promise<boolean> {
  const rows = (await sql`select count(*)::int as n from app_settings`) as unknown as { n: number }[]
  return (rows[0]?.n ?? 0) === 0
}

/** `INSERT … WHERE NOT EXISTS` is the lock: two submissions produce one row. */
export async function setupShop(i: {
  namaToko: string
  kasirNama: string
  pinHash: string
}): Promise<string> {
  const [rows, owners] = await runBatch([
    sql`insert into app_settings (id, nama_toko, kasir_nama, pin_hash)
        select 'toko', ${i.namaToko}, ${i.kasirNama}, ${i.pinHash}
        where not exists (select 1 from app_settings)
        returning id`,
    // The first owner is the shop PIN (ADR 0005). Same batch: a shop row
    // without an owner would be a locked door.
    sql`insert into users (id, nama, role, pin_hash, pin_index)
        select gen_random_uuid()::text, ${i.kasirNama}, 'pemilik', ${i.pinHash}, null
        where exists (select 1 from app_settings)
          and not exists (select 1 from users)
        returning id`,
  ])
  if (rows.length === 0) throw new AppError('SETUP_DITUTUP')
  const owner = (owners[0] as unknown as { id: string } | undefined)?.id
  if (!owner) throw new AppError('SETUP_DITUTUP')
  return owner
}

export async function saveSettings(i: SettingsInput): Promise<Settings> {
  const [rows] = await runBatch([
    sql`update app_settings
           set nama_toko = ${i.namaToko},
               alamat = ${i.alamat},
               telepon = ${i.telepon},
               kasir_nama = ${i.kasirNama},
               ppn_aktif = ${i.ppnAktif},
               ppn_persen = ${i.ppnPersen},
               struk_footer = ${i.strukFooter},
               struk_lebar = ${i.strukLebar},
               izinkan_stok_minus = ${i.izinkanStokMinus},
               updated_at = now()
         where id = 'toko'
         returning *`,
  ])
  if (rows.length === 0) throw new AppError('SETUP_DITUTUP')
  return toSettings(rows[0] as unknown as SettingsRow)
}

export async function updatePinHash(hash: string): Promise<void> {
  await runBatch([
    sql`update app_settings set pin_hash = ${hash}, updated_at = now() where id = 'toko'`,
  ])
}

