import { requireAccess } from '@/lib/auth'
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { formatTanggal, businessDate } from "@/lib/date";
import { getProduct, listCategories, listComponentOptions } from "@/lib/products";
import { listMovements, type MovementRow } from "@/lib/stock";
import { ArchiveProductButton } from "../_components/archive-product-button";
import { ProductEditForm } from "../_components/product-edit-form";
import { ProdukDetailSkeleton } from "../_components/produk-detail-skeleton";

export const metadata: Metadata = { title: "Detail produk" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProdukDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  await requireAccess('produk.tulis')
  return (
    <Suspense fallback={<ProdukDetailSkeleton />}>
      <ProdukDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProdukDetail({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const all = (await searchParams).mv === "all";

  const [product, categories, allComponents] = await Promise.all([
    getProduct(id),
    listCategories(),
    listComponentOptions(),
  ]);
  if (!product) notFound();
  const components = allComponents.filter((c) => c.id !== product.id);

  const { rows: movements, total } = await listMovements({
    produkId: id,
    limit: all ? 200 : 20,
    offset: 0,
  });

  return (
    <>
      <PageHeader
        title={product.nama}
        back="/produk"
        backLabel="Kembali ke daftar produk"
        actions={
          <>
            <Badge tone={product.arsip ? "neutral" : "success"}>
              {product.arsip ? "Diarsipkan" : "Aktif"}
            </Badge>
            <ArchiveProductButton
              id={product.id}
              nama={product.nama}
              archived={product.arsip}
            />
          </>
        }
      />

      <p className="text-xs text-ink-muted">
        <span className="font-mono text-xs">{product.sku}</span>
        {product.barcode ? (
          <>
            {" · "}
            <span className="font-mono text-xs">{product.barcode}</span>
          </>
        ) : null}
        {product.kategoriNama ? ` · ${product.kategoriNama}` : ""} · {product.satuan} · stok{" "}
        <span
          aria-describedby="stok-note"
          className={cn(
            "font-medium",
            product.stok === 0
              ? "text-danger-ink"
              : product.stok <= product.stokMinimum
                ? "text-warning-ink"
                : "text-ink",
          )}
        >
          {product.stok}
        </span>{" "}
        · modal <Money value={product.hargaModal} size={13} />
      </p>

      {product.isBundle ? (
        <div className="mt-3 rounded-md border border-border bg-surface p-3">
          <p className="text-xs font-medium text-ink">
            Isi bundel{" "}
            <span className="font-normal text-ink-muted">
              · stok turunan min(floor(stok komponen / qty))
            </span>
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            {product.komponen.map((k) => (
              <li key={k.komponenId}>
                <span className="text-ink">{k.qty}×</span> {k.nama}{" "}
                <span className="font-mono text-2xs text-ink-subtle">{k.sku}</span>{" "}
                <span className="text-2xs">(stok {k.stok})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 grid gap-4 [@media(min-width:1100px)]:grid-cols-[440px_minmax(0,1fr)] [@media(min-width:1100px)]:items-start">
        <Card title="Detail" padded={0}>
          <ProductEditForm
            product={product}
            categories={categories.map((c) => ({ id: c.id, nama: c.nama }))}
            components={components}
          />
        </Card>

        <section id="pergerakan" className="min-w-0">
          <Card
            title="Pergerakan stok"
            padded={0}
            action={
              <Link
                href={`/stok/opname?produk=${product.id}`}
                className="inline-flex h-7 items-center rounded-sm border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-2"
              >
                Opname
              </Link>
            }
          >
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Pergerakan stok {product.nama}</caption>
              <thead className="bg-surface-2">
                <tr className="h-[var(--thead-h)]">
                  <th scope="col" className={th()}>
                    Tanggal
                  </th>
                  <th scope="col" className={th()}>
                    Jenis
                  </th>
                  <th scope="col" className={th("right")}>
                    Qty
                  </th>
                  <th scope="col" className={th("right")}>
                    Stok
                  </th>
                  <th scope="col" className={th()}>
                    Sumber
                  </th>
                  <th scope="col" className={th()}>
                    Keterangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-0">
                      <EmptyState compact icon="boxes" title="Belum ada pergerakan" />
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr
                      key={m.id}
                      className="h-[var(--row-h)] border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-2 whitespace-nowrap">
                        {formatTanggal(businessDate(new Date(m.createdAt)))}
                      </td>
                      <td className="px-2">
                        <JenisPill jenis={m.jenis} />
                      </td>
                      <td className="px-2 text-right font-medium whitespace-nowrap tabular-nums">
                        {m.qtyDelta > 0
                          ? `+${m.qtyDelta}`
                          : m.qtyDelta < 0
                            ? `−${Math.abs(m.qtyDelta)}`
                            : "0"}
                      </td>
                      <td className="px-2 text-right tabular-nums">{m.stokSetelah}</td>
                      <td className="px-2 text-xs text-ink-muted whitespace-nowrap">
                        {SUMBER[m.refType]}
                      </td>
                      <td className="max-w-0 truncate px-2 text-xs text-ink-muted">
                        {m.keterangan || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>

            {!all && total > movements.length ? (
              <div className="flex justify-end border-t border-border-subtle p-2">
                <Link
                  href={`?mv=all#pergerakan`}
                  className="text-xs font-medium text-primary-ink hover:underline"
                >
                  Lihat semua
                </Link>
              </div>
            ) : null}
          </Card>
        </section>
      </div>
    </>
  );
}

const SUMBER: Record<MovementRow["refType"], string> = {
  penjualan: "Penjualan",
  kulakan: "Kulakan",
  opname: "Opname",
  awal: "Awal",
  void: "Void",
};

const TONE = { masuk: "success", keluar: "neutral", koreksi: "warning" } as const;

function JenisPill({ jenis }: { jenis: MovementRow["jenis"] }) {
  return <Badge tone={TONE[jenis]}>{jenis}</Badge>;
}

function th(align: "left" | "right" = "left") {
  return cn(
    "px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase",
    align === "right" ? "text-right" : "text-left",
  );
}
