"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { cn } from "@/components/ui/cn";
import { formatTelepon } from "./filters";
import { MemberRowMenu } from "./member-row-menu";

export type MemberTableItem = {
  id: string;
  nama: string;
  telepon: string;
  catatan: string;
  kunjungan: number;
  /** bigint as string; `Money` parses it once. */
  totalBelanja: string;
  /** Pre-formatted `14 Des`, or `—`. */
  terakhir: string;
  arsip: boolean;
};

const trHref = (id: string) => `/transaksi?member=${id}`;

/** Dense 34px directory; the whole row is the link to that member's sales. */
export function MemberTable({ rows, filtered }: { rows: MemberTableItem[]; filtered: boolean }) {
  const router = useRouter();

  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">Daftar member</caption>
      <thead className="sticky top-0 z-10 bg-surface-2">
        <tr className="h-[var(--thead-h)]">
          <Th>Nama</Th>
          <Th className="w-40">Telepon</Th>
          <Th align="right" className="w-28">
            Kunjungan
          </Th>
          <Th align="right" className="w-36">
            Total belanja
          </Th>
          <Th className="w-24">Terakhir</Th>
          <Th className="w-20">Status</Th>
          <Th className="w-10">
            <span className="sr-only">Aksi</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={7}>
              {filtered ? (
                <EmptyState
                  icon="search"
                  title="Member tidak ditemukan"
                  hint="Coba kata kunci atau filter lain."
                />
              ) : (
                <EmptyState
                  icon="users"
                  title="Belum ada member"
                  hint="Member ditambahkan dari kasir atau dari sini."
                />
              )}
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr
              key={row.id}
              tabIndex={0}
              onClick={() => router.push(trHref(row.id))}
              onKeyDown={(e) => {
                // Only the row itself opens the link; keys inside the row menu stay local.
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  router.push(trHref(row.id));
                }
              }}
              className="h-[var(--row-h)] cursor-pointer border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
            >
              <td className="max-w-0 truncate px-2 font-medium text-ink">{row.nama}</td>
              <td className="px-2 whitespace-nowrap text-ink-muted">{formatTelepon(row.telepon)}</td>
              <td className="px-2 text-right tabular-nums">{row.kunjungan}</td>
              <td className="px-2 text-right">
                <Money value={row.totalBelanja} />
              </td>
              <td className="px-2 whitespace-nowrap text-ink-muted">{row.terakhir}</td>
              <td className="px-2">
                <Badge tone={row.arsip ? "neutral" : "success"}>
                  {row.arsip ? "Arsip" : "Aktif"}
                </Badge>
              </td>
              <td className="px-1 text-right" onClick={(e) => e.stopPropagation()}>
                <MemberRowMenu member={row} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
    </div>
  );
}

function Th({
  children,
  align = "left",
  className,
}: {
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}
