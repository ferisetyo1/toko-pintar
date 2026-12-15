'use client'

// /kasir — the register. Client state only until checkout; every money figure
// shown here is a preview of what the server recomputes (architecture §4.1).
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { CategoryChips } from '@/components/ui/tabs'
import { Money } from '@/components/ui/money'
import { SearchInput } from '@/components/ui/search-input'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/components/ui/cn'
import { createSale } from '@/app/actions/sales-checkout'
import type { PromoAktif } from '@/lib/promo'
import type { Metode } from '@/lib/receipt'
import type { SaleResult } from '@/lib/sales-checkout'
import {
  cartReducer,
  EMPTY_CART,
  hitungTotals,
  type GridProduct,
  type KasirSettings,
} from './cart'
import { CartPanel } from './cart-panel'
import { DiskonModal, ShortcutsModal } from './modals'
import { PaymentSheet } from './payment-sheet'
import { ReceiptPanel } from './receipt-panel'
import type { MemberLite } from './member-picker'

export type RegisterProps = {
  produk: GridProduct[]
  kategori: { id: string; nama: string }[]
  promos: PromoAktif[]
  settings: KasirSettings
  /** Set when a role guard bounced the user here (/kasir?ditolak=1). */
  ditolak?: boolean
}

type Sheet = null | 'bayar' | 'diskon' | 'bantuan'

