# Design — penyegaran tampilan + pengguna/peran

Tanggal: 2026-12-15 · Masukan: `spec.md` · Referensi: screenshot pemilik
(`Absensi HR`, 2026-12-15) · Kanonik: `.scratch/role-dan-vibe/toko-pintar.fig`

Arah: **tenang, putih, satu aksen indigo**. Bukan dashboard gelap, bukan tabel
padat. Kerapian datang dari radius, garis tipis, dan ruang, bukan dari kepadatan.

## 1. Token (`src/app/globals.css`)

| Token | 0.1.0 | Baru | Alasan |
| --- | --- | --- | --- |
| `--color-bg` | `#f7f7f5` | `#f9fafb` | latar aplikasi netral dingin seperti referensi |
| `--color-surface` | `#ffffff` | `#ffffff` | tetap |
| `--color-surface-2` | `#f1f1ee` | `#f3f4f6` | isian hover, chip non-aktif |
| `--color-surface-3` | `#e9e9e5` | `#e5e7eb` | skeleton, pemisah |
| `--color-border` | `#e2e2dd` | `#e5e7eb` | garis kartu tipis |
| `--color-border-subtle` | `#edede9` | `#f3f4f6` | garis dalam kartu |
| `--color-border-strong` | `#cfcfc8` | `#d1d5db` | hover border |
| `--color-ink` | `#1a1a17` | `#111827` | teks utama |
| `--color-ink-muted` | `#6b6b63` | `#4b5563` | 7.6:1, untuk teks sekunder |
| `--color-ink-subtle` | `#6f6f68` | `#6b7280` | 4.8:1, label & meta |
| `--color-primary` | `#4338ca` | `#4f46e5` | indigo referensi |
| `--color-primary-hover` | `#3730a3` | `#4338ca` | |
| `--color-primary-soft` | `#eeedfc` | `#eef2ff` | pil nav aktif, avatar |
| `--color-primary-ink` | `#312e81` | `#3730a3` | |
| `--radius-sm` | 6 | 8 | input kecil, badge |
| `--radius-md` | 10 | 12 | kartu |
| `--radius-lg` | 14 | 16 | sheet/modal |
| `--sidebar-w` | 216 | 264 | ruang untuk nama toko dua baris |
| `--rail-w` | 56 | 64 | |
| `--topbar-h` | 48 | 64 | baris pengguna |
| `--content-max` | — | 1040 | kolom tengah |
| `--content-gutter` | 20 | 32 | 20 di <1280 |

Tipografi: `2xs 11/14` (header tabel uppercase), `xs 12/16`, `sm 13/18`,
`base 14/20`, `md 15/22` (nav), `lg 18/26`, `xl 26/32` (h1), `2xl 30/36` (angka
statistik). Angka uang tetap `tabular-nums`.

Semantik: `success #15803d / #dcfce7 / #166534`, `warning #b45309 / #fef3c7 /
#92400e`, `danger #b91c1c / #fee2e2 / #991b1b`, `info #0e7490`. Fokus
`--color-ring: #4f46e5`.

## 2. Kerangka

```
┌ sidebar 264 ─┬──────────── konten (max 1040, gutter 32) ────────────┐
│ ▣ logo 36    │  ◉ RP  Nama              [tanggal] [kas] [Keluar]   │  baris pengguna
│   Nama toko  │                                                      │
│   Peran      │  Judul halaman 26                       [aksi]      │
│              │  Subjudul 14 muted                                   │
│ ▸ Dashboard  │  ┌kartu┐ ┌kartu┐ ┌kartu┐ ┌kartu┐                     │
│ ▸ Kasir      │  └─────┘ └─────┘ └─────┘ └─────┘                     │
│ …            │  ( Semua ) ( Hadir ) …                              │
│              │  ┌ tabel ──────────────────────────────────────────┐ │
│ v1.1  ‹›     │  └─────────────────────────────────────────────────┘ │
└──────────────┴──────────────────────────────────────────────────────┘
```

- Sidebar: `bg-surface`, `border-r border`, padding 16, logo 36px
  `rounded-[10px] bg-primary` teks putih 13px bold; nama toko 15px semibold;
  label peran 12px `ink-subtle` (menggantikan tulisan "TOKO").
- Nav: 40px, `rounded-[10px]`, 15px/500, padding 12; aktif
  `bg-primary-soft text-primary-ink`; non-aktif `text-[#374151]` (pakai
  `text-ink-muted`) hover `bg-surface-2`. **Tanpa ikon.** Badge angka jadi pil
  18px di kanan.
- Baris pengguna (menggantikan `TopBar` ber-border + breadcrumb): avatar 32px
  lingkaran `bg-primary-soft text-primary-ink` inisial 12px bold; nama 14px
  semibold + peran 12px muted; kanan: tanggal bisnis 13px muted, saldo kas
  (tautan ke `/kas`) 13px tabular, tombol `Keluar` sekunder 32px.
  Breadcrumb dihapus; `aria-current` pindah ke nav sidebar yang sudah ada.
- Kolom konten: `mx-auto w-full max-w-[var(--content-max)] px-8 py-8`, di
  <1280 `px-5 py-6`.
