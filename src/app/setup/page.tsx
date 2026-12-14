import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Siapkan toko" };

/** First run only: gated on the settings row, so there is no static shell. */
export const instant = false;

export default async function SetupPage() {
  const settings = await getSettings();
  if (settings) notFound();

  return (
    <main className="flex min-h-dvh justify-center bg-bg px-5 pt-[12vh] pb-8">
      <div className="w-full max-w-[360px]">
        <SetupForm />
      </div>
    </main>
  );
}
