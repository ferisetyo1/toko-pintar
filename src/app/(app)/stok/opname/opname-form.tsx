"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adjustStock } from "@/app/actions/stock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { CategoryChips } from "@/components/ui/tabs";
import { cn } from "@/components/ui/cn";

export type OpnameProduct = {
  id: string;
  nama: string;
  sku: string;
  barcode: string;
  satuan: string;
  stok: number;
  kategoriId: string | null;
};

export type OpnameCategory = { id: string; nama: string };

const SEMUA = "semua";

function diffOf(count: string, stok: number): number | null {
  if (count === "") return null;
  return Number(count) - stok;
}

/** Tone for the row rail and the selisih cell. */
function toneOf(diff: number | null): "warning" | "danger" | "success" | null {
  if (diff === null) return null;
  if (diff > 0) return "warning";
  if (diff < 0) return "danger";
  return "success";
}

export function OpnameForm({
  products,
  categories,
  today,
  preselectId = null,
}: {
  products: OpnameProduct[];
  categories: OpnameCategory[];
  today: string;
  preselectId?: string | null;
}) {
  const router = useRouter();
  const preselected = preselectId ? products.find((p) => p.id === preselectId) : undefined;
  const [only, setOnly] = useState<string | null>(preselected ? preselected.id : null);
  const [kategori, setKategori] = useState(SEMUA);
  const [search, setSearch] = useState("");
  const [scan, setScan] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  // Counted values start at the system stock; empty means unmeasured.
  const [counts, setCounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(products.map((p) => [p.id, String(p.stok)])),
  );
  const [alasan, setAlasan] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedRef = useRef<string[]>([]);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`opname-count-${focusId}`) as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }, [focusId]);

  const chips = useMemo(
    () => [
      { value: SEMUA, label: "Semua", count: products.length },
      ...categories.map((c) => ({
        value: c.id,
        label: c.nama,
        count: products.filter((p) => p.kategoriId === c.id).length,
      })),
    ],
    [categories, products],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (only && p.id !== only) return false;
      if (kategori !== SEMUA && p.kategoriId !== kategori) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, only, kategori, search]);

  function pickScan() {
    const term = scan.trim();
    if (!term) return;
    const lower = term.toLowerCase();
    const picked =
      products.find((p) => p.barcode && p.barcode.toLowerCase() === lower) ??
      products.find((p) => p.sku.toLowerCase() === lower);
    if (!picked) {
      setScanError(`Barcode "${term}" tidak ditemukan.`);
      return;
    }
    setScanError(null);
    setScan("");
    setSearch("");
    setKategori(SEMUA);
    setOnly(picked.id);
    setFocusId(picked.id);
  }

  const changed = products.filter((p) => {
    const diff = diffOf(counts[p.id] ?? "", p.stok);
    return diff !== null && diff !== 0;
  });
  const counted = products.filter((p) => (counts[p.id] ?? "") !== "").length;

  const blockers: string[] = [];
  if (changed.length === 0) blockers.push("belum ada selisih");
  if (alasan.trim().length < 8) blockers.push("alasan minimal 8 karakter");
  const blocked = blockers.length > 0;

  async function submit() {
    if (pending || blocked) return;
    setPending(true);
    setError(null);
    const todo = changed.filter((p) => !savedRef.current.includes(p.id));

    for (const p of todo) {
      const result = await adjustStock({
        produkId: p.id,
        counted: Number(counts[p.id]),
        keterangan: alasan.trim(),
      });
      if (!result.ok) {
        setError(`${p.nama}: ${result.error}`);
        setPending(false);
        return;
      }
      savedRef.current.push(p.id);
    }

    router.push(`/stok?opname=${savedRef.current.length}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col">
      <PageHeader
        back="/stok"
        backLabel="Kembali ke stok"
        title="Opname"
        subtitle={today}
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
          hint="Tambahkan produk dulu sebelum menghitung stok."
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
            void submit();
          }}
          className="flex flex-col gap-3"
          noValidate
        >
          <div className="flex flex-wrap items-center gap-2">
            <CategoryChips
              items={chips}
              value={kategori}
              onChange={setKategori}
              aria-label="Kategori produk"
            />
            <div className="ml-auto w-64 max-w-full">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Cari produk"
                aria-label="Cari produk untuk opname"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              size={40}
              className="w-64 max-w-full"
              autoComplete="off"
              aria-label="Scan barcode"
              placeholder="Scan barcode"
              value={scan}
              onChange={(e) => {
                setScan(e.target.value);
                setScanError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  pickScan();
                }
              }}
            />
            <Button type="button" size="md" onClick={pickScan}>
              Pilih
            </Button>
            {scanError ? (
              <span role="alert" className="text-xs text-danger-ink">
                {scanError}
              </span>
            ) : null}
          </div>

          {only ? (
            <p className="flex items-center gap-2 rounded-sm bg-primary-soft px-2 py-1 text-xs text-primary-ink">
              Hanya menampilkan {products.find((p) => p.id === only)?.nama ?? preselected?.nama ?? "1 produk"}.
              <button
                type="button"
                onClick={() => setOnly(null)}
                className="rounded-sm text-xs font-medium underline hover:no-underline"
              >
                Tampilkan semua
              </button>
            </p>
          ) : null}

          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Hasil hitung stok per produk, {visible.length} baris
              </caption>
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
                    className="w-24 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Sistem
                  </th>
                  <th
                    scope="col"
                    className="w-36 px-2 text-right text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Hasil hitung
                  </th>
                  <th
                    scope="col"
                    className="w-28 px-2 text-left text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase"
                  >
                    Selisih
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState
                        icon="search"
                        compact
                        title="Produk tidak ditemukan"
                        hint="Ubah kata kunci atau pilih kategori lain."
                      />
                    </td>
                  </tr>
                ) : (
                  visible.map((p) => {
                    const diff = diffOf(counts[p.id] ?? "", p.stok);
                    const tone = toneOf(diff);
                    return (
                      <tr
                        key={p.id}
                        className="h-11 border-b border-border-subtle last:border-b-0"
                      >
                        <td
                          className={cn(
                            "px-2 align-middle",
                            tone === "warning" && "border-l-2 border-warning",
                            tone === "danger" && "border-l-2 border-danger",
                            tone === "success" && "border-l-2 border-success",
                          )}
                        >
                          <span className="font-medium text-ink">{p.nama}</span>{" "}
                          <span className="font-mono text-2xs text-ink-subtle">{p.sku}</span>
                        </td>
                        <td className="px-2 text-right text-ink-muted tabular-nums">{p.stok}</td>
                        <td className="px-2 align-middle">
                          <Input
                            id={`opname-count-${p.id}`}
                            size={44}
                            numeric
                            inputMode="numeric"
                            aria-label={`Hasil hitung ${p.nama}`}
                            className="text-right"
                            value={counts[p.id] ?? ""}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, "").slice(0, 7);
                              setCounts((prev) => ({ ...prev, [p.id]: value }));
                            }}
                          />
                        </td>
                        <td className="px-2 align-middle whitespace-nowrap">
                          {diff === null ? (
                            <span className="text-ink-subtle">—</span>
                          ) : diff === 0 ? (
                            <Badge tone="success">cocok</Badge>
                          ) : (
                            <span
                              className={cn(
                                "font-medium tabular-nums",
                                diff > 0 ? "text-warning-ink" : "text-danger-ink",
                              )}
                            >
                              <span aria-hidden="true">
                                {diff > 0 ? "+" : "−"}
                                {Math.abs(diff)}
                              </span>
                              <span className="sr-only">
                                selisih {diff > 0 ? "lebih" : "kurang"} {Math.abs(diff)} {p.satuan}
                              </span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <Field
            label="Alasan"
            htmlFor="opname-alasan"
            required
            error={
              alasan.length > 0 && alasan.trim().length < 8 ? "Minimal 8 karakter" : undefined
            }
            hint="Minimal 8 karakter, misalnya: stock opname mingguan."
          >
            <textarea
              id="opname-alasan"
              rows={2}
              maxLength={200}
              value={alasan}
              disabled={pending}
              placeholder="Stock opname mingguan; 4 aqua pecah"
              onChange={(e) => setAlasan(e.target.value)}
              className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-base text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
            />
          </Field>

          <div className="sticky bottom-0 z-10 -mx-1 rounded-t-md border border-border bg-surface px-1">
            {error ? (
              <p role="alert" className="border-b border-danger-soft px-3 py-2 text-xs text-danger-ink">
                {error}
              </p>
            ) : null}
            <div className="flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
              <p aria-live="polite" className="text-xs text-ink-muted">
                <span className="font-medium text-ink">{changed.length} penyesuaian</span> ·{" "}
                {counted} dihitung
                {blocked ? (
                  <span className="ml-2 text-warning-ink">Simpan menunggu: {blockers.join(" · ")}.</span>
                ) : null}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="ml-auto"
                loading={pending}
                disabled={blocked || pending}
              >
                Simpan opname
              </Button>
            </div>
            <p className="px-3 pb-2 text-2xs text-ink-muted">
              Baris dengan selisih 0 tidak menulis pergerakan.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
