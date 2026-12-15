import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "@/lib/db";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { listLowStock, listMovements, nilaiStok, type MovementRow } from "@/lib/stock";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { StokToast } from "./_components/stok-toast";

export const metadata: Metadata = { title: "Stok" };
const SUMBER: Record<MovementRow["refType"], string> = {
  penjualan: "Penjualan",
  kulakan: "Kulakan",
  opname: "Opname",
  void: "Void",
  awal: "Awal",
};

const JENIS_TONE: Record<MovementRow["jenis"], "success" | "neutral" | "warning"> = {
  masuk: "success",
  keluar: "neutral",
  koreksi: "warning",
};

const JENIS_LABEL: Record<MovementRow["jenis"], string> = {
  masuk: "masuk",
  keluar: "keluar",
  koreksi: "koreksi",
};

/** `listMovements` carries the sale id; the struk number needs one small lookup. */
async function saleNumbers(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = (await sql.query(`select id, no_struk from sales where id = any($1::text[])`, [
    ids,
  ])) as unknown as { id: string; no_struk: string }[];
  return new Map(rows.map((r) => [r.id, r.no_struk]));
}

function sourceLabel(m: MovementRow, struk: Map<string, string>): string {
  if (m.refType === "penjualan" && m.refId) {
    const no = struk.get(m.refId);
    if (no) return `${SUMBER.penjualan} ${no}`;
  }
  return SUMBER[m.refType];
}

