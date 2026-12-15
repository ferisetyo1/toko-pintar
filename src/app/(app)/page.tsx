import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import Link from "next/link";
import { getDashboard } from "@/lib/dashboard";
import { formatRupiah } from "@/lib/money";
import { formatDateTime, formatTanggal } from "@/lib/date";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { Sparkline } from "@/components/ui/sparkline";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Dashboard" };
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const METODE: Record<string, string> = {
  tunai: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  debit: "Debit",
  kasbon: "Kasbon",
};

function hariSingkat(tanggal: string): string {
  const at = new Date(`${tanggal}T00:00:00Z`);
  return Number.isNaN(at.getTime()) ? "—" : HARI[at.getUTCDay()];
}

/** `created_at` → `14:32` (Asia/Jakarta) via the shared date primitive. */
function jam(createdAt: string): string {
  return formatDateTime(createdAt).split(" ").at(-1) ?? "—";
}

export default async function DashboardPage() {
  await requireAccess('dashboard')
  const data = await getDashboard().catch(() => null);

  if (!data) {
    return (
      <div className="flex flex-col gap-3">
        <PageHeader title="Dashboard" />
        <Card>
          <div className="flex flex-col items-start gap-2">
            <div className="flex items-center gap-2">
              <Icon name="alert-triangle" size={16} className="text-warning" />
              <h2 className="text-md font-semibold text-ink">Dashboard gagal dimuat</h2>
            </div>
            <p className="max-w-md text-base text-ink-muted">
              Data toko tidak bisa diambil saat ini. Angka tidak ditampilkan agar tidak
              menyesatkan. Periksa koneksi lalu coba lagi.
            </p>
            {/* A hard reload, not a soft navigation: the retry must re-run the server render. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="mt-1 inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
            >
              Coba lagi
            </a>
          </div>
        </Card>
      </div>
    );
  }

  const omzet = Number(data.omzet);
  const kemarin = Number(data.omzetKemarin);
  const laba = Number(data.laba);
  const deltaPct = kemarin > 0 ? Math.round(((omzet - kemarin) / kemarin) * 100) : null;
  const margin = omzet > 0 ? `${((laba / omzet) * 100).toFixed(1).replace(".", ",")}%` : "—";

  const seri = data.omzet7Hari;
  const nilai = seri.map((h) => Number(h.omzet));
  const rata = nilai.length > 0 ? Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length) : 0;
  const kosong = nilai.every((v) => v === 0);
  const minIdx = nilai.indexOf(Math.min(...nilai));
  const maxIdx = nilai.indexOf(Math.max(...nilai));
  const ariaSeri = kosong
    ? "Omzet 7 hari: belum ada data"
    : `Omzet 7 hari: terendah ${formatRupiah(nilai[minIdx] ?? 0)} pada ${
        formatTanggal(seri[minIdx]?.tanggal ?? data.tanggal)
      }, tertinggi ${formatRupiah(nilai[maxIdx] ?? 0)} pada ${
        formatTanggal(seri[maxIdx]?.tanggal ?? data.tanggal)
      }, rata-rata ${formatRupiah(rata)}`;

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Dashboard" />

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Omzet hari ini"
          size={34}
          value={formatRupiah(data.omzet)}
          delta={deltaPct === null ? undefined : `${deltaPct > 0 ? "+" : ""}${deltaPct}% vs kemarin`}
          deltaDir={deltaPct === null || deltaPct === 0 ? "none" : deltaPct > 0 ? "up" : "down"}
          hint={deltaPct === null ? "kemarin belum ada data" : undefined}
        />
        <StatCard
          label="Transaksi"
          value={data.trxSelesai + data.trxVoid}
          hint={`${data.trxSelesai} selesai · ${data.trxVoid} void`}
        />
        <StatCard label="Laba hari ini" value={formatRupiah(data.laba)} hint={`${margin} margin`} />
        <StatCard
          label="Kasbon terbuka"
          value={formatRupiah(data.kasbonSisa)}
          hint={`${data.kasbonAktif} kasbon aktif`}
        />
      </dl>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Omzet 7 hari"
          padded={0}
          action={
            <Link
              href="/laporan"
              className="rounded-sm text-xs font-medium text-primary hover:text-primary-hover"
            >
              Laporan
            </Link>
          }
        >
          <div className="flex flex-col gap-2 p-4">
            <Sparkline
              data={nilai}
              width={720}
              height={28}
              ariaLabel={ariaSeri}
              className="h-7 w-full"
            />
            <div className="flex justify-between text-2xs text-ink-subtle tabular-nums">
              {seri.map((h) => (
                <span key={h.tanggal}>{hariSingkat(h.tanggal)}</span>
              ))}
            </div>
            {kosong ? (
              <p className="text-2xs text-ink-muted">belum ada data</p>
            ) : (
              <p className="text-2xs text-ink-muted tabular-nums">
                Terendah {formatRupiah(nilai[minIdx] ?? 0)} · Tertinggi{" "}
                {formatRupiah(nilai[maxIdx] ?? 0)} · Rata-rata {formatRupiah(rata)}
              </p>
            )}
          </div>
        </Card>

        <Card
          title="Stok di bawah minimum"
          padded={0}
          action={
            <span className="text-2xs text-ink-muted tabular-nums">
              {data.stokRendah.length} produk
            </span>
          }
        >
          {data.stokRendah.length === 0 ? (
            <EmptyState compact title="Semua stok di atas minimum" />
          ) : (
            <table className="w-full table-fixed border-collapse text-sm">
              <caption className="sr-only">Produk dengan stok di bawah minimum</caption>
              <thead className="bg-surface-2">
                <tr className="h-[30px]">
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Nama
                  </th>
                  <th
                    scope="col"
                    className="w-12 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Stok
                  </th>
                  <th
                    scope="col"
                    className="w-12 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Min
                  </th>
                  <th
                    scope="col"
                    className="w-[72px] px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.stokRendah.map((p) => (
                  <tr key={p.id} className="h-[34px] border-t border-border-subtle">
                    <td className="max-w-0 truncate px-2 text-xs text-ink">{p.nama}</td>
                    <td className="px-2 text-right text-xs font-semibold text-warning-ink tabular-nums">
                      {p.stok}
                    </td>
                    <td className="px-2 text-right text-xs text-ink-muted tabular-nums">
                      {p.stokMinimum}
                    </td>
                    <td className="px-2">
                      {p.stok <= 0 ? (
                        <Badge tone="danger">Habis</Badge>
                      ) : (
                        <Badge tone="warning">Kurang</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex items-center gap-2 border-t border-border-subtle p-3">
            <Link
              href="/stok/kulakan"
              className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:border-border-strong hover:bg-surface-2"
            >
              Kulakan
            </Link>
            <Link
              href="/stok/opname"
              className="inline-flex h-8 items-center rounded-sm px-2 text-sm font-medium text-ink hover:bg-surface-2"
            >
              Opname
            </Link>
          </div>
        </Card>
      </div>

      <Card
        title="Transaksi terakhir"
        padded={0}
        action={
          <Link
            href="/transaksi"
            className="rounded-sm text-xs font-medium text-primary hover:text-primary-hover"
          >
            Lihat semua
          </Link>
        }
      >
        {data.terakhir.length === 0 ? (
          <EmptyState
            compact
            icon="receipt"
            title="Belum ada transaksi hari ini"
            hint="Transaksi muncul di sini setelah kasir menyimpan penjualan."
          />
        ) : (
          <div className="overflow-x-auto">
          <table className="min-w-[560px] border-collapse text-sm">
            <caption className="sr-only">Transaksi terakhir hari ini</caption>
            <thead className="bg-surface-2">
              <tr className="h-[30px]">
                <th
                  scope="col"
                  className="w-16 px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                >
                  Waktu
                </th>
                <th
                  scope="col"
                  className="w-44 px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                >
                  No struk
                </th>
                <th
                  scope="col"
                  className="w-20 px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                >
                  Item
                </th>
                <th
                  scope="col"
                  className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                >
                  Metode
                </th>
                <th
                  scope="col"
                  className="w-32 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                >
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data.terakhir.map((t) => (
                <tr
                  key={t.id}
                  className="relative h-[34px] border-t border-border-subtle hover:bg-surface-2"
                >
                  <td className="px-2 text-xs text-ink-muted tabular-nums">{jam(t.createdAt)}</td>
                  <td className="px-2">
                    <Link
                      href={`/transaksi/${t.id}`}
                      className="font-mono text-xs text-ink after:absolute after:inset-0 after:content-['']"
                    >
                      {t.noStruk}
                    </Link>
                  </td>
                  <td className="px-2 text-xs text-ink-muted tabular-nums">{t.jumlahItem} item</td>
                  <td className="px-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <span className="min-w-0 truncate text-ink">
                        {METODE[t.metode] ?? t.metode}
                        {t.member ? (
                          <span className="text-ink-subtle"> · {t.member}</span>
                        ) : null}
                      </span>
                      {t.status === "void" ? <Badge tone="danger">VOID</Badge> : null}
                    </span>
                  </td>
                  <td className="px-2 text-right">
                    <Money value={t.total} size={13} tone={t.status === "void" ? "strike" : "default"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </Card>
    </div>
  );
}
