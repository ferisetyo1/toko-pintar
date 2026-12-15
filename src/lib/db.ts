// lib/db — the neon client and the only transaction primitive (ADR 0001).
//
// `sql.transaction([...])` is a non-interactive batch: statements are built
// before execution and cannot read each other's results in JS. Values that
// depend on DB state are therefore computed inside SQL, and a batch rejects
// itself by raising (tp_assert → P0001 `app:<KODE>`).
//
// Server-only: imports env and `node:`-adjacent driver code. Never import this
// from a `'use client'` file.
import {
  neon,
  type NeonQueryFunction,
  type NeonQueryInTransaction,
  type NeonQueryPromise,
  type QueryRows,
} from '@neondatabase/serverless'

/** Codes from architecture §3, plus the two transport-level fallbacks. */
export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'LOGIN_SALAH'
  | 'LOGIN_THROTTLED'
  | 'SETUP_DITUTUP'
  | 'VALIDASI'
  | 'SKU_DUPLIKAT'
  | 'BARCODE_DIPAKAI'
  | 'BUNDEL_TIDAK_VALID'
  | 'PROMO_TIDAK_VALID'
  | 'PROMO_TIDAK_BERLAKU'
  | 'PRODUK_TIDAK_VALID'
  | 'STOK_KURANG'
  | 'DISKON_TERLALU_BESAR'
  | 'BAYAR_KURANG'
  | 'TOTAL_BERUBAH'
  | 'SISA_KURANG'
  | 'SUDAH_VOID'
  | 'KASBON_SUDAH_DIBAYAR'
  | 'SUDAH_DITUTUP'
  | 'KATEGORI_TIDAK_KOSONG'
  | 'TIDAK_BERHAK'
  | 'EMAIL_DIPAKAI'
  | 'NAMA_DIPAKAI'
  | 'PEMILIK_TERAKHIR'
  | 'TIDAK_BISA_ARSIP_SENDIRI'
  | 'PENGGUNA_TIDAK_ADA'
  | 'DB_GAGAL'
  | 'DUPLIKAT'
  | 'INTERNAL'

const PESAN: Record<ErrorCode, string> = {
  AUTH_REQUIRED: 'Sesi berakhir. Masuk lagi.',
  LOGIN_SALAH: 'Email atau kata sandi salah.',
  LOGIN_THROTTLED: 'Terlalu banyak percobaan. Coba lagi nanti.',
  SETUP_DITUTUP: 'Toko sudah disiapkan.',
  VALIDASI: 'Data tidak valid.',
  SKU_DUPLIKAT: 'SKU sudah dipakai produk lain.',
  BARCODE_DIPAKAI: 'Barcode sudah dipakai produk aktif lain.',
  BUNDEL_TIDAK_VALID: 'Bundel harus punya minimal satu komponen yang valid.',
  PROMO_TIDAK_VALID: 'Promo tidak ditemukan atau datanya tidak valid.',
  PROMO_TIDAK_BERLAKU: 'Promo tidak berlaku untuk transaksi ini.',
  PRODUK_TIDAK_VALID: 'Produk tidak ditemukan atau sudah diarsipkan.',
  STOK_KURANG: 'Stok tidak cukup untuk sebagian barang.',
  DISKON_TERLALU_BESAR: 'Diskon melebihi subtotal.',
  BAYAR_KURANG: 'Pembayaran kurang dari total.',
  TOTAL_BERUBAH: 'Harga berubah. Muat ulang keranjang.',
  SISA_KURANG: 'Nominal melebihi sisa kasbon.',
  SUDAH_VOID: 'Transaksi sudah dibatalkan.',
  KASBON_SUDAH_DIBAYAR: 'Kasbon sudah ada pembayaran, transaksi tidak bisa dibatalkan.',
  SUDAH_DITUTUP: 'Kas tanggal ini sudah ditutup.',
  KATEGORI_TIDAK_KOSONG: 'Kategori masih dipakai produk.',
  TIDAK_BERHAK: 'Peran Anda tidak boleh melakukan ini.',
  EMAIL_DIPAKAI: 'Email itu sudah dipakai pengguna lain.',
  NAMA_DIPAKAI: 'Nama itu sudah dipakai pengguna lain.',
  PEMILIK_TERAKHIR: 'Minimal satu pemilik aktif harus tetap ada.',
  TIDAK_BISA_ARSIP_SENDIRI: 'Anda tidak bisa mengarsipkan akun sendiri.',
  PENGGUNA_TIDAK_ADA: 'Pengguna tidak ditemukan.',
  DB_GAGAL: 'Database menolak perubahan.',
  DUPLIKAT: 'Data yang sama sudah ada.',
  INTERNAL: 'Terjadi kesalahan. Coba lagi.',
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly fields?: Record<string, string>

  constructor(code: ErrorCode, message?: string, fields?: Record<string, string>) {
    super(message ?? PESAN[code])
    this.name = 'AppError'
    this.code = code
    this.fields = fields
  }
}

