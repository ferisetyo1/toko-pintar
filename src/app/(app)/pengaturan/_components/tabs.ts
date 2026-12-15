// Plain module (no 'use client'): both the server page and the client view read
// the tab list, and a client boundary would not expose these functions to the
// server.
export const TABS = [
  { value: 'toko', label: 'Toko' },
  { value: 'akun', label: 'Akun' },
  { value: 'struk', label: 'Struk' },
  { value: 'data', label: 'Data' },
  { value: 'pengguna', label: 'Pengguna' },
] as const

export type TabId = (typeof TABS)[number]['value']

export function isTab(value: unknown): value is TabId {
  return TABS.some((t) => t.value === value)
}
