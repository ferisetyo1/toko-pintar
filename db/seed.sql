-- toko-pintar · demo dataset. `npm run db:setup -- --seed` runs this file.
-- Re-runnable: every data table is emptied first; `app_settings` is never
-- touched (the shop row belongs to /setup and must survive a reseed).
-- Ids are fixed so `npm run db:verify` and the UI screens are stable.

truncate table sale_lines, kasbon_payments, kasbons, sales, stock_movements,
               kas_entries, kas_closures, doc_counters, products, pelanggan,
               categories;

-- Kategori -------------------------------------------------------------------
insert into categories (id, nama, urutan) values
  ('a1000000-0000-4000-8000-000000000001', 'Sembako', 1),
  ('a1000000-0000-4000-8000-000000000002', 'Minuman', 2),
  ('a1000000-0000-4000-8000-000000000003', 'Kebutuhan Rumah', 3);

-- Pelanggan (member) ---------------------------------------------------------
insert into pelanggan (id, nama, telepon, catatan, arsip, created_at) values
  ('a2000000-0000-4000-8000-000000000001', 'Bu Ani',      '0812-3456-7890', 'Langganan beras & minyak', false, now() - interval '90 days'),
  ('a2000000-0000-4000-8000-000000000002', 'Pak Budi',    '0813-2211-3344', '', false, now() - interval '88 days'),
  ('a2000000-0000-4000-8000-000000000003', 'Bu Citra',    '0857-8899-1122', 'Pemilik warung sebelah', false, now() - interval '80 days'),
  ('a2000000-0000-4000-8000-000000000004', 'Mas Dedi',    '0821-3344-5566', '', false, now() - interval '70 days'),
  ('a2000000-0000-4000-8000-000000000005', 'Bu Endang',   '0819-7766-5544', 'Kasbon bulanan', false, now() - interval '60 days'),
  ('a2000000-0000-4000-8000-000000000006', 'Pak Fajar',   '0878-1122-3344', 'Ojek online', false, now() - interval '45 days'),
  ('a2000000-0000-4000-8000-000000000007', 'Bu Rina',     '0852-6677-8899', 'Pindah kampung', true, now() - interval '40 days'),
  ('a2000000-0000-4000-8000-000000000008', 'Pak Gunawan', '0811-9090-1234', '', false, now() - interval '20 days');

-- Produk (stok awal dibawa oleh pergerakan 'awal' di bawah) -------------------
insert into products (id, sku, nama, kategori_id, satuan, harga_jual, harga_modal, stok, stok_minimum)
select 'a0000000-0000-4000-8000-' || lpad(substr(v.sku, 2)::int::text, 12, '0'),
       v.sku, v.nama,
       case v.kat when 'Sembako' then 'a1000000-0000-4000-8000-000000000001'
                  when 'Minuman' then 'a1000000-0000-4000-8000-000000000002'
                  else 'a1000000-0000-4000-8000-000000000003' end,
       v.satuan, v.harga_jual, v.harga_modal, 0, v.stok_minimum
