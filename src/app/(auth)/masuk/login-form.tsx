"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { login } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Throttle window in lib/auth is 5 minutes; used for the local countdown label. */
const RETRY_SECONDS = 300;

function mmss(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LoginForm({ shopName, next }: { shopName: string; next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (pending || secondsLeft > 0) return;

    const mail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError("Email tidak valid.");
      emailRef.current?.focus();
      return;
    }
    if (password.length < 6) {
      setError("Kata sandi minimal 6 karakter.");
      passwordRef.current?.focus();
      return;
    }

    setPending(true);
    setError(null);
    // `next` rides along so the action can land the operator on the requested page.
    const payload = { email: mail, password, next };
    try {
      const result = await login(payload);
      if (!result.ok) {
        if (result.code === "LOGIN_THROTTLED") setSecondsLeft(RETRY_SECONDS);
        setError(result.error);
        setPassword("");
        passwordRef.current?.focus();
      }
    } finally {
      setPending(false);
    }
  }

  const locked = secondsLeft > 0;

  return (
    <section className="rounded-lg border border-border bg-surface p-8">
      <div className="flex flex-col gap-4">
        <header>
          <h1 className="text-sm font-semibold text-ink">{shopName}</h1>
          <p className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">Masuk</p>
        </header>

        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <Field label="Email" htmlFor="email" error={error ?? undefined}>
            <Input
              id="email"
              ref={emailRef}
              type="email"
              size={40}
              autoFocus
              autoComplete="email"
              inputMode="email"
              maxLength={120}
              disabled={pending || locked}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field
            label="Kata sandi"
            htmlFor="password"
            hint={locked ? `Coba lagi dalam ${mmss(secondsLeft)}` : undefined}
          >
            <Input
              id="password"
              ref={passwordRef}
              type="password"
              size={40}
              autoComplete="current-password"
              maxLength={72}
              disabled={pending || locked}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            full
            loading={pending}
            disabled={locked}
          >
            {locked ? `Tunggu ${mmss(secondsLeft)}` : "Masuk"}
          </Button>
        </form>
      </div>
    </section>
  );
}
