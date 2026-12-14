import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic guard only (ADR 0002). The real check is `requireSession()` inside
 * `(app)/layout.tsx`; this file just spares an unauthenticated visitor a render.
 *
 * `tp_session` = `base64url(payload).base64url(hmacSHA256)` with payload
 * `{ v: 1, iat, exp, actor }` (architecture §1). Verified with Web Crypto so the
 * file stays runnable on either runtime — no `node:crypto`. `lib/auth` exposes
 * `verifySessionToken()` with the same MAC over the encoded payload, but it also
 * imports `node:crypto` and `next/headers`, so the check is inlined here.
 */
const SESSION_COOKIE = "tp_session";
const PUBLIC_PATHS = new Set(["/masuk", "/setup"]);

function b64urlToBytes(value: string): ArrayBuffer | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return buffer;
  } catch {
    return null;
  }
}

async function hmacValid(secret: string, signature: ArrayBuffer, data: BufferSource) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, signature, data);
}

async function sessionValid(token: string, secret: string): Promise<boolean> {
  const [payloadPart, signaturePart] = token.split(".");
  if (!payloadPart || !signaturePart) return false;

  const signature = b64urlToBytes(signaturePart);
  const payloadBytes = b64urlToBytes(payloadPart);
  if (!signature || !payloadBytes) return false;

  const encoder = new TextEncoder();
  const signed =
    (await hmacValid(secret, signature, encoder.encode(payloadPart))) ||
    (await hmacValid(secret, signature, payloadBytes));
  if (!signed) return false;

  try {
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as { exp?: number };
    return typeof payload.exp === "number" && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = process.env.AUTH_SECRET;

  if (token && secret && (await sessionValid(token, secret))) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/masuk";
  url.search = "";
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|map)$).*)",
  ],
};
