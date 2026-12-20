"use client";

import { useState } from "react";
import { AlertTriangle, Plus, Radio, Star, X } from "lucide-react";
import {
  addStatusSignal,
  formatRemainingTtl,
  readActiveSignals,
  SIGNAL_META,
  SignalType,
  TransitStatusSignal,
} from "@/lib/statusSignals";

const QUICK_TARGETS = ["M7", "50L", "Alibeyköy", "Yeşilpınar", "Beşiktaş", "M2"];
const FAV_STOPS_KEY = "istanbul-rotam-favorite-stops";

function readFavoriteStops(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FAV_STOPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface StatusSignalsPanelProps {
  username?: string;
  onNotify?: (type: "success" | "info", text: string) => void;
}

export function StatusSignalsPanel({
  username = "misafir",
  onNotify,
}: StatusSignalsPanelProps) {
  const [signals, setSignals] = useState<TransitStatusSignal[]>(() =>
    typeof window !== "undefined" ? readActiveSignals() : []
  );
  const [favoriteStops, setFavoriteStops] = useState<string[]>(() =>
    typeof window !== "undefined" ? readFavoriteStops() : []
  );
  const [filterFavorites, setFilterFavorites] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [target, setTarget] = useState("M7");
  const [type, setType] = useState<SignalType>("crowded");
  const [note, setNote] = useState("");

  const toggleFavoriteStop = (stopName: string) => {
    const norm = stopName.trim();
    if (!norm) return;
    const exists = favoriteStops.some(
      (s) => s.toLocaleLowerCase("tr-TR") === norm.toLocaleLowerCase("tr-TR")
    );
    const next = exists
      ? favoriteStops.filter(
          (s) => s.toLocaleLowerCase("tr-TR") !== norm.toLocaleLowerCase("tr-TR")
        )
      : [...favoriteStops, norm];
    setFavoriteStops(next);
    try {
      localStorage.setItem(FAV_STOPS_KEY, JSON.stringify(next));
    } catch {
      // sessizce geç
    }
    onNotify?.(
      "info",
      exists
        ? `${norm} favori duraklardan çıkarıldı.`
        : `${norm} favori duraklara eklendi.`
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) return;
    const next = addStatusSignal({ target, type, note, username });
    setSignals(next);
    setNote("");
    setIsOpen(false);
    onNotify?.(
      "success",
      `${target.trim()} için "${SIGNAL_META[type].label}" sinyali (2 saat) paylaşıldı.`
    );
  };

  const visibleSignals = filterFavorites
    ? signals.filter((sig) =>
        favoriteStops.some((fav) =>
          sig.target
            .toLocaleLowerCase("tr-TR")
            .includes(fav.toLocaleLowerCase("tr-TR"))
        )
      )
    : signals;

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/90 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">
          <Radio className="h-3.5 w-3.5 text-rose-500" />
          Anlık Durum Sinyalleri (2 saat)
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFilterFavorites((prev) => !prev)}
            title="Favori duraklarıma göre filtrele"
            className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-semibold ${
              filterFavorites
                ? "border-amber-500 bg-amber-500 text-slate-950"
                : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            }`}
          >
            <Star className="h-2.5 w-2.5" />
            <span>Favori</span>
          </button>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
          >
            {isOpen ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            <span>{isOpen ? "Kapat" : "Bildir"}</span>
          </button>
        </div>
      </div>

      {/* Favori Durak Çipleri */}
      <div className="flex flex-wrap items-center gap-1">
        {QUICK_TARGETS.map((qt) => {
          const isFav = favoriteStops.some(
            (s) => s.toLocaleLowerCase("tr-TR") === qt.toLocaleLowerCase("tr-TR")
          );
          return (
            <button
              key={`fav-${qt}`}
              type="button"
              onClick={() => toggleFavoriteStop(qt)}
              title={isFav ? "Favorilerden çıkar" : "Favori duraklara ekle"}
              className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[9px] font-semibold transition-colors ${
                isFav
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : "border-slate-200 bg-white text-slate-500 hover:border-amber-400/50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
              }`}
            >
              <Star className={`h-2.5 w-2.5 ${isFav ? "fill-amber-400 text-amber-500" : ""}`} />
              {qt}
            </button>
          );
        })}
      </div>

      {isOpen && (
        <form onSubmit={handleSubmit} className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-800">
          <input
            type="text"
            required
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Durak veya hat (ör. M7 Alibeyköy, 50L)"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <div className="grid grid-cols-3 gap-1">
            {(["crowded", "delay", "elevator_out"] as SignalType[]).map((sType) => (
              <button
                key={sType}
                type="button"
                onClick={() => setType(sType)}
                className={`rounded-lg border py-1 text-[10px] font-semibold ${
                  type === sType
                    ? SIGNAL_META[sType].bgClass
                    : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-950"
                }`}
              >
                {SIGNAL_META[sType].label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Kısa not (opsiyonel)"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-rose-600 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
          >
            Sinyal Paylaş
          </button>
        </form>
      )}

      {visibleSignals.length === 0 ? (
        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          {filterFavorites
            ? "Favori duraklarınıza ait aktif bildirim yok."
            : "Aktif gecikme, yoğunluk veya asansör arızası bildirimi yok."}
        </p>
      ) : (
        <ul className="max-h-28 space-y-1 overflow-y-auto">
          {visibleSignals.slice(0, 5).map((sig) => (
            <li
              key={sig.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[10px] ${SIGNAL_META[sig.type].bgClass}`}
            >
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 font-bold">
                  <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                  {sig.target} · {SIGNAL_META[sig.type].label}
                </span>
                {sig.note && <p className="truncate opacity-85">{sig.note}</p>}
              </div>
              <span className="shrink-0 font-mono text-[9px] opacity-80">
                {formatRemainingTtl(sig.expiresAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
