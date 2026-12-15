"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { saveProduct } from "@/app/actions/products";
import type { ProductRow } from "@/lib/products";
import {
  ProductFields,
  toPayload,
  valuesOf,
  type CategoryOption,
  type ComponentOption,
  type ProductFormValues,
} from "./product-fields";

export function ProductEditForm({
  product,
  categories,
  components,
}: {
  product: ProductRow;
  categories: CategoryOption[];
  components: ComponentOption[];
}) {
  const router = useRouter();
  const initial = valuesOf(product);
  const [values, setValues] = useState<ProductFormValues>(initial);
  const [saved, setSaved] = useState<ProductFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const dirty = JSON.stringify(values) !== JSON.stringify(saved);

  async function submit() {
    if (pending || !dirty) return;
    setPending(true);
    setErrors({});
    setStatus(null);
    const res = await saveProduct(toPayload(values, product.id));
    setPending(false);
    if (res.ok) {
      const next = valuesOf(res.data);
      setValues(next);
      setSaved(next);
      setStatus("Tersimpan.");
      router.refresh();
      return;
    }
    if (res.code === "SKU_DUPLIKAT") setErrors({ sku: res.error });
    else if (res.code === "BARCODE_DIPAKAI") setErrors({ barcode: res.error });
    else if (res.code === "BUNDEL_TIDAK_VALID") setErrors({ komponen: res.error });
    else if (res.fieldErrors && Object.keys(res.fieldErrors).length > 0) setErrors(res.fieldErrors);
    else setStatus(res.error);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col"
    >
      <div className="flex flex-col gap-3 p-3">
        <ProductFields
          values={values}
          onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
          errors={errors}
          categories={categories}
          components={components}
        />
        <p id="stok-note" className="text-2xs text-ink-muted">
          Stok tidak bisa diubah di sini — pakai Opname.
        </p>
        {status ? (
          <p role="status" className="text-xs text-success-ink">
            {status}
          </p>
        ) : null}
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-border-subtle bg-surface p-3">
        <Button type="submit" variant="primary" size="md" loading={pending} disabled={!dirty}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
