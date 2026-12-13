"use client";

import { useMemo } from "react";
import {
  Bus,
  Clock,
  CreditCard,
  Footprints,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route as RouteIcon,
  Ship,
  Train,
  TrainFront,
  Trash2,
  X,
} from "lucide-react";
import faresData from "@/data/fares.json";
import {
  CardType,
  MetrobusTierId,
  RouteWaypoint,
  TransitFaresConfig,
  TransitVehicle,
} from "@/types";
import { formatTry } from "./TransitFarePanel";

const fares = faresData as TransitFaresConfig;

export const VEHICLE_OPTIONS: Array<{
  id: TransitVehicle;
  label: string;
  shortLabel: string;
}> = [
  { id: "metro", label: "Metro", shortLabel: "Metro" },
  { id: "bus", label: "Otobüs (İETT / ÖHO)", shortLabel: "İETT" },
  { id: "metrobus", label: "Metrobüs", shortLabel: "Metrobüs" },
  { id: "marmaray", label: "Marmaray / Raylı", shortLabel: "Marmaray" },
  { id: "tram", label: "Tramvay / Tünel", shortLabel: "Tramvay" },
  { id: "ferry", label: "Vapur", shortLabel: "Vapur" },
  { id: "walk", label: "Yürüme", shortLabel: "Yürüme" },
];

export interface CalculatedRouteData {
  coordinates: [number, number][];
  distanceKm: number;
  durationSeconds: number;
  isFallback: boolean;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function buildFallbackRoute(
  waypoints: RouteWaypoint[],
  vehicles: TransitVehicle[]
): CalculatedRouteData {
  let rawKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    rawKm += haversineDistanceKm(
      waypoints[i].lat,
      waypoints[i].lng,
      waypoints[i + 1].lat,
      waypoints[i + 1].lng
    );
  }
  const distanceKm = Number((rawKm * 1.32).toFixed(2));
  const walkOnly = vehicles.length > 0 && vehicles.every((v) => v === "walk");
  const avgSpeedKmh = walkOnly ? 4.8 : 26;
  const durationSeconds = Math.max(
    60,
    Math.round((distanceKm / avgSpeedKmh) * 3600)
  );

  return {
    coordinates: waypoints.map((w) => [w.lat, w.lng]),
    distanceKm,
    durationSeconds,
    isFallback: true,
  };
}

