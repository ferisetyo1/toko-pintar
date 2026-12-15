"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { savePromo, setPromoAktif } from "@/app/actions/promos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { businessDate, formatTanggal } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import type { Promo, PromoTipe } from "@/lib/promo";

type Editor = null | { mode: "add" } | { mode: "edit"; promo: Promo };

type FormState = {
  nama: string;
  tipe: PromoTipe;
  nilai: string;
  minimalBelanja: string;
  khususMember: boolean;
  mulai: string;
  selesai: string;
  aktif: boolean;
};

const todayJakarta = (): string => businessDate();

function blankForm(): FormState {
  const today = todayJakarta();
  return {
    nama: "",
    tipe: "nominal",
    nilai: "",
    minimalBelanja: "0",
    khususMember: false,
    mulai: today,
    selesai: today,
    aktif: true,
  };
}

function formOf(p: Promo): FormState {
  return {
    nama: p.nama,
    tipe: p.tipe,
    nilai: String(p.nilai),
    minimalBelanja: String(p.minimalBelanja),
    khususMember: p.khususMember,
    mulai: p.mulai,
    selesai: p.selesai,
    aktif: p.aktif,
  };
}

function nilaiLabel(p: Promo): string {
  return p.tipe === "persen" ? `${p.nilai}%` : formatRupiah(p.nilai);
}

