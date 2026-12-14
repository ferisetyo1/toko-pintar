"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "./cn";
import { Icon } from "./icon";

export type ToastTone = "success" | "danger" | "info" | "warning";

const TONE: Record<ToastTone, string> = {
  success: "border-success text-success-ink",
  danger: "border-danger text-danger-ink",
  warning: "border-warning text-warning-ink",
  info: "border-info text-info-ink",
};

const ICON: Record<ToastTone, "check" | "alert-triangle" | "wallet"> = {
  success: "check",
  danger: "alert-triangle",
  warning: "alert-triangle",
  info: "wallet",
};

export type ToastProps = {
  tone: ToastTone;
  title: string;
  description?: string;
  action?: ReactNode;
  /** 4000 for success/info, 0 = persist until dismissed (errors). */
  duration?: number;
  onClose?: () => void;
  className?: string;
};

export function Toast({
  tone,
  title,
  description,
  action,
  duration = 4000,
  onClose,
  className,
}: ToastProps) {
  useEffect(() => {
    if (!duration || !onClose) return;
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [duration, onClose]);

  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      aria-live={tone === "danger" ? "assertive" : "polite"}
      className={cn(
        "pointer-events-auto w-80 rounded-md border-l-2 bg-surface p-3 shadow-popover",
        TONE[tone],
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <Icon name={ICON[tone]} size={16} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{title}</p>
          {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
          {action ? <div className="mt-2">{action}</div> : null}
        </div>
        {onClose ? (
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={onClose}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="x" size={14} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

type ToastInput = Omit<ToastProps, "onClose">;
type PushToast = (toast: ToastInput) => void;

const ToastContext = createContext<PushToast | null>(null);

/** Bottom-right stack, max 3 (design §7.12). Mount once in the app shell. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<(ToastInput & { id: number })[]>([]);
  const nextId = useRef(0);

  const push = useCallback<PushToast>((toast) => {
    const id = nextId.current++;
    setItems((prev) => [...prev, { ...toast, id }].slice(-3));
  }, []);

  const remove = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
        {items.map(({ id, ...toast }) => (
          <Toast key={id} {...toast} onClose={() => remove(id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): PushToast {
  const push = useContext(ToastContext);
  if (!push) throw new Error("useToast must be used inside <ToastProvider>");
  return push;
}
