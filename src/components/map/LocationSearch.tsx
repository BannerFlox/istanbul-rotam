"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Bus,
  Clock,
  Coffee,
  Landmark,
  Loader2,
  MapPin,
  Search,
  TrainFront,
  Trees,
  X,
} from "lucide-react";
import {
  CURATED_TRANSIT_LINES,
  ISTANBUL_TRANSFER_HUBS,
} from "@/data/customTransitCatalog";
import { normalizeTr } from "@/lib/searchNormalize";
import { PlaceCategoryKind } from "@/lib/tomtom";
import { distanceMeters } from "@/lib/transitRouter";
import { RailNetworkStation, SavedPlace } from "@/types";

export interface NominatimPlace {
  placeId: number | string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  kind?: PlaceCategoryKind;
  badge?: "Durak" | "Hat" | "Kayıtlı" | "TomTom" | "OSM";
  sourceLabel?: "Yerel" | "TomTom" | "OSM";
}

interface ApiSearchResponse {
  results?: Array<{
    placeId: string;
    name: string;
    displayName: string;
    lat: number;
    lng: number;
    kind?: PlaceCategoryKind;
    source: "local" | "tomtom" | "osm";
    sourceLabel: "Yerel" | "TomTom" | "OSM";
    detailTag?: "Durak" | "Hat" | "Semt";
  }>;
  sources?: { local: number; tomtom: number; osm: number };
}

const RECENT_STORAGE_KEY = "istanbul-rotam-recent-searches";

const CATEGORY_CHIPS: Array<{
  label: string;
  query: string;
  kind: PlaceCategoryKind;
}> = [
  { label: "Metro", query: "Metro istasyonu", kind: "metro" },
  { label: "İETT Durağı", query: "Otobüs durağı", kind: "bus" },
  { label: "Kafe", query: "Kafe", kind: "cafe" },
  { label: "Tarihi Yer", query: "Tarihi yer", kind: "historic" },
  { label: "Park", query: "Park", kind: "park" },
];

function PlaceKindIcon({
  kind,
  badge,
}: {
  kind?: PlaceCategoryKind;
  badge?: NominatimPlace["badge"];
}) {
  if (badge === "Kayıtlı") {
    return <Bookmark className="h-3.5 w-3.5 text-[#D97706]" />;
  }
  switch (kind) {
    case "metro":
      return <TrainFront className="h-3.5 w-3.5 text-sky-500" />;
    case "bus":
      return <Bus className="h-3.5 w-3.5 text-amber-500" />;
    case "cafe":
      return <Coffee className="h-3.5 w-3.5 text-orange-500" />;
    case "historic":
      return <Landmark className="h-3.5 w-3.5 text-rose-500" />;
    case "park":
      return <Trees className="h-3.5 w-3.5 text-emerald-500" />;
    default:
      return <MapPin className="h-3.5 w-3.5 text-[#0F2942] dark:text-sky-300" />;
  }
}

