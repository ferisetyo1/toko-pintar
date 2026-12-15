import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { formatTanggal } from "@/lib/date";
import { nilaiStok } from "@/lib/products";
import { laporan, persenBagian } from "@/lib/reports";
import { RangePicker } from "./_components/range-picker";
import { laporanHref, resolveRange, type SortProduk } from "./_components/range";
import {
  KpiStrip,
  MetodeTable,
  PeriodeTable,
  SectionError,
  StatList,
  TopProdukList,
} from "./_components/report-sections";

export const metadata: Metadata = { title: "Laporan" };

const KOSONG = "Tidak ada penjualan pada rentang ini";

/**
 * Read-only reports for one range. All state is in the URL; every section has
 * its own empty and error state, and the void footnote is stated once.
 * One `readBatch` for the sales/kas aggregates plus `nilaiStok()` (ticket 01).
 */
export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAccess('laporan')
  const params = await searchParams;
  const range = resolveRange(params);
  const sort: SortProduk = params.sort === "omzet" ? "omzet" : "qty";
  const href = laporanHref({ range: range.key, from: range.from, to: range.to, sort });

  let data: Awaited<ReturnType<typeof laporan>> | null = null;
  let dataError: string | null = null;
  try {
    data = await laporan({ from: range.from, to: range.to, groupBy: range.groupBy });
  } catch {
    dataError = "Gagal memuat laporan. Coba lagi.";
  }

  let stok: { modal: number; jual: number } | null = null;
  let stokError: string | null = null;
  try {
    const nilai = await nilaiStok();
    stok = { modal: Number(nilai.modal), jual: Number(nilai.jual) };
  } catch {
    stokError = "Gagal memuat nilai stok. Coba lagi.";
  }

  // Parse the `::bigint` strings once, here (architecture §2).
  const periode =
    data?.period.map((p) => ({
      tanggal: p.tanggal,
      trx: Number(p.trx),
      omzet: Number(p.omzet),
      hpp: Number(p.hpp),
      laba: Number(p.laba),
    })) ?? [];

  const omzet = Number(data?.totals.omzet ?? 0);
  const hpp = Number(data?.totals.hpp ?? 0);
  const laba = Number(data?.totals.laba ?? 0);
  const trx = Number(data?.totals.trx ?? 0);
  const rataRata = Number(data?.totals.rataRata ?? 0);
  const piutang = Number(data?.totals.piutangDihapuskan ?? 0);
  const margin = omzet > 0 ? `${((Math.round((laba / omzet) * 1000) / 10).toFixed(1)).replace(".", ",")}%` : "—";
  const adaPenjualan = trx > 0;

  const metode = data?.metode ?? [];
  const persen = persenBagian(metode.map((m) => Number(m.omzet)));
  const metodeBaris = metode.map((m, i) => ({
    metode: m.metode,
    trx: Number(m.trx),
    omzet: Number(m.omzet),
    persen: persen[i],
  }));

  const top = (data?.[sort === "qty" ? "topQty" : "topOmzet"] ?? []).map((p) => ({
    produkId: p.produkId,
    nama: p.nama,
    qty: Number(p.qty),
    omzet: Number(p.omzet),
  }));

  const kas = {
    masuk: Number(data?.kas.masuk ?? 0),
    keluar: Number(data?.kas.keluar ?? 0),
    saldo: Number(data?.kas.saldo ?? 0),
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Laporan" subtitle={range.label} />

      <RangePicker
        range={range}
        sort={sort}
        from={typeof params.from === "string" && params.from ? params.from : range.from}
        to={typeof params.to === "string" && params.to ? params.to : range.to}
      />

      {dataError ? (
        <Card title="Ringkasan">
          <SectionError message={dataError} href={href} />
        </Card>
      ) : (
        <KpiStrip
          items={[
            { label: "Omzet", value: <Money value={omzet} size={28} /> },
            { label: "HPP", value: <Money value={hpp} size={28} /> },
            {
              label: "Laba kotor",
              value: <Money value={laba} size={28} tone="positive" />,
              hint: `Margin ${margin}`,
            },
            { label: "Transaksi", value: trx },
            { label: "Rata-rata / transaksi", value: <Money value={rataRata} size={28} /> },
            {
              label: "Piutang dihapuskan",
              value: <Money value={piutang} size={28} />,
              hint: "Kasbon dihapuskan, bukan omzet",
            },
          ]}
        />
      )}

      <Card
        title={
          range.groupBy === "hari"
            ? "Per hari"
            : range.groupBy === "minggu"
              ? "Per pekan"
              : "Per bulan"
        }
        padded={0}
      >
        {dataError ? (
          <SectionError message={dataError} href={href} />
        ) : adaPenjualan ? (
          <PeriodeTable rows={periode} groupBy={range.groupBy} />
        ) : (
          <EmptyState icon="chart-bar" title={KOSONG} compact />
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Top produk"
          padded={0}
          action={<SortToggle sort={sort} range={range} />}
        >
          {dataError ? (
            <SectionError message={dataError} href={href} />
          ) : top.length > 0 ? (
            <div className="px-3 py-3">
              <TopProdukList rows={top} mode={sort} />
            </div>
          ) : (
            <EmptyState icon="package" title={KOSONG} compact />
          )}
        </Card>

        <Card title="Metode pembayaran" padded={0}>
          {dataError ? (
            <SectionError message={dataError} href={href} />
          ) : adaPenjualan ? (
            <MetodeTable rows={metodeBaris} />
          ) : (
            <EmptyState icon="wallet" title={KOSONG} compact />
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stok" padded={12}>
          {stokError || !stok ? (
            <SectionError message={stokError ?? "Gagal memuat nilai stok. Coba lagi."} href={href} />
          ) : (
            <StatList
              items={[
                { label: "Nilai modal", value: <Money value={stok.modal} /> },
                { label: "Nilai jual", value: <Money value={stok.jual} /> },
                {
                  label: "Potensi margin",
                  value: <Money value={stok.jual - stok.modal} tone="positive" />,
                },
              ]}
            />
          )}
        </Card>

        <Card title="Kas (laci)" padded={12}>
          {dataError ? (
            <SectionError message={dataError} href={href} />
          ) : (
            <StatList
              items={[
                {
                  label: "Saldo akhir",
                  value: <Money value={kas.saldo} />,
                  hint: `s.d. ${formatTanggal(range.to)}`,
                },
                { label: "Masuk", value: <Money value={kas.masuk} /> },
                { label: "Keluar", value: <Money value={kas.keluar} /> },
              ]}
            />
          )}
        </Card>
      </div>

      <p className="text-xs text-ink-muted">Transaksi void tidak dihitung.</p>
    </div>
  );
}

/** 28px segmented `qty | omzet`; a link, so the choice is the URL. */
function SortToggle({
  sort,
  range,
}: {
  sort: SortProduk;
  range: ReturnType<typeof resolveRange>;
}) {
  return (
    <div role="group" aria-label="Urutkan top produk" className="flex items-center gap-0.5">
      {(["qty", "omzet"] as const).map((mode) => (
        <Link
          key={mode}
          href={laporanHref({ range: range.key, from: range.from, to: range.to, sort: mode })}
          aria-current={sort === mode ? "true" : undefined}
          className={cn(
            "inline-flex h-7 items-center rounded-sm border px-2 text-xs transition-colors duration-[120ms] ease-out",
            sort === mode
              ? "border-primary-soft bg-primary-soft font-medium text-primary-ink"
              : "border-border bg-surface text-ink hover:bg-surface-2",
          )}
        >
          {mode === "qty" ? "Qty" : "Omzet"}
        </Link>
      ))}
    </div>
  );
}
