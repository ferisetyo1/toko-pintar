'use client'

// Print only when the URL says `?auto=1` (design §11 Q5): a reprint from
// /transaksi must never hijack a print dialog. Fonts settle first, once.
import { useEffect } from 'react'

export function AutoPrint({ active }: { active: boolean }) {
  useEffect(() => {
    if (!active) return
    let cancelled = false
    const ready = document.fonts?.ready ?? Promise.resolve()
    void ready.then(() => {
      if (!cancelled) window.print()
    })
    return () => {
      cancelled = true
    }
  }, [active])

  return null
}
