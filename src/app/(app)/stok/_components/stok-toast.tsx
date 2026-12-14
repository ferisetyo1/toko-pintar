"use client";

import { useState } from "react";
import { Toast, type ToastTone } from "@/components/ui/toast";

/** One-shot confirmation after a redirect: the shell owns no ToastProvider yet. */
export function StokToast({
  tone = "success",
  title,
  description,
}: {
  tone?: ToastTone;
  title: string;
  description?: string;
}) {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="fixed right-4 bottom-4 z-50">
      <Toast
        tone={tone}
        title={title}
        description={description}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
