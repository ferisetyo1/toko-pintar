"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { saveCategory } from "@/app/actions/products";
import type { ProductRow } from "@/lib/products";
import { MoneyInput } from "./money-input";

export type CategoryOption = { id: string; nama: string };
export type ComponentOption = {
  id: string;
  nama: string;
  sku: string;
  satuan: string;
  stok: number;
};

export type BundleRowValue = { komponenId: string; qty: string };

export type ProductFormValues = {
  sku: string;
  nama: string;
  barcode: string;
  kategoriId: string;
  satuan: string;
  /** Digits only; `""` means zero. */
  hargaJual: string;
  hargaModal: string;
  stokMinimum: string;
  stokAwal: string;
  isBundle: boolean;
  komponen: BundleRowValue[];
};

export function blankProduct(): ProductFormValues {
  return {
    sku: "",
    nama: "",
    barcode: "",
    kategoriId: "",
    satuan: "pcs",
    hargaJual: "",
    hargaModal: "",
    stokMinimum: "",
    stokAwal: "",
    isBundle: false,
    komponen: [],
  };
}

export function valuesOf(p: ProductRow): ProductFormValues {
  return {
    sku: p.sku,
    nama: p.nama,
    barcode: p.barcode,
    kategoriId: p.kategoriId ?? "",
    satuan: p.satuan,
    hargaJual: String(p.hargaJual),
    hargaModal: String(p.hargaModal),
    stokMinimum: String(p.stokMinimum),
    stokAwal: "",
    isBundle: p.isBundle,
    komponen: p.komponen.map((k) => ({ komponenId: k.komponenId, qty: String(k.qty) })),
  };
}

/** Form strings → the action's payload. Empty money is 0, empty alternates drop out. */
export function toPayload(v: ProductFormValues, id?: string) {
  return {
    ...(id ? { id } : {}),
    sku: v.sku,
    nama: v.nama,
    barcode: v.barcode,
    kategoriId: v.kategoriId || null,
    satuan: v.satuan,
    hargaJual: Number(v.hargaJual || 0),
    hargaModal: Number(v.hargaModal || 0),
    stokMinimum: Number(v.stokMinimum || 0),
    isBundle: v.isBundle,
    komponen: v.isBundle
      ? v.komponen.map((k) => ({ komponenId: k.komponenId, qty: Number(k.qty || 0) }))
      : [],
    ...(id ? {} : { stokAwal: v.isBundle || v.stokAwal === "" ? undefined : Number(v.stokAwal) }),
  };
}

const SATUAN = ["pcs", "bks", "dus", "kg"];

export type ProductFieldsProps = {
  values: ProductFormValues;
  onChange: (patch: Partial<ProductFormValues>) => void;
  errors: Record<string, string>;
  categories: CategoryOption[];
  components?: ComponentOption[];
  onCategoryAdded?: (c: CategoryOption) => void;
  /** Create only — an absent control on edit cannot be "fixed" later (story 43). */
  withStokAwal?: boolean;
};

export function ProductFields({
  values,
  onChange,
  errors,
  categories,
  components = [],
  onCategoryAdded,
  withStokAwal = false,
}: ProductFieldsProps) {
  const box = useRef<HTMLDivElement>(null);
  const komponen = values.komponen;
  const setKomponen = (next: BundleRowValue[]) => onChange({ komponen: next });
  const selectedIds = new Set(komponen.map((k) => k.komponenId).filter(Boolean));
  const derived = (() => {
    if (komponen.length === 0) return 0;
    const caps: number[] = [];
    for (const k of komponen) {
      const opt = components.find((c) => c.id === k.komponenId);
      const q = Number(k.qty);
      if (!opt || !Number.isInteger(q) || q < 1) return null;
      caps.push(Math.floor(opt.stok / q));
    }
    return caps.length > 0 ? Math.min(...caps) : 0;
  })();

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

      <Field
        label="Barcode"
        htmlFor="barcode"
        hint="Opsional, maks. 40 karakter. Scan di kasir, opname, atau kulakan."
        error={errors.barcode}
      >
        <Input
          id="barcode"
          mono
          size={32}
          maxLength={40}
          autoComplete="off"
          placeholder="Scan atau ketik barcode"
          value={values.barcode}
          invalid={Boolean(errors.barcode)}
          onChange={(e) => onChange({ barcode: e.target.value })}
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

      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          id="isBundle"
          type="checkbox"
          className="h-4 w-4 accent-[var(--color-primary)]"
          checked={values.isBundle}
          onChange={(e) =>
            onChange({
              isBundle: e.target.checked,
              komponen: e.target.checked
                ? komponen.length > 0
                  ? komponen
                  : [{ komponenId: "", qty: "1" }]
                : [],
            })
          }
        />
        Produk bundel (stok dari komponen)
      </label>

      {values.isBundle ? (
        <div className="flex flex-col gap-2 rounded-md border border-border-subtle bg-surface-2 p-3">
          <p className="text-xs font-medium text-ink">Komponen bundel</p>
          {komponen.map((row, i) => {
            const options = components.filter(
              (c) => !selectedIds.has(c.id) || c.id === row.komponenId,
            );
            return (
              <div key={i} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Select
                    aria-label={`Komponen ${i + 1}`}
                    options={options.map((c) => ({
                      value: c.id,
                      label: `${c.nama} (${c.sku}) · stok ${c.stok}`,
                    }))}
                    placeholder="Pilih produk"
                    value={row.komponenId}
                    onChange={(e) => {
                      const next = komponen.slice();
                      next[i] = { ...row, komponenId: e.target.value };
                      setKomponen(next);
                    }}
                  />
                </div>
                <Input
                  aria-label={`Qty komponen ${i + 1}`}
                  size={32}
                  numeric
                  inputMode="numeric"
                  className="w-16"
                  value={row.qty}
                  onChange={(e) => {
                    const next = komponen.slice();
                    next[i] = { ...row, qty: e.target.value.replace(/\D/g, "") };
                    setKomponen(next);
                  }}
                />
                <button
                  type="button"
                  aria-label={`Hapus komponen ${i + 1}`}
                  onClick={() => setKomponen(komponen.filter((_, j) => j !== i))}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-border bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <Icon name="x" size={14} />
                </button>
              </div>
            );
          })}
          <div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Icon name="plus" size={14} />}
              onClick={() => setKomponen([...komponen, { komponenId: "", qty: "1" }])}
            >
              Tambah komponen
            </Button>
          </div>
          {errors.komponen ? (
            <p role="alert" className="text-xs text-danger-ink">
              {errors.komponen}
            </p>
          ) : null}
          <p className="text-2xs text-ink-muted">
            Stok bundel = min(floor(stok komponen / qty)). Harga jual dan modal diisi manual.
          </p>
          {derived !== null ? (
            <p className="rounded-sm border border-border bg-surface px-2 py-1 text-xs text-ink">
              Stok bundel saat ini: <span className="font-semibold tabular-nums">{derived}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {withStokAwal && !values.isBundle ? (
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