from (values
  ('P001','Beras Premium 5kg','Sembako','karung',72000,66000,10),
  ('P002','Beras Medium 5kg','Sembako','karung',65000,59000,10),
  ('P003','Minyak Goreng 1L','Sembako','botol',19000,17000,12),
  ('P004','Minyak Goreng 2L','Sembako','botol',36000,33500,8),
  ('P005','Gula Pasir 1kg','Sembako','kg',17000,15000,12),
  ('P006','Tepung Terigu 1kg','Sembako','kg',12000,10000,10),
  ('P007','Telur Ayam 1kg','Sembako','kg',29000,26500,10),
  ('P008','Garam Dapur 500g','Sembako','bungkus',5000,3800,20),
  ('P009','Kecap Manis 275ml','Sembako','botol',9000,7500,12),
  ('P010','Indomie Goreng','Sembako','bungkus',3200,2850,60),
  ('P011','Indomie Soto','Sembako','bungkus',3000,2750,60),
  ('P012','Mie Sedap Ayam Bawang','Sembako','bungkus',3000,2700,48),
  ('P013','Sarden Kaleng 155g','Sembako','kaleng',9500,8200,12),
  ('P014','Kornet Sapi 198g','Sembako','kaleng',18000,16000,6),
  ('P015','Bawang Merah 1kg','Sembako','kg',28000,25000,8),
  ('P016','Bawang Putih 1kg','Sembako','kg',35000,31000,8),
  ('P017','Cabai Merah 250g','Sembako','bungkus',12000,9500,10),
  ('P018','Saos Sambal 135ml','Sembako','botol',6500,5200,12),
  ('P019','Kopi Bubuk Kapal Api 165g','Sembako','bungkus',12500,10500,10),
  ('P020','Susu Kental Manis 370g','Sembako','kaleng',11500,9800,10),
  ('P021','Teh Botol Sosro 350ml','Minuman','botol',5000,3900,48),
  ('P022','Aqua 600ml','Minuman','botol',4000,2800,60),
  ('P023','Aqua Galon 19L','Minuman','galon',20000,17000,6),
  ('P024','Coca Cola 390ml','Minuman','botol',6500,5200,18),
  ('P025','Teh Celup Sariwangi 25s','Minuman','kotak',8500,7000,12),
  ('P026','Kopi Sachet Kapal Api','Minuman','sachet',2000,1500,100),
  ('P027','Good Day Cappuccino','Minuman','sachet',2500,2000,72),
  ('P028','Susu Ultra 250ml','Minuman','kotak',6500,5400,18),
  ('P029','Pocari Sweat 500ml','Minuman','botol',9000,7500,12),
  ('P030','Es Teh Manis','Minuman','gelas',3000,1000,0),
  ('P031','Rokok Sampoerna Mild 16','Sembako','bungkus',32000,30000,12),
  ('P032','Rokok Gudang Garam Surya 12','Sembako','bungkus',27000,25000,12),
  ('P033','Sabun Lifebuoy 75g','Kebutuhan Rumah','pcs',4500,3500,24),
  ('P034','Rinso 770g','Kebutuhan Rumah','bungkus',21000,18500,10),
  ('P035','Shampo Sunsilk 70ml','Kebutuhan Rumah','pcs',9000,7500,12),
  ('P036','Pasta Gigi Close Up 100g','Kebutuhan Rumah','pcs',11000,9000,10),
  ('P037','Sikat Gigi Formula','Kebutuhan Rumah','pcs',6000,4500,12),
  ('P038','Tisu Gulung 250 lbr','Kebutuhan Rumah','roll',7000,5500,12),
  ('P039','Gas LPG 3kg','Kebutuhan Rumah','tabung',22000,19000,6),
  ('P040','Pembalut Charm 8s','Kebutuhan Rumah','bungkus',8500,7000,12)
) as v(sku, nama, kat, satuan, harga_jual, harga_modal, stok_minimum);