function one(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function StokPage({
  searchParams,
}: {
  searchParams: Promise<{ kulakan?: string | string[]; opname?: string | string[] }>;
}) {
  await requireAccess('stok')
  const params = await searchParams;
  const [lowAll, movements, nilai] = await Promise.all([
    listLowStock(1000),
    listMovements({ limit: 12, offset: 0 }),
    nilaiStok(),
  ]);

  // AC2: the queue is the products actually short, not every `stok <= minimum` row.
  const low = lowAll.filter((p) => p.stokMinimum - p.stok > 0);
  const saleIds = [
    ...new Set(
      movements.rows
        .filter((m) => m.refType === "penjualan" && m.refId !== null)
        .map((m) => m.refId as string),
    ),
  ];
  const struk = await saleNumbers(saleIds);

  const margin = String(BigInt(nilai.jual) - BigInt(nilai.modal));
  const kulakan = one(params.kulakan);
  const opname = one(params.opname);

  return (
    <div className="flex flex-col gap-3">
      {kulakan ? (
        <StokToast
          title="Kulakan disimpan"
          description={`Kas keluar ${formatRupiah(kulakan)} · stok dan harga modal diperbarui.`}
        />
      ) : null}
      {opname ? (
        <StokToast
          title={`${opname} penyesuaian disimpan`}
          description="Stok sistem sudah sama dengan hasil hitung."
        />
      ) : null}

      <PageHeader
        title="Stok"
        subtitle={`${low.length} di bawah minimum`}
        actions={
          <>
            <Link
              href="/stok/kulakan"
              className="inline-flex h-8 items-center gap-1 rounded-sm border border-primary bg-primary px-3 text-sm font-medium text-ink-inverse transition-colors duration-[120ms] ease-out hover:border-primary-hover hover:bg-primary-hover"
            >
              <Icon name="plus" size={14} />
              Kulakan
            </Link>
            <Link
              href="/stok/opname"
              className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink transition-colors duration-[120ms] ease-out hover:border-border-strong hover:bg-surface-2"
            >
              Opname
            </Link>
          </>
        }
      />

      <dl className="grid grid-cols-1 divide-y divide-border rounded-md border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex h-[72px] flex-col justify-center gap-1 px-4">
          <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
            Nilai stok (modal)
          </dt>
          <dd className="text-lg font-semibold text-ink">
            <Money value={nilai.modal} size={20} />
          </dd>
        </div>
        <div className="flex h-[72px] flex-col justify-center gap-1 px-4">
          <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
            Nilai stok (jual)
          </dt>
          <dd className="text-lg font-semibold text-ink">
            <Money value={nilai.jual} size={20} />
          </dd>
        </div>
        <div className="flex h-[72px] flex-col justify-center gap-1 px-4">
          <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
            Potensi margin
          </dt>
          <dd className="text-lg font-semibold text-ink">
            <Money value={margin} size={20} />
          </dd>
        </div>
      </dl>

      <section aria-labelledby="stok-minimum">
        <div className="flex h-8 items-center justify-between gap-3 bg-surface-2 px-2">
          <h2
            id="stok-minimum"
            className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
          >
            Di bawah minimum
          </h2>
          <Link
            href="/produk?lowStock=1"
            className="rounded-sm text-xs text-primary-ink hover:underline"
          >
            Lihat semua produk →
          </Link>
        </div>

        <div className="overflow-x-auto rounded-b-md border border-t-0 border-border bg-surface">
          {low.length === 0 ? (
            <EmptyState
              icon="check"
              compact
              title="Semua stok di atas minimum"
              hint="Tidak ada produk yang perlu dikulakan hari ini."
            />
          ) : (
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Produk dengan stok di bawah minimum, {low.length} baris
              </caption>
              <thead>
                <tr className="h-[30px] border-b border-border-subtle">
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase"
                  >
                    Produk
                  </th>
                  <th
                    scope="col"
                    className="w-20 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Stok
                  </th>
                  <th
                    scope="col"
                    className="w-20 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Min
                  </th>
                  <th
                    scope="col"
                    className="w-20 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Kurang
                  </th>
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Kategori
                  </th>
                  <th scope="col" className="w-24 px-2">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {low.map((p) => (
                  <tr
                    key={p.id}
                    className="h-[34px] border-b border-border-subtle last:border-b-0"
                  >
                    <td className="px-2">
                      <span className="font-medium text-ink">{p.nama}</span>{" "}
                      <span className="font-mono text-2xs text-ink-subtle">{p.sku}</span>
                    </td>
                    <td className="px-2 text-right whitespace-nowrap text-ink tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Icon
                          name="alert-triangle"
                          size={14}
                          label="Stok di bawah minimum"
                          className="text-warning-ink"
                        />
                        {p.stok}
                      </span>
                    </td>
                    <td className="px-2 text-right text-ink tabular-nums">{p.stokMinimum}</td>
                    <td className="px-2 text-right font-medium text-warning-ink tabular-nums">
                      {p.stokMinimum - p.stok}
                    </td>
                    <td className="truncate px-2 text-ink-muted">{p.kategoriNama ?? "—"}</td>
                    <td className="px-2 text-right">
                      <Link
                        href={`/stok/opname?produk=${p.id}`}
                        className="inline-flex h-7 items-center rounded-sm border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-2"
                      >
                        Opname
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section aria-labelledby="pergerakan-terakhir">
        <div className="flex h-8 items-center justify-between gap-3 bg-surface-2 px-2">
          <h2
            id="pergerakan-terakhir"
            className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
          >
            Pergerakan terakhir
          </h2>
          <Link href="/produk" className="rounded-sm text-xs text-primary-ink hover:underline">
            Lihat semua pergerakan
          </Link>
        </div>

        <div className="overflow-x-auto rounded-b-md border border-t-0 border-border bg-surface">
          {movements.rows.length === 0 ? (
            <EmptyState
              icon="boxes"
              compact
              title="Belum ada pergerakan"
              hint="Pergerakan muncul setelah ada penjualan, kulakan, atau opname."
            />
          ) : (
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Pergerakan stok terakhir</caption>
              <thead>
                <tr className="h-[30px] border-b border-border-subtle">
                  <th
                    scope="col"
                    className="w-36 px-2 text-left text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase"
                  >
                    Waktu
                  </th>
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Produk
                  </th>
                  <th
                    scope="col"
                    className="w-24 px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Jenis
                  </th>
                  <th
                    scope="col"
                    className="w-16 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Qty
                  </th>
                  <th
                    scope="col"
                    className="w-16 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Stok
                  </th>
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Sumber
                  </th>
                </tr>
              </thead>
              <tbody>
                {movements.rows.map((m) => (
                  <tr key={m.id} className="h-[34px] border-b border-border-subtle last:border-b-0">
                    <td className="px-2 whitespace-nowrap text-ink-muted tabular-nums">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-2">
                      <span className="text-ink">{m.produkNama}</span>{" "}
                      <span className="font-mono text-2xs text-ink-subtle">{m.sku}</span>
                    </td>
                    <td className="px-2">
                      <Badge tone={JENIS_TONE[m.jenis]}>{JENIS_LABEL[m.jenis]}</Badge>
                    </td>
                    <td className="px-2 text-right font-medium tabular-nums">
                      <span className={m.qtyDelta > 0 ? "text-success-ink" : "text-danger-ink"}>
                        {m.qtyDelta > 0 ? "+" : "−"}
                        {Math.abs(m.qtyDelta)}
                      </span>
                    </td>
                    <td className="px-2 text-right text-ink tabular-nums">{m.stokSetelah}</td>
                    <td className="truncate px-2 text-ink-muted">{sourceLabel(m, struk)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
