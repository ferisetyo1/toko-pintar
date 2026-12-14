# 0002 — One shop PIN, one signed session cookie, no per-user accounts

**Status:** accepted
**Date:** 2026-12-14
**Related:** `.scratch/toko-pintar-pos/architecture.md` §5

## Context

The deployment serves exactly one warung. The device is a counter laptop or tablet
in the shop, used by the owner and one or two staff who change often. The realistic
credential is a short numeric PIN typed at shift start. Email/password, OAuth and
per-staff accounts all add onboarding the owner will not do, and a `toko_id` on
every table would double the schema for a feature that is out of scope.

At the same time, every route must be closed to a stranger who picks up the device,
and server actions are reachable by direct POST.

## Decision

- **Single tenant, hard-coded.** One `app_settings` row with PK `'toko'`. No
  `shop_id`/`toko_id` columns anywhere. A second shop is a second deployment.
- **One PIN** (4–6 digits) stored as `scrypt$N$r$p$salt$hash` (`node:crypto`,
  `N=16384, r=8, p=1`) and verified with `timingSafeEqual`. Changing it requires
  the current PIN.
- **Stateless session:** `tp_session` cookie =
  `base64url(payload).base64url(HMAC-SHA256(payload, AUTH_SECRET))`, payload
  `{ v: 1, iat, exp, actor }`, `exp = iat + 12h`, `HttpOnly`, `SameSite=Lax`,
  `Secure` outside dev, `Path=/`. No session table, no refresh rotation.
- **Authorization is authentication.** One actor label from
  `app_settings.kasir_nama` is written into `sales.kasir` and the void/close
  records. The columns exist so per-staff PINs become possible without a migration.
- **Enforcement in three places, one authority:** `proxy.ts` redirects
  optimistically, `(app)/layout.tsx` calls `requireSession()`, and **every server
  action** re-checks the session before doing anything.
- First-run setup is open only while the `app_settings` row is absent; the insert
  itself is `WHERE NOT EXISTS`, so the check cannot be raced.
- Login throttle: 5 failures / 5 minutes per IP, in memory in the function
  instance.

## Consequences

- **Audit attribution is per shop, not per person.** Every sale, void and close
  looks like the same operator. Accepted: the alternative (staff accounts) is
  explicitly out of scope, and the append-only ledgers plus `void_alasan`/`void_at`
  still explain *what* happened.
- Compromising the PIN compromises the shop, and the session lives up to 12h with
  no idle lock. Accepted for a counter device (settled comment).
- Rotating `AUTH_SECRET` logs everyone out; that is the emergency lever, and it is
  the reason the app refuses to boot without it.
- The throttle is per instance and resets on redeploy. If this ever runs
  multi-instance, a `pin_attempts` table replaces the `Map` — no other change.
- No password reset, no email, no account recovery: a lost PIN means editing
  `app_settings.pin_hash` from the database console. Accepted for one shop.

## Alternatives rejected

- **Per-staff accounts/roles:** needs a staff table, onboarding UI and a permission
  model for a shop with two people; out of scope in the spec.
- **DB-backed sessions:** an extra table and a read on every request, to gain
  immediate revocation nobody asked for. The HMAC cookie expires in 12h.
- **NextAuth/Auth.js:** OAuth-shaped; no provider exists here and a PIN is not a
  password.
- **Middleware-only enforcement:** Next's own documentation is explicit that proxy
  is an optimistic check, not an authorization solution, and server actions bypass
  it as a UI gate.
