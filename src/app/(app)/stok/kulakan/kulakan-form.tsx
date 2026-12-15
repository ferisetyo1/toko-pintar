"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createKulakan } from "@/app/actions/stock";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { formatRupiah, parseRupiah, RUPIAH_MAKS } from "@/lib/money";

export type PickerProduct = {
  id: string;
  nama: string;
  sku: string;
  barcode: string;
  satuan: string;
  stok: number;
  hargaModal: number;
};

type Line = {
  key: string;
  produkId: string;
  nama: string;
  satuan: string;
  qty: string;
  /** Display text with thousand dots; parsed with `parseRupiah`. */
  harga: string;
};

const QTY_MAKS = 1_000_000;

function qtyOf(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= QTY_MAKS ? n : null;
}

function groupDigits(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 10);
  return digits ? Number(digits).toLocaleString("id-ID") : "";
}

function matches(p: PickerProduct, term: string): boolean {
  const q = term.trim().toLowerCase();
  if (!q) return false;
  return (
    p.nama.toLowerCase().includes(q) ||
    p.sku.toLowerCase().includes(q) ||
    p.barcode.toLowerCase().includes(q)
  );
}

export function KulakanForm({
  products,
  today,
}: {
  products: PickerProduct[];
  today: string;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [catatan, setCatatan] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const keyRef = useRef<string | null>(null);

  const filtered = useMemo(
    () =>
      products.filter((p) => matches(p, search) && !lines.some((l) => l.produkId === p.id)).slice(0, 8),
    [products, search, lines],
  );

  function addProduct(p: PickerProduct) {
    const key = crypto.randomUUID();
    setLines((prev) => [
      ...prev,
      {
        key,
        produkId: p.id,
        nama: p.nama,
        satuan: p.satuan,
        qty: "1",
        harga: groupDigits(String(p.hargaModal)),
      },
    ]);
    setSearch("");
    setOpen(false);
    setActive(0);
    setFocusKey(key);
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const term = search.trim().toLowerCase();
      const exact = term
        ? filtered.find((p) => p.barcode && p.barcode.toLowerCase() === term) ??
          filtered.find((p) => p.sku.toLowerCase() === term)
        : undefined;
      const picked = exact ?? filtered[active] ?? filtered[0];
      if (picked) addProduct(picked);
    }
  }

  function lineTotal(line: Line): { qty: number; harga: number; total: number } | null {
    const qty = qtyOf(line.qty);
    const harga = parseRupiah(line.harga);
    if (qty === null || harga === null) return null;
    return { qty, harga, total: qty * harga };
  }

  const totals = lines.map(lineTotal);
  const total = totals.every((t) => t !== null) ? totals.reduce((sum, t) => sum + (t?.total ?? 0), 0) : null;
  const totalValid = total !== null && total > 0;

  function openConfirm() {
    setError(null);
    setShowErrors(true);
    const invalid = lines.some((line) => {
      const t = lineTotal(line);
      return t === null || t.harga > RUPIAH_MAKS || t.qty > QTY_MAKS;
    });
    if (lines.length === 0 || invalid || !totalValid) return;
    // One intent, one key: retries reuse it so stock and kas cannot double.
    if (!keyRef.current) keyRef.current = crypto.randomUUID();
    setConfirmOpen(true);
  }

  async function submit() {
    const payload = {
      lines: lines.map((line) => {
        const t = lineTotal(line);
        return { produkId: line.produkId, qty: t?.qty ?? 0, hargaSatuan: t?.harga ?? -1 };
      }),
      catatan,
      idempotencyKey: keyRef.current ?? crypto.randomUUID(),
    };
    const result = await createKulakan(payload);
    if (!result.ok) {
      setError(result.error);
      return { ok: false, message: result.error };
    }
    router.push(`/stok?kulakan=${result.data.total}`);
    return; // confirm dialog closes after `router.push`
  }

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col">
      <PageHeader
        back="/stok"
        backLabel="Kembali ke stok"
        title="Kulakan baru"
        actions={
          <Link
            href="/stok"
            className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:border-border-strong hover:bg-surface-2"
          >
            Batal
          </Link>
        }
      />

      {products.length === 0 ? (
        <EmptyState
          title="Belum ada produk"
          hint="Tambahkan produk dulu sebelum mencatat kulakan."
          action={
            <Link
              href="/produk"
              className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
            >
              Buka produk
            </Link>
          }
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            openConfirm();
          }}
          className="flex flex-col gap-3"
          noValidate
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
            <Field label="Supplier / catatan (opsional)" htmlFor="kulakan-catatan">
              <Input
                id="kulakan-catatan"
                size={40}
                maxLength={200}
                value={catatan}
                placeholder="Toko Grosir Melati"
                onChange={(e) => setCatatan(e.target.value)}
              />
            </Field>
            <Field label="Tanggal" htmlFor="kulakan-tanggal">
              <Input id="kulakan-tanggal" size={40} value={today} readOnly />
            </Field>
          </div>

          <div className="relative">
            <label htmlFor="kulakan-cari" className="sr-only">
              Tambah produk
            </label>
            <Icon
              name="search"
              size={14}
              className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-ink-muted"
            />
            <Input
              id="kulakan-cari"
              size={40}
              autoFocus
              className="pl-7"
              placeholder="Tambah produk: scan barcode atau cari nama/SKU"
              value={search}
              role="combobox"
              aria-expanded={open && filtered.length > 0}
              aria-controls="kulakan-hasil"
              aria-autocomplete="list"
              onChange={(e) => {
                setSearch(e.target.value);
                setOpen(true);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
              onFocus={() => {
                if (search.trim()) setOpen(true);
              }}
            />
            {open && filtered.length > 0 ? (
              <ul
                id="kulakan-hasil"
                role="listbox"
                aria-label="Hasil pencarian produk"
                className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-surface shadow-popover"
              >
                {filtered.map((p, i) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addProduct(p)}
                      className={
                        "flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-sm hover:bg-surface-2 " +
                        (i === active ? "bg-surface-2" : "")
                      }
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-medium text-ink">{p.nama}</span>{" "}
                        <span className="font-mono text-2xs text-ink-subtle">{p.sku}</span>
                      </span>
                      <span className="shrink-0 text-2xs tabular-nums">
                        <span className="text-ink-muted">{`${p.stok} ${p.satuan} · `}</span>
                        <span className="font-medium text-ink">{formatRupiah(p.hargaModal)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Baris kulakan</caption>
              <thead>
                <tr className="h-[30px] border-b border-border-subtle">
                  <th
                    scope="col"
                    className="px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Produk
                  </th>
                  <th
                    scope="col"
                    className="w-20 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Qty
                  </th>
                  <th
                    scope="col"
                    className="w-36 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Modal / unit
                  </th>
                  <th
                    scope="col"
                    className="w-32 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Subtotal
                  </th>
                  <th scope="col" className="w-10 px-1">
                    <span className="sr-only">Hapus</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon="package"
                        compact
                        title="Belum ada baris"
                        hint="Cari produk di atas, lalu tekan Enter untuk menambah baris."
                      />
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => {
                    const qtyError = showErrors && qtyOf(line.qty) === null;
                    const hargaValue = parseRupiah(line.harga);
                    const hargaError =
                      showErrors && (hargaValue === null || hargaValue > RUPIAH_MAKS);
                    const t = lineTotal(line);
                    return (
                      <tr key={line.key} className="h-11 border-b border-border-subtle last:border-b-0">
                        <td className="px-2 align-middle">
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-medium text-ink">{line.nama}</span>
                            <span className="text-2xs text-ink-muted">
                              {line.satuan}
                              {qtyError ? (
                                <span className="ml-2 text-danger-ink">Qty minimal 1</span>
                              ) : null}
                              {hargaError ? (
                                <span className="ml-2 text-danger-ink">Harga tidak valid</span>
                              ) : null}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 align-middle">
                          <Input
                            ref={(el) => {
                              if (!el) return;
                              if (line.key === focusKey) {
                                el.focus();
                                el.select();
                              }
                            }}
                            size={44}
                            numeric
                            inputMode="numeric"
                            aria-label={`Qty ${line.nama}`}
                            aria-invalid={qtyError || undefined}
                            className="text-right"
                            value={line.qty}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              updateLine(line.key, {
                                qty: e.target.value.replace(/\D/g, "").slice(0, 7),
                              })
                            }
                          />
                        </td>
                        <td className="px-2 align-middle">
                          <Input
                            size={44}
                            numeric
                            inputMode="numeric"
                            prefix="Rp"
                            aria-label={`Modal per unit ${line.nama}`}
                            aria-invalid={hargaError || undefined}
                            className="text-right"
                            value={line.harga}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => updateLine(line.key, { harga: groupDigits(e.target.value) })}
                          />
                        </td>
                        <td className="px-2 text-right align-middle whitespace-nowrap">
                          {t ? <Money value={t.total} /> : <span className="text-ink-subtle">—</span>}
                        </td>
                        <td className="px-1 text-right align-middle">
                          <IconButton
                            icon="x"
                            label={`Hapus ${line.nama}`}
                            size={28}
                            variant="danger"
                            onClick={() => removeLine(line.key)}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="sticky bottom-0 z-10 -mx-1 rounded-t-md border border-border bg-surface px-1">
            {error ? (
              <p role="alert" className="border-b border-danger-soft px-3 py-2 text-xs text-danger-ink">
                {error}
              </p>
            ) : null}
            <div className="flex h-14 items-center gap-3 px-3">
              <p className="text-xs text-ink-muted">{lines.length} produk</p>
              <p
                aria-live="polite"
                className="ml-auto flex items-baseline gap-2 text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
              >
                Total kulakan
                {total !== null ? (
                  <Money value={total} size={20} />
                ) : (
                  <span className="text-lg font-semibold text-ink-subtle">—</span>
                )}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={lines.length === 0}
              >
                Simpan kulakan
              </Button>
            </div>
            <p className="px-3 pb-2 text-2xs text-ink-muted">
              Simpan = 1 kas keluar {formatRupiah(totalValid ? total : 0)} + harga modal diperbarui.
            </p>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Simpan kulakan?"
        tone="primary"
        confirmLabel="Simpan kulakan"
        body={
          <div className="flex flex-col gap-1">
            <p>
              {lines.length} produk · total <span className="font-semibold">{formatRupiah(total ?? 0)}</span>
            </p>
            <p className="text-sm text-ink-muted">
              Ini mencatat satu kas keluar {formatRupiah(total ?? 0)} dan memperbarui harga modal produk
              yang dibeli.
            </p>
          </div>
        }
        onConfirm={submit}
      />
    </div>
  );
}
