"use client";

import { useState } from "react";
import {
  Briefcase,
  GraduationCap,
  Home,
  Navigation,
  Plus,
  Star,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { SavedPlace, SavedPlaceIcon } from "@/types";
import { ISTANBUL_TRANSFER_HUBS } from "@/data/customTransitCatalog";

export function SavedPlaceIconBadge({ icon }: { icon: SavedPlaceIcon }) {
  switch (icon) {
    case "home":
      return <Home className="h-3.5 w-3.5" />;
    case "school":
      return <GraduationCap className="h-3.5 w-3.5" />;
    case "work":
      return <Briefcase className="h-3.5 w-3.5" />;
    case "stadium":
      return <Trophy className="h-3.5 w-3.5" />;
    default:
      return <Star className="h-3.5 w-3.5" />;
  }
}

const ICON_OPTIONS: Array<{ id: SavedPlaceIcon; label: string }> = [
  { id: "home", label: "Ev" },
  { id: "school", label: "Okul" },
  { id: "work", label: "İş" },
  { id: "stadium", label: "Stadyum" },
  { id: "star", label: "Favori" },
];

const QUICK_COORDS: Array<{ label: string; icon: SavedPlaceIcon; lat: number; lng: number }> = [
  { label: "Ev (Yeşilpınar)", icon: "home", lat: 41.0837, lng: 28.9261 },
  { label: "Okul (Beşiktaş)", icon: "school", lat: 41.0422, lng: 29.0067 },
  { label: "İş (Mecidiyeköy)", icon: "work", lat: 41.0667, lng: 28.9951 },
  { label: "Tüpraş Stadyumu", icon: "stadium", lat: 41.0394, lng: 28.9942 },
];

interface SavedPlacesPanelProps {
  places: SavedPlace[];
  onAddPlace: (place: Omit<SavedPlace, "id" | "userId" | "createdAt">) => Promise<void>;
  onRemovePlace: (id: string) => Promise<void>;
  onQuickRouteBetween: (from: SavedPlace, to: SavedPlace) => void;
  onQuickRouteFromHere: (to: SavedPlace) => void;
}

export function SavedPlacesPanel({
  places,
  onAddPlace,
  onRemovePlace,
  onQuickRouteBetween,
  onQuickRouteFromHere,
}: SavedPlacesPanelProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState<SavedPlaceIcon>("home");
  const [searchHub, setSearchHub] = useState("");
  const [lat, setLat] = useState("41.0422");
  const [lng, setLng] = useState("29.0067");

  const homePlace = places.find((p) => p.icon === "home") ?? null;
  const schoolPlace = places.find((p) => p.icon === "school") ?? null;
  const workPlace = places.find((p) => p.icon === "work") ?? null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!label.trim() || Number.isNaN(numLat) || Number.isNaN(numLng)) return;
    await onAddPlace({
      label: label.trim(),
      icon,
      lat: numLat,
      lng: numLng,
    });
    setLabel("");
    setShowAdd(false);
  };

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-900 dark:text-white">
          Kayıtlı Yerler &amp; Kısayollar
        </span>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
        >
          {showAdd ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          <span>{showAdd ? "Kapat" : "Yer Ekle"}</span>
        </button>
      </div>

      {/* Hızlı Tek Tık Kısayol Butonları */}
      {places.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {homePlace && schoolPlace && (
            <button
              type="button"
              onClick={() => onQuickRouteBetween(homePlace, schoolPlace)}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              <Navigation className="h-3 w-3" />
              Evden → Okula
            </button>
          )}
          {homePlace && workPlace && (
            <button
              type="button"
              onClick={() => onQuickRouteBetween(homePlace, workPlace)}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950"
            >
              <Navigation className="h-3 w-3" />
              Evden → İşe
            </button>
          )}
          {places.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 pl-2 pr-1 py-1 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <button
                type="button"
                onClick={() => onQuickRouteFromHere(p)}
                title={`Buradan → ${p.label}`}
                className="inline-flex items-center gap-1 hover:text-teal-600 dark:hover:text-teal-300"
              >
                <SavedPlaceIconBadge icon={p.icon} />
                <span>Buradan → {p.label}</span>
              </button>
              <button
                type="button"
                onClick={() => void onRemovePlace(p.id)}
                aria-label="Kayıtlı yeri sil"
                className="rounded p-0.5 text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {places.length === 0 && !showAdd && (
        <div className="space-y-1.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Ev, Okul veya İş konumunuzu kaydedin; tek tıkla rota çizilsin:
          </p>
          <div className="flex flex-wrap gap-1">
            {QUICK_COORDS.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() =>
                  void onAddPlace({
                    label: q.label.split(" ")[0],
                    icon: q.icon,
                    lat: q.lat,
                    lng: q.lng,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2 py-1 text-[10px] text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                <Plus className="h-2.5 w-2.5" />
                {q.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleSave} className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-800">
          <div className="flex flex-wrap gap-1">
            {ICON_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setIcon(opt.id);
                  if (!label) setLabel(opt.label);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                  icon === opt.id
                    ? "border-teal-500 bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                }`}
              >
                <SavedPlaceIconBadge icon={opt.id} />
                {opt.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Etiket (ör. Ev, Okul, Tüpraş Stadyumu)"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <input
            type="text"
            value={searchHub}
            onChange={(e) => {
              const val = e.target.value;
              setSearchHub(val);
              const hit = ISTANBUL_TRANSFER_HUBS[val.trim().toLocaleLowerCase("tr-TR")];
              if (hit) {
                setLat(String(hit[0]));
                setLng(String(hit[1]));
              }
            }}
            placeholder="Semt/durak adı ile koordinat bul (ör. kadıköy, beşiktaş)"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Enlem"
              className="rounded-xl border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="text"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Boylam"
              className="rounded-xl border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-teal-600 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
          >
            Kaydet
          </button>
        </form>
      )}
    </div>
  );
}
