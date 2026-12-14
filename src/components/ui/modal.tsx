"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "./cn";
import { IconButton } from "./icon-button";

const MAX_W = { 320: "max-w-[320px]", 400: "max-w-[400px]", 440: "max-w-[440px]", 480: "max-w-[480px]", 560: "max-w-[560px]", 720: "max-w-[720px]" } as const;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: keyof typeof MAX_W;
  side?: "center" | "right";
  footer?: ReactNode;
  closeOnEsc?: boolean;
  submitting?: boolean;
  children: ReactNode;
};

/**
 * Focus trap, scroll lock, `Esc`, restore-focus (design §8.2). The first focus
 * goes to `[autofocus]` when the body sets one (payment → tender, discount →
 * amount), else to the first control in the body — never to the close button.
 */
export function Modal({
  open,
  onClose,
  title,
  size = 440,
  side = "center",
  footer,
  closeOnEsc = true,
  submitting = false,
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Mount/unmount only: lock the page and move/restore focus.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    // React already focused an `autoFocus` field inside the panel; never steal it.
    if (panel && !panel.contains(document.activeElement)) {
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null,
      );
      const firstBody = nodes.find((n) => !n.closest("[data-modal-chrome]"));
      (firstBody ?? nodes[0])?.focus();
    }

    return () => {
      document.body.style.overflow = bodyOverflow;
      previous?.focus();
    };
  }, [open]);

  // Behaviour: trap `Tab`, close on `Esc` (suppressed while a mutation is in flight).
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && closeOnEsc && !submitting) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null,
      );
      if (nodes.length === 0) return;
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault();
        lastNode.focus();
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault();
        firstNode.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, closeOnEsc, submitting, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        className="absolute inset-0 animate-[tp-fade_120ms_ease-out] bg-[rgb(26_26_23/0.32)]"
        onClick={() => {
          if (closeOnEsc && !submitting) onClose();
        }}
        aria-hidden="true"
      />
      <div
        className={cn(
          "relative flex max-h-[calc(100dvh-16px)] w-full flex-col overflow-hidden bg-surface shadow-overlay",
          side === "right"
            ? cn("ml-auto h-full animate-[tp-slide_180ms_ease-out] rounded-l-lg", MAX_W[size])
            : cn(
                "m-auto animate-[tp-pop_180ms_ease-out] rounded-lg",
                MAX_W[size],
              ),
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
      >
        <header
          data-modal-chrome=""
          className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle px-4"
        >
          <h2 id={titleId} className="truncate text-lg font-semibold text-ink">
            {title}
          </h2>
          <IconButton
            icon="x"
            label="Tutup"
            size={28}
            onClick={onClose}
            disabled={submitting}
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer ? (
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border-subtle p-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}

/** Right-hand sheet — same trap, same semantics, slides in from the edge. */
export function Sheet(props: Omit<ModalProps, "side">) {
  return <Modal {...props} side="right" />;
}
