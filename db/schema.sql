-- toko-pintar · idempotent schema. `npm run db:setup` runs this file.
-- gen_random_uuid() is built into Postgres 13+; no extension needed.

-- Guard helper: the only way a batch rejects itself mid-flight (see §4).
create or replace function tp_assert(cond boolean, kode text)
returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then
    raise exception 'app:%', kode using errcode = 'P0001';
  end if;
end $$;

create table if not exists app_settings (
  id                 text primary key check (id = 'toko'),
  nama_toko          text not null check (length(trim(nama_toko)) between 1 and 80),
  alamat             text not null default '',
  telepon            text not null default '',
  kasir_nama         text not null default 'pemilik' check (length(trim(kasir_nama)) between 1 and 40),
  pin_hash           text not null,
  ppn_aktif          boolean not null default false,
  ppn_persen         integer not null default 0 check (ppn_persen between 0 and 100),
  struk_footer       text not null default '',
  struk_lebar        text not null default '80' check (struk_lebar in ('58', '80')),
  izinkan_stok_minus boolean not null default false,
  zona_waktu         text not null default 'Asia/Jakarta',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (not ppn_aktif or ppn_persen > 0)
);
-- Kept idempotent for databases created before the receipt-width setting.
alter table if exists app_settings add column if not exists struk_lebar text not null default '80';
do $$
begin
  alter table app_settings
    add constraint app_settings_struk_lebar_check check (struk_lebar in ('58', '80'));
exception
  when duplicate_object then null;
end $$;

create table if not exists categories (
  id         text primary key,
  nama       text not null check (length(trim(nama)) between 1 and 40),
  urutan     integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_nama_key unique (nama)
);

create table if not exists products (
  id           text primary key,
  sku          text not null,                                  -- stored trimmed + uppercase
  nama         text not null check (length(trim(nama)) between 1 and 80),
  kategori_id  text references categories(id) on delete set null,
  satuan       text not null default 'pcs',
  harga_jual   integer not null check (harga_jual between 0 and 2000000000),
  harga_modal  integer not null default 0 check (harga_modal between 0 and 2000000000),
  stok         integer not null default 0,                     -- denormalized cache (ADR 0003)
  stok_minimum integer not null default 0 check (stok_minimum >= 0),
  arsip        boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint products_sku_key unique (sku)
);
-- 0.5.0: barcode (keyboard-wedge scanner) and bundle flag.
alter table if exists products add column if not exists barcode text not null default '';
alter table if exists products add column if not exists is_bundle boolean not null default false;
do $$
begin
  alter table products add constraint products_barcode_check check (length(barcode) <= 40);
exception
  when duplicate_object then null;
end $$;
create unique index if not exists products_barcode_aktif_uniq
  on products (lower(barcode)) where barcode <> '' and not arsip;
create index if not exists products_arsip_kategori_idx on products (arsip, kategori_id);
create index if not exists products_nama_idx on products (lower(nama));

-- Bundle components: stock is derived from components, never stored on the bundle.
create table if not exists bundle_items (
  produk_id    text not null references products(id) on delete cascade,
  komponen_id  text not null references products(id),
  qty          integer not null check (qty between 1 and 1000),
  primary key (produk_id, komponen_id),
  check (produk_id <> komponen_id)
);
create index if not exists bundle_items_komponen_idx on bundle_items (komponen_id);

-- Promos: one active promo may be applied per sale; server validates in SQL.
create table if not exists promos (
  id              text primary key,
  nama            text not null check (length(trim(nama)) between 1 and 60),
  tipe            text not null check (tipe in ('persen','nominal')),
  nilai           integer not null check (nilai > 0),
  minimal_belanja integer not null default 0 check (minimal_belanja >= 0),
  khusus_member   boolean not null default false,
  mulai           date not null,
  selesai         date not null,
  aktif           boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (selesai >= mulai),
  check (tipe <> 'persen' or nilai <= 100)
);

