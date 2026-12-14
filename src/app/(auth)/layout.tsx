export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh justify-center bg-bg px-5 pt-[12vh] pb-8">
      <div className="w-full max-w-[360px]">{children}</div>
    </main>
  );
}
