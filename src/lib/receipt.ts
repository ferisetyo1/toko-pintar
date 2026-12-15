// lib/receipt — pure, client-safe struk rendering (architecture §9.4).
//
// One view model, three renderers: plain text (WhatsApp), the print page, and
// ESC/POS bytes for a Bluetooth thermal printer. Nothing here imports the DB or
// `node:crypto`, so a `'use client'` component may import it directly.
import { formatDateTime } from './date'
import { formatRupiah } from './money'

export const METODE = ['tunai', 'qris', 'transfer', 'debit', 'kasbon'] as const
export type Metode = (typeof METODE)[number]

export const METODE_LABEL: Record<Metode, string> = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
  debit: 'Debit',
  kasbon: 'Kasbon',
}

export interface ReceiptLine {
  namaProduk: string
  qty: number
  hargaJual: number
  subtotal: number
}

export interface ReceiptMember {
  nama: string
  telepon: string
}

/** Everything a struk shows; `createSale` returns the same numbers (§4.1). */
export interface ReceiptSale {
  id: string
  noStruk: string
  tanggal: string
  createdAt: string
  kasir: string
  metode: Metode
  subtotal: number
  diskon: number
  promoNama?: string
  promoDiskon?: number
  ppnPersen: number
  ppnNominal: number
  total: number
  dibayar: number
  kembalian: number
  member?: ReceiptMember | null
  lines: ReceiptLine[]
}

export interface ReceiptSettings {
  namaToko: string
  alamat: string
  telepon: string
  strukFooter: string
  strukLebar: '58' | '80'
}

/** Printable columns at font A: 32 chars on 58mm, 48 on 80mm. */
export function lebarKertas(lebar: '58' | '80'): number {
  return lebar === '58' ? 32 : 48
}

/** `12500` → `"12.500"` (receipts drop the Rp prefix; the label carries it). */
function uang(n: number): string {
  const negatif = n < 0
  const digit = formatRupiah(Math.abs(Math.trunc(n || 0))).replace(/^Rp\s*/, '')
  return negatif ? `-${digit}` : digit
}

/** Left label + right amount, `width` columns, one space minimum between. */
function row(kiri: string, kanan: string, width: number): string {
  const ruang = Math.max(1, width - kanan.length - 1)
  const label = kiri.length > ruang ? kiri.slice(0, ruang) : kiri
  return label + ' '.repeat(Math.max(1, width - label.length - kanan.length)) + kanan
}

function wrap(teks: string, width: number): string[] {
  const kata = teks.split(/\s+/).filter(Boolean)
  const baris: string[] = []
  let current = ''
  for (const k of kata) {
    if (current.length === 0) current = k
    else if (current.length + 1 + k.length <= width) current += ` ${k}`
    else {
      baris.push(current)
      current = k
    }
  }
  if (current) baris.push(current)
  return baris.length > 0 ? baris : ['']
}

export interface BarisStruk {
  teks: string
  align?: 'kiri' | 'tengah'
  bold?: boolean
  separator?: boolean
}

/**
 * The single receipt view model. Text, print page and ESC/POS all consume this,
 * so the three cannot disagree about an amount.
 */
export function receiptLines(sale: ReceiptSale, settings: ReceiptSettings): BarisStruk[] {
  const width = lebarKertas(settings.strukLebar)
  const out: BarisStruk[] = []
  const tengah = (teks: string, bold = false) => out.push({ teks, align: 'tengah', bold })

  tengah(settings.namaToko.trim().slice(0, width), true)
  for (const l of wrap(settings.alamat.trim(), width)) if (l) tengah(l)
  if (settings.telepon.trim()) tengah(`WA ${settings.telepon.trim()}`)
  out.push({ teks: '', separator: true })
  out.push({ teks: sale.noStruk })
  out.push({ teks: `${formatDateTime(sale.createdAt)} · ${METODE_LABEL[sale.metode]}` })
  if (sale.kasir.trim()) out.push({ teks: `Kasir: ${sale.kasir.trim()}` })
  if (sale.member) {
    const telp = sale.member.telepon.trim()
    out.push({ teks: telp ? `${sale.member.nama} · ${telp}` : sale.member.nama })
  }
  out.push({ teks: '', separator: true })

  for (const l of sale.lines) {
    for (const w of wrap(l.namaProduk, width)) out.push({ teks: w })
    out.push({ teks: row(`${l.qty} x ${uang(l.hargaJual)}`, uang(l.subtotal), width) })
  }

  out.push({ teks: '', separator: true })
  out.push({ teks: row('Subtotal', uang(sale.subtotal), width) })
  if (sale.diskon > 0) out.push({ teks: row('Diskon', uang(-sale.diskon), width) })
  if ((sale.promoDiskon ?? 0) > 0) {
    const label = sale.promoNama?.trim() ? `Promo ${sale.promoNama.trim()}` : 'Promo'
    out.push({ teks: row(label, uang(-(sale.promoDiskon ?? 0)), width) })
  }
  if (sale.ppnNominal > 0) {
    out.push({ teks: row(`PPN ${sale.ppnPersen}%`, uang(sale.ppnNominal), width) })
  }
  out.push({ teks: row('TOTAL', uang(sale.total), width), bold: true })

  if (sale.metode === 'kasbon') {
    out.push({ teks: row('KASBON', uang(sale.total), width) })
    if (sale.dibayar > 0) out.push({ teks: row('DP', uang(sale.dibayar), width) })
    out.push({ teks: row('Sisa', uang(sale.total - sale.dibayar), width), bold: true })
  } else {
    out.push({ teks: row(METODE_LABEL[sale.metode], uang(sale.dibayar), width) })
    if (sale.kembalian > 0) {
      out.push({ teks: row('Kembalian', uang(sale.kembalian), width) })
    }
  }

  out.push({ teks: '', separator: true })
  for (const l of wrap(settings.strukFooter.trim(), width)) if (l) tengah(l)
  if (sale.metode === 'kasbon') tengah('Sisa kasbon bukan bukti pelunasan')
  return out
}

