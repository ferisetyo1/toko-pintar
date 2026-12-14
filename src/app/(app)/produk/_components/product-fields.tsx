"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { saveCategory } from "@/app/actions/products";
import type { ProductRow } from "@/lib/products";
import { MoneyInput } from "./money-input";

export type CategoryOption = { id: string; nama: string };

export type ProductFormValues = {
  sku: string;
  nama: string;
  kategoriId: string;
  satuan: string;
  /** Digits only; `""` means zero. */
  hargaJual: string;
  hargaModal: string;
  stokMinimum: string;
  stokAwal: string;
};

export function blankProduct(): ProductFormValues {
  return {
    sku: "",
    nama: "",
    kategoriId: "",
    satuan: "pcs",
    hargaJual: "",
    hargaModal: "",
    stokMinimum: "",
    stokAwal: "",
  };
}

export function valuesOf(p: ProductRow): ProductFormValues {
  return {
    sku: p.sku,
    nama: p.nama,
    kategoriId: p.kategoriId ?? "",
    satuan: p.satuan,
    hargaJual: String(p.hargaJual),
    hargaModal: String(p.hargaModal),
    stokMinimum: String(p.stokMinimum),
    stokAwal: "",
  };
}

/** Form strings → the action's payload. Empty money is 0, empty alternates drop out. */
export function toPayload(v: ProductFormValues, id?: string) {
  return {
    ...(id ? { id } : {}),
    sku: v.sku,
    nama: v.nama,
    kategoriId: v.kategoriId || null,
    satuan: v.satuan,
    hargaJual: Number(v.hargaJual || 0),
    hargaModal: Number(v.hargaModal || 0),
    stokMinimum: Number(v.stokMinimum || 0),
    ...(id ? {} : { stokAwal: v.stokAwal === "" ? undefined : Number(v.stokAwal) }),
  };
}

const SATUAN = ["pcs", "bks", "dus", "kg"];

export type ProductFieldsProps = {
  values: ProductFormValues;
  onChange: (patch: Partial<ProductFormValues>) => void;
  errors: Record<string, string>;
  categories: CategoryOption[];
  onCategoryAdded?: (c: CategoryOption) => void;
  /** Create only — an absent control on edit cannot be "fixed" later (story 43). */
  withStokAwal?: boolean;
};

export function ProductFields({
  values,
  onChange,
  errors,
  categories,
  onCategoryAdded,
  withStokAwal = false,
}: ProductFieldsProps) {
  const box = useRef<HTMLDivElement>(null);

  // Focus the first rejected field once the messages land (design §9.8).
  useEffect(() => {
    if (!errors || Object.keys(errors).length === 0) return;
    const first = box.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    first?.focus();
  }, [errors]);

  return (
    <div ref={box} className="flex flex-col gap-3">
      <Field label="SKU" htmlFor="sku" required error={errors.sku}>
        <Input
          id="sku"
          mono
          size={32}
          maxLength={20}
          autoComplete="off"
          value={values.sku}
          invalid={Boolean(errors.sku)}
          onChange={(e) => onChange({ sku: e.target.value })}
        />
      </Field>

      <Field label="Nama" htmlFor="nama" required error={errors.nama}>
        <Input
          id="nama"
          size={32}
          maxLength={120}
          autoComplete="off"
          value={values.nama}
          invalid={Boolean(errors.nama)}
          onChange={(e) => onChange({ nama: e.target.value })}
        />
      </Field>

      <Field label="Kategori" htmlFor="kategoriId" error={errors.kategoriId}>
        <Select
          id="kategoriId"
          options={categories.map((c) => ({ value: c.id, label: c.nama }))}
          placeholder="Tanpa kategori"
          value={values.kategoriId}
          invalid={Boolean(errors.kategoriId)}
          onChange={(e) => onChange({ kategoriId: e.target.value })}
        />
      </Field>

      {onCategoryAdded ? (
        <InlineCategory onAdded={(c) => {
          onCategoryAdded(c);
          onChange({ kategoriId: c.id });
        }} />
      ) : null}

      <Field label="Satuan" htmlFor="satuan" required error={errors.satuan}>
        <Input
          id="satuan"
          size={32}
          list="satuan-opsi"
          maxLength={20}
          autoComplete="off"
          value={values.satuan}
          invalid={Boolean(errors.satuan)}
          onChange={(e) => onChange({ satuan: e.target.value })}
        />
      </Field>
      <datalist id="satuan-opsi">
        {SATUAN.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <Field label="Harga jual" htmlFor="hargaJual" required error={errors.hargaJual}>
        <MoneyInput
          id="hargaJual"
          value={values.hargaJual}
          invalid={Boolean(errors.hargaJual)}
          onChange={(digits) => onChange({ hargaJual: digits })}
        />
      </Field>

      <Field label="Harga modal" htmlFor="hargaModal" error={errors.hargaModal}>
        <MoneyInput
          id="hargaModal"
          value={values.hargaModal}
          invalid={Boolean(errors.hargaModal)}
          onChange={(digits) => onChange({ hargaModal: digits })}
        />
      </Field>

      <Field label="Stok minimum" htmlFor="stokMinimum" error={errors.stokMinimum}>
        <Input
          id="stokMinimum"
          size={32}
          numeric
          inputMode="numeric"
          autoComplete="off"
          value={values.stokMinimum}
          invalid={Boolean(errors.stokMinimum)}
          onChange={(e) => onChange({ stokMinimum: e.target.value.replace(/\D/g, "") })}
        />
      </Field>

      {withStokAwal ? (
        <Field
          label="Stok awal"
          htmlFor="stokAwal"
          hint="Dibukukan sebagai pergerakan masuk."
          error={errors.stokAwal}
        >
          <Input
            id="stokAwal"
            size={32}
            numeric
            inputMode="numeric"
            autoComplete="off"
            value={values.stokAwal}
            invalid={Boolean(errors.stokAwal)}
            onChange={(e) => onChange({ stokAwal: e.target.value.replace(/\D/g, "") })}
          />
        </Field>
      ) : null}
    </div>
  );
}

/** Inline `+ Kategori` — adds the row without stacking a second focus trap. */
function InlineCategory({ onAdded }: { onAdded: (c: CategoryOption) => void }) {
  const [nama, setNama] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (!nama.trim() || pending) return;
    setPending(true);
    setError(null);
    const res = await saveCategory({ nama });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNama("");
    onAdded({ id: res.data.id, nama: res.data.nama });
  }

  return (
    <details className="text-xs text-ink-muted">
      <summary className="cursor-pointer select-none hover:text-ink">+ Kategori</summary>
      <div className="mt-2 flex items-start gap-2">
        <Input
          size={32}
          aria-label="Nama kategori baru"
          placeholder="Nama kategori"
          maxLength={60}
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
        />
        <Button size="md" loading={pending} onClick={() => void add()}>
          Tambah
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-danger-ink">
          {error}
        </p>
      ) : null}
    </details>
  );
}