function SourceTag({ label }: { label?: NominatimPlace["sourceLabel"] }) {
  if (!label) return null;
  const cls =
    label === "Yerel"
      ? "bg-[#0F2942]/10 text-[#0F2942] dark:bg-sky-500/20 dark:text-sky-200"
      : label === "TomTom"
      ? "bg-[#E11D48]/12 text-[#BE123C] dark:bg-rose-500/20 dark:text-rose-200"
      : "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200";
  return (
    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${cls}`}>
      {label}
    </span>
  );
}

function readRecents(): NominatimPlace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NominatimPlace[];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(place: NominatimPlace): NominatimPlace[] {
  const existing = readRecents().filter(
    (p) => normalizeTr(p.name) !== normalizeTr(place.name)
  );
  const next = [place, ...existing].slice(0, 6);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // sessizce geç
  }
  return next;
}

function deduplicatePlaces(items: NominatimPlace[]): NominatimPlace[] {
  const unique: NominatimPlace[] = [];
  for (const item of items) {
    const normName = normalizeTr(item.name);
    const isDuplicate = unique.some((u) => {
      if (normalizeTr(u.name) === normName) return true;
      return distanceMeters(u.lat, u.lng, item.lat, item.lng) <= 80;
    });
    if (!isDuplicate) {
      unique.push(item);
    }
  }
  return unique;
}

function searchClientLocal(
  query: string,
  railStations?: RailNetworkStation[],
  savedPlaces?: SavedPlace[]
): NominatimPlace[] {
  const q = normalizeTr(query);
  const hits: NominatimPlace[] = [];

  if (savedPlaces && savedPlaces.length > 0) {
    for (const sp of savedPlaces) {
      if (normalizeTr(sp.label).includes(q)) {
        hits.push({
          placeId: `saved-${sp.id}`,
          name: sp.label,
          displayName: "Kayıtlı Yeriniz",
          lat: sp.lat,
          lng: sp.lng,
          kind: "address",
          badge: "Kayıtlı",
          sourceLabel: "Yerel",
        });
      }
    }
  }

  if (railStations && railStations.length > 0) {
    for (const st of railStations) {
      if (normalizeTr(st.name).includes(q)) {
        hits.push({
          placeId: `rail-${st.id}`,
          name: st.name,
          displayName: st.isTransfer
            ? "İstanbul · Raylı Sistem Aktarma Merkezi"
            : "İstanbul · Raylı Sistem İstasyonu",
          lat: st.lat,
          lng: st.lng,
          kind: "metro",
          badge: "Durak",
          sourceLabel: "Yerel",
        });
      }
      if (hits.length >= 6) break;
    }
  }

  for (const line of CURATED_TRANSIT_LINES) {
    if (normalizeTr(line.code).includes(q) || normalizeTr(line.name).includes(q)) {
      const mid = line.stops[Math.floor(line.stops.length / 2)] ?? line.stops[0];
      if (mid) {
        hits.push({
          placeId: `line-${line.code}`,
          name: `${line.code} · ${line.name}`,
          displayName: `${line.vehicle === "ferry" ? "Vapur" : "İETT"} Hattı (${line.stops.length} durak)`,
          lat: mid.lat,
          lng: mid.lng,
          kind: line.vehicle === "ferry" ? "address" : "bus",
          badge: "Hat",
          sourceLabel: "Yerel",
        });
      }
    }
    for (const stop of line.stops) {
      if (normalizeTr(stop.name).includes(q)) {
        hits.push({
          placeId: `curstop-${line.code}-${stop.name}`,
          name: stop.name,
          displayName: `İstanbul · ${line.code} Durağı`,
          lat: stop.lat,
          lng: stop.lng,
          kind: "bus",
          badge: "Durak",
          sourceLabel: "Yerel",
        });
      }
      if (hits.length >= 10) break;
    }
    if (hits.length >= 10) break;
  }

  for (const [hubKey, coords] of Object.entries(ISTANBUL_TRANSFER_HUBS)) {
    if (hits.length >= 12) break;
    if (normalizeTr(hubKey).includes(q)) {
      const title = hubKey
        .split(" ")
        .map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1))
        .join(" ");
      hits.push({
        placeId: `hub-${hubKey}`,
        name: title,
        displayName: "İstanbul · Semt / Ulaşım Noktası",
        lat: coords[0],
        lng: coords[1],
        kind: normalizeTr(hubKey).includes("metro") ? "metro" : "address",
        badge: "Durak",
        sourceLabel: "Yerel",
      });
    }
  }

  return deduplicatePlaces(hits).slice(0, 6);
}

interface LocationSearchProps {
  railStations?: RailNetworkStation[];
  savedPlaces?: SavedPlace[];
  onSelectPlace: (place: NominatimPlace) => void;
  onError: (msg: string) => void;
}

export function LocationSearch({
  railStations,
  savedPlaces,
  onSelectPlace,
  onError,
}: LocationSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimPlace[]>([]);
  const [sourceStats, setSourceStats] = useState<{
    local: number;
    tomtom: number;
    osm: number;
  } | null>(null);
  const [recents, setRecents] = useState<NominatimPlace[]>(() =>
    typeof window !== "undefined" ? readRecents() : []
  );
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runServerSearch = async (trimmed: string, notifyEmpty: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    setShowDropdown(true);

    // Önce yerel eşleşmeyi anında göster (Türkçe normalizasyonlu)
    const clientLocal = searchClientLocal(trimmed, railStations, savedPlaces);
    if (clientLocal.length > 0) {
      setResults(clientLocal);
      setActiveIndex(0);
    }

    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        console.warn(`[LocationSearch] /api/search HTTP ${res.status}`);
        setResults(clientLocal);
        return;
      }

      const data = (await res.json()) as ApiSearchResponse;
      if (controller.signal.aborted) return;

      const serverHits: NominatimPlace[] = (data.results ?? []).map((item) => ({
        placeId: item.placeId,
        name: item.name,
        displayName: item.displayName,
        lat: item.lat,
        lng: item.lng,
        kind: item.kind,
        badge:
          item.source === "tomtom"
            ? "TomTom"
            : item.source === "osm"
            ? "OSM"
            : item.detailTag === "Hat"
            ? "Hat"
            : "Durak",
        sourceLabel: item.sourceLabel,
      }));

      const savedHits = clientLocal.filter((x) => x.badge === "Kayıtlı");
      const merged = deduplicatePlaces([
        ...savedHits,
        ...serverHits,
        ...clientLocal,
      ]).slice(0, 15);

      setResults(merged);
      setSourceStats(data.sources ?? null);
      setActiveIndex(merged.length > 0 ? 0 : -1);

      if (notifyEmpty && merged.length === 0) {
        onError(`"${trimmed}" için İstanbul'da sonuç bulunamadı.`);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      console.warn("[LocationSearch] Arama isteği başarısız:", err);
      setResults(clientLocal);
      setActiveIndex(clientLocal.length > 0 ? 0 : -1);
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(() => {
      void runServerSearch(trimmed, false);
    }, 250);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleChoose = (place: NominatimPlace) => {
    setQuery(place.name);
    setRecents(saveRecent(place));
    setShowDropdown(false);
    setActiveIndex(-1);
    onSelectPlace(place);
  };

  const emptyQuickItems: NominatimPlace[] = deduplicatePlaces([
    ...recents,
    ...(savedPlaces ?? []).map((sp) => ({
      placeId: `saved-${sp.id}`,
      name: sp.label,
      displayName: "Favori / Kayıtlı Yer",
      lat: sp.lat,
      lng: sp.lng,
      kind: "address" as const,
      badge: "Kayıtlı" as const,
      sourceLabel: "Yerel" as const,
    })),
  ]).slice(0, 8);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const list = query.trim().length < 2 ? emptyQuickItems : results;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setShowDropdown(true);
      setActiveIndex((prev) =>
        list.length === 0 ? -1 : prev < list.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        list.length === 0 ? -1 : prev > 0 ? prev - 1 : list.length - 1
      );
    } else if (e.key === "Escape") {
      setShowDropdown(false);
      setActiveIndex(-1);
    } else if (e.key === "Enter" && activeIndex >= 0 && list[activeIndex]) {
      e.preventDefault();
      handleChoose(list[activeIndex]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    if (activeIndex >= 0 && results[activeIndex]) {
      handleChoose(results[activeIndex]);
      return;
    }
    void runServerSearch(trimmed, true);
  };

  const isQueryEmpty = query.trim().length < 2;

  return (
    <div ref={wrapperRef} className="relative w-full max-w-xs sm:max-w-sm">
      <form
        onSubmit={handleSubmit}
        className="flex items-center overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm backdrop-blur-md focus-within:border-[#0F2942] dark:border-slate-700/80 dark:bg-[#0B1220]/90 dark:focus-within:border-[#D97706]"
      >
        <Search className="ml-3 h-4 w-4 shrink-0 text-[#0F2942] dark:text-[#D97706]" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setShowDropdown(true);
            setActiveIndex(-1);
            if (val.trim().length < 2) {
              setResults([]);
              setSourceStats(null);
            }
          }}
          onFocus={() => setShowDropdown(true)}
          onKeyDown={handleKeyDown}
          placeholder="Durak, mahalle, hat veya mekan ara..."
          aria-label="İstanbul hibrit konum ve durak arama"
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        {isSearching && (
          <Loader2 className="mr-1 h-3.5 w-3.5 shrink-0 animate-spin text-[#0F2942] dark:text-[#D97706]" />
        )}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setSourceStats(null);
              setActiveIndex(-1);
              setShowDropdown(true);
            }}
            aria-label="Aramayı temizle"
            className="mr-1.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-11 z-[1150] overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#0B1220]/98">
          {isQueryEmpty ? (
            <div className="space-y-2.5 p-2.5">
              <div>
                <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Hızlı Ara
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setQuery(chip.query);
                        void runServerSearch(chip.query, false);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-900/5 transition-colors hover:bg-[#0F2942] hover:text-white dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10 dark:hover:bg-[#D97706] dark:hover:text-white"
                    >
                      <PlaceKindIcon kind={chip.kind} />
                      <span>{chip.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {emptyQuickItems.length > 0 && (
                <div>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Son Aramalar &amp; Favoriler
                  </p>
                  <ul className="space-y-0.5">
                    {emptyQuickItems.map((place, idx) => (
                      <li key={`empty-${place.placeId}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => handleChoose(place)}
                          className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors ${
                            activeIndex === idx
                              ? "bg-[#0F2942]/10 dark:bg-white/10"
                              : "hover:bg-slate-100 dark:hover:bg-slate-900"
                          }`}
                        >
                          {place.badge === "Kayıtlı" ? (
                            <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                              {place.name}
                            </p>
                            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {place.displayName}
                            </p>
                          </div>
                          <SourceTag label={place.sourceLabel ?? "Yerel"} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 text-[10px] text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
                <span>
                  {results.length} sonuç
                  {sourceStats
                    ? ` (Y:${sourceStats.local} · T:${sourceStats.tomtom} · O:${sourceStats.osm})`
                    : ""}
                </span>
                <span className="font-mono text-[9px] uppercase">/api/search</span>
              </div>
              <ul className="max-h-80 overflow-y-auto p-1.5">
                {results.map((place, idx) => (
                  <li key={`${place.placeId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handleChoose(place)}
                      className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        activeIndex === idx
                          ? "bg-[#0F2942]/10 dark:bg-white/10"
                          : "hover:bg-slate-100 dark:hover:bg-slate-900"
                      }`}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F7FA] dark:bg-slate-900">
                        <PlaceKindIcon kind={place.kind} badge={place.badge} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {place.name}
                          </p>
                          <SourceTag label={place.sourceLabel} />
                        </div>
                        <p className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
                          {place.displayName}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : !isSearching ? (
            <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              “{query.trim()}” için sonuç bulunamadı.
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
