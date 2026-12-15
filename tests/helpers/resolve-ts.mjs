// Node ESM needs a file extension; the app's sources use bundler-style
// extensionless imports (`./db`, `./date`). This resolve hook retries a
// specifier that Node could not find with a `.ts` extension appended, so
// `node --test` can import `src/lib/*.ts` directly without touching the app's
// import style or adding a resolver dependency.
//
// Registered from `tests/helpers/ts.ts`; only `.ts` files under the repo are
// affected, and only when the plain specifier is genuinely missing.
const srcRoot = new URL('../../src/', import.meta.url)

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    return next(new URL(`${specifier.slice(2)}.ts`, srcRoot).href, context)
  }
  try {
    return await next(specifier, context)
  } catch (e) {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND') throw e
    if (!specifier.startsWith('.') || /\.[a-z]+$/i.test(specifier)) throw e
    return next(`${specifier}.ts`, context)
  }
}
