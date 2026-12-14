"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { login } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Keypad } from "@/components/ui/keypad";

/** Throttle window in lib/auth is 5 minutes; used for the local countdown label. */
const RETRY_SECONDS = 300;

function mmss(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LoginForm({ shopName, next }: { shopName: string; next: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (pending || secondsLeft > 0) return;

    const value = pin.trim();
    if (!/^\d{4,6}$/.test(value)) {
      setError("PIN terdiri dari 4–6 angka.");
      inputRef.current?.focus();
      return;
    }

    setPending(true);
    setError(null);
    // `next` rides along so the action can land the operator on the requested page.
    const payload = { pin: value, next };
    try {
      const result = await login(payload);
      if (!result.ok) {
        if (result.code === "PIN_THROTTLED") setSecondsLeft(RETRY_SECONDS);
        setError(result.error);
        setPin("");
        inputRef.current?.focus();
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
          <Field
            label="PIN"
            htmlFor="pin"
            error={error ?? undefined}
            hint={locked ? `Coba lagi dalam ${mmss(secondsLeft)}` : undefined}
          >
            <Input
              id="pin"
              ref={inputRef}
              type="password"
              size={40}
              autoFocus
              autoComplete="current-password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              disabled={pending || locked}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="text-lg tracking-[0.4em]"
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

        {/* Touch only: keyboard users get Enter (design §6.1). */}
        <div className="[@media(pointer:fine)]:hidden">
          <Keypad
            onDigit={(d) => setPin((p) => (p.length < 6 ? p + d : p))}
            onBackspace={() => setPin((p) => p.slice(0, -1))}
            onClear={() => setPin("")}
            onEnter={() => void submit()}
            disabled={pending || locked}
          />
        </div>
      </div>
    </section>
  );
}
