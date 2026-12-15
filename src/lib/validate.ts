// lib/validate — hand-written validation primitives (no schema library).
// Actions parse explicitly named fields and build a fresh object; nothing is
// spread into a module call, so unknown keys cannot mass-assign.
import type { ErrorCode } from './db'

export interface ActionFailure {
  ok: false
  /** Human-readable, Indonesian: safe to render directly. */
  error: string
  /** Stable business code the UI may branch on (architecture §3). */
  code?: ErrorCode
  /** Per-field messages, keyed by input name. */
  fieldErrors?: Record<string, string>
}

export type ActionResult<T> = { ok: true; data: T } | ActionFailure

export type Parsed<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string> }

const gagal = (field: string, message: string): Parsed<never> => ({
  ok: false,
  fields: { [field]: message },
})

export function text(
  v: unknown,
  opts: { field: string; max: number; min?: number },
): Parsed<string> {
  if (typeof v !== 'string') return gagal(opts.field, 'Wajib diisi.')
  const value = v.trim()
  const min = opts.min ?? 1
  if (value.length < min) return gagal(opts.field, 'Wajib diisi.')
  if (value.length > opts.max) return gagal(opts.field, `Maksimal ${opts.max} karakter.`)
  return { ok: true, value }
}

export function int(v: unknown, opts: { field: string; min: number; max?: number }): Parsed<number> {
  let value: number
  if (typeof v === 'number') {
    value = v
  } else if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) {
    value = Number(v.trim())
  } else {
    return gagal(opts.field, 'Harus angka bulat.')
  }
  if (!Number.isFinite(value) || !Number.isInteger(value)) return gagal(opts.field, 'Harus angka bulat.')
  if (value < opts.min) return gagal(opts.field, `Minimal ${opts.min}.`)
  if (opts.max !== undefined && value > opts.max) return gagal(opts.field, `Maksimal ${opts.max}.`)
  return { ok: true, value }
}

export function oneOf<T extends string>(
  v: unknown,
  allowed: readonly T[],
  field: string,
): Parsed<T> {
  if (typeof v === 'string' && (allowed as readonly string[]).includes(v)) {
    return { ok: true, value: v as T }
  }
  return gagal(field, `Pilih salah satu: ${allowed.join(', ')}.`)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function uuid(v: unknown, field: string): Parsed<string> {
  if (typeof v !== 'string' || !UUID_RE.test(v)) return gagal(field, 'ID tidak valid.')
  return { ok: true, value: v.toLowerCase() }
}

export function tanggal(v: unknown, field: string): Parsed<string> {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return gagal(field, 'Tanggal harus YYYY-MM-DD.')
  }
  const [y, m, d] = v.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d))
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) {
    return gagal(field, 'Tanggal tidak ada di kalender.')
  }
  return { ok: true, value: v }
}

export function email(v: unknown, field: string): Parsed<string> {
  if (typeof v !== 'string') return gagal(field, 'Email wajib diisi.')
  const value = v.trim().toLowerCase()
  if (value.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return gagal(field, 'Email tidak valid.')
  }
  return { ok: true, value }
}

export function password(v: unknown, field: string): Parsed<string> {
  if (typeof v !== 'string' || v.length < 6 || v.length > 72) {
    return gagal(field, 'Kata sandi harus 6–72 karakter.')
  }
  return { ok: true, value: v }
}

/** Merge per-field failures from a sequence of parses into one map. */
export function fieldsOf(...results: Parsed<unknown>[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of results) if (!r.ok) Object.assign(out, r.fields)
  return out
}
