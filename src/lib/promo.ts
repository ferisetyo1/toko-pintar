// lib/promo — pure promo types + arithmetic (client-safe, no DB imports).
// The server recomputes the same numbers in SQL (sales-checkout S1); this copy
// exists only for the register preview and unit tests.
export type PromoTipe = 'persen' | 'nominal'

export interface Promo {
  id: string
  nama: string
  tipe: PromoTipe
  nilai: number
  minimalBelanja: number
  khususMember: boolean
  mulai: string
  selesai: string
  aktif: boolean
}

/** The slice the register receives: only promos active today. */
export type PromoAktif = Pick<
  Promo,
  'id' | 'nama' | 'tipe' | 'nilai' | 'minimalBelanja' | 'khususMember'
>

export type PromoRule = Pick<PromoAktif, 'tipe' | 'nilai' | 'minimalBelanja' | 'khususMember'>

/**
 * Rupiah discount for `dasar = subtotal - diskon manual`, or 0 when the promo
 * does not apply. Percent rounds to the nearest rupiah; nominal is capped at
 * the remaining base.
 */
export function hitungPromo(p: PromoRule | null | undefined, dasar: number, isMember: boolean): number {
  if (!p) return 0
  const base = Math.max(0, Math.trunc(dasar || 0))
  if (base <= 0) return 0
  if (p.khususMember && !isMember) return 0
  if (base < p.minimalBelanja) return 0
  if (p.tipe === 'persen') return Math.round((base * p.nilai) / 100)
  return Math.min(p.nilai, base)
}
