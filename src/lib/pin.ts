// lib/pin — PIN crypto only: no Next.js, no DB, so DB tests can hash and verify
// a PIN without booting a request context (ADR 0005).
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  opts: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 128 * SCRYPT_N * SCRYPT_R * 2

const SECRET = process.env.AUTH_SECRET as string

export const PIN_RE = /^\d{4,6}$/

const fromB64url = (s: string): Buffer => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')

/** `scrypt$N$r$p$salt-b64$hash-b64`. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scrypt(pin, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  })
  return ['scrypt', SCRYPT_N, SCRYPT_R, SCRYPT_P, salt.toString('base64'), hash.toString('base64')].join('$')
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false
  const expected = fromB64url(parts[5])
  let actual: Buffer
  try {
    actual = await scrypt(pin, fromB64url(parts[4]), expected.length, {
      N,
      r,
      p,
      maxmem: 128 * N * r * 2,
    })
  } catch {
    return false
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** `HMAC-SHA256(AUTH_SECRET, 'pin:'||pin)` in hex: an indexed lookup, not a scan. */
export function pinIndexOf(pin: string): string {
  return createHmac('sha256', SECRET).update(`pin:${pin}`).digest('hex')
}