export async function fetchOsrmRoute(
  waypoints: RouteWaypoint[],
  vehicles: TransitVehicle[]
): Promise<CalculatedRouteData> {
  if (waypoints.length < 2) {
    return {
      coordinates: [],
      distanceKm: 0,
      durationSeconds: 0,
      isFallback: false,
    };
  }

  const coordsParam = waypoints.map((w) => `${w.lng},${w.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) {
      return buildFallbackRoute(waypoints, vehicles);
    }
    const json = await res.json();
    const route = json?.routes?.[0];
    const coords: Array<[number, number]> | undefined =
      route?.geometry?.coordinates;

    if (!route || !Array.isArray(coords) || coords.length < 2) {
      return buildFallbackRoute(waypoints, vehicles);
    }

    return {
      coordinates: coords.map(([lng, lat]) => [lat, lng]),
      distanceKm: Number(((route.distance ?? 0) / 1000).toFixed(2)),
      durationSeconds: Math.round(route.duration ?? 0),
      isFallback: false,
    };
  } catch {
    return buildFallbackRoute(waypoints, vehicles);
  }
}

export function formatDurationTr(seconds: number): string {
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} dk`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} saat ${mins} dk` : `${hours} saat`;
}

export interface FareCalculationResult {
  total: number;
  legPrices: number[];
}

/**
 * 20.07.2026 İstanbulkart tarifesine göre kuruşu kuruşuna tam ücret hesaplama.
 */
export function calculateIstanbulkartFare(
  cardType: CardType,
  vehicles: TransitVehicle[],
  metrobusTierId: MetrobusTierId = "4-9"
): FareCalculationResult {
  const tier = fares.cards[cardType];
  const metrobusTier =
    fares.metrobusTiers.find((t) => t.id === metrobusTierId) ??
    fares.metrobusTiers[3];

  let totalKurus = 0;
  let paidBoardingIndex = 0;
  const legPrices: number[] = [];

  for (const vehicle of vehicles) {
    if (vehicle === "walk") {
      legPrices.push(0);
      continue;
    }

    const getTransferAmount = (idx: number): number => {
      if (idx === 0) return tier.ilk_basim;
      if (idx === 1) return tier.aktarma_1;
      if (idx === 2) return tier.aktarma_2;
      return tier.aktarma_3_5;
    };

    let legFare = 0;
    if (vehicle === "metrobus") {
      const fullMetrobus = metrobusTier[cardType];
      if (paidBoardingIndex === 0) {
        legFare = fullMetrobus;
      } else {
        // Metrobüse aktarmada indirimli kademe/aktarma mantığı
        const transferFare = getTransferAmount(paidBoardingIndex);
        legFare = Math.min(fullMetrobus, transferFare);
      }
    } else {
      legFare = getTransferAmount(paidBoardingIndex);
    }

    const kurus = Math.round(legFare * 100);
    totalKurus += kurus;
    legPrices.push(kurus / 100);
    paidBoardingIndex += 1;
  }

  return {
    total: totalKurus / 100,
    legPrices,
  };
}

function VehicleIcon({ vehicle }: { vehicle: TransitVehicle }) {
  switch (vehicle) {
    case "metro":
    case "tram":
      return <TrainFront className="h-3.5 w-3.5" />;
    case "marmaray":
      return <Train className="h-3.5 w-3.5" />;
    case "bus":
    case "metrobus":
      return <Bus className="h-3.5 w-3.5" />;
    case "ferry":
      return <Ship className="h-3.5 w-3.5" />;
    case "walk":
      return <Footprints className="h-3.5 w-3.5" />;
  }
}

interface RoutePlannerProps {
  isOpen: boolean;
  waypoints: RouteWaypoint[];
  routeData: CalculatedRouteData | null;
  isCalculating: boolean;
  cardType: CardType;
  metrobusTierId: MetrobusTierId;
  vehicles: TransitVehicle[];
  onClose: () => void;
  onCardTypeChange: (type: CardType) => void;
  onMetrobusTierChange: (tierId: MetrobusTierId) => void;
  onAddVehicle: (vehicle: TransitVehicle) => void;
  onRemoveVehicleAt: (index: number) => void;
  onRemoveWaypoint: (id: string) => void;
  onClearWaypoints: () => void;
}

export function RoutePlanner({
  isOpen,
  waypoints,
  routeData,
  isCalculating,
  cardType,
  metrobusTierId,
  vehicles,
  onClose,
  onCardTypeChange,
  onMetrobusTierChange,
  onAddVehicle,
  onRemoveVehicleAt,
  onRemoveWaypoint,
  onClearWaypoints,
}: RoutePlannerProps) {
  const fareBreakdown = useMemo(
    () => calculateIstanbulkartFare(cardType, vehicles, metrobusTierId),
    [cardType, vehicles, metrobusTierId]
  );

  if (!isOpen) return null;

  const hasEnoughPoints = waypoints.length >= 2;
  const hasMetrobus = vehicles.includes("metrobus");

  return (
    <section
      aria-label="Rota ve İstanbulkart Ücret Hesaplayıcı"
      className="pointer-events-auto flex max-h-[62dvh] w-[calc(100vw-1.5rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl sm:w-[400px] dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-100"
    >
      {/* Üst Başlık */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800/90">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <RouteIcon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">
              Rota &amp; İstanbulkart Hesaplayıcı
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {waypoints.length === 0
                ? "Haritadan Başlangıç (A) noktasını seçin"
                : waypoints.length === 1
                ? "Haritadan Varış (B) noktasını seçin"
                : "Haritaya tıklayarak ara durak ekleyebilirsiniz"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Rota modunu kapat"
          className="rounded-xl border border-slate-200 bg-slate-100 p-1.5 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Gövde */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {/* Seçilen Noktalar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Rota Noktaları ({waypoints.length})
            </span>
            {waypoints.length > 0 && (
              <button
                type="button"
                onClick={onClearWaypoints}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-500 dark:text-rose-300 dark:hover:text-rose-200"
              >
                <Trash2 className="h-3 w-3" />
                Temizle
              </button>
            )}
          </div>

          {waypoints.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              <Navigation className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
              <span>
                Harita üzerinde tıklayarak Başlangıç (A) ve Varış (B) noktalarını
                belirleyin.
              </span>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {waypoints.map((wp, idx) => {
                const badge =
                  idx === 0
                    ? "A"
                    : idx === waypoints.length - 1
                    ? "B"
                    : `${idx}`;
                return (
                  <li
                    key={wp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-800/90 dark:bg-slate-900/70"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          idx === 0
                            ? "bg-emerald-500 text-slate-950"
                            : idx === waypoints.length - 1
                            ? "bg-amber-400 text-slate-950"
                            : "bg-slate-700 text-white"
                        }`}
                      >
                        {badge}
                      </span>
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {wp.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveWaypoint(wp.id)}
                      aria-label="Noktayı kaldır"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-300"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Kart Tipi Seçimi */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <CreditCard className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              İstanbulkart Tipi
            </span>
            <span className="text-[10px] font-medium text-rose-600 dark:text-rose-300">
              Tarife: {fares.effectiveDate}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                { id: "tam", label: "Tam" },
                { id: "ogrenci", label: "Öğrenci" },
                { id: "ogrenci_30_ustu", label: "30+ Öğr." },
                { id: "sosyal", label: "Sosyal" },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onCardTypeChange(option.id)}
                className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-colors ${
                  cardType === option.id
                    ? "border-teal-500 bg-teal-600 text-white dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-200"
                    : "border-slate-200 bg-slate-100 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Metrobüs Durak Kademesi Seçici (Metrobüs seçiliyse) */}
        {hasMetrobus && (
          <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
            <label
              htmlFor="metrobus-tier-select"
              className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-200"
            >
              <span>Metrobüs Durak Kademesi</span>
              <span className="font-mono">
                {formatTry(
                  (
                    fares.metrobusTiers.find((t) => t.id === metrobusTierId) ??
                    fares.metrobusTiers[3]
                  )[cardType]
                )}
              </span>
            </label>
            <select
              id="metrobus-tier-select"
              value={metrobusTierId}
              onChange={(e) =>
                onMetrobusTierChange(e.target.value as MetrobusTierId)
              }
              className="w-full rounded-lg border border-amber-500/30 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
            >
              {fares.metrobusTiers.map((tier) => (
                <option key={tier.id} value={tier.id}>
                  {tier.label} — {formatTry(tier[cardType])}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Araç Zinciri (Aktarma Hesaplayıcı) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kullanılacak Araç Zinciri
            </span>
            <span className="text-[10px] text-slate-500">
              Aktarma indirimi otomatik
            </span>
          </div>

          {/* Seçili Araç Sırası */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/50">
            {vehicles.length === 0 ? (
              <span className="text-[11px] text-slate-500">
                Aşağıdan araç ekleyin...
              </span>
            ) : (
              vehicles.map((v, idx) => {
                const meta = VEHICLE_OPTIONS.find((opt) => opt.id === v);
                const price = fareBreakdown.legPrices[idx] ?? 0;
                return (
                  <button
                    key={`${v}-${idx}`}
                    type="button"
                    onClick={() => onRemoveVehicleAt(idx)}
                    title="Kaldırmak için tıklayın"
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/15 px-2 py-1 text-[11px] font-medium text-teal-800 hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-700 dark:text-teal-200 dark:hover:text-rose-200"
                  >
                    <VehicleIcon vehicle={v} />
                    <span>{meta?.shortLabel ?? v}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      ({price === 0 ? "0₺" : formatTry(price)})
                    </span>
                    <X className="h-3 w-3 opacity-70" />
                  </button>
                );
              })
            )}
          </div>

          {/* Araç Ekleme Butonları */}
          <div className="flex flex-wrap gap-1.5">
            {VEHICLE_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onAddVehicle(v.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
              >
                <Plus className="h-3 w-3 text-amber-500 dark:text-amber-400" />
                <span>{v.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Özet Kartı */}
        <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-br from-slate-50 to-slate-100 p-3 shadow-inner dark:from-slate-900 dark:to-slate-950">
          <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Rota Özeti
            </span>
            {routeData?.isFallback && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                Haversine Tahmini
              </span>
            )}
          </div>

          {isCalculating ? (
            <div className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
              Rota ve süre hesaplanıyor...
            </div>
          ) : !hasEnoughPoints || !routeData ? (
            <div className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-800">
              <div className="px-1">
                <p className="text-[10px] text-slate-500">Tahmini Süre</p>
                <p className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  —
                </p>
              </div>
              <div className="px-1">
                <p className="text-[10px] text-slate-500">Toplam Mesafe</p>
                <p className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  —
                </p>
              </div>
              <div className="px-1">
                <p className="text-[10px] text-slate-500">İstanbulkart</p>
                <p className="mt-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                  {formatTry(fareBreakdown.total)}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-800">
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <Clock className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                  Süre
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                  {formatDurationTr(routeData.durationSeconds)}
                </p>
              </div>
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                  Mesafe
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {routeData.distanceKm} km
                </p>
              </div>
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  Ücret
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                  {formatTry(fareBreakdown.total)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
