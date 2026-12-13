"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Info, Map as MapIcon, X } from "lucide-react";
import { RailLine } from "@/types";

interface RailLegendProps {
  lines: RailLine[];
  showRailNetwork: boolean;
  showConstructionLines: boolean;
  onFocusLine?: (line: RailLine) => void;
}

export function RailLegend({
  lines,
  showRailNetwork,
  showConstructionLines,
  onFocusLine,
}: RailLegendProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!showRailNetwork || lines.length === 0) return null;

  const activeLines = lines.filter((l) => l.status === "active");
  const constructionLines = lines.filter((l) => l.status === "construction");

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg backdrop-blur-md transition-colors hover:border-teal-500/50 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-100"
      >
        <MapIcon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        <span>Raylı Ağ Lejantı</span>
        {isOpen ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
        )}
      </button>

      {isOpen && (
        <div className="absolute bottom-11 right-0 z-[1080] flex max-h-[62dvh] w-[calc(100vw-1.5rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl sm:w-96 dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-100">
          {/* Başlık */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                İstanbul Raylı Sistemler Ağ Haritası
              </h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Mevcut hatlar, yapımı devam eden uzatmalar ve işaretler
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Lejantı kapat"
              className="rounded-xl p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* İçerik */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {/* İşaretler */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                İşaretler
              </p>
              <div className="grid grid-cols-3 gap-2 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border-2 border-teal-600 bg-white" />
                  <span className="text-slate-700 dark:text-slate-200">
                    İstasyon-Durak
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white bg-slate-900 ring-1 ring-slate-700" />
                  <span className="text-slate-700 dark:text-slate-200">
                    Hat Başı-Sonu
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-slate-900 bg-white dark:border-white dark:bg-slate-900">
                    <span className="h-2 w-2 rounded-full border border-teal-500 bg-white" />
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">
                    Aktarma İst.
                  </span>
                </div>
              </div>
            </div>

            {/* Mevcut Hatlar */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Mevcut Hatlar ({activeLines.length})
              </p>
              <div className="grid grid-cols-1 gap-1">
                {activeLines.map((line) => (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => onFocusLine?.(line)}
                    className="flex items-center gap-2 rounded-xl border border-transparent px-2 py-1 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-900/70"
                  >
                    <span
                      className="inline-flex min-w-[54px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm"
                      style={{ backgroundColor: line.color }}
                    >
                      {line.code}
                    </span>
                    <span className="truncate text-[11px] font-medium text-slate-800 dark:text-slate-200">
                      {line.terminals}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Yapımı Devam Eden Hatlar */}
            {showConstructionLines && (
              <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <Info className="h-3 w-3" />
                  Yapımı Devam Eden Hatlar ({constructionLines.length})
                </p>
                <div className="space-y-1 opacity-80">
                  {constructionLines.map((line) => (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onFocusLine?.(line)}
                      className="flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-300/80 px-2 py-1 text-left transition-colors hover:bg-slate-50 dark:border-slate-700/80 dark:hover:bg-slate-900/60"
                    >
                      <span
                        className="inline-flex min-w-[68px] shrink-0 items-center justify-center rounded-full border border-dashed px-1.5 py-0.5 text-[9px] font-bold"
                        style={{
                          borderColor: line.color,
                          color: line.color,
                          backgroundColor: "transparent",
                        }}
                      >
                        {line.code}
                      </span>
                      <span className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                        {line.terminals}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
