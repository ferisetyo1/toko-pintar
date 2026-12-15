// Create/refresh the three user-testing accounts in the configured database.
// Run: node --env-file=.env.local tests/ui/create-test-users.mjs
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL belum diisi (jalankan dengan --env-file=.env.local).");
}
const sql = neon(process.env.DATABASE_URL);

const ACCOUNTS = [
  { nama: "Pemilik Uji", email: "pemilik.uji@toko.local", role: "pemilik", password: "PemilikUji#2026" },
  { nama: "Admin Uji", email: "admin.uji@toko.local", role: "admin", password: "AdminUji#2026" },
  { nama: "Kasir Demo", email: "kasir.demo@toko.local", role: "kasir", password: "KasirDemo#2026" },
];

function hash(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 128 * 16384 * 8 * 2 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

for (const a of ACCOUNTS) {
  const existing = await sql`select id from users where lower(email) = lower(${a.email})`;
  if (existing.length > 0) {
    await sql`update users
                 set nama = ${a.nama}, role = ${a.role}, password_hash = ${hash(a.password)},
                     arsip = false, updated_at = now()
               where id = ${existing[0].id}`;
  } else {
    await sql`insert into users (id, nama, email, role, password_hash)
              values (${randomUUID()}, ${a.nama}, ${a.email}, ${a.role}, ${hash(a.password)})`;
  }
  console.log(`${a.role.padEnd(7)} ${a.email} / ${a.password}`);
}
