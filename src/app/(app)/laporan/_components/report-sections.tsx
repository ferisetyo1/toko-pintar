import type { ReactNode } from "react";
import { BarRow } from "@/components/ui/bar-row";
import { Icon } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import type { GroupBy, Metode } from "@/lib/reports";
import { labelPeriode } from "./range";

const ANGKA = new Intl.NumberFormat("id-ID");

export const METODE_LABEL: Record<Metode, string> = {
  tunai: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  debit: "Debit",
  kasbon: "Kasbon",
};

/** Parsed view models — the page parses the `::bigint` strings once. */
export interface PeriodeBaris {
  tanggal: string;
  trx: number;
  omzet: number;
  hpp: number;
  laba: number;
}

export interface ProdukBaris {
  produkId: string;
  nama: string;
  qty: number;
  omzet: number;
}

export interface MetodeBaris {
  metode: Metode;
  trx: number;
  omzet: number;
  persen: number;
}

const TH = "px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase";

/** Section failure: one `role="alert"` with a full reload, i.e. a fresh query. */
export function SectionError({ message, href }: { message: string; href: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 py-6">
      <p className="flex items-center gap-1.5 text-sm text-danger-ink">
        <Icon name="alert-triangle" size={16} />
        {message}
      </p>
      <a
        href={href}
        className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
      >
        Coba lagi
      </a>
    </div>
  );
}

export function KpiStrip({
  items,
}: {
  items: { label: string; value: ReactNode; hint?: string }[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-surface px-3 py-3">
          <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
            {item.label}
          </dt>
          <dd className="mt-1 min-w-0 truncate text-xl font-semibold text-ink tabular-nums">
            {item.value}
          </dd>
          {item.hint ? (
            <dd className="text-2xs text-ink-muted">{item.hint}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}

/** Per-period table: one row per day / week / month, `tfoot` totals, BarRow. */
export function PeriodeTable({
  rows,
  groupBy,
}: {
  rows: PeriodeBaris[];
  groupBy: GroupBy;
}) {
  const max = rows.reduce((m, r) => Math.max(m, r.omzet), 0);
  const total = rows.reduce(
    (t, r) => ({
      trx: t.trx + r.trx,
      omzet: t.omzet + r.omzet,
      hpp: t.hpp + r.hpp,
      laba: t.laba + r.laba,
    }),
    { trx: 0, omzet: 0, hpp: 0, laba: 0 },
  );

  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">
        Omzet, HPP, dan laba per {groupBy === "hari" ? "hari" : groupBy === "minggu" ? "pekan" : "bulan"}
      </caption>
      <thead className="bg-surface-2">
        <tr className="h-[30px]">
          <th scope="col" className={`${TH} text-left`}>
            Tanggal
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Omzet
          </th>
          <th scope="col" className={`${TH} text-right`}>
            HPP
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Laba
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Trx
          </th>
          <th scope="col" className="w-[26%] px-2">
            <span className="sr-only">Porsi omzet</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.tanggal} className="h-[34px] border-b border-border-subtle">
            <th scope="row" className="px-2 text-left font-normal text-ink">
              {labelPeriode(r.tanggal, groupBy)}
            </th>
            <td className="px-2 text-right">
              <Money value={r.omzet} />
            </td>
            <td className="px-2 text-right">
              <Money value={r.hpp} />
            </td>
            <td className="px-2 text-right">
              <Money value={r.laba} tone="positive" />
            </td>
            <td className="px-2 text-right text-ink-muted tabular-nums">{r.trx}</td>
            <td className="px-2" aria-hidden="true">
              {r.omzet > 0 ? <BarRow value={r.omzet} max={max} /> : null}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="h-[34px] border-t border-border bg-surface-2 font-medium">
          <th scope="row" className="px-2 text-left text-ink">
            Total
          </th>
          <td className="px-2 text-right">
            <Money value={total.omzet} />
          </td>
          <td className="px-2 text-right">
            <Money value={total.hpp} />
          </td>
          <td className="px-2 text-right">
            <Money value={total.laba} tone="positive" />
          </td>
          <td className="px-2 text-right text-ink tabular-nums">{total.trx}</td>
          <td aria-hidden="true" />
        </tr>
      </tfoot>
    </table>
    </div>
  );
}

/** Top 10 by qty or by omzet, one BarRow each. */
export function TopProdukList({ rows, mode }: { rows: ProdukBaris[]; mode: "qty" | "omzet" }) {
  const max = rows.reduce((m, r) => Math.max(m, mode === "qty" ? r.qty : r.omzet), 0);

  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.produkId}>
          <BarRow
            value={mode === "qty" ? r.qty : r.omzet}
            max={max}
            label={r.nama}
            valueLabel={
              mode === "qty" ? (
                <span className="tabular-nums">{ANGKA.format(r.qty)}</span>
              ) : (
                <Money value={r.omzet} size={12} />
              )
            }
          />
        </li>
      ))}
    </ul>
  );
}

/** Payment split: revenue comes from `sales` only, shares are largest-remainder. */
export function MetodeTable({ rows }: { rows: MetodeBaris[] }) {
  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">Omzet dan jumlah transaksi per metode pembayaran</caption>
      <thead className="bg-surface-2">
        <tr className="h-[30px]">
          <th scope="col" className={`${TH} text-left`}>
            Metode
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Trx
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Omzet
          </th>
          <th scope="col" className={`${TH} text-right`}>
            Porsi
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.metode} className="h-[34px] border-b border-border-subtle last:border-b-0">
            <th scope="row" className="px-2 text-left font-normal text-ink">
              {METODE_LABEL[r.metode]}
            </th>
            <td className="px-2 text-right text-ink-muted tabular-nums">{r.trx}</td>
            <td className="px-2 text-right">
              <Money value={r.omzet} />
            </td>
            <td className="px-2 text-right text-ink tabular-nums">{r.persen}%</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

/** Stok / kas: labelled figures, money always `Money` (≥7:1). */
export function StatList({
  items,
}: {
  items: { label: string; value: ReactNode; hint?: string }[];
}) {
  return (
    <dl className="flex flex-col">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-h-9 items-center justify-between gap-3 border-b border-border-subtle py-1.5 last:border-b-0"
        >
          <dt className="text-sm text-ink-muted">
            {item.label}
            {item.hint ? <span className="block text-2xs text-ink-subtle">{item.hint}</span> : null}
          </dt>
          <dd className="text-right text-sm font-medium text-ink tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