export function PromoManager({ promos, today }: { promos: Promo[]; today: string }) {
  const router = useRouter();
  const [editor, setEditor] = useState<Editor>(null);
  const [form, setForm] = useState<FormState>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "danger"; title: string } | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("semua");

  function openAdd() {
    setErrors({});
    setForm(blankForm());
    setEditor({ mode: "add" });
  }

  function openEdit(p: Promo) {
    setErrors({});
    setForm(formOf(p));
    setEditor({ mode: "edit", promo: p });
  }

  function close() {
    if (saving) return;
    setEditor(null);
    setErrors({});
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editor || saving) return;
    setSaving(true);
    setErrors({});
    try {
      const result = await savePromo({
        ...(editor.mode === "edit" ? { id: editor.promo.id } : {}),
        nama: form.nama,
        tipe: form.tipe,
        nilai: Number(form.nilai || 0),
        minimalBelanja: Number(form.minimalBelanja || 0),
        khususMember: form.khususMember,
        mulai: form.mulai,
        selesai: form.selesai,
        aktif: form.aktif,
      });
      if (!result.ok) {
        setErrors({ ...(result.fieldErrors ?? {}), form: result.error });
        return;
      }
      setToast({
        tone: "success",
        title: editor.mode === "add" ? "Promo ditambahkan" : "Promo diperbarui",
      });
      setEditor(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function toggle(p: Promo) {
    if (busyId) return;
    setBusyId(p.id);
    const result = await setPromoAktif({ id: p.id, aktif: !p.aktif });
    setBusyId(null);
    if (!result.ok) {
      setToast({ tone: "danger", title: result.error });
      return;
    }
    setToast({ tone: "success", title: p.aktif ? "Promo dinonaktifkan" : "Promo diaktifkan" });
    router.refresh();
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return promos.filter((p) => {
      if (status === "aktif" && !p.aktif) return false;
      if (status === "nonaktif" && p.aktif) return false;
      if (!term) return true;
      return p.nama.toLowerCase().includes(term);
    });
  }, [promos, q, status]);

  const columns: DataTableColumn<Promo>[] = [
    {
      key: "nama",
      header: "Nama",
      render: (p) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-ink">{p.nama}</span>
          {p.aktif && p.mulai <= today && today <= p.selesai ? (
            <span className="text-2xs text-success-ink">Berlaku hari ini</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "tipe",
      header: "Tipe",
      render: (p) => (
        <span className="tabular-nums">
          {nilaiLabel(p)}
          <span className="ml-1 text-xs text-ink-muted">
            {p.tipe === "persen" ? "dari subtotal" : "potongan"}
          </span>
        </span>
      ),
    },
    {
      key: "minimal",
      header: "Minimal",
      align: "right",
      render: (p) => (p.minimalBelanja > 0 ? formatRupiah(p.minimalBelanja) : "—"),
    },
    {
      key: "khusus",
      header: "Khusus member",
      render: (p) => (p.khususMember ? <Badge tone="info">Member</Badge> : <span className="text-xs text-ink-muted">Semua</span>),
    },
    {
      key: "periode",
      header: "Periode",
      render: (p) => (
        <span className="text-xs whitespace-nowrap text-ink-muted">
          {formatTanggal(p.mulai)} – {formatTanggal(p.selesai)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge tone={p.aktif ? "success" : "neutral"}>{p.aktif ? "Aktif" : "Nonaktif"}</Badge>
      ),
    },
  ];

  const title = editor?.mode === "edit" ? "Ubah promo" : "Promo baru";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-[220px] flex-1 text-sm text-ink-muted">
          Satu promo per transaksi. Promo aktif hanya muncul di kasir bila tanggal hari ini masuk periode.
        </p>
        <Button variant="primary" size="md" onClick={openAdd}>
          Tambah promo
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          aria-label="Cari promo"
          placeholder="Cari nama promo"
          className="w-60 shrink-0"
          value={q}
          onChange={setQ}
        />
        <div className="w-40 shrink-0">
          <label htmlFor="promo-status" className="sr-only">
            Status promo
          </label>
          <Select
            id="promo-status"
            value={status}
            options={[
              { value: "semua", label: "Semua status" },
              { value: "aktif", label: "Aktif" },
              { value: "nonaktif", label: "Nonaktif" },
            ]}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
      </div>

      <div className="rounded-md border border-border bg-surface">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(p) => p.id}
          caption="Daftar promo"
          stickyHeader={false}
          rowHeight={56}
          empty={
            <p className="px-3 py-6 text-center text-sm text-ink-muted">
              {promos.length === 0 ? "Belum ada promo." : "Promo tidak ditemukan."}
            </p>
          }
          rowActions={(p) => (
            <span className="flex items-center justify-end gap-1">
              <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                Ubah
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={busyId === p.id}
                onClick={() => void toggle(p)}
                aria-label={`${p.aktif ? "Nonaktifkan" : "Aktifkan"} ${p.nama}`}
              >
                {p.aktif ? "Nonaktifkan" : "Aktifkan"}
              </Button>
            </span>
          )}
        />
      </div>

      <Modal
        open={editor !== null}
        onClose={close}
        title={title}
        size={440}
        submitting={saving}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="promo-form" variant="primary" loading={saving}>
              Simpan
            </Button>
          </div>
        }
      >
        <form id="promo-form" onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <Field label="Nama promo" htmlFor="promo-nama" required error={errors.nama}>
            <Input
              id="promo-nama"
              size={32}
              maxLength={60}
              autoComplete="off"
              disabled={saving}
              invalid={Boolean(errors.nama)}
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Tipe" htmlFor="promo-tipe" required error={errors.tipe}>
              <Select
                id="promo-tipe"
                value={form.tipe}
                disabled={saving}
                invalid={Boolean(errors.tipe)}
                options={[
                  { value: "nominal", label: "Nominal (Rp)" },
                  { value: "persen", label: "Persen (%)" },
                ]}
                onChange={(e) => setForm((f) => ({ ...f, tipe: e.target.value as PromoTipe }))}
              />
            </Field>
            <Field
              label={form.tipe === "persen" ? "Diskon (%)" : "Diskon (Rp)"}
              htmlFor="promo-nilai"
              required
              error={errors.nilai}
            >
              <Input
                id="promo-nilai"
                size={32}
                numeric
                inputMode="numeric"
                disabled={saving}
                invalid={Boolean(errors.nilai)}
                value={form.nilai}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nilai: e.target.value.replace(/\D/g, "").slice(0, 10) }))
                }
              />
            </Field>
          </div>

          <Field
            label="Minimal belanja (Rp)"
            htmlFor="promo-minimal"
            hint="0 = tanpa minimal. Dihitung dari subtotal setelah diskon manual."
            error={errors.minimalBelanja}
          >
            <Input
              id="promo-minimal"
              size={32}
              numeric
              inputMode="numeric"
              disabled={saving}
              invalid={Boolean(errors.minimalBelanja)}
              value={form.minimalBelanja}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  minimalBelanja: e.target.value.replace(/\D/g, "").slice(0, 12),
                }))
              }
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Mulai" htmlFor="promo-mulai" required error={errors.mulai}>
              <Input
                id="promo-mulai"
                type="date"
                size={32}
                disabled={saving}
                invalid={Boolean(errors.mulai)}
                value={form.mulai}
                onChange={(e) => setForm((f) => ({ ...f, mulai: e.target.value }))}
              />
            </Field>
            <Field label="Selesai" htmlFor="promo-selesai" required error={errors.selesai}>
              <Input
                id="promo-selesai"
                type="date"
                size={32}
                disabled={saving}
                invalid={Boolean(errors.selesai)}
                value={form.selesai}
                onChange={(e) => setForm((f) => ({ ...f, selesai: e.target.value }))}
              />
            </Field>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              id="promo-member"
              type="checkbox"
              className="h-4 w-4 accent-[var(--color-primary)]"
              checked={form.khususMember}
              disabled={saving}
              onChange={(e) => setForm((f) => ({ ...f, khususMember: e.target.checked }))}
            />
            Khusus member
          </label>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              id="promo-aktif"
              type="checkbox"
              className="h-4 w-4 accent-[var(--color-primary)]"
              checked={form.aktif}
              disabled={saving}
              onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))}
            />
            Aktif
          </label>

          {errors.form ? (
            <p role="alert" className="text-sm text-danger-ink">
              {errors.form}
            </p>
          ) : null}
        </form>
      </Modal>

      {toast ? (
        <div className="fixed right-4 bottom-4 z-50">
          <Toast tone={toast.tone} title={toast.title} onClose={() => setToast(null)} />
        </div>
      ) : null}
    </div>
  );
}