-- Penjualan: ~30 hari, 15–40 transaksi/hari, jam tersebar 06:30–21:00. -------
with cfg as (
  select (now() at time zone 'Asia/Jakarta')::date as hari_ini
), days as (
  select gs::date as tanggal
  from generate_series((select hari_ini from cfg) - 29, (select hari_ini from cfg), interval '1 day') gs
), per_day as (
  select tanggal,
         15 + ((extract(day from tanggal)::int * 7 + extract(month from tanggal)::int * 3) % 26) as jml
  from days
), slots as (
  select p.tanggal, k,
         (p.tanggal + time '06:30'
           + make_interval(mins => ((k - 1) * 870 / p.jml)::int)) at time zone 'Asia/Jakarta' as created_at
  from per_day p, generate_series(1, p.jml) k
), sale as (
  select s.tanggal, s.created_at,
         row_number() over (order by s.created_at) as idx,
         row_number() over (partition by s.tanggal order by s.created_at) as urut,
         (select hari_ini from cfg) as hari_ini
  from slots s
), picked as (
  select s.idx, s.urut, s.tanggal, s.created_at,
         case
           when s.tanggal = s.hari_ini and s.urut <= 2 then 'kasbon'
           when s.tanggal = s.hari_ini - 1 and s.urut = 1 then 'kasbon'
           else (array['tunai','tunai','qris','tunai','transfer','tunai','debit','tunai','qris','tunai'])
                  [1 + ((s.urut + extract(day from s.tanggal)::int) % 10)]
         end as metode,
         'b0000000-0000-4000-8000-' || lpad(s.idx::text, 12, '0') as id
  from sale s
), lines as (
  select pk.id as sale_id, pk.idx, kk,
         pr.id as produk_id, pr.nama, pr.sku, pr.harga_jual, pr.harga_modal,
         1 + ((pk.idx + kk * 3 + extract(day from pk.tanggal)::int) % 3) as qty
  from picked pk
  cross join lateral generate_series(
    1, 1 + ((pk.idx * 7 + extract(day from pk.tanggal)::int) % 3)
       + case when pk.metode = 'kasbon' then 2 else 0 end
  ) as kk
  join products pr
    on pr.sku = 'P' || lpad((1 + ((pk.idx * 37 + kk * 11
                                   + extract(day from pk.tanggal)::int * 5) % 40))::text, 3, '0')
), agg as (
  select sale_id, sum(harga_jual * qty)::int as subtotal, sum(qty)::int as jumlah_item
  from lines group by sale_id
), fin as (
  select pk.id, pk.idx, pk.urut, pk.tanggal, pk.created_at, pk.metode,
         a.subtotal, a.jumlah_item,
         case pk.metode
           when 'tunai' then a.subtotal + (5000 - a.subtotal % 5000) % 5000
           when 'kasbon' then 0
           else a.subtotal
         end as dibayar
  from picked pk join agg a on a.sale_id = pk.id
), ins_sales as (
  insert into sales (id, no_struk, idempotency_key, tanggal, created_at, jumlah_item,
                     subtotal, diskon, ppn_persen, ppn_nominal, total, metode, dibayar,
                     kembalian, pelanggan_id, kasir, catatan)
  select f.id,
         'TP-' || to_char(f.tanggal, 'YYYYMMDD') || '-' || lpad(f.urut::text, 4, '0'),
         '9' || substr(f.id, 2),
         f.tanggal, f.created_at, f.jumlah_item, f.subtotal,
         0, 0, 0, f.subtotal, f.metode, f.dibayar,
         case when f.metode = 'tunai' then f.dibayar - f.subtotal else 0 end,
         case when f.metode = 'kasbon'
              then 'a2000000-0000-4000-8000-' || lpad((3 + f.idx % 3)::text, 12, '0')
              when f.idx % 3 = 0
              then 'a2000000-0000-4000-8000-' || lpad((1 + (f.idx / 3) % 6)::text, 12, '0') end,
         'pemilik', ''
  from fin f
  returning id
), ins_lines as (
  insert into sale_lines (id, sale_id, produk_id, nama_produk, sku, qty, harga_jual, harga_modal, subtotal)
  select 'c0000000-0000-4000-8000-' || lpad(l.idx::text, 8, '0') || lpad(l.kk::text, 4, '0'),
         l.sale_id, l.produk_id, l.nama, l.sku, l.qty, l.harga_jual, l.harga_modal,
         l.harga_jual * l.qty
  from lines l
  returning id
)
select (select count(*) from ins_sales) as penjualan, (select count(*) from lines) as baris;

-- Pergerakan 'keluar' satu per baris penjualan. ------------------------------
insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan, created_at)
select 'f1000000-0000-4000-8000-' || lpad(row_number() over (order by s.created_at, l.id)::text, 12, '0'),
       l.produk_id, 'keluar', -l.qty, 0, 'penjualan', l.sale_id, '', s.created_at
from sale_lines l
join sales s on s.id = l.sale_id;

