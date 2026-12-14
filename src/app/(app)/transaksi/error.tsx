'use client'

// Route-level failure state for /transaksi and /transaksi/[id]: one message, one retry.
import { Button } from '@/components/ui/button'

export default function TransaksiError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 py-10">
      <h1 className="text-lg font-semibold text-ink">Transaksi gagal dimuat</h1>
      <p className="max-w-md text-base text-ink-muted">
        Data transaksi tidak bisa diambil. Coba lagi; bila tetap gagal, muat ulang halaman.
      </p>
      <Button variant="primary" size="lg" className="mt-2" onClick={() => retry()}>
        Coba lagi
      </Button>
    </div>
  )
}
