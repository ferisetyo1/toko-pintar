import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg px-6 text-center">
      <p className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">404</p>
      <h1 className="text-lg font-semibold text-ink">Halaman tidak ditemukan</h1>
      <p className="max-w-sm text-base text-ink-muted">
        Alamat ini tidak ada atau sudah dipindahkan. Periksa kembali tautannya.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex h-10 items-center rounded-sm border border-primary bg-primary px-4 text-sm font-medium text-ink-inverse hover:bg-primary-hover"
      >
        Kembali ke dashboard
      </Link>
    </main>
  );
}