-- Kas masuk: hanya uang fisik yang masuk drawer (architecture §9.1):
-- penjualan tunai sebesar `total`, kasbon dengan DP sebesar `dibayar`.
insert into kas_entries (id, tanggal, created_at, arah, kategori, nominal, ref_type, ref_id, keterangan)
select 'e0000000-0000-4000-8000-' || lpad(row_number() over (order by s.created_at)::text, 12, '0'),
       s.tanggal, s.created_at, 'masuk', 'penjualan',
       case when s.metode = 'tunai' then s.total else s.dibayar end,
       'penjualan', s.id, 'Penjualan ' || s.no_struk
from sales s
where s.metode = 'tunai' or (s.metode = 'kasbon' and s.dibayar > 0);

-- Kulakan: 2 pembelian, masuk + satu kas keluar masing-masing. ---------------
insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, harga_modal_satuan, ref_type, ref_id, keterangan, created_at)
select 'f2000000-0000-4000-8000-' || lpad(row_number() over (order by v.sku)::text, 12, '0'),
       p.id, 'masuk', v.qty, 0, p.harga_modal, 'kulakan',
       'd4000000-0000-4000-8000-000000000001', 'Kulakan awal bulan',
       (now() at time zone 'Asia/Jakarta')::date - 30 + time '06:00' at time zone 'Asia/Jakarta'
from (values ('P001',20),('P005',30),('P010',300),('P011',240),('P021',240),
             ('P022',300),('P026',400),('P027',240),('P031',30),('P033',72)) v(sku, qty)
join products p on p.sku = v.sku;

insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, harga_modal_satuan, ref_type, ref_id, keterangan, created_at)
select 'f3000000-0000-4000-8000-' || lpad(row_number() over (order by v.sku)::text, 12, '0'),
       p.id, 'masuk', v.qty, 0, p.harga_modal, 'kulakan',
       'd4000000-0000-4000-8000-000000000002', 'Kulakan mingguan',
       (now() at time zone 'Asia/Jakarta')::date - 10 + time '06:15' at time zone 'Asia/Jakarta'
from (values ('P003',48),('P009',36),('P012',120),('P018',36),('P023',24),
             ('P024',48),('P034',20),('P038',36)) v(sku, qty)
join products p on p.sku = v.sku;

insert into kas_entries (id, tanggal, created_at, arah, kategori, nominal, ref_type, ref_id, keterangan, idempotency_key)
select 'e4000000-0000-4000-8000-000000000001',
       (now() at time zone 'Asia/Jakarta')::date - 30,
       (now() at time zone 'Asia/Jakarta')::date - 30 + time '06:05' at time zone 'Asia/Jakarta',
       'keluar', 'kulakan', sum(m.qty_delta * m.harga_modal_satuan)::int, 'kulakan',
       'd4000000-0000-4000-8000-000000000001', 'Kulakan awal bulan',
       'd4000000-0000-4000-8000-000000000001'
from stock_movements m
where m.ref_type = 'kulakan' and m.ref_id = 'd4000000-0000-4000-8000-000000000001';

insert into kas_entries (id, tanggal, created_at, arah, kategori, nominal, ref_type, ref_id, keterangan, idempotency_key)
select 'e4000000-0000-4000-8000-000000000002',
       (now() at time zone 'Asia/Jakarta')::date - 10,
       (now() at time zone 'Asia/Jakarta')::date - 10 + time '06:20' at time zone 'Asia/Jakarta',
       'keluar', 'kulakan', sum(m.qty_delta * m.harga_modal_satuan)::int, 'kulakan',
       'd4000000-0000-4000-8000-000000000002', 'Kulakan mingguan',
       'd4000000-0000-4000-8000-000000000002'
from stock_movements m
where m.ref_type = 'kulakan' and m.ref_id = 'd4000000-0000-4000-8000-000000000002';

-- Kasbon: 3 penjualan kasbon (2 dicicil, 1 lunas) + 1 kasbon dihapuskan. -----
insert into kasbons (id, pelanggan_id, sale_id, nominal_awal, sisa, status, jatuh_tempo, keterangan, created_at)
select 'd1000000-0000-4000-8000-' || lpad(row_number() over (order by s.created_at)::text, 12, '0'),
       s.pelanggan_id, s.id, s.total, s.total, 'aktif',
       s.tanggal + 30, 'Kasbon ' || s.no_struk, s.created_at
