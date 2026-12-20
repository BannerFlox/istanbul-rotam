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
import {
  getTomTomApiKey,
  PlaceCategoryKind,
  searchTomTomFuzzy,
} from "@/lib/tomtom";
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

function BadgePill({ badge }: { badge?: NominatimPlace["badge"] }) {
  if (!badge) return null;
  const cls =
    badge === "Kayıtlı"
      ? "bg-[#D97706]/15 text-[#B45309] dark:text-amber-300"
      : badge === "Durak"
      ? "bg-[#0F2942]/10 text-[#0F2942] dark:bg-sky-500/20 dark:text-sky-200"
      : badge === "Hat"
      ? "bg-[#E11D48]/15 text-[#BE123C] dark:text-rose-300"
      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

  return (
    <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${cls}`}>
      {badge}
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
    (p) =>
      p.name.toLocaleLowerCase("tr-TR") !==
      place.name.toLocaleLowerCase("tr-TR")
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
    const normName = item.name.trim().toLocaleLowerCase("tr-TR");
    const isDuplicate = unique.some((u) => {
      const uName = u.name.trim().toLocaleLowerCase("tr-TR");
      if (uName === normName) return true;
      return distanceMeters(u.lat, u.lng, item.lat, item.lng) <= 80;
    });
    if (!isDuplicate) {
      unique.push(item);
    }
  }
  return unique;
}

function searchLocalCatalog(
  query: string,
  railStations?: RailNetworkStation[],
  savedPlaces?: SavedPlace[]
): NominatimPlace[] {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  const hits: NominatimPlace[] = [];

  // 1) Kayıtlı yerler (saved_places)
  if (savedPlaces && savedPlaces.length > 0) {
    for (const sp of savedPlaces) {
      if (sp.label.toLocaleLowerCase("tr-TR").includes(q)) {
        hits.push({
          placeId: `saved-${sp.id}`,
          name: sp.label,
          displayName: "Kayıtlı Yeriniz",
          lat: sp.lat,
          lng: sp.lng,
          kind: "address",
          badge: "Kayıtlı",
        });
      }
    }
  }

  // 2) Raylı sistem durakları
  if (railStations && railStations.length > 0) {
    for (const st of railStations) {
      if (st.name.toLocaleLowerCase("tr-TR").includes(q)) {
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
        });
      }
      if (hits.length >= 6) break;
    }
  }

  // 3) İETT / Vapur kürasyonlu hat kodları ve durakları
  for (const line of CURATED_TRANSIT_LINES) {
    const codeMatch = line.code.toLocaleLowerCase("tr-TR").includes(q);
    const nameMatch = line.name.toLocaleLowerCase("tr-TR").includes(q);
    if (codeMatch || nameMatch) {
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
        });
      }
    }
    for (const stop of line.stops) {
      if (stop.name.toLocaleLowerCase("tr-TR").includes(q)) {
        hits.push({
          placeId: `curstop-${line.code}-${stop.name}`,
          name: stop.name,
          displayName: `İstanbul · ${line.code} Durağı`,
          lat: stop.lat,
          lng: stop.lng,
          kind: "bus",
          badge: "Durak",
        });
      }
      if (hits.length >= 10) break;
    }
    if (hits.length >= 10) break;
  }

  // 4) Sık aranan İstanbul noktaları / aktarma merkezleri
  for (const [hubKey, coords] of Object.entries(ISTANBUL_TRANSFER_HUBS)) {
    if (hits.length >= 12) break;
    if (hubKey.includes(q)) {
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
        kind: hubKey.includes("metro") ? "metro" : "address",
        badge: "Durak",
      });
    }
  }

  return deduplicatePlaces(hits).slice(0, 6);
}

async function searchOsmNominatim(
  query: string,
  signal?: AbortSignal
): Promise<NominatimPlace[]> {
  try {
    const params = new URLSearchParams({
      format: "json",
      q: query,
      viewbox: "28.0,41.4,29.9,40.8",
      bounded: "1",
      countrycodes: "tr",
      limit: "6",
      "accept-language": "tr",
    });
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return data.map((item) => ({
      placeId: `osm-${item.place_id}`,
      name: item.display_name.split(",")[0]?.trim() || query,
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      kind: "address",
      badge: "OSM",
    }));
  } catch {
    return [];
  }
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

  const runHybridSearch = async (trimmed: string, notifyEmpty: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    setShowDropdown(true);

    // 1) Yerel katalog hemen hesaplanır ve gösterilir
    const localHits = searchLocalCatalog(trimmed, railStations, savedPlaces);
    if (localHits.length > 0) {
      setResults(localHits);
      setActiveIndex(0);
    }

    try {
      // 2) TomTom Search API
      const tomtomKey = getTomTomApiKey();
      let tomtomHits: NominatimPlace[] = [];
      if (tomtomKey) {
        try {
          const raw = await searchTomTomFuzzy(
            trimmed,
            tomtomKey,
            controller.signal
          );
          tomtomHits = raw.map((item) => ({
            ...item,
            badge: "TomTom" as const,
          }));
        } catch {
          tomtomHits = [];
        }
      }

      if (controller.signal.aborted) return;

      // 3) TomTom'dan 4'ten az sonuç geldiyse OSM/Nominatim yedek çağrısı
      let osmHits: NominatimPlace[] = [];
      if (tomtomHits.length < 4) {
        osmHits = await searchOsmNominatim(trimmed, controller.signal);
      }

      if (controller.signal.aborted) return;

      const merged = deduplicatePlaces([
        ...localHits,
        ...tomtomHits,
        ...osmHits,
      ]).slice(0, 10);

      setResults(merged);
      setActiveIndex(merged.length > 0 ? 0 : -1);

      if (notifyEmpty && merged.length === 0) {
        onError(`"${trimmed}" için İstanbul'da sonuç bulunamadı.`);
      }
    } catch {
      if (controller.signal.aborted) return;
      setResults(localHits);
      setActiveIndex(localHits.length > 0 ? 0 : -1);
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  };

  // 250ms debounce
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(() => {
      void runHybridSearch(trimmed, false);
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
    })),
  ]).slice(0, 6);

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
    void runHybridSearch(trimmed, true);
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
              {/* Hızlı Kategori Çipleri */}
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
                        void runHybridSearch(chip.query, false);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-900/5 transition-colors hover:bg-[#0F2942] hover:text-white dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10 dark:hover:bg-[#D97706] dark:hover:text-white"
                    >
                      <PlaceKindIcon kind={chip.kind} />
                      <span>{chip.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Son Aramalar & Favori / Kayıtlı Yerler */}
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
                          <BadgePill badge={place.badge} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1 text-[10px] text-slate-400 dark:border-slate-800/70">
                <span>Hibrit Arama (Yerel + TomTom + OSM)</span>
                <span>{results.length} öneri</span>
              </div>
              <ul className="max-h-64 overflow-y-auto p-1.5">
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
                          <BadgePill badge={place.badge} />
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
