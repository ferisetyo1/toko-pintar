"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  deleteCategory,
  reorderCategories,
  saveCategory,
} from "@/app/actions/products";
import type { CategoryRow } from "@/lib/products";

export function CategoryModal({
  open,
  onClose,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryRow[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(categories);
  const [nama, setNama] = useState("");
  const [rename, setRename] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // The server re-renders after every write; follow it instead of drifting.
  const sig = categories.map((c) => `${c.id}:${c.nama}:${c.urutan}:${c.jumlahProduk}`).join("|");
  const [seenSig, setSeenSig] = useState(sig);
  if (sig !== seenSig) {
    setSeenSig(sig);
    setItems(categories);
  }

  async function add() {
    if (!nama.trim() || pending) return;
    setPending(true);
    setError(null);
    const res = await saveCategory({ nama });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setItems((prev) => [...prev, res.data]);
    setNama("");
    router.refresh();
  }

  async function renameRow(id: string) {
    const value = rename[id];
    if (value === undefined) return;
    const current = items.find((c) => c.id === id);
    if (!current || value.trim() === current.nama) {
      setRename((r) => ({ ...r, [id]: current?.nama ?? "" }));
      return;
    }
    const res = await saveCategory({ id, nama: value });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setItems((prev) => prev.map((c) => (c.id === id ? { ...c, nama: res.data.nama } : c)));
    setRename((r) => {
      const next = { ...r };
      delete next[id];
      return next;
    });
    router.refresh();
  }

  async function remove(id: string) {
    setError(null);
    const res = await deleteCategory({ id });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setItems((prev) => prev.filter((c) => c.id !== id));
    router.refresh();
  }

  async function drop(to: number) {
    const from = dragIndex;
    setDragIndex(null);
    if (from === null || from === to) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setItems(next);
    const res = await reorderCategories({ ids: next.map((c) => c.id) });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kategori"
      size={400}
      footer={
        <Button variant="ghost" size="lg" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <ul className="flex flex-col">
          {items.map((c, i) => (
            <li
              key={c.id}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void drop(i)}
              className="flex items-center gap-2 border-b border-border-subtle py-1.5 last:border-b-0"
            >
              <span
                aria-hidden="true"
                title="Geser untuk mengurutkan"
                className="cursor-grab px-1 text-ink-subtle select-none"
              >
                ⠿
              </span>
              <Input
                size={32}
                aria-label={`Nama kategori ${c.nama}`}
                value={rename[c.id] ?? c.nama}
                maxLength={60}
                onChange={(e) => setRename((r) => ({ ...r, [c.id]: e.target.value }))}
                onBlur={() => void renameRow(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void renameRow(c.id);
                  }
                }}
              />
              <span className="w-6 text-right text-xs text-ink-muted tabular-nums">
                {c.jumlahProduk}
              </span>
              <IconButton
                icon="trash"
                label={
                  c.jumlahProduk > 0
                    ? `Kategori ${c.nama} masih dipakai ${c.jumlahProduk} produk`
                    : `Hapus kategori ${c.nama}`
                }
                size={28}
                variant="danger"
                disabled={c.jumlahProduk > 0}
                title={
                  c.jumlahProduk > 0
                    ? `Masih dipakai ${c.jumlahProduk} produk`
                    : "Hapus kategori"
                }
                onClick={() => void remove(c.id)}
              />
            </li>
          ))}
          {items.length === 0 ? (
            <li className="py-2 text-xs text-ink-muted">Belum ada kategori.</li>
          ) : null}
        </ul>

        <div className="flex items-start gap-2">
          <Input
            size={32}
            aria-label="Nama kategori baru"
            placeholder="Kategori baru"
            maxLength={60}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void add();
              }
            }}
          />
          <Button size="md" loading={pending} onClick={() => void add()}>
            + Tambah
          </Button>
        </div>

        <p className="text-2xs text-ink-muted">
          Kategori yang masih dipakai produk tidak bisa dihapus.
        </p>
        {error ? (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