/** Plain text for WhatsApp (one message, no image). */
export function receiptText(sale: ReceiptSale, settings: ReceiptSettings): string {
  const width = lebarKertas(settings.strukLebar)
  const garis = '-'.repeat(width)
  return receiptLines(sale, settings)
    .map((b) => {
      if (b.separator) return garis
      if (b.align !== 'tengah') return b.teks
      const pad = Math.max(0, Math.floor((width - b.teks.length) / 2))
      return ' '.repeat(pad) + b.teks
    })
    .join('\n')
}

/**
 * `"0812-3456 7890"` → `"6281234567890"`. Indonesian mobile only (`08…`/`8…`/
 * `62…`); returns null when there is nothing dialable.
 */
export function normalizePhone(telepon: string | null | undefined): string | null {
  const digit = (telepon ?? '').replace(/\D/g, '')
  if (!digit) return null
  let nasional: string
  if (digit.startsWith('62')) nasional = digit
  else if (digit.startsWith('0')) nasional = `62${digit.slice(1)}`
  else if (digit.startsWith('8')) nasional = `62${digit}`
  else return null
  return nasional.length >= 10 && nasional.length <= 15 ? nasional : null
}

/** `wa.me` link, or null when the member has no usable number. */
export function waHref(telepon: string | null | undefined, text: string): string | null {
  const nomor = normalizePhone(telepon)
  if (!nomor) return null
  return `https://wa.me/${nomor}?text=${encodeURIComponent(text)}`
}

function latin1(teks: string): number[] {
  const out: number[] = []
  for (const ch of teks) {
    const code = ch.codePointAt(0) ?? 63
    out.push(code <= 0xff ? code : 63)
  }
  return out
}

/**
 * ESC/POS byte sequence: init, centered bold header, item lines, totals, footer,
 * feed 3, cut, then a drawer kick for `tunai`. Width follows `settings.strukLebar`
 * (58mm → 32, 80mm → 48 cols). Chunking is the transport's job (Web Bluetooth
 * writes ≤100 bytes per call).
 */
export function buildEscPos(
  sale: ReceiptSale,
  settings: ReceiptSettings,
  opts: { lebar?: '58' | '80' } = {},
): Uint8Array {
  const lebar = opts.lebar ?? settings.strukLebar
  const width = lebarKertas(lebar)
  const garis = '-'.repeat(width)
  const bytes: number[] = []

  const push = (...n: number[]) => bytes.push(...n)
  const put = (teks: string) => bytes.push(...latin1(teks))
  const line = (teks = '') => {
    put(teks)
    push(0x0a)
  }
  const align = (n: 0 | 1) => push(0x1b, 0x61, n)
  const bold = (on: boolean) => push(0x1b, 0x45, on ? 1 : 0)

  push(0x1b, 0x40) // ESC @ init
  for (const b of receiptLines(sale, { ...settings, strukLebar: lebar })) {
    if (b.separator) {
      align(0)
      bold(false)
      line(garis)
      continue
    }
    align(b.align === 'tengah' ? 1 : 0)
    bold(Boolean(b.bold))
    line(b.teks)
  }
  bold(false)
  align(0)
  line()
  line()
  line()
  push(0x1d, 0x56, 0x42, 0x00) // GS V B 0 — partial cut
  // Cash drawer kick (ESC p 0 0x19 0xFA) only for cash sales, after the cut.
  if (sale.metode === 'tunai') push(0x1b, 0x70, 0x00, 0x19, 0xfa)
  return Uint8Array.from(bytes)
}
