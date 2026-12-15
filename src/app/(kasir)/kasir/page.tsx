import { requireAccess } from '@/lib/auth'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { readBatch, sql } from '@/lib/db'
import { Register } from './_components/register'
import type { GridProduct, KasirSettings } from './_components/cart'

export const metadata: Metadata = { title: 'Kasir' }

interface SettingsRow {
  nama_toko: string
  alamat: string
  telepon: string
  kasir_nama: string
  struk_footer: string
  struk_lebar: string
  ppn_aktif: boolean
  ppn_persen: number
  izinkan_stok_minus: boolean
}

interface ProdukRow {
  id: string
  sku: string
  nama: string
  satuan: string
  harga_jual: number
  stok: number
  stok_minimum: number
  kategori_id: string | null
}

interface KategoriRow {
  id: string
  nama: string
}

/**
 * One read snapshot for the whole register: settings (never the PIN hash),
 * active products, categories. Everything below is a plain serializable payload
 * for the client — no `await` on the other side of the boundary.
 */
export default async function KasirPage({
  searchParams,
}: {
  searchParams: Promise<{ ditolak?: string | string[] }>
}) {
  const sp = await searchParams
  const user = await requireAccess('kasir')
  const [settingsRows, produkRows, kategoriRows] = (await readBatch([
    sql`select nama_toko, alamat, telepon, kasir_nama, struk_footer, struk_lebar,
               ppn_aktif, ppn_persen, izinkan_stok_minus
          from app_settings where id = 'toko'`,
    sql`select id, sku, nama, satuan, harga_jual, stok, stok_minimum, kategori_id
          from products
         where not arsip
         order by nama, id
         limit 800`,
    sql`select id, nama from categories order by urutan, nama`,
  ])) as unknown as [SettingsRow[], ProdukRow[], KategoriRow[]]

  const s = settingsRows[0]
  if (!s) redirect('/setup')

  const settings: KasirSettings = {
    namaToko: s.nama_toko,
    alamat: s.alamat,
    telepon: s.telepon,
    kasirNama: user.nama,
    strukFooter: s.struk_footer,
    strukLebar: s.struk_lebar === '58' ? '58' : '80',
    ppnAktif: s.ppn_aktif,
    ppnPersen: s.ppn_persen,
    izinkanStokMinus: s.izinkan_stok_minus,
  }

  const produk: GridProduct[] = produkRows.map((p) => ({
    id: p.id,
    sku: p.sku,
    nama: p.nama,
    satuan: p.satuan,
    hargaJual: p.harga_jual,
    stok: p.stok,
    stokMinimum: p.stok_minimum,
    kategoriId: p.kategori_id,
  }))

  return (
    <Register
      produk={produk}
      kategori={kategoriRows.map((k) => ({ id: k.id, nama: k.nama }))}
      settings={settings}
      ditolak={sp.ditolak === '1'}
    />
  )
}