- Footer kecil: `v1.1` di dasar sidebar (tetap).

## 3. Komponen

| File | Perubahan |
| --- | --- |
| `ui/card.tsx` | radius 12, `p-5` default, header tanpa border saat `plain` (dipakai statistik), judul 14 semibold |
| `ui/page-header.tsx` | h1 `text-xl` (26), subtitle `text-base text-ink-muted`, tanpa `min-h`, `py-0`, aksi rata kanan |
| `ui/stat-card.tsx` | `p-5`, label 13px muted (bukan uppercase), angka `text-2xl` (30), keterangan 12px berwarna; ukuran `28` dihapus |
| `ui/button.tsx` | radius 10; tinggi sm 28 / md 32 / lg 36; primary indigo; sekunder putih + border |
| `ui/input.tsx`, `select.tsx` | tinggi 36, radius 10, border `#e5e7eb`, fokus ring token |
| `ui/tabs.tsx` | varian chip jadi pil: `h-9 rounded-full px-4 text-base`; aktif `bg-primary text-ink-inverse`; varian underline dipertahankan untuk tab pengaturan |
| `ui/badge.tsx` | pil `h-6 px-2.5 text-xs` untuk status; `2xs` hanya untuk penanda uppercase |
| `ui/data-table.tsx` | header 11px uppercase `ink-subtle`, baris 56 (default), garis antar baris `border-subtle`, tanpa border luar (kartu yang memberi) |
| `ui/nav-item.tsx` | tanpa ikon, 40px, radius 10, badge pil |
| `shell/sidebar.tsx` | lihat §2; tombol lipat jadi ikon kecil di dasar |
| `shell/top-bar.tsx` | jadi baris pengguna; hapus breadcrumb; tambah label peran |
| `shell/user-menu.tsx` | trigger = nama + peran + chevron; menu tetap |

## 4. Halaman

- **Dashboard**: 4 `StatCard` (omzet, transaksi, laba, kasbon) → grid 4 kolom
  `gap-4`; tren 7 hari dan transaksi terakhir dalam `Card` radius 12; tautan
  "Laporan" jadi tautan indigo 13px.
- **Daftar** (transaksi, produk, stok, kas, kasbon, member, laporan): toolbar di
  atas kartu, chip pil, tabel di dalam kartu, pagination 32px.
- **Form** (produk, kulakan, opname, kas, kasbon, pengaturan, member): label
  13/500, kontrol 36px, grup dalam `Card` berjudul.
- **Kasir**: header 64px, katalog `gap-3` kartu produk radius 10, keranjang tetap
  340px dengan garis kiri, bar bayar tetap; tile produk tetap ≥56px.
- **Pengaturan · Pengguna** (baru): tabel pengguna (nama + avatar, peran sebagai
  pil, terakhir masuk, aksi), tombol `Tambah pengguna`, dialog nama/peran/PIN.
- **Struk**: tidak berubah selain token (tetap hitam-putih, `@page` 58/80mm).

## 5. Aksesibilitas (dipertahankan, bukan ditawar)

- Kontras: teks body ≥4.5:1, angka uang hanya `text-ink` (≥7:1), badge
  memakai `*-soft` + `*-ink` (≥4.5:1).
- Satu `main`, satu `h1`; tabel tetap `caption` + `th scope`; dua live region per
  layar; fokus ring tidak dihapus; target 44px di `pointer: coarse` untuk kasir.
- Sidebar tanpa ikon tetap punya label teks — tidak ada ikon dekoratif yang
  perlu `aria-label` baru.

## 6. Frame FigCraft (kanonik)

1. `01 Dashboard` 1440×1024 — shell + 4 kartu + tabel transaksi terakhir.
2. `02 Pengaturan · Pengguna` 1440×1024 — tabel pengguna + pil peran + dialog.
3. `03 Kasir` 1440×900 — katalog + keranjang 340 + bar bayar.
4. `04 Komponen` — kartu, tombol (3 ukuran), chip, badge, input, avatar.

Audit target: 0 temuan High. Ekspor `.fig` ke
`.scratch/role-dan-vibe/toko-pintar.fig`; screenshot ke `shots/`.

### Hasil ekspor (2026-12-15)

- Kanonik: `.scratch/role-dan-vibe/toko-pintar.fig` (30.708 byte, tanpa
  `warnings`), 4 frame di halaman `Toko Pintar · 0.2.0`.
- Screenshot: `shots/01-dashboard.png`, `shots/02-pengguna.png`,
  `shots/03-kasir.png`, `shots/04-komponen.png`.
- `design.audit` dokumen: **0 High**, 1 Medium (`type.sizes`: 8 ukuran huruf,
  karena judul 26 dan angka 30 memang skala baru), 132 Low
  (`radius.off-scale` 126 karena token radius 10 dan pil 999 adalah keputusan
  desain; `color.border-opacity` 5 dan `copy.trailing-period` 1 pada teks
  bantuan).
- Catatan: screenshot pengguna yang dirujuk (`Absensi HR`) tidak pernah
  terlampir; arah visual diambil dari deskripsi referensi di `discovery.md`.
