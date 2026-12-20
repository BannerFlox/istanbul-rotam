"use client";

import { CreditCard, X } from "lucide-react";
import { TransitFarePanel } from "./TransitFarePanel";

interface FareBudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FareBudgetModal({ isOpen, onClose }: FareBudgetModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="İstanbulkart Tarife ve Bütçe Hesaplayıcı"
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Tarife &amp; Bütçe Hesaplayıcı
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                20.07.2026 güncel ücretler ve aylık Mavi Kart analizi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-xl border border-slate-200 bg-slate-100 p-1.5 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <TransitFarePanel defaultOpen />
        </div>
      </div>
    </div>
  );
}
