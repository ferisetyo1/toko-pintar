"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./button";
import { Field } from "./field";
import { Input } from "./input";
import { Modal } from "./modal";

export type ConfirmResult = { ok: boolean; message?: string } | void;

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
  requireReason?: { min: number; label?: string; placeholder?: string };
  /** Typed phrase (e.g. no_struk or the formatted amount) the operator must repeat. */
  requirePhrase?: { value: string; label?: string };
  onConfirm: (values: { reason: string; phrase: string }) => Promise<ConfirmResult> | ConfirmResult;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  tone = "danger",
  requireReason,
  requirePhrase,
  onConfirm,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const [phrase, setPhrase] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasonOk = !requireReason || reason.trim().length >= requireReason.min;
  const phraseOk = !requirePhrase || phrase.trim() === requirePhrase.value;
  const canConfirm = reasonOk && phraseOk && !pending;

  function reset() {
    setReason("");
    setPhrase("");
    setError(null);
    setPending(false);
  }

  async function submit() {
    if (!canConfirm) return;
    setPending(true);
    setError(null);
    try {
      const res = await onConfirm({ reason: reason.trim(), phrase: phrase.trim() });
      if (res && !res.ok) setError(res.message ?? "Tindakan gagal. Coba lagi.");
      else {
        reset();
        onOpenChange(false);
      }
    } catch {
      setError("Tindakan gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!pending) {
          reset();
          onOpenChange(false);
        }
      }}
      title={title}
      size={480}
      submitting={pending}
      footer={
        <>
          <Button
            variant="ghost"
            size="lg"
            disabled={pending}
            onClick={() => {
              reset();
              onOpenChange(false);
            }}
          >
            Batal
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            size="lg"
            loading={pending}
            disabled={!canConfirm}
            onClick={submit}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="text-base text-ink">{body}</div>
        {requireReason ? (
          <Field
            label={requireReason.label ?? "Alasan"}
            htmlFor="confirm-reason"
            required
            error={
              reason.length > 0 && !reasonOk
                ? `Minimal ${requireReason.min} karakter`
                : undefined
            }
            hint={`Minimal ${requireReason.min} karakter`}
          >
            <textarea
              id="confirm-reason"
              rows={3}
              value={reason}
              disabled={pending}
              placeholder={requireReason.placeholder}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-base text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
            />
          </Field>
        ) : null}
        {requirePhrase ? (
          <Field
            label={requirePhrase.label ?? `Ketik ${requirePhrase.value} untuk konfirmasi`}
            htmlFor="confirm-phrase"
            error={phrase.length > 0 && !phraseOk ? "Tulisan belum cocok" : undefined}
          >
            <Input
              id="confirm-phrase"
              size={40}
              value={phrase}
              mono
              disabled={pending}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </Field>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
