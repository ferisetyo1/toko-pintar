"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { setupShop } from "@/app/actions/setup";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function SetupForm() {
  const router = useRouter();
  const [namaToko, setNamaToko] = useState("");
  const [pin, setPin] = useState("");
  const [pinUlang, setPinUlang] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const namaRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  const pinUlangRef = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;

    const nextErrors: Record<string, string> = {};
    if (namaToko.trim().length === 0) nextErrors.namaToko = "Nama toko wajib diisi.";
    if (!/^\d{4,6}$/.test(pin)) nextErrors.pin = "PIN terdiri dari 4–6 angka.";
    if (pinUlang !== pin) nextErrors.pinUlang = "PIN tidak cocok.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      // AC: the first invalid field receives focus on submit.
      if (nextErrors.namaToko) namaRef.current?.focus();
      else if (nextErrors.pin) pinRef.current?.focus();
      else pinUlangRef.current?.focus();
      return;
    }

    setPending(true);
    try {
      const payload = { namaToko: namaToko.trim(), pin, pinUlang };
      const result = await setupShop(payload);
      if (!result.ok) {
        setErrors({ ...(result.fieldErrors ?? {}), form: result.error });
        return;
      }
      router.replace("/masuk");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-8">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <header>
          <h1 className="text-md font-semibold text-ink">Siapkan toko</h1>
          <p className="text-xs text-ink-muted">Sekali saja, sebelum mulai berjualan.</p>
        </header>

        <Field label="Nama toko" htmlFor="namaToko" required error={errors.namaToko}>
          <Input
            id="namaToko"
            ref={namaRef}
            size={40}
            autoFocus
            autoComplete="organization"
            value={namaToko}
            maxLength={80}
            disabled={pending}
            onChange={(e) => setNamaToko(e.target.value)}
          />
        </Field>

        <fieldset className="flex flex-col gap-3 border-0 p-0">
          <legend className="mb-1 text-base font-medium text-ink">PIN</legend>
          <Field label="PIN" htmlFor="pin" required error={errors.pin} hint="4–6 angka">
            <Input
              id="pin"
              ref={pinRef}
              type="password"
              size={40}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="new-password"
              value={pin}
              disabled={pending}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="tracking-[0.4em]"
            />
          </Field>
          <Field label="Ulangi PIN" htmlFor="pinUlang" required error={errors.pinUlang}>
            <Input
              id="pinUlang"
              ref={pinUlangRef}
              type="password"
              size={40}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="new-password"
              value={pinUlang}
              disabled={pending}
              onChange={(e) => setPinUlang(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </Field>
        </fieldset>

        {errors.form ? (
          <p role="alert" className="text-xs text-danger-ink">
            {errors.form}
          </p>
        ) : null}

        <Button type="submit" variant="primary" size="lg" full loading={pending}>
          Simpan &amp; mulai
        </Button>

        <p className="text-xs text-ink-muted">
          PIN dipakai semua orang di toko ini. Bisa diubah nanti di Pengaturan.
        </p>
      </form>
    </section>
  );
}