from sales s
where s.metode = 'kasbon';

insert into kas_entries (id, tanggal, created_at, arah, kategori, nominal, ref_type, ref_id, keterangan)
select 'e1000000-0000-4000-8000-' || lpad(row_number() over (order by p.created_at)::text, 12, '0'),
       ((p.created_at + interval '2 hours') at time zone 'Asia/Jakarta')::date,
       p.created_at + interval '2 hours',
       'masuk', 'kasbon_pelunasan', p.bayar, 'kasbon_pelunasan', p.id, 'Pelunasan kasbon'
from (
  select kb.id, kb.nominal_awal, kb.created_at,
         case when s.tanggal < c.hari_ini then kb.nominal_awal
              else greatest(500, ((kb.nominal_awal * 2 / 5) / 500) * 500) end as bayar
  from kasbons kb
  join sales s on s.id = kb.sale_id
  cross join (select (now() at time zone 'Asia/Jakarta')::date as hari_ini) c
) p;

insert into kasbon_payments (id, kasbon_id, nominal, tanggal, kas_entry_id, keterangan, idempotency_key, created_at)
select 'e2000000-0000-4000-8000-' || lpad(row_number() over (order by p.created_at)::text, 12, '0'),
       p.id, p.bayar,
       ((p.created_at + interval '2 hours') at time zone 'Asia/Jakarta')::date,
       'e1000000-0000-4000-8000-' || lpad(row_number() over (order by p.created_at)::text, 12, '0'),
       '', 'p-' || substr(p.id, 2), p.created_at + interval '2 hours'
from (
  select kb.id, kb.nominal_awal, kb.created_at,
         case when s.tanggal < c.hari_ini then kb.nominal_awal
              else greatest(500, ((kb.nominal_awal * 2 / 5) / 500) * 500) end as bayar
  from kasbons kb
  join sales s on s.id = kb.sale_id
  cross join (select (now() at time zone 'Asia/Jakarta')::date as hari_ini) c
) p;

update kasbons kb
   set sisa = kb.nominal_awal - p.bayar,
       status = case when kb.nominal_awal - p.bayar = 0 then 'lunas' else 'aktif' end
from (
  select kb.id, kb.nominal_awal,
         case when s.tanggal < c.hari_ini then kb.nominal_awal
              else greatest(500, ((kb.nominal_awal * 2 / 5) / 500) * 500) end as bayar
  from kasbons kb
  join sales s on s.id = kb.sale_id
  cross join (select (now() at time zone 'Asia/Jakarta')::date as hari_ini) c
) p
where p.id = kb.id;

insert into kasbons (id, pelanggan_id, sale_id, nominal_awal, sisa, status, jatuh_tempo, keterangan, created_at)
values ('d1000000-0000-4000-8000-0000000000ff', 'a2000000-0000-4000-8000-000000000005', null,
        150000, 150000, 'dihapuskan',
        (now() at time zone 'Asia/Jakarta')::date - 20,
        'Kasbon lama Bu Endang (dihapuskan)',
        (now() at time zone 'Asia/Jakarta')::date - 50 + time '10:00' at time zone 'Asia/Jakarta');

-- Kas manual: 1 setoran modal, 2 pengeluaran. --------------------------------
insert into kas_entries (id, tanggal, created_at, arah, kategori, nominal, ref_type, keterangan, idempotency_key)
values
  ('e3000000-0000-4000-8000-000000000001', (now() at time zone 'Asia/Jakarta')::date - 30,
   (now() at time zone 'Asia/Jakarta')::date - 30 + time '05:30' at time zone 'Asia/Jakarta',
   'masuk', 'modal', 1000000, 'manual', 'Setoran modal awal', 'e3000000-0000-4000-8000-000000000001'),
  ('e3000000-0000-4000-8000-000000000002', (now() at time zone 'Asia/Jakarta')::date - 15,
   (now() at time zone 'Asia/Jakarta')::date - 15 + time '16:00' at time zone 'Asia/Jakarta',
   'keluar', 'operasional', 50000, 'manual', 'Bayar listrik', 'e3000000-0000-4000-8000-000000000002'),
  ('e3000000-0000-4000-8000-000000000003', (now() at time zone 'Asia/Jakarta')::date - 5,
   (now() at time zone 'Asia/Jakarta')::date - 5 + time '17:30' at time zone 'Asia/Jakarta',
   'keluar', 'operasional', 25000, 'manual', 'Beli plastik & kantong', 'e3000000-0000-4000-8000-000000000003');

