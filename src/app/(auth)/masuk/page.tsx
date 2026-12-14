import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

/** No meaningful static shell: the card needs the shop name, the session and `next`. */
export const instant = false;

export default async function MasukPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = typeof params.next === "string" ? params.next : "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";

  // Setup creates a session, so an installed shop never sees the PIN card twice.
  const session = await getSession();
  if (session) redirect(next);

  const settings = await getSettings();
  if (!settings) redirect("/setup");

  return (
    <div className="flex flex-col gap-4">
      <LoginForm shopName={settings.namaToko} next={next} />
      <p className="text-center text-2xs text-ink-subtle">Satu toko per instalasi</p>
    </div>
  );
}
