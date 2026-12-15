import { createHmac, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { hashPin, pinIndexOf, verifyPin, PIN_RE } from './pin'
import { can, type Area, type Role } from './roles'
import { getSessionUser, type SessionUser } from './users'

// The PIN primitives live in lib/pin so DB tests can use them without Next.js.
export { hashPin, pinIndexOf, verifyPin, PIN_RE }

export const SESSION_COOKIE = 'tp_session'
export const SESSION_TTL_SEC = 12 * 60 * 60

export interface Session {
  v: 2
  iat: number
  /** Unix seconds. Absolute: no refresh, no sliding window. */
  exp: number
  /** `users.id`. The role is never in the cookie. */
  uid: string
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
    if (raw.v !== 2) return null
    if (typeof raw.iat !== 'number' || typeof raw.exp !== 'number') return null
    if (typeof raw.uid !== 'string' || !raw.uid) return null
    if (raw.exp <= Math.floor(Date.now() / 1000)) return null
    return { v: 2, iat: raw.iat, exp: raw.exp, uid: raw.uid }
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

/**
 * The real gate: `(app)/layout.tsx`, `(kasir)/layout.tsx`, `(print)/layout.tsx`
 * and every guarded server action call this. One user read per request, shared
 * by layout and page through `cache()`.
 */
export async function requireSession(): Promise<SessionUser> {
  const session = await getSession()
  if (!session) redirect('/masuk')
  const user = await loadUser(session.uid)
  if (!user) {
    await endSession()
    redirect('/masuk')
  }
  return user
}

const loadUser = cache(async (uid: string): Promise<SessionUser | null> => getSessionUser(uid))

/**
 * Page guard. A forbidden area redirects rather than rendering a dead page:
 * `kasir` lands on the register, everyone else on the dashboard, with the
 * reason surfaced by `/kasir?ditolak=1`.
 */
export async function requireAccess(area: Area): Promise<SessionUser> {
  const user = await requireSession()
  if (can(user.role, area)) return user
  if (area === 'dashboard') redirect('/kasir')
  redirect(user.role === 'kasir' ? '/kasir?ditolak=1' : '/')
}

export type RoleCheck = { ok: true; user: SessionUser } | { ok: false; error: string; code: 'TIDAK_BERHAK' }

/**
 * Action guard. Returns instead of throwing so the caller keeps its
 * `{ ok: false }` contract; nothing is written when the role is wrong.
 */
export async function requireRole(...roles: Role[]): Promise<RoleCheck> {
  const user = await requireSession()
  if (roles.includes(user.role)) return { ok: true, user }
  return {
    ok: false,
    error: 'Peran Anda tidak boleh melakukan ini.',
    code: 'TIDAK_BERHAK',
  }
}

export async function startSession(uid: string): Promise<void> {
  const iat = Math.floor(Date.now() / 1000)
  const session: Session = { v: 2, iat, exp: iat + SESSION_TTL_SEC, uid }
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
