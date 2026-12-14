"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { addCustomer, updateCustomer } from "@/app/actions/pelanggan";

export type MemberForm = {
  id: string;
  nama: string;
  telepon: string;
  catatan: string;
};

/** Add and edit share one 440px modal; a `member` prop switches it to edit. */
export function MemberFormModal({
  member,
  onClose,
}: {
  member?: MemberForm;
  onClose: () => void;
}) {
  const router = useRouter();
  const [nama, setNama] = useState(member?.nama ?? "");
  const [telepon, setTelepon] = useState(member?.telepon ?? "");
  const [catatan, setCatatan] = useState(member?.catatan ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    if (pending) return;
    setPending(true);
    setErrors({});
    setMessage(null);
    const res = member
      ? await updateCustomer({ id: member.id, nama, telepon, catatan })
      : await addCustomer({ nama, telepon, catatan });
    setPending(false);
    if (res.ok) {
      router.refresh();
      onClose();
      return;
    }
    if (res.fieldErrors && Object.keys(res.fieldErrors).length > 0) {
      setErrors(res.fieldErrors);
      // AC 4: focus the first field the server rejected.
      const first = ["nama", "telepon", "catatan"].find((k) => res.fieldErrors?.[k]);
      if (first) document.getElementById(`member-${first}`)?.focus();
    } else setMessage(res.error);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={member ? "Edit member" : "Member baru"}
      size={440}
      submitting={pending}
      footer={
        <>
          <Button variant="ghost" size="lg" disabled={pending} onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="primary"
            size="lg"
            loading={pending}
            onClick={() => void submit()}
          >
            Simpan
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="sr-only">{member ? "Edit member" : "Member baru"}</legend>

          <Field label="Nama" htmlFor="member-nama" required error={errors.nama}>
            <Input
              id="member-nama"
              size={40}
              value={nama}
              autoFocus
              maxLength={80}
              disabled={pending}
              invalid={Boolean(errors.nama)}
              onChange={(e) => setNama(e.target.value)}
            />
          </Field>

          <Field
            label="Telepon"
            htmlFor="member-telepon"
            hint="Opsional. Dipakai untuk kirim struk lewat WhatsApp."
            error={errors.telepon}
          >
            <Input
              id="member-telepon"
              size={40}
              type="tel"
              inputMode="tel"
              value={telepon}
              maxLength={25}
              placeholder="0812 3456 7890"
              disabled={pending}
              invalid={Boolean(errors.telepon)}
              onChange={(e) => setTelepon(e.target.value)}
            />
          </Field>

          <Field label="Catatan" htmlFor="member-catatan" error={errors.catatan}>
            <textarea
              id="member-catatan"
              rows={3}
              value={catatan}
              maxLength={300}
              disabled={pending}
              onChange={(e) => setCatatan(e.target.value)}
              className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-base text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
            />
          </Field>
        </fieldset>

        {message ? (
          <p role="alert" className="mt-3 text-xs text-danger-ink">
            {message}
          </p>
        ) : null}
        <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only">
          Simpan
        </button>
      </form>
    </Modal>
  );
}
