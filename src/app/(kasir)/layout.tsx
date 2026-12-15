import { requireSession } from '@/lib/auth'
import { businessDate, formatTanggal } from '@/lib/date'
import { readBatch, sql } from '@/lib/db'
import { formatRupiah } from '@/lib/money'
import { getSettings } from '@/lib/settings'
import { ToastProvider } from '@/components/ui/toast'
import { LogoutButton } from './kasir/_components/logout-button'

export const maxDuration = 15
/** Drawer balance: every kas entry, in minus out (architecture §9.1). */
async function kasSaldo(): Promise<number> {
  const [rows] = (await readBatch([
    sql`select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as kas
          from kas_entries`,
  ])) as unknown as { kas: string | number }[][]
  return Number(rows[0]?.kas ?? 0)
}

/**
 * Register shell (design §3.2): a 44px header over a fixed two-column grid —
 * one scrolling region per column, so neither cart growth nor a long grid moves
 * the other. Below 1024px the grid is unusable, so the notice replaces it.
 */
export default async function KasirLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession()
  const settings = await getSettings()
  const tanggal = businessDate()
  const kas = await kasSaldo()

  const shopName = settings?.namaToko || 'Toko Pintar'

  return (
    <ToastProvider>
      <div className="hidden h-dvh min-w-0 overflow-hidden bg-bg lg:grid lg:grid-cols-[minmax(0,1fr)_var(--cart-w)] lg:grid-rows-[var(--kasir-header-h)_minmax(0,1fr)]">
        <header className="col-span-2 flex h-[var(--kasir-header-h)] min-w-0 items-center gap-3 border-b border-border bg-surface px-4">
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-xs font-bold text-ink-inverse"
            aria-hidden="true"
          >
            {shopName.trim().charAt(0).toUpperCase() || 'T'}
          </span>
          <p className="min-w-0 truncate text-md font-semibold text-ink">{shopName}</p>
          <p className="shrink-0 text-sm text-ink-muted">{`Kasir: ${user.nama}`}</p>
          <p className="ml-auto shrink-0 text-sm text-ink-muted">{formatTanggal(tanggal)}</p>
          <p className="shrink-0 text-sm text-ink-muted">
            Kas <span className="font-medium text-ink tabular-nums">{formatRupiah(kas)}</span>
          </p>
          <LogoutButton />
        </header>
        {children}
      </div>

      <div className="flex h-dvh items-center justify-center bg-bg px-6 text-center lg:hidden">
        <div>
          <p className="text-base text-ink">Perbesar jendela ke minimal 1024px</p>
          <p className="mt-1 text-xs text-ink-muted">
            Kasir butuh dua kolom: katalog dan keranjang.
          </p>
        </div>
      </div>
    </ToastProvider>
  )
}
