"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { saveProduct } from "@/app/actions/products";
import {
  ProductFields,
  blankProduct,
  toPayload,
  type CategoryOption,
  type ComponentOption,
  type ProductFormValues,
} from "./product-fields";

export function CreateProductModal({
  open,
  onClose,
  categories,
  components,
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryOption[];
  components: ComponentOption[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<ProductFormValues>(blankProduct);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function close() {
    if (pending) return;
    onClose();
    // Reset on the way out so a reopened modal never shows stale input.
    setValues(blankProduct());
    setErrors({});
    setMessage(null);
  }

  async function submit() {
    if (pending) return;
    setPending(true);
    setErrors({});
    setMessage(null);
    const res = await saveProduct(toPayload(values));
    setPending(false);
    if (res.ok) {
      router.refresh();
      close();
      return;
    }
    if (res.code === "SKU_DUPLIKAT") setErrors({ sku: res.error });
    else if (res.code === "BARCODE_DIPAKAI") setErrors({ barcode: res.error });
    else if (res.code === "BUNDEL_TIDAK_VALID") setErrors({ komponen: res.error });
    else if (res.fieldErrors && Object.keys(res.fieldErrors).length > 0) setErrors(res.fieldErrors);
    else setMessage(res.error);
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Produk baru"
      size={560}
      submitting={pending}
      footer={
        <>
          <Button variant="ghost" size="lg" disabled={pending} onClick={close}>
            Batal
          </Button>
          <Button variant="primary" size="lg" loading={pending} onClick={() => void submit()}>
            Simpan
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="sr-only">Produk baru</legend>
          <ProductFields
            values={values}
            onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
            errors={errors}
            categories={categories}
            components={components}
            withStokAwal
          />
        </fieldset>
        {message ? (
          <p role="alert" className="mt-3 text-xs text-danger-ink">
            {message}
          </p>
        ) : null}
        <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only">
          Simpan
        </button>
      </form>
    </Modal>
  );
}