-- Stok awal: satu pergerakan 'awal' per produk, dibuat setelah penjualan supaya
-- stok akhir tiap produk jatuh di angka yang masuk akal (target - lihat di
-- bawah). Pergerakan ini bertanggal paling awal, jadi urutan ledgernya benar.
-- Target: 3 produk sengaja di bawah stok minimum, sisanya sehat.
insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan, created_at)
select 'f0000000-0000-4000-8000-' || lpad(row_number() over (order by p.sku)::text, 12, '0'),
       p.id, 'masuk', t2.target + t.keluar - t.masuk, 0, 'awal', p.id, 'Stok awal',
       (now() at time zone 'Asia/Jakarta')::date - 31 + time '08:00'
         at time zone 'Asia/Jakarta'
from products p
cross join lateral (
  select coalesce(-sum(m.qty_delta) filter (where m.jenis = 'keluar'), 0)::int as keluar,
         coalesce(sum(m.qty_delta) filter (where m.jenis = 'masuk'), 0)::int as masuk
  from stock_movements m where m.produk_id = p.id
) t
cross join lateral (
  select case when p.sku in ('P005', 'P033', 'P040') then p.stok_minimum - 2
              else p.stok_minimum + 12 + (substr(p.sku, 2)::int * 7 % 40) end as target
) t2(target)
where t2.target + t.keluar - t.masuk > 0;

-- Opname: 2 koreksi, membawa 2 produk ke stok 0 (habis). --------------------
with cur as (
  select p.id, p.sku, coalesce(sum(m.qty_delta), 0) as ledger
  from products p
  left join stock_movements m on m.produk_id = p.id
  where p.sku in ('P010', 'P021')
  group by p.id, p.sku
), d as (
  select id, sku, 0 - ledger as delta from cur where ledger <> 0
)
insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan, created_at)
select 'f4000000-0000-4000-8000-' || lpad(row_number() over (order by sku)::text, 12, '0'),
       id, 'koreksi', delta, 0, 'opname', 'd2000000-0000-4000-8000-000000000001',
       'Opname: barang habis',
       (now() at time zone 'Asia/Jakarta')::date + time '21:00' at time zone 'Asia/Jakarta'
from d;

-- Pergerakan: isi stok_setelah berjalan, lalu samakan cache produk. ----------
update stock_movements m
   set stok_setelah = r.run
from (
  select id, sum(qty_delta) over (partition by produk_id order by created_at, id) as run
  from stock_movements
) r
where m.id = r.id;

update products p
   set stok = coalesce((select sum(m.qty_delta) from stock_movements m where m.produk_id = p.id), 0),
       updated_at = now();

-- Penomoran struk: counter per tanggal sama dengan jumlah struk hari itu. ----
insert into doc_counters (kunci, nilai)
select 'struk:' || to_char(tanggal, 'YYYY-MM-DD'), count(*)::int
from sales
group by tanggal;

-- Tutup kas: kemarin dan kemarin lusa. --------------------------------------
insert into kas_closures (id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan, created_at)
select 'd3000000-0000-4000-8000-' || lpad(v.n::text, 12, '0'),
       v.tgl, b.saldo, b.saldo - 2000, -2000, 'Selisih kas kecil',
       v.tgl + time '21:30' at time zone 'Asia/Jakarta'
from (values (1, (now() at time zone 'Asia/Jakarta')::date - 1),
             (2, (now() at time zone 'Asia/Jakarta')::date - 2)) v(n, tgl)
cross join lateral (
  select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as saldo
  from kas_entries where tanggal <= v.tgl
) b;

