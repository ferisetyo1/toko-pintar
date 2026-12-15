import { requireSession } from '@/lib/auth'
import { businessDate, formatTanggal } from '@/lib/date'
import { readBatch, sql } from '@/lib/db'
import { formatRupiah } from '@/lib/money'
import { getSettings } from '@/lib/settings'
import { ToastProvider } from '@/components/ui/toast'
import { LogoutButton } from './kasir/_components/logout-button'

export const maxDuration = 15
/** Drawer balance: every kas entry, in minus out (architecture A9.1). */
async function kasSaldo(): Promise<number> {
  const [rows] = (await readBatch([
    sql`select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as kas
          from kas_entries`,
  ])) as unknown as { kas: string | number }[][]
  return Number(rows[0]?.kas ?? 0)
}

/**
 * Register shell: a 64px header over a two-column grid on desktop (catalog +
 * 340px cart). On mobile the same pieces stack: catalog scrolls above a
 * height-capped cart panel.
 */
export default async function KasirLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession()
  const settings = await getSettings()
  const tanggal = businessDate()
  const kas = await kasSaldo()

  const shopName = settings?.namaToko || 'Toko Pintar'

  return (
    <ToastProvider>
      <div className="grid h-dvh min-w-0 grid-cols-1 grid-rows-[var(--kasir-header-h)_minmax(0,1fr)_auto] overflow-hidden bg-bg lg:grid-cols-[minmax(0,1fr)_var(--cart-w)] lg:grid-rows-[var(--kasir-header-h)_minmax(0,1fr)]">
        <header className="flex h-[var(--kasir-header-h)] min-w-0 items-center gap-3 border-b border-border bg-surface px-4 lg:col-span-2">
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-xs font-bold text-ink-inverse"
            aria-hidden="true"
          >
            {shopName.trim().charAt(0).toUpperCase() || 'T'}
          </span>
          <p className="min-w-0 flex-1 truncate text-md font-semibold text-ink lg:flex-none">{shopName}</p>
          <p className="hidden min-w-0 shrink truncate text-sm text-ink-muted lg:block">{`Kasir: ${user.nama}`}</p>
          <p className="ml-auto hidden shrink-0 text-sm text-ink-muted md:block">{formatTanggal(tanggal)}</p>
          <p className="hidden shrink-0 text-sm text-ink-muted lg:block">
            Kas <span className="font-medium text-ink tabular-nums">{formatRupiah(kas)}</span>
          </p>
          <LogoutButton />
        </header>
        {children}
      </div>
    </ToastProvider>
  )
}
