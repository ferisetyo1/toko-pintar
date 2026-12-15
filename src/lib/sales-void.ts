// lib/sales-void — cancel a sale in one batch (architecture §4.2, amended by §9.1).
//
// Order matters and stays in SQL: assert state → assert no kasbon payment →
// assert today is open → restore stock + `masuk` movements → one kas `keluar`
// for a tunai sale → cancel the unpaid kasbon → mark the sale void. A second
// void cannot double-restore stock: `stock_movements_void_once_idx` blocks the
// movement insert, which aborts the whole batch.
import { businessDate } from './date'
import { AppError, dbError, runBatch, sql } from './db'

export interface VoidSaleResult {
  id: string
  noStruk: string
}

export async function voidSale(i: {
  id: string
  alasan: string
  konfirmasi: string
}): Promise<VoidSaleResult> {
  const alasan = i.alasan.trim()
  if (alasan.length < 8) throw new AppError('VALIDASI', 'Alasan minimal 8 karakter.')

  // The typed `no_struk` is a confirmation cost, not a permission (design §3.4).
  // The SQL still owns every state guard below; this only proves intent.
  const found = (await sql`select no_struk from sales where id = ${i.id}`) as unknown as {
    no_struk: string
  }[]
  const sale = found[0]
  if (!sale) throw new AppError('VALIDASI', 'Transaksi tidak ditemukan.')
  if (i.konfirmasi.trim() !== sale.no_struk) {
    throw new AppError('VALIDASI', 'Nomor struk tidak cocok.')
  }

  const tanggal = businessDate()

  try {
    const [, , , , , , rows] = await runBatch([
      // S1 — the sale must still be live.
      sql`select tp_assert(
            exists(select 1 from sales where id = ${i.id} and status = 'selesai'),
            'SUDAH_VOID')`,

      // S2 — a kasbon with payments was settled with cash: not reversible here.
      sql`select tp_assert(
            not exists(select 1 from kasbon_payments p
                         join kasbons k on k.id = p.kasbon_id
                        where k.sale_id = ${i.id}),
            'KASBON_SUDAH_DIBAYAR')`,

      // S3 — posting on a closed day is refused (§9.1), void included.
      sql`select tp_assert(
            not exists(select 1 from kas_closures where tanggal = ${tanggal}::date),
            'SUDAH_DITUTUP')`,

      // S4 — restore stock from the sale's original `penjualan` movements (this
      // covers both plain products and bundle components) and write one `void`
      // movement per restored product; the unique index blocks a second void.
      sql`with l as (
            select produk_id, -qty_delta as qty from stock_movements
             where ref_type = 'penjualan' and ref_id = ${i.id} and qty_delta < 0
          ), upd as (
            update products p
               set stok = p.stok + l.qty, updated_at = now()
              from l
             where p.id = l.produk_id
            returning p.id, p.stok, l.qty
          ), mov as (
            insert into stock_movements
              (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
            select gen_random_uuid()::text, upd.id, 'masuk', upd.qty, upd.stok,
                   'void', ${i.id}, ${alasan}
              from upd
            returning 1
          )
          select count(*)::int as dipulihkan from upd`,

      // S5 — the drawer only: a cash sale returns its total to the drawer today;
      // qris/transfer/debit/kasbon post no reversal (§9.1).
      sql`insert into kas_entries (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan)
          select gen_random_uuid(), ${tanggal}::date, 'keluar', 'void', s.total, 'void', s.id,
                 'Void ' || s.no_struk
            from sales s
           where s.id = ${i.id} and s.metode = 'tunai' and s.status = 'selesai'`,

      // S6 — an unpaid kasbon dies with the sale, including a written-off one.
      sql`update kasbons
              set status = 'batal', keterangan = keterangan || ' (void)'
            where sale_id = ${i.id} and status in ('aktif', 'dihapuskan')`,

      // S7 — the only state change on the sale itself.
      sql`update sales
              set status = 'void', void_alasan = ${alasan}, void_at = now()
            where id = ${i.id} and status = 'selesai'
          returning id, no_struk`,
    ])

    const out = (rows as unknown as { id: string; no_struk: string }[])[0]
    if (!out) throw new AppError('SUDAH_VOID')
    return { id: out.id, noStruk: out.no_struk }
  } catch (e) {
    throw dbError(e)
  }
}