/** Constraint name → business code. Checked on 23505/23514 before the generic map. */
const CONSTRAINT_CODES: Record<string, ErrorCode> = {
  products_sku_key: 'SKU_DUPLIKAT',
  products_barcode_aktif_uniq: 'BARCODE_DIPAKAI',
  bundle_items_qty_check: 'BUNDEL_TIDAK_VALID',
  bundle_items_check: 'BUNDEL_TIDAK_VALID',
  sales_promo_diskon_check: 'PROMO_TIDAK_BERLAKU',
  categories_nama_key: 'DUPLIKAT',
  sales_no_struk_key: 'DUPLIKAT',
  sales_idempotency_key_key: 'DUPLIKAT',
  kas_entries_idempotency_key_key: 'DUPLIKAT',
  kasbon_payments_idempotency_key_key: 'DUPLIKAT',
  kas_closures_tanggal_key: 'SUDAH_DITUTUP',
  users_email_aktif_uniq: 'EMAIL_DIPAKAI',
  users_nama_aktif_uniq: 'NAMA_DIPAKAI',
  sales_diskon_check: 'DISKON_TERLALU_BESAR',
  sales_kembalian_check: 'BAYAR_KURANG',
  sales_dibayar_check: 'BAYAR_KURANG',
  sales_total_check: 'TOTAL_BERUBAH',
  sales_jumlah_item_check: 'PRODUK_TIDAK_VALID',
  sales_kasbon_pelanggan_check: 'VALIDASI',
}

interface PgError {
  code?: string
  message?: string
  constraint?: string
  detail?: string
}

function asPgError(e: unknown): PgError | null {
  if (!e || typeof e !== 'object') return null
  const c = (e as { code?: unknown }).code
  return typeof c === 'string' ? (e as PgError) : null
}

/** True when the SQLSTATE (and optional constraint) matches. */
export function isDbError(e: unknown, code: string, constraint?: string): boolean {
  const pg = asPgError(e)
  if (!pg || pg.code !== code) return false
  return constraint === undefined || pg.constraint === constraint
}

/** Translate a driver/PG/AppError into an AppError. Never throws. */
export function dbError(e: unknown): AppError {
  if (e instanceof AppError) return e
  const pg = asPgError(e)
  if (!pg) return new AppError('INTERNAL')

  if (pg.code === 'P0001') {
    const m = /^app:([A-Z_]+)$/.exec(pg.message ?? '')
    if (m) {
      const code = m[1] as ErrorCode
      return new AppError(code in PESAN ? code : 'DB_GAGAL')
    }
    return new AppError('DB_GAGAL')
  }
  if (pg.constraint && CONSTRAINT_CODES[pg.constraint]) {
    return new AppError(CONSTRAINT_CODES[pg.constraint])
  }
  if (pg.code === '23505') return new AppError('DUPLIKAT')
  if (pg.code === '23514') return new AppError('VALIDASI')
  if (pg.code === '23503') return new AppError('VALIDASI')
  if (pg.code === '22003') return new AppError('VALIDASI', 'Angka terlalu besar.')
  return new AppError('INTERNAL')
}

export function isSerializationFailure(e: unknown): boolean {
  const pg = asPgError(e)
  return pg?.code === '40001' || pg?.code === '40P01'
}

// Boot guard: no shop boots half-configured. `next build` loads env from
// .env.local, so a plain throw at import is right here; a missing variable is
// a deployment error, not a build-time inconvenience.
const url = process.env.DATABASE_URL
if (!url) {
  throw new Error('DATABASE_URL belum diisi. Lihat .env.example.')
}
if (!process.env.AUTH_SECRET) {
  throw new Error('AUTH_SECRET belum diisi. Lihat .env.example.')
}

export const sql: NeonQueryFunction<false, false> = neon(url)

export interface BatchOptions {
  readOnly?: boolean
  isolation?: 'ReadCommitted' | 'RepeatableRead' | 'Serializable'
}

async function execute(
  queries: NeonQueryInTransaction[],
  opts: BatchOptions,
): Promise<QueryRows<false>[]> {
  // `NeonQueryPromise[]` is the array overload's type; every query built from
  // `sql\`…\`` (or `sql.query(...)`) satisfies it structurally.
  return sql.transaction(queries as unknown as NeonQueryPromise<false, false>[], {
    readOnly: opts.readOnly ?? false,
    isolationLevel: opts.isolation,
  })
}

/** One Postgres transaction. Retried once on 40001/40P01, never on 23505. */
export async function runBatch(
  queries: NeonQueryInTransaction[],
  opts: BatchOptions = {},
): Promise<QueryRows<false>[]> {
  try {
    return await execute(queries, opts)
  } catch (e) {
    if (!isSerializationFailure(e)) throw e
    return execute(queries, opts)
  }
}

/** Several reads against one snapshot (read-only transaction). */
export async function readBatch(queries: NeonQueryInTransaction[]): Promise<QueryRows<false>[]> {
  return runBatch(queries, { readOnly: true })
}
