"use client";

import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { ToastMessage } from "@/types";

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 right-3 z-[3000] flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 sm:bottom-5 sm:right-5 sm:max-w-sm"
    >
      {toasts.map((toast) => {
        const style =
          toast.type === "success"
            ? "border-emerald-500/40 bg-white/95 text-emerald-800 dark:bg-slate-900/95 dark:text-emerald-200"
            : toast.type === "error"
            ? "border-rose-500/40 bg-white/95 text-rose-800 dark:bg-slate-900/95 dark:text-rose-200"
            : "border-teal-500/40 bg-white/95 text-slate-800 dark:bg-slate-900/95 dark:text-slate-100";

        const Icon =
          toast.type === "success"
            ? CheckCircle2
            : toast.type === "error"
            ? AlertTriangle
            : Info;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-xl transition-all ${style}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1 leading-relaxed">{toast.text}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Bildirimi kapat"
              className="rounded-lg p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
