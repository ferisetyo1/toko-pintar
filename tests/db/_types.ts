// `lib<T>()` returns `any`; these aliases give the DB tests real types for the
// two modules whose return values the assertions touch.
export type Checkout = typeof import('../../src/lib/sales-checkout.ts')
export type VoidMod = typeof import('../../src/lib/sales-void.ts')
export type StockMod = typeof import('../../src/lib/stock.ts')
export type KasMod = typeof import('../../src/lib/kas.ts')
export type KasbonMod = typeof import('../../src/lib/kasbon.ts')
export type DateMod = typeof import('../../src/lib/date.ts')
export type ReceiptMod = typeof import('../../src/lib/receipt.ts')
export type UsersMod = typeof import('../../src/lib/users.ts')
export type PasswordMod = typeof import('../../src/lib/password.ts')
export type ProductsMod = typeof import('../../src/lib/products.ts')
export type PromosMod = typeof import('../../src/lib/promos.ts')
