"use client";

import { useEffect, useRef, useState } from "react";
import {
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
import { ISTANBUL_TRANSFER_HUBS } from "@/data/customTransitCatalog";
import {
  getTomTomApiKey,
  PlaceCategoryKind,
  searchTomTomFuzzy,
} from "@/lib/tomtom";
import { RailNetworkStation } from "@/types";

export interface NominatimPlace {
  placeId: number | string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  kind?: PlaceCategoryKind;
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

function PlaceKindIcon({ kind }: { kind?: PlaceCategoryKind }) {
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
      return <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />;
  }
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
    (p) => p.name.toLocaleLowerCase("tr-TR") !== place.name.toLocaleLowerCase("tr-TR")
  );
  const next = [place, ...existing].slice(0, 6);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // sessizce geç
  }
  return next;
}

function searchLocalFallback(
  query: string,
  railStations?: RailNetworkStation[]
): NominatimPlace[] {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  const hits: NominatimPlace[] = [];
  const seen = new Set<string>();

  if (railStations && railStations.length > 0) {
    for (const st of railStations) {
      const key = st.name.toLocaleLowerCase("tr-TR");
      if (key.includes(q) && !seen.has(key)) {
        seen.add(key);
        hits.push({
          placeId: `rail-${st.id}`,
          name: st.name,
          displayName: st.isTransfer
            ? "İstanbul · Raylı Sistem Aktarma Merkezi"
            : "İstanbul · Raylı Sistem İstasyonu",
          lat: st.lat,
          lng: st.lng,
          kind: "metro",
        });
      }
      if (hits.length >= 4) break;
    }
  }

  for (const [hubKey, coords] of Object.entries(ISTANBUL_TRANSFER_HUBS)) {
    if (hits.length >= 6) break;
    if (hubKey.includes(q) && !seen.has(hubKey)) {
      seen.add(hubKey);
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
      });
    }
  }

  return hits;
}

interface LocationSearchProps {
  railStations?: RailNetworkStation[];
  onSelectPlace: (place: NominatimPlace) => void;
  onError: (msg: string) => void;
}

export function LocationSearch({
  railStations,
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
  const [sourceLabel, setSourceLabel] = useState<"tomtom" | "local">("tomtom");

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);

  // Dışarı tıklayınca dropdown kapat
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

  const runSearch = async (trimmed: string, notifyEmpty: boolean) => {
    const seq = ++requestSeqRef.current;
    const tomtomKey = getTomTomApiKey();

    setIsSearching(true);
    setShowDropdown(true);

    try {
      let mapped: NominatimPlace[] = [];

      if (tomtomKey) {
        try {
          mapped = await searchTomTomFuzzy(
            trimmed,
            tomtomKey,
            AbortSignal.timeout(5000)
          );
          if (seq === requestSeqRef.current && mapped.length > 0) {
            setSourceLabel("tomtom");
          }
        } catch {
          mapped = [];
        }
      }

      if (mapped.length === 0) {
        mapped = searchLocalFallback(trimmed, railStations);
        if (seq === requestSeqRef.current) setSourceLabel("local");
      }

      if (seq !== requestSeqRef.current) return;
      setResults(mapped);
      setActiveIndex(mapped.length > 0 ? 0 : -1);

      if (notifyEmpty && mapped.length === 0) {
        onError(`"${trimmed}" için İstanbul'da sonuç bulunamadı.`);
      }
    } catch {
      if (seq !== requestSeqRef.current) return;
      const local = searchLocalFallback(trimmed, railStations);
      setResults(local);
      setSourceLabel("local");
      setActiveIndex(local.length > 0 ? 0 : -1);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsSearching(false);
      }
    }
  };

  // 300ms debounce canlı öneri
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const timer = window.setTimeout(() => {
      void runSearch(trimmed, false);
    }, 300);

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const list = query.trim().length < 2 ? recents : results;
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
    void runSearch(trimmed, true);
  };

  const isQueryEmpty = query.trim().length < 2;

  return (
    <div ref={wrapperRef} className="relative w-full max-w-xs sm:max-w-sm">
      <form
        onSubmit={handleSubmit}
        className="flex items-center overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md focus-within:border-teal-500 dark:border-slate-800/90 dark:bg-slate-950/90 dark:focus-within:border-teal-500/70"
      >
        <Search className="ml-3 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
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
          placeholder="Tüpraş, Yeşilpınar, Kadıköy ara..."
          aria-label="İstanbul konum ve durak arama"
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        {isSearching && (
          <Loader2 className="mr-1 h-3.5 w-3.5 shrink-0 animate-spin text-teal-500" />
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
        <div className="absolute left-0 right-0 top-11 z-[1150] overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/98">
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
                        void runSearch(chip.query, false);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-teal-500/60 hover:bg-teal-500/10 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-teal-300"
                    >
                      <PlaceKindIcon kind={chip.kind} />
                      <span>{chip.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Son Aramalar */}
              {recents.length > 0 && (
                <div>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Son Aramalar
                  </p>
                  <ul className="space-y-0.5">
                    {recents.map((place, idx) => (
                      <li key={`recent-${place.placeId}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => handleChoose(place)}
                          className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors ${
                            activeIndex === idx
                              ? "bg-teal-500/15"
                              : "hover:bg-slate-100 dark:hover:bg-slate-900"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                              {place.name}
                            </p>
                            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {place.displayName}
                            </p>
                          </div>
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
                <span>
                  {sourceLabel === "tomtom"
                    ? "TomTom Akıllı Arama"
                    : "İstanbul Durak & Mekan Listesi"}
                </span>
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
                          ? "bg-teal-500/15"
                          : "hover:bg-slate-100 dark:hover:bg-slate-900"
                      }`}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900">
                        <PlaceKindIcon kind={place.kind} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {place.name}
                        </p>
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
