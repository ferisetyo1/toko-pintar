import { requireAccess } from '@/lib/auth'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { readBatch, sql } from '@/lib/db'
import { businessDate } from '@/lib/date'
import type { PromoAktif } from '@/lib/promo'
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
  barcode: string
  satuan: string
  harga_jual: number
  stok: number
  stok_minimum: number
  kategori_id: string | null
  is_bundle: boolean
}

interface PromoRow {
  id: string
  nama: string
  tipe: string
  nilai: number
  minimal_belanja: number
  khusus_member: boolean
}

interface KategoriRow {
  id: string
  nama: string
}

/**
 * One read snapshot for the whole register: settings (never credentials),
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
  const tanggal = businessDate()
  const [settingsRows, produkRows, kategoriRows, promoRows] = (await readBatch([
    sql`select nama_toko, alamat, telepon, kasir_nama, struk_footer, struk_lebar,
               ppn_aktif, ppn_persen, izinkan_stok_minus
          from app_settings where id = 'toko'`,
    sql`select p.id, p.sku, p.nama, p.barcode, p.satuan, p.harga_jual,
               case when p.is_bundle then
                 coalesce((select min(floor(comp.stok::numeric / bi.qty))::int
                             from bundle_items bi join products comp on comp.id = bi.komponen_id
                            where bi.produk_id = p.id), 0)
                 else p.stok end as stok,
               p.stok_minimum, p.kategori_id, p.is_bundle
          from products p
         where not p.arsip
         order by p.nama, p.id
         limit 800`,
    sql`select id, nama from categories order by urutan, nama`,
    sql`select id, nama, tipe, nilai, minimal_belanja, khusus_member
          from promos
         where aktif and ${tanggal}::date between mulai and selesai
         order by nama, id`,
  ])) as unknown as [SettingsRow[], ProdukRow[], KategoriRow[], PromoRow[]]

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
    barcode: p.barcode ?? '',
    satuan: p.satuan,
    hargaJual: p.harga_jual,
    stok: p.stok,
    stokMinimum: p.stok_minimum,
    kategoriId: p.kategori_id,
    isBundle: Boolean(p.is_bundle),
  }))

  const promos: PromoAktif[] = promoRows.map((p) => ({
    id: p.id,
    nama: p.nama,
    tipe: p.tipe === 'persen' ? 'persen' : 'nominal',
    nilai: p.nilai,
    minimalBelanja: p.minimal_belanja,
    khususMember: p.khusus_member,
  }))

  return (
    <Register
      produk={produk}
      kategori={kategoriRows.map((k) => ({ id: k.id, nama: k.nama }))}
      promos={promos}
      settings={settings}
      ditolak={sp.ditolak === '1'}
    />
  )
}
