# 03 — Token dan kerangka baru (sidebar, baris pengguna, kolom konten)

**Status:** done
**Blocked by:** 01, 02
**Files owned:** `src/app/globals.css`,
`src/app/(app)/_components/shell/**`, `src/app/(app)/layout.tsx` (markup kolom),
`src/app/(kasir)/layout.tsx`, `src/app/(print)/layout.tsx`

## Goal

Kerangka mengikuti `design.md` §1–§2: palet netral-dingin + indigo, sidebar
putih 264px tanpa ikon, baris pengguna, kolom tengah 1040px, dan latar `#f9fafb`.

## Scope (in)

- `globals.css`: seluruh token pada tabel `design.md` §1 (warna, radius,
  `--sidebar-w: 264px`, `--rail-w: 64px`, `--topbar-h: 64px`,
  `--content-max: 1040px`, `--content-gutter: 32px`, skala tipe baru). Tidak ada
  aturan `!important` baru; reduced-motion dan `:focus-visible` tetap.
- `Sidebar`: kartu logo 36px `rounded-[10px] bg-primary` (inisial toko), nama
  toko 15px semibold, label peran 12px muted, nav 40px tanpa ikon dengan pil
  aktif `bg-primary-soft text-primary-ink`, badge pil, footer `v1.1` + tombol
  lipat ikon.
- `TopBar` → baris pengguna: avatar inisial 32px, nama + peran, tanggal bisnis,
  saldo kas (tautan `/kas`), `Keluar`. Breadcrumb dihapus; tidak ada border bawah.
- `(app)/layout.tsx`: bungkus `children` dalam
  `<div class="mx-auto w-full max-w-[var(--content-max)] px-8 py-8">` (px-5 py-6
  di bawah 1280). Sidebar tetap `h-dvh`.
- `(kasir)/layout.tsx`: header 64px memakai baris pengguna yang sama (nama +
  peran + kas + Keluar), tanpa mengubah grid dua kolom.
- `(print)/layout.tsx`: pastikan tidak mewarisi token gelap; tetap tanpa shell.

## Scope (out)

- Komponen primitif (`Card`, `Button`, tabel, chip) — ticket 04.
- Halaman-halaman di dalam `(app)` selain wrapper kolom.

## Implementation notes

- Semua warna lewat token; tidak ada hex baru di komponen.
- `Sidebar` tetap `useSyncExternalStore` untuk lipat; rail 64px hanya inisial.
- Baris pengguna tidak boleh membuat halaman bergeser: tinggi tetap 64px dan
  `border-b-0`.
- Kontras: `ink-muted #4b5563` (7.6:1) untuk teks, `ink-subtle #6b7280` (4.8:1)
  hanya label/meta; angka uang tetap `text-ink`.

## Acceptance

1. Semua rute `(app)` tampil dalam kolom 1040px di tengah, latar `#f9fafb`,
   sidebar putih 264px tanpa ikon, pil aktif indigo.
2. Baris pengguna menampilkan nama + peran sesi dan tombol `Keluar` berfungsi.
3. 1024/1280/1440: tidak ada scroll horizontal; sidebar bisa dilipat ke 64px.
4. `/kasir` tetap dua kolom dengan header 64px; `/struk/[id]` tetap tanpa shell.
5. `npm run build`, `npm run lint` hijau.

## Tests

- Manual: 3 viewport, lipat sidebar, buka `/struk/<id>`.
- `npm run build`, `npm run lint`.
