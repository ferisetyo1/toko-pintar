import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { formatDateTime } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { METODE_LABEL } from '@/lib/receipt'
import { getReceipt, getSaleStatus } from '@/lib/sales-read'
import { AutoPrint } from './_components/auto-print'
import { CetakButton } from './_components/cetak-button'

/** Receipt amounts drop the `Rp` prefix; the label carries the unit. */
function uang(n: number): string {
  return formatRupiah(n).replace(/^(-?)Rp\s*/, '$1')
}

export const metadata: Metadata = { title: 'Struk' }

function Garis() {
  return <hr className="my-2 border-0 border-t border-dashed border-ink-muted" />
}

export default async function StrukPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { id } = await params
  const sp = await searchParams
  const raw = Array.isArray(sp.auto) ? sp.auto[0] : sp.auto
  const auto = raw === '1'

  const [receipt, status] = await Promise.all([getReceipt(id), getSaleStatus(id)])
  if (!receipt || !status) notFound()

  const { sale, settings } = receipt
  const voided = status === 'void'

  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg py-6 print:bg-white">
      {/* 58mm paper needs its own @page rule; a data attribute cannot change it. */}
      {settings.strukLebar === '58' ? (
        <style>{'@page { size: 58mm auto; margin: 3mm; }'}</style>
      ) : null}
      <h1 className="sr-only">{`Struk ${sale.noStruk}`}</h1>

      <div className="tp-print-chrome mb-3 flex w-[320px] items-center justify-between gap-2">
        <CetakButton />
        <Link
          href={`/transaksi/${sale.id}`}
          className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
        >
          Kembali
        </Link>
      </div>

      <div className="tp-struk-sheet relative mx-auto w-[320px] overflow-hidden rounded-md border border-border bg-surface p-4">
        {voided ? (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex -rotate-[18deg] items-center justify-center text-[96px] font-semibold tracking-widest text-ink opacity-[0.12] select-none"
          >
            VOID
          </p>
        ) : null}

        <section
          className="tp-struk relative mx-auto text-[11px] leading-4 text-ink"
          data-lebar={settings.strukLebar}
        >
          <p className="text-center text-[13px] font-semibold leading-4 break-words">
            {settings.namaToko}
          </p>
          {settings.alamat ? (
            <p className="text-center break-words">{settings.alamat}</p>
          ) : null}
          {settings.telepon ? <p className="text-center">{`WA ${settings.telepon}`}</p> : null}

          <Garis />

          <p className="font-mono text-xs break-words">{sale.noStruk}</p>
          <p>{`${formatDateTime(sale.createdAt)} · Kasir ${sale.kasir}`}</p>
          {sale.member ? (
            <p className="break-words">
              {sale.member.telepon
                ? `${sale.member.nama} · ${sale.member.telepon}`
                : sale.member.nama}
            </p>
          ) : null}
          {voided ? <p className="mt-1 text-center text-xs font-semibold">STRUK VOID</p> : null}

          <Garis />

          <table className="w-full border-collapse">
            <caption className="sr-only">Item struk</caption>
            <tbody>
              {sale.lines.map((l, i) => (
                <tr key={`${l.namaProduk}-${i}`}>
                  <th scope="row" className="py-[3px] text-left align-top font-normal">
                    <span className="block break-words">{l.namaProduk}</span>
                    <span className="block text-ink">{`${l.qty} × ${uang(l.hargaJual)}`}</span>
                  </th>
                  <td className="py-[3px] text-right align-bottom tabular-nums">
                    {uang(l.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <Garis />

          <dl className="flex flex-col gap-0.5">
            <div className="flex justify-between gap-2">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{uang(sale.subtotal)}</dd>
            </div>
            {sale.diskon > 0 ? (
              <div className="flex justify-between gap-2">
                <dt>Diskon</dt>
                <dd className="tabular-nums">{uang(-sale.diskon)}</dd>
              </div>
            ) : null}
            {sale.ppnNominal > 0 ? (
              <div className="flex justify-between gap-2">
                <dt>{`PPN ${sale.ppnPersen}%`}</dt>
                <dd className="tabular-nums">{uang(sale.ppnNominal)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-2 text-sm font-semibold">
              <dt>TOTAL</dt>
              <dd className="tabular-nums">{uang(sale.total)}</dd>
            </div>
            {sale.metode === 'kasbon' ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt>KASBON</dt>
                  <dd className="tabular-nums">{uang(sale.total)}</dd>
                </div>
                {sale.dibayar > 0 ? (
                  <div className="flex justify-between gap-2">
                    <dt>DP</dt>
                    <dd className="tabular-nums">{uang(sale.dibayar)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2 font-semibold">
                  <dt>Sisa</dt>
                  <dd className="tabular-nums">{uang(sale.total - sale.dibayar)}</dd>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <dt>{METODE_LABEL[sale.metode]}</dt>
                  <dd className="tabular-nums">{uang(sale.dibayar)}</dd>
                </div>
                {sale.kembalian > 0 ? (
                  <div className="flex justify-between gap-2">
                    <dt>Kembalian</dt>
                    <dd className="tabular-nums">{uang(sale.kembalian)}</dd>
                  </div>
                ) : null}
              </>
            )}
          </dl>

          <Garis />

          {settings.strukFooter ? (
            <p className="text-center whitespace-pre-line break-words">{settings.strukFooter}</p>
          ) : null}
          {sale.metode === 'kasbon' ? (
            <p className="text-center">Sisa kasbon bukan bukti pelunasan</p>
          ) : null}
        </section>
      </div>

      <AutoPrint active={auto} />
    </main>
  )
}
