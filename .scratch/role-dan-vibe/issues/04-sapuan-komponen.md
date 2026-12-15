# 04 — Sapuan komponen dan halaman

**Status:** done
**Blocked by:** 03
**Files owned:** `src/components/ui/**`, `src/components/receipt/**`,
`src/app/(app)/**` (isi halaman), `src/app/(kasir)/kasir/**`,
`src/app/(auth)/masuk/**`, `src/app/setup/**`, `src/app/(print)/struk/**`

## Goal

Setiap permukaan memakai primitif baru: kartu radius 12, tombol radius 10,
chip pil, tabel header 11px uppercase, stat 30px, badge pil. Kasir dan struk
tidak mundur. `design.md` §3–§5.

## Scope (in)

- `ui/card.tsx`: `p-5`, radius 12, `plain` header (tanpa border) untuk kartu
  statistik, judul 14 semibold.
- `ui/page-header.tsx`: h1 26px, subtitle 14px muted, aksi kanan.
- `ui/stat-card.tsx`: `p-5`, label 13px muted, angka 30px, keterangan 12px
  berwarna; hapus ukuran 28.
- `ui/button.tsx`: radius 10, tinggi 28/32/36.
- `ui/input.tsx`, `ui/select.tsx`, `ui/search-input.tsx`: tinggi 36, radius 10.
- `ui/tabs.tsx`: chip jadi pil (`h-9 rounded-full px-4 text-base`, aktif indigo
  penuh); underline dipertahankan.
- `ui/badge.tsx`: status `h-6 px-2.5 text-xs`; `2xs` hanya penanda uppercase.
- `ui/data-table.tsx`: header 11px uppercase, baris 56 default, tanpa border
  luar, garis `border-subtle`.
- `ui/empty-state.tsx`, `ui/toolbar.tsx`, `ui/pagination.tsx`, `ui/modal.tsx`,
  `ui/toast.tsx`, `ui/qty-stepper.tsx`: radius/tipografi token baru.
- Dashboard: 4 kartu statistik grid 4 kolom, tren + transaksi terakhir dalam
  kartu; tautan indigo.
- Semua daftar: chip pil, toolbar di atas kartu, tabel dalam kartu.
- `/kasir`: katalog kartu radius 10 `gap-3`, keranjang 340px garis kiri, bar
  bayar tetap, tile ≥56px, target 44px di coarse pointer.
- `/masuk` dan `/setup`: kartu tengah radius 16, logo tile, tombol radius 10.
- `/struk/[id]`: hanya token; tetap hitam-putih, `@page` 58/80mm, `STRUK VOID`.

## Scope (out)

- Logika, query, guard, dan teks fungsional. Kalau sebuah halaman butuh data
  baru untuk tampil benar, itu ticket baru.
- Ikon dekoratif baru.

## Implementation notes

- Tidak ada `[@media(...)]`/arbitrary selector baru; kalau butuh, tambah prop
  primitif.
- Angka uang selalu `text-ink` + `tabular-nums`; jangan pakai `ink-muted`.
- `DataTable` tetap `caption` + `th scope`; jangan hapus `sr-only`.
- Jangan menyentuh `tests/**`; kalau sebuah test pecah, perbaikannya di kode.
- Jalankan `npm run build` tiap 3–4 file agar regresi cepat ketahuan.

## Acceptance

1. Semua rute memakai kartu radius 12, tombol radius 10, chip pil; dashboard
   menampilkan 4 kartu statistik 30px.
2. `/kasir` 1024/1280: dua kolom, keranjang 340px, bar bayar tetap, tanpa scroll
   halaman; tile ≥56px.
3. `/struk/[id]` print preview 80mm/58mm tidak berubah (chrome hilang, hitam
   putih, `STRUK VOID`).
4. Tidak ada teks uang berwarna muted; kontras teks ≥4.5:1.
5. `npm run build`, `npm run lint`, `npm run test` hijau.

## Tests

- `npm run build`, `npm run lint`, `npm run test`.
- Manual: dashboard, satu daftar, satu form, kasir, struk print.
