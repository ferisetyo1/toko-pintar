// Loads the app's TypeScript modules from `tests/` without a build step.
//
// Two problems this solves, both from running `node --test` instead of a
// bundler:
//   1. `src/lib/*.ts` imports are extensionless (`./db`) — see resolve-ts.mjs.
//   2. `src/lib/db.ts` throws at import when DATABASE_URL/AUTH_SECRET are unset.
//      A static import would therefore break the calc-only run, so every DB
//      module is loaded lazily, after the caller has decided it wants one.
import { register } from 'node:module'

register(new URL('./resolve-ts.mjs', import.meta.url))

/** A module under `src/lib/`, imported lazily so a missing env cannot throw early. */
export async function lib<T>(nama: string): Promise<T> {
  return (await import(`../../src/lib/${nama}.ts`)) as T
}
