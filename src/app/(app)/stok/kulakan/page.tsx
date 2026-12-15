import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import { businessDate, formatTanggal } from "@/lib/date";
import { listProducts } from "@/lib/products";
import { KulakanForm } from "./kulakan-form";

export const metadata: Metadata = { title: "Kulakan" };

export default async function KulakanPage() {
  await requireAccess('stok.tulis')
  // Warung-scale catalog: one read, the picker filters in the browser.
  const { rows } = await listProducts({ limit: 500, offset: 0 });
  const purchasable = rows.filter((p) => !p.isBundle);

  return (
    <KulakanForm
      today={formatTanggal(businessDate())}
      products={purchasable.map((p) => ({
        id: p.id,
        nama: p.nama,
        sku: p.sku,
        barcode: p.barcode,
        satuan: p.satuan,
        stok: p.stok,
        hargaModal: p.hargaModal,
      }))}
    />
  );
}
