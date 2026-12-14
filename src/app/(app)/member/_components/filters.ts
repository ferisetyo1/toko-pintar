// URL is the only filter state: search, arsip and page round-trip through
// searchParams so a reload reproduces the view (ticket 13).

export const PAGE_SIZE = 50;

export type MemberSearch = {
  q: string;
  arsip: boolean;
  page: number;
};

type RawSearch = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string =>
  Array.isArray(v) ? (v[0] ?? "") : (v ?? "");

export function readSearch(sp: RawSearch): MemberSearch {
  const page = Number.parseInt(one(sp.page), 10);
  return {
    q: one(sp.q).trim().slice(0, 120),
    arsip: one(sp.arsip) === "1",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Canonical href; defaults are omitted so `/member` stays clean. */
export function memberHref(f: Partial<MemberSearch>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.arsip) p.set("arsip", "1");
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const qs = p.toString();
  return qs ? `/member?${qs}` : "/member";
}

/** Display form `0812 3456 7890`; em dash when the member has no number. */
export function formatTelepon(telepon: string): string {
  const digits = telepon.replace(/\D/g, "");
  if (!digits) return "—";
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}
