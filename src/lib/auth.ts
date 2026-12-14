// lib/auth — PIN crypto, the signed session cookie, and the login throttle.
// Owns no DB: the settings row (and the PIN hash) belongs to lib/settings.
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  opts: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>

export const SESSION_COOKIE = 'tp_session'
export const SESSION_TTL_SEC = 12 * 60 * 60

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 128 * SCRYPT_N * SCRYPT_R * 2

export const PIN_RE = /^\d{4,6}$/

export interface Session {
  v: 1
  iat: number
  /** Unix seconds. Absolute: no refresh, no sliding window. */
  exp: number
  actor: string
}

const secret = process.env.AUTH_SECRET
if (!secret) {
  throw new Error('AUTH_SECRET belum diisi. Lihat .env.example.')
}
const SECRET = secret

const b64url = (buf: Buffer | string): string =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const fromB64url = (s: string): Buffer => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')

const mac = (payloadB64: string): string =>
  b64url(createHmac('sha256', SECRET).update(payloadB64).digest())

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

function encodeSession(session: Session): string {
  const payload = b64url(JSON.stringify(session))
  return `${payload}.${mac(payload)}`
}

function decodeSession(token: string): Session | null {
  const dot = token.indexOf('.')
  if (dot < 1) return null
  const payload = token.slice(0, dot)
  const signature = token.slice(dot + 1)
  if (!payload || !signature) return null
  const expected = mac(payload)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const raw = JSON.parse(fromB64url(payload).toString('utf8')) as Partial<Session>
    if (raw.v !== 1) return null
    if (typeof raw.iat !== 'number' || typeof raw.exp !== 'number') return null
    if (typeof raw.actor !== 'string') return null
    if (raw.exp <= Math.floor(Date.now() / 1000)) return null
    return { v: 1, iat: raw.iat, exp: raw.exp, actor: raw.actor }
  } catch {
    return null
  }
}

/** HMAC-only check. No cookie API, no DB: safe for `src/proxy.ts`. */
export function verifySessionToken(token: string | undefined | null): Session | null {
  if (!token) return null
  return decodeSession(token)
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies()
  return verifySessionToken(store.get(SESSION_COOKIE)?.value)
}

/** The real gate: `(app)/layout.tsx` and every server action call this. */
export async function requireSession(): Promise<Session> {
  const session = await getSession()
  if (!session) redirect('/masuk')
  return session
}

export async function startSession(actor: string): Promise<void> {
  const iat = Math.floor(Date.now() / 1000)
  const session: Session = { v: 1, iat, exp: iat + SESSION_TTL_SEC, actor }
  const store = await cookies()
  store.set(SESSION_COOKIE, encodeSession(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV !== 'development',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  })
}

export async function endSession(): Promise<void> {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

// Throttle: 5 failures / 5 minutes per key, in memory (per instance).
export const THROTTLE_MAX = 5
export const THROTTLE_WINDOW_MS = 5 * 60 * 1000

interface ThrottleEntry {
  count: number
  windowStart: number
}

const attempts = new Map<string, ThrottleEntry>()

function current(key: string): ThrottleEntry | null {
  const entry = attempts.get(key)
  if (!entry) return null
  if (Date.now() - entry.windowStart >= THROTTLE_WINDOW_MS) {
    attempts.delete(key)
    return null
  }
  return entry
}

/** First `x-forwarded-for` hop; Vercel sets it, the client cannot forge the left entry. */
export function throttleKey(req: { headers: Headers }): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return req.headers.get('x-real-ip')?.trim() || 'lokal'
}

export function throttleCheck(key: string): { ok: true } | { ok: false; retryAfterSec: number } {
  const entry = current(key)
  if (!entry || entry.count < THROTTLE_MAX) return { ok: true }
  const sisaMs = entry.windowStart + THROTTLE_WINDOW_MS - Date.now()
  return { ok: false, retryAfterSec: Math.max(1, Math.ceil(sisaMs / 1000)) }
}

/** Records a failure and returns how many attempts are left in this window. */
export function throttleFail(key: string): number {
  const now = Date.now()
  const entry = current(key)
  if (!entry) {
    attempts.set(key, { count: 1, windowStart: now })
    return THROTTLE_MAX - 1
  }
  entry.count += 1
  return Math.max(0, THROTTLE_MAX - entry.count)
}

export function throttleClear(key: string): void {
  attempts.delete(key)
}
