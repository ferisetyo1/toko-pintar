# 01 — Skema, error code, dan modul inti (barcode, bundel, promo)

Status: done

- `db/schema.sql`: `products.barcode`, `products.is_bundle`, unique index
  `products_barcode_aktif_uniq`, `bundle_items`, `promos`, kolom promo di
  `sales` + constraint total/diskon baru (idempoten).
- `db/setup.mjs`: reset order `bundle_items`/`promos`; `--verify` cek bundel,
  barcode unik, total promo.
- `src/lib/db.ts`: `BARCODE_DIPAKAI`, `BUNDEL_TIDAK_VALID`, `PROMO_TIDAK_VALID`,
  `PROMO_TIDAK_BERLAKU` + mapping constraint.
- `src/lib/promo.ts` (pure `hitungPromo`) dan `src/lib/promos.ts` (CRUD +
  `listPromoAktif`).
- `src/lib/roles.ts`: area `promo` (STAFF).

Acceptance: `npm run db:setup` idempoten; `npm run db:verify` OK.
