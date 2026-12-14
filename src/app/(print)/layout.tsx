import './print.css'
import { requireSession } from '@/lib/auth'

/**
 * The receipt route group: no shell, no sidebar, no top bar (architecture §9.3).
 * It does not inherit the `(app)` guard, so the session check lives here and is
 * the layout's first statement.
 */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireSession()
  return <>{children}</>
}
