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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordUlang, setPasswordUlang] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const namaRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const passwordUlangRef = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;

    const nextErrors: Record<string, string> = {};
    if (namaToko.trim().length === 0) nextErrors.namaToko = "Nama toko wajib diisi.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = "Email tidak valid.";
    if (password.length < 6) nextErrors.password = "Kata sandi minimal 6 karakter.";
    if (passwordUlang !== password) nextErrors.passwordUlang = "Kata sandi tidak cocok.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      // AC: the first invalid field receives focus on submit.
      if (nextErrors.namaToko) namaRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else if (nextErrors.password) passwordRef.current?.focus();
      else passwordUlangRef.current?.focus();
      return;
    }

    setPending(true);
    try {
      const payload = { namaToko: namaToko.trim(), email: email.trim(), password, passwordUlang };
      const result = await setupShop(payload);
      if (!result.ok) {
        setErrors({ ...(result.fieldErrors ?? {}), form: result.error });
        return;
      }
      router.replace("/");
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
          <legend className="mb-1 text-base font-medium text-ink">Akun pemilik</legend>
          <Field label="Email" htmlFor="email" required error={errors.email}>
            <Input
              id="email"
              ref={emailRef}
              type="email"
              size={40}
              inputMode="email"
              autoComplete="email"
              maxLength={120}
              value={email}
              disabled={pending}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Kata sandi" htmlFor="password" required error={errors.password} hint="Minimal 6 karakter.">
            <Input
              id="password"
              ref={passwordRef}
              type="password"
              size={40}
              autoComplete="new-password"
              maxLength={72}
              value={password}
              disabled={pending}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Ulangi kata sandi" htmlFor="passwordUlang" required error={errors.passwordUlang}>
            <Input
              id="passwordUlang"
              ref={passwordUlangRef}
              type="password"
              size={40}
              autoComplete="new-password"
              maxLength={72}
              value={passwordUlang}
              disabled={pending}
              onChange={(e) => setPasswordUlang(e.target.value)}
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
          Email dan kata sandi dipakai untuk masuk sebagai pemilik. Bisa diubah nanti di Pengaturan.
        </p>
      </form>
    </section>
  );
}
