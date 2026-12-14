# Glossary

Vocabulary used by agents, specs, tickets, and code in this repo. Code
identifiers stay in English; user-facing copy is Indonesian.

| Term | Meaning |
| ---- | ------- |
| **Toko** | The single shop this deployment serves. One tenant per deployment. |
| **Produk** | A sellable item with SKU, sell price (`harga_jual`), cost price (`harga_modal`), unit, and current **stok**. |
| **Stok** | Quantity on hand for a produk. Changed only by stock movements, never edited ad hoc outside an adjustment. |
| **Pergerakan stok** | An append-only stock movement: `masuk` (restock/purchase), `keluar` (sale), `koreksi` (manual adjustment, opname). |
| **Kulakan** | A purchase of stock from a supplier. Creates a `masuk` movement and a kas `keluar` entry. |
| **Kasir** | (a) the register screen where a sale is composed, (b) the staff role operating it. |
| **Transaksi / Penjualan** | A completed sale: line items, discount, total, payment method, cashier, timestamp. Identified by `no_struk`. |
| **Pembayaran** | The payment step of a sale. Methods: `tunai`, `qris`, `transfer`, `debit`. `qris`/`transfer`/`debit` are recorded, not processed — there is no payment gateway. |
| **Kembalian** | Change owed to the customer on a `tunai` payment. |
| **Kas** | The shop's cash book: every `masuk` and `keluar` of money, whether or not it came from a sale. |
| **Kasbon** | A sale or manual debt owed by a named pelanggan. Settled by partial or full payments that land in kas. |
| **Pelanggan** | A named customer, optional on a sale, required for a kasbon. |
| **Laporan** | Read-only aggregates: sales per day, gross profit (`omzet − HPP`), top produk, kas balance. |
| **HPP** | Cost of goods sold, computed from `harga_modal` at sale time and frozen on the sale line. |
| **Opname** | Physical stock count that produces a `koreksi` movement to reconcile recorded stok. |
| **PIN** | 4–6 digit staff login credential. Session is an HMAC-signed cookie. |