/** UUID v4. `crypto.randomUUID` needs a secure context (localhost counts). */
function kunciBaru(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // ponytail: Math.random fallback for a non-secure origin; it is an opaque
  // dedupe token, not a secret. Delete when the shop runs on HTTPS only.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export function Register({ produk, kategori, promos, settings, ditolak = false }: RegisterProps) {
  const router = useRouter()
  const toast = useToast()
  const [cart, dispatch] = useReducer(cartReducer, EMPTY_CART)
  const [query, setQuery] = useState('')
  const [kategoriId, setKategoriId] = useState('semua')
  const [sheet, setSheet] = useState<Sheet>(null)
  const [member, setMember] = useState<MemberLite | null>(null)
  const [promoId, setPromoId] = useState<string | null>(null)
  const [kunci, setKunci] = useState<string | null>(null)
  const [sale, setSale] = useState<SaleResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([])

  const pajak = { ppnAktif: settings.ppnAktif, ppnPersen: settings.ppnPersen }
  const selectedPromo = useMemo(
    () => promos.find((p) => p.id === promoId) ?? null,
    [promos, promoId],
  )
  const totals = useMemo(
    () =>
      hitungTotals(
        cart,
        { ppnAktif: settings.ppnAktif, ppnPersen: settings.ppnPersen },
        selectedPromo,
        Boolean(member),
      ),
    [cart, settings.ppnAktif, settings.ppnPersen, selectedPromo, member],
  )
  const kosong = cart.lines.length === 0

  const filter = query.trim().toLowerCase()
  const filtered = useMemo(() => {
    return produk.filter((p) => {
      if (kategoriId !== 'semua' && p.kategoriId !== kategoriId) return false
      if (!filter) return true
      return (
        p.nama.toLowerCase().includes(filter) ||
        p.sku.toLowerCase().includes(filter) ||
        p.barcode.toLowerCase().includes(filter)
      )
    })
  }, [produk, kategoriId, filter])

  function tambah(p: GridProduct) {
    if (!settings.izinkanStokMinus && p.stok <= 0) {
      toast({ tone: 'warning', title: `Stok ${p.nama} habis.` })
      return
    }
    dispatch({ type: 'add', produk: p })
    searchRef.current?.focus()
  }

  function cariDanTambah() {
    const q = query.trim().toLowerCase()
    if (!q) return
    // Exact barcode match wins over SKU/nama (keyboard-wedge scanners).
    const exactBarcode = produk.find((p) => p.barcode && p.barcode.toLowerCase() === q)
    const exactSku = produk.find((p) => p.sku.toLowerCase() === q)
    const match = exactBarcode ?? exactSku ?? filtered[0]
    if (!match) return
    tambah(match)
    setQuery('')
  }

  function bukaBayar() {
    if (kosong) return
    setError(null)
    setKunci((k) => k ?? kunciBaru())
    setSheet('bayar')
  }

  function transaksiBaru() {
    setSale(null)
    setError(null)
    setKunci(null)
    setMember(null)
    setPromoId(null)
    setQuery('')
    dispatch({ type: 'clear' })
    searchRef.current?.focus()
  }

  async function simpan(i: { metode: Metode; dibayar: number; pelangganId: string | null }) {
    if (!kunci || pending) return
    setPending(true)
    setError(null)
    const dasar = totals.subtotal - totals.diskon
    const promoBerlaku =
      selectedPromo !== null &&
      dasar > 0 &&
      (!selectedPromo.khususMember || Boolean(i.pelangganId)) &&
      dasar >= selectedPromo.minimalBelanja
    try {
      const res = await createSale({
        lines: cart.lines.map((l) => ({ produkId: l.produkId, qty: l.qty })),
        diskonTipe: cart.diskonTipe,
        diskonInput: cart.diskonInput,
        metode: i.metode,
        dibayar: i.dibayar,
        pelangganId: i.pelangganId,
        promoId: promoBerlaku ? selectedPromo.id : null,
        catatan: '',
        idempotencyKey: kunci,
      })
      if (!res.ok) {
        setError(res.error)
        toast({ tone: 'danger', title: res.error })
        if (res.code === 'STOK_KURANG' || res.code === 'TOTAL_BERUBAH') router.refresh()
        return
      }
      setSale(res.data)
      setSheet(null)
      setKunci(null)
      setQuery('')
      setPromoId(null)
      dispatch({ type: 'clear' })
      // AC 11: the next scan can start immediately; F8 starts the new sale.
      searchRef.current?.focus()
    } finally {
      setPending(false)
    }
  }

  // Design §8.1. Nothing is bound to a plain letter except `/`, so scanner
  // input is never swallowed; every binding also has a visible control.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (e.key === 'F2') {
        e.preventDefault()
        if (!kosong && !sheet) bukaBayar()
        return
      }
      if (e.key === 'F4') {
        e.preventDefault()
        if (!kosong && !sheet) setSheet('diskon')
        return
      }
      if (e.key === 'F8') {
        if (sale) {
          e.preventDefault()
          transaksiBaru()
        }
        return
      }
      if (e.key === '/' && !typing && !sheet) {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
        return
      }
      if (e.key === '?' && !typing && !sheet) {
        e.preventDefault()
        setSheet('bantuan')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kosong, sheet, sale])

  const chips = [{ value: 'semua', label: 'Semua' }].concat(
    kategori.map((k) => ({ value: k.id, label: k.nama })),
  )

  return (
    <>
      <main className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-bg">
        <h1 className="sr-only">Kasir</h1>

        {ditolak ? (
          <p
            role="status"
            className="mx-3 mt-2 rounded-[10px] border border-warning-soft bg-warning-soft px-3 py-2 text-sm text-warning-ink"
          >
            Peran Anda tidak membuka halaman ini.
          </p>
        ) : null}

        <div className="flex shrink-0 flex-col gap-2 px-3 pt-3">
          <CategoryChips
            aria-label="Kategori"
            value={kategoriId}
            onChange={setKategoriId}
            items={chips}
          />
          <div
            role="search"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                cariDanTambah()
              } else if (e.key === 'Escape') {
                setQuery('')
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                if (filtered.length > 0) tileRefs.current[0]?.focus()
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                if (filtered.length > 0) tileRefs.current[filtered.length - 1]?.focus()
              }
            }}
          >
            <SearchInput
              ref={searchRef}
              size={40}
              autoFocus
              shortcutHint="/"
              value={query}
              aria-label="Cari produk"
              placeholder="Cari nama, SKU, atau scan"
              onChange={setQuery}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-3">
          {produk.length === 0 ? (
            <p className="pt-8 text-center text-base text-ink-muted">
              Belum ada produk, tambahkan di <Link className="text-primary" href="/produk?new=1">Produk</Link>.
            </p>
          ) : filtered.length === 0 ? (
            <div className="pt-8 text-center">
              <p className="text-base text-ink-muted">{`Tidak ada produk cocok untuk "${query.trim()}"`}</p>
              <Link href="/produk?new=1" className="mt-1 inline-block text-sm text-primary">
                + Tambah produk
              </Link>
            </div>
          ) : (
            <div className="grid gap-1.5 [grid-auto-rows:minmax(56px,auto)] [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))] pr-0.5">
              {filtered.map((p, i) => {
                const habis = !settings.izinkanStokMinus && p.stok <= 0
                const menipis = p.stok <= p.stokMinimum
                return (
                  <button
                    key={p.id}
                    ref={(el) => {
                      tileRefs.current[i] = el
                    }}
                    type="button"
                    aria-disabled={habis || undefined}
                    onClick={() => tambah(p)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault()
                        tileRefs.current[i + 1]?.focus()
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault()
                        if (i === 0) searchRef.current?.focus()
                        else tileRefs.current[i - 1]?.focus()
                      }
                    }}
                    className={cn(
                      'flex min-h-14 flex-col justify-between gap-1 rounded-md border border-border bg-surface p-2 text-left',
                      'transition-colors duration-[120ms] ease-out hover:border-border-strong active:bg-surface-2',
                      habis && 'opacity-60',
                    )}
                  >
                    <span className="line-clamp-2 text-xs leading-3.5 text-ink">{p.nama}</span>
                    <span className="flex items-center justify-between gap-2">
                      <Money value={p.hargaJual} size={13} />
                      <span className="flex items-center gap-1">
                        {p.isBundle ? <Badge tone="primary">Bundel</Badge> : null}
                        <Badge tone={habis ? 'danger' : menipis ? 'warning' : 'neutral'}>
                          {habis ? '0' : `stok ${p.stok}`}
                        </Badge>
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {sale ? (
        <ReceiptPanel sale={sale} member={member} settings={settings} onNew={transaksiBaru} />
      ) : (
        <CartPanel
          cart={cart}
          totals={totals}
          pajak={pajak}
          settings={settings}
          member={member}
          promos={promos}
          promoId={promoId}
          pending={pending}
          onMember={setMember}
          onPromo={setPromoId}
          onQty={(produkId, qty) => dispatch({ type: 'qty', produkId, qty })}
          onRemove={(produkId) => dispatch({ type: 'remove', produkId })}
          onClear={() => dispatch({ type: 'clear' })}
          onBayar={bukaBayar}
          onDiskon={() => setSheet('diskon')}
        />
      )}

      <PaymentSheet
        open={sheet === 'bayar'}
        onClose={() => {
          if (!pending) setSheet(null)
        }}
        totals={totals}
        member={member}
        onMember={setMember}
        pending={pending}
        error={error}
        onSubmit={simpan}
      />

      <DiskonModal
        open={sheet === 'diskon'}
        onClose={() => setSheet(null)}
        subtotal={totals.subtotal}
        tipe={cart.diskonTipe}
        input={cart.diskonInput}
        onSave={(tipe, input) => dispatch({ type: 'diskon', tipe, input })}
      />

      <ShortcutsModal open={sheet === 'bantuan'} onClose={() => setSheet(null)} />
    </>
  )
}
