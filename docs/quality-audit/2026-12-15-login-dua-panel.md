# Quality audit — login dua panel + flyer (2026-12-15)

**Feature:** `.scratch/login-dua-panel/` · **Verdict:** PASS (tidak ada temuan
Critical/High/Medium terbuka) · **Baseline:** `8927644` (0.3.0)

## Stage 6 — Spec checkpoint

Sumber: `discovery.md`, `spec.md`, `design.md`, `architecture.md`,
`issues/01–03`, `src/app/(auth)/**`, `src/app/globals.css`.

| Cek | Bukti | Hasil |
| --- | --- | --- |
| Cerita L1–L5 terpetakan ke tiket & berkas | spec L1/L3 → tiket 01 `page.tsx`/`login-form.tsx`; L2 → tiket 01; L4 → tiket 01; L5 → tiket 02 `marketing/flyer.html` | lolos |
| Token design vs `globals.css` | `bg-primary-hover` `#4338ca`, `bg-primary` `#4f46e5`, `bg-bg` `#f9fafb`, `text-ink-muted` `#4b5563`, `text-ink-subtle` `#6b7280` | lolos setelah S6-01 |
| Batas keamanan tidak berubah | `architecture.md`; `git diff` tidak menyentuh `src/app/actions/auth.ts` atau `src/lib/auth.ts` | lolos |
| Rencana uji ada di seam yang ada | tiket 01: HTTP `/masuk` + Puppeteer; tiket 02: render PNG; tiket 03: lint/build/test | lolos |
| Tiket punya Acceptance + Tests | `issues/01`, `02`, `03` | lolos |

### Temuan

| ID | Severity | Status | Temuan | Penyelesaian |
| --- | --- | --- | --- | --- |
| S6-01 | Low | fixed | `design.md` menulis panel merek `bg-primary #4f46e5`, sedangkan frame Figma/FigCraft memakai `#4338ca` (`bg-primary-hover`) | `design.md` §3/§4/§5 diselaraskan; kontras dihitung ulang untuk `#4338ca` |
| S6-02 | Low | accepted | Server Figma MCP tidak menyediakan tool impor `.fig`; aturan repo meminta impor `.fig` ke Figma | Frame kanonik dibuat di file Figma `Toko Pintar · Design` dari dokumen FigCraft yang sama; batasan dicatat di `design.md` |

## Stage 8 — Verification & review

### Code review (Standards + Spec)

Diff: `8927644..working tree` —
`src/app/(auth)/layout.tsx`, `src/app/(auth)/masuk/page.tsx`,
`src/app/(auth)/masuk/login-form.tsx`, `tests/ui/*.mjs`, `marketing/flyer.html`,
dokumentasi.

- **Standards:** komponen `Button`/`Field`/`Input` dipakai ulang, token warna
  dipakai (tanpa hex baru di komponen), copy mengikuti `GLOSSARY.md`, tidak ada
  dependensi baru (`puppeteer-core` sudah ada di 0.3.0), tidak ada `!important`
  baru. **Lulus.**
- **Spec:** L1 dua panel + breakpoint; L2 toggle `type`/label/`aria-pressed`;
  L3 validasi/error/pending/throttle/`next` tidak diubah; L4 satu `<main>` dan
  satu `<h1>`; L5 flyer 1280×1920. **Lulus.**
- Perbaikan kecil saat review: input email kini menerima `invalid={Boolean(error)}`
  agar border merah ikut tampil saat error; versi halaman disamakan ke `0.4.0`
  (`package.json`, `package-lock.json`, footer, flyer).

### UI review

Acuan: `design.md` §3–§6, screenshot `marketing/shots/login-*.png` dan
`marketing/flyer-toko-pintar.png`.

| Cek | Bukti | Hasil |
| --- | --- | --- |
| Inventaris rute | hanya `/masuk` yang berubah; `/setup` tidak tersentuh | lolos |
| Desktop 1440×900 | panel indigo 44% + kartu 440px di tengah; `scrollWidth <= innerWidth` | lolos |
| Laptop 1024×768 | dua kolom, tanpa scroll horizontal | lolos |
| Mobile 390×844, 320×568 | header indigo, kartu menumpuk 28px, tanpa scroll horizontal, form di dalam viewport | lolos |
| State default, fokus, toggle, error validasi | dicek Puppeteer (`login-check.mjs`) | lolos |
| State pending, error server, throttle/locked | inspeksi kode; `login()` dan hitung mundur tidak berubah dari 0.3.0 | lolos (tidak diuji E2E ulang) |
| Flyer | 1280×1920; teks tidak terpotong; screenshot asli; tanpa overflow | lolos |

### Accessibility review

| Kriteria | Bukti | Hasil |
| --- | --- | --- |
| 1.3.1 / 4.1.2 struktur | `<main>` di `(auth)/layout.tsx:2`; satu `<h1>` di `login-form.tsx:87`; panel merek memakai `<p>` (`page.tsx:73`) | lolos |
| 3.3.2 label | `Field htmlFor="email"` / `"password"`; `Input id` sama | lolos |
| 4.1.2 toggle | `button type="button"`, `aria-pressed`, `aria-controls="password"`, label `Tampilkan`/`Sembunyikan` (`login-form.tsx:130–143`) | lolos |
| 3.3.1 error | `Field` menyambung `aria-describedby` + `aria-invalid`; pesan `role="alert"`; fokus pindah ke field salah | lolos |
| 1.4.3 kontras | putih/#4338ca 7.7:1; #c7d2fe/#4338ca 5.3:1; #eef2ff/#4338ca 6.4:1; #4f46e5/putih 6.3:1; #6b7280/#f9fafb 4.6:1 | lolos |
| 2.5.5 / 2.5.8 target | input & tombol 44px; toggle mengisi tinggi input 44px (`login-form.tsx:141`) | lolos |
| 2.4.7 fokus | `:focus-visible` global tidak dihapus; toggle memakai ring global | lolos |
| 1.1.1 gambar dekoratif | SVG centang `aria-hidden`; lingkaran dekoratif `aria-hidden` | lolos |
| 2.3.3 motion | tidak ada animasi baru; aturan reduced-motion global tetap | lolos |

Tidak ada temuan Critical/High/Medium.

### Perintah verifikasi (keluaran nyata)

| Perintah | Hasil |
| --- | --- |
| `npm run lint` | `ESLint: No issues found` |
| `npm run build` | `✓ Compiled successfully in 548ms`; 17 rute termasuk `ƒ /masuk` |
| `npm test` | 63 tes: 21 pass, 0 fail, 42 skip (`DATABASE_URL kosong` di proses test) |
| `node tests/ui/login-check.mjs` | `login-check ok: 1440x900, 1024x768, 390x844, 320x568 + toggle + validation` |
| `node tests/ui/marketing-shots.mjs` | `marketing-shots ok: shots + flyer 1280x1920` |
| `GET /masuk` (dev, tanpa sesi) | `Status 200`, `Main 1`, `H1 True`, `Aside True`, `Toggle True`, label email/sandi `True` |

### Catatan terbuka

- Suite DB tidak dijalankan pada audit ini karena proses `npm test` tidak memuat
  `DATABASE_URL`; perubahan tidak menyentuh DB/action sehingga risiko rendah.
- Impor `.fig` otomatis ke Figma tidak tersedia di MCP (S6-02).
- Kredensial demo sengaja tidak dicetak di flyer; hanya URL aplikasi.
