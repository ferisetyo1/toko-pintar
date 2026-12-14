// lib/money — pure rupiah and quantity formatting/parsing (story 97).
// Used by the register, every table, the receipt and the summary cards: one
// implementation, imported everywhere.
export const RUPIAH_MAKS = 2_000_000_000

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** `12500` → `"Rp 12.500"`; `-12500` → `"-Rp 12.500"`; null → `"Rp 0"`. */
export function formatRupiah(n: number | string | bigint | null): string {
  if (n === null || n === undefined) return 'Rp 0'
  let value: bigint
  try {
    if (typeof n === 'bigint') value = n
    else if (typeof n === 'number') value = BigInt(Math.trunc(n))
    else value = BigInt(n.trim() === '' ? 0 : n.trim())
  } catch {
    return 'Rp 0'
  }
  const negatif = value < BigInt(0)
  const sign = negatif ? '-' : ''
  const abs = negatif ? BigInt(0) - value : value
  return `${sign}Rp ${group(abs.toString())}`
}

/**
 * Owner-typed amounts: `"12.500"`, `"Rp 12.500"`, `"rp12.500"`, `12500` → 12500.
 * Dots are thousands separators only (a 1–3 digit first group, then groups of
 * exactly three), so `"12.5"` and `"1e3"` are rejected instead of guessed at.
 */
export function parseRupiah(input: unknown): number | null {
  if (typeof input === 'number') {
    return Number.isInteger(input) && input >= 0 && input <= Number.MAX_SAFE_INTEGER ? input : null
  }
  if (typeof input === 'bigint') {
    return input >= BigInt(0) && input <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(input) : null
  }
  if (typeof input !== 'string') return null
  let s = input.trim().replace(/^rp/i, '').replace(/[\s\u00a0]/g, '')
  if (!s) return null
  if (s.startsWith('+')) s = s.slice(1)
  if (!/^\d+$/.test(s) && !/^\d{1,3}(\.\d{3})+$/.test(s)) return null
  const value = Number(s.replace(/\./g, ''))
  return Number.isSafeInteger(value) ? value : null
}

/** `formatQty(3)` → `"3 pcs"`; `formatQty(1200, 'bungkus')` → `"1.200 bungkus"`. */
export function formatQty(qty: number, satuan?: string): string {
  if (!Number.isFinite(qty)) return `0 ${satuan || 'pcs'}`
  const rounded = Math.trunc(qty)
  const sign = rounded < 0 ? '-' : ''
  return `${sign}${group(Math.abs(rounded).toString())} ${satuan || 'pcs'}`
}

