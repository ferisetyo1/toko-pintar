import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import { businessDate, formatTanggal } from "@/lib/date";
import { listCategories, listProducts } from "@/lib/products";
import { OpnameForm } from "./opname-form";

export const metadata: Metadata = { title: "Opname" };

export default async function OpnamePage({
  searchParams,
}: {
  searchParams: Promise<{ produk?: string | string[] }>;
}) {
  await requireAccess('stok.tulis')
  const params = await searchParams;
  const produk = typeof params.produk === "string" ? params.produk : null;

  const [{ rows }, categories] = await Promise.all([
    listProducts({ limit: 500, offset: 0 }),
    listCategories(),
  ]);

  return (
    <OpnameForm
      today={formatTanggal(businessDate())}
      preselectId={produk && rows.some((p) => p.id === produk) ? produk : null}
      categories={categories.map((c) => ({ id: c.id, nama: c.nama }))}
      products={rows.map((p) => ({
        id: p.id,
        nama: p.nama,
        sku: p.sku,
        satuan: p.satuan,
        stok: p.stok,
        kategoriId: p.kategoriId,
      }))}
    />
  );
}
