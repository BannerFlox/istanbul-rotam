"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { getTomTomApiKey, searchTomTomFuzzy } from "@/lib/tomtom";

export interface NominatimPlace {
  placeId: number | string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
}

interface LocationSearchProps {
  onSelectPlace: (place: NominatimPlace) => void;
  onError: (msg: string) => void;
}

export function LocationSearch({ onSelectPlace, onError }: LocationSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimPlace[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [providerLabel, setProviderLabel] = useState<"tomtom" | "osm">("osm");
  const requestSeqRef = useRef(0);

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
          if (seq === requestSeqRef.current) setProviderLabel("tomtom");
        } catch {
          // TomTom hata verirse Nominatim yedeğine geç
          mapped = [];
        }
      }

      if (mapped.length === 0) {
        const params = new URLSearchParams({
          format: "json",
          q: `${trimmed}, İstanbul`,
          viewbox: "28.50,41.35,29.55,40.80",
          countrycodes: "tr",
          limit: "5",
          "accept-language": "tr",
        });

        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?${params.toString()}`,
          { signal: AbortSignal.timeout(5500) }
        );

        if (res.ok) {
          const data = (await res.json()) as Array<{
            place_id: number;
            display_name: string;
            lat: string;
            lon: string;
          }>;
          mapped = data.map((item) => ({
            placeId: item.place_id,
            name: item.display_name.split(",")[0]?.trim() || trimmed,
            displayName: item.display_name,
            lat: Number(item.lat),
            lng: Number(item.lon),
          }));
          if (seq === requestSeqRef.current) setProviderLabel("osm");
        }
      }

      if (seq !== requestSeqRef.current) return;
      setResults(mapped);

      if (notifyEmpty && mapped.length === 0) {
        onError(`"${trimmed}" için İstanbul'da sonuç bulunamadı.`);
      }
    } catch {
      if (seq !== requestSeqRef.current) return;
      if (notifyEmpty) {
        onError("Konum araması yapılamadı. Lütfen tekrar deneyin.");
      }
      setResults([]);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsSearching(false);
      }
    }
  };

  // Kullanıcı yazdıkça otomatik öneri (debounce 320ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runSearch(trimmed, false);
    }, 320);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    void runSearch(trimmed, true);
  };

  return (
    <div className="relative w-full max-w-xs sm:max-w-sm">
      <form
        onSubmit={handleSubmit}
        className="flex items-center overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md focus-within:border-teal-500 dark:border-slate-800/90 dark:bg-slate-950/90 dark:focus-within:border-teal-500/70"
      >
        <Search className="ml-3 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim().length < 2) {
              setResults([]);
              setShowDropdown(false);
            }
          }}
          onFocus={() => {
            if (results.length > 0) setShowDropdown(true);
          }}
          placeholder="Tüpraş, Yeşilpınar, Kadıköy ara..."
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setShowDropdown(false);
            }}
            aria-label="Aramayı temizle"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="submit"
          disabled={isSearching || query.trim().length < 2}
          className="mr-1 rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-teal-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
        >
          {isSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Ara"}
        </button>
      </form>

      {showDropdown && results.length > 0 && (
        <div className="absolute left-0 right-0 top-11 z-[1150] overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/98">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1 text-[10px] text-slate-400 dark:border-slate-800/70">
            <span>
              {providerLabel === "tomtom"
                ? "TomTom Akıllı Arama"
                : "OpenStreetMap Arama"}
            </span>
            <span>{results.length} öneri</span>
          </div>
          <ul className="max-h-60 overflow-y-auto p-1.5">
            {results.map((place) => (
              <li key={place.placeId}>
                <button
                  type="button"
                  onClick={() => {
                    setQuery(place.name);
                    onSelectPlace(place);
                    setShowDropdown(false);
                  }}
                  className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-900"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                  <div className="min-w-0">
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
        </div>
      )}
    </div>
  );
}