create table if not exists pelanggan (
  id         text primary key,
  nama       text not null check (length(trim(nama)) between 1 and 80),
  telepon    text not null default '',
  catatan    text not null default '',
  arsip      boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists pelanggan_nama_idx on pelanggan (lower(nama));
alter table if exists pelanggan add column if not exists arsip boolean not null default false;
create index if not exists pelanggan_arsip_nama_idx on pelanggan (arsip, lower(nama));

create table if not exists sales (
  id              text primary key,
  no_struk        text not null,
  idempotency_key text not null,
  tanggal         date not null,
  created_at      timestamptz not null default now(),
  jumlah_item     integer not null,                            -- Σ qty, snapshot, kills a join on every list row
  subtotal        integer not null check (subtotal >= 0),
  diskon_tipe     text not null default 'nominal' check (diskon_tipe in ('nominal','persen')),
  diskon_input    integer not null default 0 check (diskon_input >= 0),   -- what the kasir typed (rupiah or %)
  diskon          integer not null default 0
                  constraint sales_diskon_nonneg check (diskon >= 0),     -- rupiah actually applied
  promo_id        text references promos(id),
  promo_nama      text not null default '',                              -- snapshot
  promo_diskon    integer not null default 0 check (promo_diskon >= 0),
  ppn_persen      integer not null default 0 check (ppn_persen between 0 and 100),
  ppn_nominal     integer not null default 0 check (ppn_nominal >= 0),
  total           integer not null constraint sales_total_nonneg check (total >= 0),
  metode          text not null check (metode in ('tunai','qris','transfer','debit','kasbon')),
  dibayar         integer not null default 0 constraint sales_dibayar_nonneg check (dibayar >= 0),
  kembalian       integer not null default 0,
  pelanggan_id    text references pelanggan(id),
  kasir           text not null,
  catatan         text not null default '',
  status          text not null default 'selesai' check (status in ('selesai','void')),
  void_alasan     text,
  void_at         timestamptz,
  constraint sales_no_struk_key unique (no_struk),
  constraint sales_idempotency_key_key unique (idempotency_key),
  constraint sales_total_check check (total = subtotal - diskon - promo_diskon + ppn_nominal),
  constraint sales_diskon_check check (diskon + promo_diskon <= subtotal),
  constraint sales_dibayar_check check (dibayar <= total or metode = 'tunai'),
  constraint sales_kembalian_check check (kembalian >= 0
    and kembalian = case when metode = 'tunai' then dibayar - total else 0 end),
  constraint sales_kasbon_pelanggan_check check (metode <> 'kasbon' or pelanggan_id is not null),
  constraint sales_jumlah_item_check check (jumlah_item > 0),   -- every sale has at least one live line
  constraint sales_void_check check ((status = 'void') = (void_at is not null))
);
create index if not exists sales_tanggal_status_idx on sales (tanggal, status);
create index if not exists sales_created_idx on sales (created_at desc);
create index if not exists sales_pelanggan_idx on sales (pelanggan_id) where pelanggan_id is not null;
alter table if exists sales drop column if exists member_id;  -- upgrade path: a member is a pelanggan (architecture §9.4)
-- 0.5.0 upgrade: promo columns + totals constraints for existing databases.
alter table if exists sales add column if not exists promo_id text references promos(id);
alter table if exists sales add column if not exists promo_nama text not null default '';
alter table if exists sales add column if not exists promo_diskon integer not null default 0;
do $$
begin
  alter table sales drop constraint if exists sales_total_check;
  alter table sales drop constraint if exists sales_diskon_check;
  alter table sales add constraint sales_total_check
    check (total = subtotal - diskon - promo_diskon + ppn_nominal);
  alter table sales add constraint sales_diskon_check
    check (diskon + promo_diskon <= subtotal and promo_diskon >= 0);
end $$;

create table if not exists sale_lines (
  id          text primary key,
  sale_id     text not null references sales(id) on delete cascade,
  produk_id   text not null references products(id),
  nama_produk text not null,
  sku         text not null,
  qty         integer not null check (qty > 0),
  harga_jual  integer not null check (harga_jual >= 0),
  harga_modal integer not null check (harga_modal >= 0),       -- frozen HPP
  subtotal    integer not null,
  check (subtotal = harga_jual * qty)
);
create index if not exists sale_lines_sale_idx on sale_lines (sale_id);
create index if not exists sale_lines_produk_idx on sale_lines (produk_id);

create table if not exists stock_movements (
  id                 text primary key,
  produk_id          text not null references products(id),
  jenis              text not null check (jenis in ('masuk','keluar','koreksi')),
  qty_delta          integer not null check (qty_delta <> 0),
  stok_setelah       integer not null,
  harga_modal_satuan integer check (harga_modal_satuan is null or harga_modal_satuan >= 0),
  ref_type           text not null check (ref_type in ('penjualan','kulakan','opname','void','awal')),
  ref_id             text,
  keterangan         text not null default '',
  created_at         timestamptz not null default now(),
  check ((jenis = 'masuk' and qty_delta > 0)
      or (jenis = 'keluar' and qty_delta < 0)
      or jenis = 'koreksi')
);
create index if not exists stock_movements_produk_created_idx on stock_movements (produk_id, created_at desc);
create index if not exists stock_movements_ref_idx on stock_movements (ref_type, ref_id);
-- One void movement per product per sale: a double void cannot double-restore stock.
create unique index if not exists stock_movements_void_once_idx
  on stock_movements (ref_id, produk_id) where ref_type = 'void';

create table if not exists kas_entries (
  id              text primary key,
  tanggal         date not null,
  created_at      timestamptz not null default now(),
  arah            text not null check (arah in ('masuk','keluar')),
  kategori        text not null check (length(trim(kategori)) between 1 and 40),
  nominal         integer not null check (nominal > 0 and nominal <= 2000000000),
  ref_type        text not null check (ref_type in ('penjualan','kulakan','kasbon_pelunasan','void','manual')),
  ref_id          text,
  keterangan      text not null default '',
  idempotency_key text,                                        -- manual entries and the kulakan's kas row
  constraint kas_entries_idempotency_key_key unique (idempotency_key)
);
create index if not exists kas_entries_tanggal_idx on kas_entries (tanggal, arah);
create index if not exists kas_entries_created_idx on kas_entries (created_at);
create index if not exists kas_entries_ref_idx on kas_entries (ref_type, ref_id);

create table if not exists kasbons (
  id            text primary key,
  pelanggan_id  text not null references pelanggan(id),
  sale_id       text references sales(id),
  nominal_awal  integer not null check (nominal_awal > 0),
  sisa          integer not null check (sisa >= 0 and sisa <= nominal_awal),
  status        text not null default 'aktif' check (status in ('aktif','lunas','dihapuskan','batal')),
  jatuh_tempo   date,
  keterangan    text not null default '',
  created_at    timestamptz not null default now(),
  check (status <> 'lunas' or sisa = 0)
);
create index if not exists kasbons_pelanggan_status_idx on kasbons (pelanggan_id, status);
create unique index if not exists kasbons_sale_once_idx on kasbons (sale_id) where sale_id is not null;

create table if not exists kasbon_payments (
  id              text primary key,
  kasbon_id       text not null references kasbons(id),
  nominal         integer not null check (nominal > 0),
  tanggal         date not null,
  kas_entry_id    text not null references kas_entries(id),
  keterangan      text not null default '',
  idempotency_key text not null,
  created_at      timestamptz not null default now(),
  constraint kasbon_payments_idempotency_key_key unique (idempotency_key)
);
create index if not exists kasbon_payments_kasbon_idx on kasbon_payments (kasbon_id, created_at desc);

create table if not exists kas_closures (
  id             text primary key,
  tanggal        date not null,
  saldo_tercatat bigint not null,
  saldo_fisik    bigint not null check (saldo_fisik >= 0),
  selisih        bigint not null,
  catatan        text not null default '',
  created_at     timestamptz not null default now(),
  constraint kas_closures_tanggal_key unique (tanggal),
  check (selisih = saldo_fisik - saldo_tercatat)
);

create table if not exists doc_counters (
  kunci text primary key,                                      -- 'struk:2026-12-14'
  nilai integer not null check (nilai >= 0)
);

-- Reconciliation: the cache must always equal the ledger (ADR 0003).
create or replace view v_stok_rekonsiliasi as
select p.id            as produk_id,
       p.nama,
       p.arsip,
       p.stok          as stok_cache,
       coalesce(sum(m.qty_delta), 0)::integer as stok_ledger,
       p.stok - coalesce(sum(m.qty_delta), 0)::integer as selisih
from products p
left join stock_movements m on m.produk_id = p.id
group by p.id, p.nama, p.arsip, p.stok;

-- Users: one row per person who can log in, by email + password (scrypt).
create table if not exists users (
  id            text primary key,
  nama          text not null check (length(trim(nama)) between 1 and 40),
  email         text not null check (length(trim(email)) between 3 and 120),
  role          text not null check (role in ('pemilik', 'admin', 'kasir')),
  password_hash text not null,
  arsip         boolean not null default false,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists users_nama_aktif_uniq
  on users (lower(nama)) where not arsip;
create index if not exists users_role_aktif_idx on users (role) where not arsip;

-- 0.2.0 upgrade: PIN columns become email + password_hash. Existing rows keep
-- their scrypt hash (so the old PIN is the password) and get a placeholder
-- email derived from the name; the owner can change both in Pengaturan.
alter table users add column if not exists email text;
alter table users add column if not exists password_hash text;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_name = 'users' and column_name = 'pin_hash') then
    execute 'update users set password_hash = pin_hash where password_hash is null';
    execute 'alter table users alter column pin_hash drop not null';
    execute 'alter table users drop column pin_hash';
  end if;
  execute 'drop index if exists users_pin_index_uniq';
  if exists (select 1 from information_schema.columns
              where table_name = 'users' and column_name = 'pin_index') then
    execute 'alter table users drop column pin_index';
  end if;
end $$;
update users
   set email = lower(regexp_replace(trim(nama), '[^a-zA-Z0-9]+', '.', 'g')) || '@toko.local'
 where email is null or trim(email) = '';
update users set email = lower(trim(email)) where email <> lower(trim(email));
alter table users alter column email set not null;
alter table users alter column password_hash set not null;
create unique index if not exists users_email_aktif_uniq
  on users (lower(email)) where not arsip;

-- 0.1.0 upgrade: the shop credential becomes the first owner.
insert into users (id, nama, role, email, password_hash)
select gen_random_uuid()::text, a.kasir_nama, 'pemilik',
       lower(regexp_replace(trim(a.kasir_nama), '[^a-zA-Z0-9]+', '.', 'g')) || '@toko.local',
       a.pin_hash
  from app_settings a
 where a.id = 'toko'
   and not exists (select 1 from users);
