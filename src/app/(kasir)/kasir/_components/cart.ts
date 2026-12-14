// Cart is client state only (design §8.4): nothing reaches the server until
// checkout, and the server recomputes every number. Pure module — no JSX.
export type DiskonTipe = 'nominal' | 'persen'

export interface GridProduct {
  id: string
  sku: string
  nama: string
  satuan: string
  hargaJual: number
  stok: number
  stokMinimum: number
  kategoriId: string | null
}

/** The serializable settings slice the register needs (never the PIN hash). */
export interface KasirSettings {
  namaToko: string
  alamat: string
  telepon: string
  kasirNama: string
  strukFooter: string
  strukLebar: '58' | '80'
  ppnAktif: boolean
  ppnPersen: number
  izinkanStokMinus: boolean
}

export interface CartLine {
  produkId: string
  nama: string
  satuan: string
  hargaJual: number
  stok: number
  qty: number
}

export interface CartState {
  lines: CartLine[]
  diskonTipe: DiskonTipe
  diskonInput: number
}

export const EMPTY_CART: CartState = { lines: [], diskonTipe: 'nominal', diskonInput: 0 }

export type CartAction =
  | { type: 'add'; produk: GridProduct }
  | { type: 'qty'; produkId: string; qty: number }
  | { type: 'remove'; produkId: string }
  | { type: 'clear' }
  | { type: 'diskon'; tipe: DiskonTipe; input: number }

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const p = action.produk
      const ada = state.lines.find((l) => l.produkId === p.id)
      if (ada) {
        return {
          ...state,
          lines: state.lines.map((l) =>
            l.produkId === p.id ? { ...l, qty: l.qty + 1, stok: p.stok } : l,
          ),
        }
      }
      return {
        ...state,
        lines: [
          ...state.lines,
          {
            produkId: p.id,
            nama: p.nama,
            satuan: p.satuan,
            hargaJual: p.hargaJual,
            stok: p.stok,
            qty: 1,
          },
        ],
      }
    }
    case 'qty':
      return {
        ...state,
        lines: state.lines.flatMap((l) => {
          if (l.produkId !== action.produkId) return [l]
          if (action.qty <= 0) return []
          return [{ ...l, qty: action.qty }]
        }),
      }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => l.produkId !== action.produkId) }
    case 'clear':
      return { ...EMPTY_CART }
    case 'diskon':
      return { ...state, diskonTipe: action.tipe, diskonInput: action.input }
    default:
      return state
  }
}

export interface Pajak {
  ppnAktif: boolean
  ppnPersen: number
}

export interface CartTotals {
  subtotal: number
  diskon: number
  ppnNominal: number
  total: number
  /** Number of distinct lines (the `N item` in the cart header). */
  itemCount: number
  /** Σ qty — what the server stores as `jumlah_item`. */
  qty: number
  diskonValid: boolean
}

/** Client preview only; `lib/sales-checkout.computeSaleTotals` and SQL are the authority. */
export function hitungTotals(state: CartState, pajak: Pajak): CartTotals {
  const subtotal = state.lines.reduce((n, l) => n + l.hargaJual * l.qty, 0)
  const input = Math.max(0, Math.trunc(state.diskonInput || 0))
  const diskon = state.diskonTipe === 'persen' ? Math.round((subtotal * input) / 100) : input
  const ppnNominal =
    pajak.ppnAktif && pajak.ppnPersen > 0
      ? Math.round(((subtotal - diskon) * pajak.ppnPersen) / 100)
      : 0
  return {
    subtotal,
    diskon,
    ppnNominal,
    total: subtotal - diskon + ppnNominal,
    itemCount: state.lines.length,
    qty: state.lines.reduce((n, l) => n + l.qty, 0),
    diskonValid: diskon <= subtotal,
  }
}
