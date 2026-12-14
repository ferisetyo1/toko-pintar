// URL is the only filter state (ticket 04): search, kategori, low-stock and
// arsip all round-trip through searchParams so a reload reproduces the view.

export const PAGE_SIZE = 50;

export type ProdukSearch = {
  q: string;
  /** Category id, `""` = all. */
  kategori: string;
  lowStock: boolean;
  arsip: boolean;
  page: number;
};

type RawSearch = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string =>
  Array.isArray(v) ? (v[0] ?? "") : (v ?? "");

export function readSearch(sp: RawSearch): ProdukSearch {
  const page = Number.parseInt(one(sp.page), 10);
  return {
    q: one(sp.q).trim().slice(0, 120),
    kategori: one(sp.kategori),
    lowStock: one(sp.lowStock) === "1",
    arsip: one(sp.arsip) === "1",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Canonical href; defaults are omitted so `/produk` stays clean. */
export function produkHref(f: Partial<ProdukSearch>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.kategori) p.set("kategori", f.kategori);
  if (f.lowStock) p.set("lowStock", "1");
  if (f.arsip) p.set("arsip", "1");
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const qs = p.toString();
  return qs ? `/produk?${qs}` : "/produk";
}
