"use client";

import { useState } from "react";
import {
  Bus,
  Construction,
  Layers,
  Loader2,
  Search,
  TrainFront,
  X,
} from "lucide-react";

interface LayerControlProps {
  showRailNetwork: boolean;
  showConstructionLines: boolean;
  showIettRoutes: boolean;
  isLoadingRail: boolean;
  isLoadingIett: boolean;
  railStationCount: number;
  activeLineCount: number;
  constructionLineCount: number;
  iettCount: number;
  iettFilterCode: string;
  onToggleRail: () => void;
  onToggleConstruction: () => void;
  onToggleIett: () => void;
  onIettFilterChange: (code: string) => void;
}

export function LayerControl({
  showRailNetwork,
  showConstructionLines,
  showIettRoutes,
  isLoadingRail,
  isLoadingIett,
  railStationCount,
  activeLineCount,
  constructionLineCount,
  iettCount,
  iettFilterCode,
  onToggleRail,
  onToggleConstruction,
  onToggleIett,
  onIettFilterChange,
}: LayerControlProps) {
  const [isOpen, setIsOpen] = useState(false);

  const activeCount =
    (showRailNetwork ? 1 : 0) +
    (showRailNetwork && showConstructionLines ? 1 : 0) +
    (showIettRoutes ? 1 : 0);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition-colors ${
          activeCount > 0
            ? "border-teal-500/60 bg-white/95 text-teal-700 dark:border-teal-400/60 dark:bg-slate-900/95 dark:text-teal-200"
            : "border-slate-200 bg-white/90 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-900"
        }`}
      >
        <Layers className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        <span>Katmanlar</span>
        {activeCount > 0 && (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white dark:bg-teal-500 dark:text-slate-950">
            {activeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-11 z-[1100] w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white/95 p-3.5 text-slate-900 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-100">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800/80">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              İBB Ulaşım Katmanları
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Katman menüsünü kapat"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {/* Raylı Sistemler Ağ Haritası (Mevcut Hatlar) */}
            <label className="flex cursor-pointer items-start justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 transition-colors hover:border-slate-300 dark:border-slate-800/90 dark:bg-slate-900/60 dark:hover:border-slate-700">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
                  {isLoadingRail ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <TrainFront className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Raylı Sistemler Ağ Haritası
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeLineCount > 0
                      ? `${activeLineCount} mevcut hat · ${railStationCount} durak`
                      : "Metro, Marmaray, Tramvay, Metrobüs"}
                  </p>
                </div>
              </div>

              <input
                type="checkbox"
                checked={showRailNetwork}
                onChange={onToggleRail}
                className="mt-1 h-4 w-4 accent-teal-500"
              />
            </label>

            {/* Yapımı Devam Eden Hatları Göster/Gizle */}
            <label
              className={`flex items-start justify-between gap-2.5 rounded-xl border p-2.5 transition-colors ${
                showRailNetwork
                  ? "cursor-pointer border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800/90 dark:bg-slate-900/60 dark:hover:border-slate-700"
                  : "cursor-not-allowed border-slate-200/60 bg-slate-50/50 opacity-50 dark:border-slate-800/40 dark:bg-slate-900/30"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300">
                  <Construction className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Yapımı Devam Eden Hatlar
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Şeffaf kesikli gösterim (
                    {constructionLineCount > 0 ? constructionLineCount : 9} hat/uzatma)
                  </p>
                </div>
              </div>

              <input
                type="checkbox"
                disabled={!showRailNetwork}
                checked={showConstructionLines}
                onChange={onToggleConstruction}
                className="mt-1 h-4 w-4 accent-rose-500"
              />
            </label>

            {/* İETT Hat Güzergahları */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800/90 dark:bg-slate-900/60">
              <label className="flex cursor-pointer items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    {isLoadingIett ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Bus className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      İETT Hat Güzergahları
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Otobüs hatları{iettCount > 0 ? ` (${iettCount} hat)` : ""}
                    </p>
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={showIettRoutes}
                  onChange={onToggleIett}
                  className="mt-1 h-4 w-4 accent-amber-500"
                />
              </label>

              {showIettRoutes && (
                <div className="relative mt-2.5">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={iettFilterCode}
                    onChange={(e) => onIettFilterChange(e.target.value)}
                    placeholder="Hat ara (ör. 500T, 15F, E-10)..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400/70"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
