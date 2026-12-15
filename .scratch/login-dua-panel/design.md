# Design — login dua panel

Tanggal: 2026-12-15 · Masukan: `spec.md` · Referensi: flyer `Absensi HR`
Kanonik: Figma `Toko Pintar · Design` — https://www.figma.com/design/dNdY0okp29SQZQv7bY6oq2
- Desktop `05 Masuk · Desktop` — https://www.figma.com/design/dNdY0okp29SQZQv7bY6oq2?node-id=1-2
- Mobile `06 Masuk · Mobile` — https://www.figma.com/design/dNdY0okp29SQZQv7bY6oq2?node-id=1-43
- Ekspor FigCraft: `.scratch/login-dua-panel/toko-pintar.fig` (gabungan dengan
  frame 0.2.0; audit 97, sisa temuan: glyph centang dekoratif dan tracking judul
  negatif — disengaja). Catatan: server Figma tidak menyediakan tool impor `.fig`,
  jadi frame kanonik dibuat ulang dari dokumen FigCraft yang sama.

## 1. User flow

```mermaid
flowchart LR
  A[/masuk/] --> B{sesi aktif?}
  B -- ya --> C[redirect ke next /]
  B -- tidak --> D{toko sudah setup?}
  D -- belum --> E[redirect /setup]
  D -- sudah --> F[Form: email + kata sandi]
  F --> G[toggle Tampilkan/Sembunyikan]
  F --> H[submit]
  H --> I{validasi lokal}
  I -- gagal --> F
  I -- lolos --> J[login action]
  J -- ok --> C
  J -- gagal --> K[error alert + hapus sandi + fokus sandi]
  J -- throttle --> L[locked + hitung mundur 5:00]
```

## 2. Page inventory

| Route | Aktor | Panel | State |
| --- | --- | --- | --- |
| `/masuk` | semua pengguna aktif | dua panel (desktop), header + kartu (mobile) | default, fokus, error validasi, error server, pending, throttle/locked, sandi terlihat |

## 3. Tata letak

### Desktop (≥1024px) — 1440×900 acuan

- Grid dua kolom: panel merek `minmax(480px, 44%)` (640px di 1440), panel
  formulir sisanya; tinggi minimal `100dvh`.
- Panel merek: latar `bg-primary-hover` (#4338ca) dengan dua lingkaran dekoratif
  indigo muda (`#6366f1`, `#818cf8`, `aria-hidden`). Padding 64px.
  - Kiri atas: logo kotak putih 44px radius 12 (`TP` indigo) + `Toko Pintar`
    20px bold + `Kasir · Stok · Laporan` 13px indigo-100.
  - Tengah: eyebrow 12px, headline 54/62 semibold, paragraf 16/26 indigo-100,
    tiga fitur (ikon centang 36px radius 12 kaca, judul 15px semibold, deskripsi
    13px indigo-200): Kasir cepat, Stok akurat, Laporan otomatis.
  - Bawah: `Satu toko per instalasi · Akses sesuai peran` 13px.
- Panel formulir: latar `bg`, kartu putih 440px radius 20 border `border`,
  padding 40px, di tengah vertikal. Footer 12px di dasar panel.

### Mobile (<1024px) — 390×844 acuan

- Header indigo tinggi 196px: logo 40px, nama toko 17px, tagline 12px, headline
  24/30, subjudul 12px.
- Kartu formulir 350px (margin 20px) menumpuk 30px di atas header, padding 24px.
- Di bawah kartu: `Aman (HTTPS) · Akses sesuai peran` 12px; footer versi di dasar.

## 4. Komponen & token

| Elemen | Token / kelas |
| --- | --- |
| Latar panel kanan | `bg-bg` #f9fafb |
| Panel merek | `bg-primary-hover` #4338ca, teks `text-ink-inverse`, sekunder indigo-100/200 |
| Kartu | `bg-surface`, `border-border`, radius 20px, `p-6` mobile / `sm:p-10` |
| Label | `text-base font-medium text-ink` (Field yang ada) |
| Input | `Input size={44}`, radius 10, border `#e5e7eb`, fokus ring `primary` |
| Toggle sandi | tombol teks `text-xs font-semibold text-primary`, `aria-pressed` |
| Tombol utama | `Button variant="primary" size="lg"` + `h-11` (44px), radius 10 |
| Error | `Field error` → `role="alert"`, `aria-invalid`, `aria-describedby` |

## 5. Aksesibilitas

- Satu `<main>` di `(auth)/layout.tsx`, satu `<h1>` di panel formulir
  (`Masuk ke toko Anda`); judul panel merek memakai `<p>` agar tidak ada dua h1.
- Panel merek `aria-hidden="true"`? Tidak — teks fitur tetap dibaca; hanya
  lingkaran dekoratif dan SVG centang yang `aria-hidden`.
- Toggle sandi: `<button type="button">` dengan `aria-pressed`, `aria-controls="password"`,
  label berubah `Tampilkan` ↔ `Sembunyikan`; fokus tetap di tombol.
- Kontras: putih di #4338ca = 7.7:1; indigo-100 #e0e7ff di #4338ca = 6.4:1;
  indigo-200 #c7d2fe di #4338ca = 5.3:1. Meta 12px memakai `text-ink-subtle`
  #6b7280 di #f9fafb = 4.6:1.
- Target sentuh 44px pada input, tombol utama, dan toggle (area tombol toggle
  minimal 44px tinggi via padding vertikal).
- `prefers-reduced-motion` sudah global; tidak ada animasi baru.

## 6. Flyer (deliverable pemasaran)

- Kanvas 640×960 CSS px, dirender 2× (1280×1920 PNG).
- Struktur mengikuti referensi: header logo + nama; headline besar 3 baris
  dengan aksen indigo; paragraf; pil fitur; kartu "Satu dasbor" dengan checklist
  dan mockup ponsel; lima kartu keunggulan; bilah CTA indigo dengan URL dan
  kredensial demo; kaki dengan tiga lencana dan kredit versi.
- Sumber: `marketing/flyer.html`; screenshot: `marketing/shots/*.png`.
