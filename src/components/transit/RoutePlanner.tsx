"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Bus,
  Clock,
  CreditCard,
  Footprints,
  Globe,
  Link2,
  Loader2,
  Locate,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Repeat,
  Route as RouteIcon,
  Share2,
  Ship,
  Train,
  TrainFront,
  Trash2,
  X,
} from "lucide-react";
import faresData from "@/data/fares.json";
import {
  CardType,
  CustomRouteStep,
  EventRouteData,
  IettRoute,
  MetrobusTierId,
  PlannerMode,
  PostVisibility,
  RailNetworkData,
  RouteWaypoint,
  SavedRouteAlternative,
  SharedRouteData,
  TransitFaresConfig,
  TransitItinerary,
  TransitVehicle,
} from "@/types";
import { MultiModalAlternative } from "@/lib/multimodalRouter";
import { CustomRouteBuilder } from "./CustomRouteBuilder";
import { StatusSignalsPanel } from "./StatusSignalsPanel";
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

const QUICK_HUBS: Array<{ label: string; lat: number; lng: number }> = [
  { label: "Kadıköy", lat: 40.9906, lng: 29.0235 },
  { label: "Taksim", lat: 41.0369, lng: 28.9851 },
  { label: "Beşiktaş", lat: 41.0422, lng: 29.0067 },
  { label: "Üsküdar", lat: 41.0253, lng: 29.0128 },
  { label: "Yenikapı", lat: 41.0056, lng: 28.9514 },
  { label: "Bakırköy", lat: 40.9802, lng: 28.8732 },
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

export function formatMinutesTr(minutes: number): string {
  return formatDurationTr(minutes * 60);
}

export function calculateIstanbulkartFare(
  cardType: CardType,
  vehicles: TransitVehicle[],
  metrobusTierId: MetrobusTierId = "4-9"
): { total: number; legPrices: number[] } {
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
  plannerMode: PlannerMode;
  waypoints: RouteWaypoint[];
  transitItinerary: TransitItinerary | null;
  transitAlternatives?: MultiModalAlternative[];
  selectedAltId?: string | null;
  routeData: CalculatedRouteData | null;
  isCalculating: boolean;
  cardType: CardType;
  metrobusTierId: MetrobusTierId;
  vehicles: TransitVehicle[];
  railNetwork: RailNetworkData | null;
  iettRoutes: IettRoute[];
  isLoadingIett: boolean;
  showTraffic?: boolean;
  username?: string;
  customSteps: CustomRouteStep[];
  savedAlternatives: SavedRouteAlternative[];
  onNotify?: (type: "success" | "info", text: string) => void;
  onModeChange: (mode: PlannerMode) => void;
  onClose: () => void;
  onCardTypeChange: (type: CardType) => void;
  onMetrobusTierChange: (tierId: MetrobusTierId) => void;
  onAddVehicle: (vehicle: TransitVehicle) => void;
  onRemoveVehicleAt: (index: number) => void;
  onRemoveWaypoint: (id: string) => void;
  onClearWaypoints: () => void;
  onSwapWaypoints: () => void;
  onSetOriginPreset: (hub: { label: string; lat: number; lng: number }) => void;
  onUseCurrentLocation: () => void;
  onCustomStepsChange: (steps: CustomRouteStep[]) => void;
  onSavedAlternativesChange: (alts: SavedRouteAlternative[]) => void;
  onEnsureIettLoaded: () => void;
  onSelectAlt?: (altId: string) => void;
  onCopyRouteLink?: () => void;
  onUseAsEventRoute: (title: string, routeData: EventRouteData) => void;
  onShareRoute: (payload: {
    title: string;
    description: string;
    visibility: PostVisibility;
    routeData: SharedRouteData;
  }) => Promise<boolean>;
}

export function RoutePlanner({
  isOpen,
  plannerMode,
  waypoints,
  transitItinerary,
  transitAlternatives = [],
  selectedAltId = null,
  routeData,
  isCalculating,
  cardType,
  metrobusTierId,
  vehicles,
  railNetwork,
  iettRoutes,
  isLoadingIett,
  showTraffic = false,
  username,
  customSteps,
  savedAlternatives,
  onNotify,
  onModeChange,
  onClose,
  onCardTypeChange,
  onMetrobusTierChange,
  onAddVehicle,
  onRemoveVehicleAt,
  onRemoveWaypoint,
  onClearWaypoints,
  onSwapWaypoints,
  onSetOriginPreset,
  onUseCurrentLocation,
  onCustomStepsChange,
  onSavedAlternativesChange,
  onEnsureIettLoaded,
  onSelectAlt,
  onCopyRouteLink,
  onUseAsEventRoute,
  onShareRoute,
}: RoutePlannerProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [showShareForm, setShowShareForm] = useState(false);
  const [shareTitle, setShareTitle] = useState("");
  const [shareDesc, setShareDesc] = useState("");
  const [shareVisibility, setShareVisibility] = useState<PostVisibility>("public");
  const [isSharing, setIsSharing] = useState(false);
  const [missingReportStatus, setMissingReportStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");

  const handleReportMissingLine = async () => {
    if (missingReportStatus === "sending" || missingReportStatus === "sent") return;
    setMissingReportStatus("sending");
    try {
      const originLabel = waypoints[0]?.label || "Başlangıç";
      const destinationLabel =
        waypoints[waypoints.length - 1]?.label || "Varış";
      const res = await fetch("/api/transit/report-missing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originLabel,
          destinationLabel,
          note: "Rota önerisinde eksik veya güncel olmayan hat bildirildi.",
        }),
      });
      if (res.ok) {
        setMissingReportStatus("sent");
        onNotify?.("success", "Eksik hat bildiriminiz kaydedildi.");
      } else {
        setMissingReportStatus("error");
      }
    } catch {
      setMissingReportStatus("error");
    }
  };

  const manualFareBreakdown = useMemo(
    () => calculateIstanbulkartFare(cardType, vehicles, metrobusTierId),
    [cardType, vehicles, metrobusTierId]
  );

  if (!isOpen) return null;

  const hasEnoughPoints = waypoints.length >= 2;
  const hasMetrobusManual = vehicles.includes("metrobus");

  return (
    <section
      aria-label="Adım Adım Toplu Taşıma Rota Rehberi"
      className="pointer-events-auto flex max-h-[68dvh] w-[calc(100vw-1.5rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl sm:w-[420px] dark:border-slate-800 dark:bg-slate-950/95 dark:text-slate-100"
    >
      {/* Üst Başlık */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800/90">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <RouteIcon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-white">
              Nasıl Giderim? · Rota Rehberi
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {waypoints.length === 0
                ? "Haritadan Başlangıç (A) veya hızlı semt seçin"
                : waypoints.length === 1
                ? "Haritadan Varış (B) noktasını seçin"
                : "Yalnızca işletmedeki aktif hatlarla rota"}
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

      {/* Mod Sekmeleri: Otomatik Rota / Kendim Oluştur / Manuel */}
      <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-slate-200 bg-slate-100 p-1.5 dark:border-slate-800 dark:bg-slate-900/70">
        <button
          type="button"
          onClick={() => onModeChange("transit")}
          className={`rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
            plannerMode === "transit"
              ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Otomatik Rota
        </button>
        <button
          type="button"
          onClick={() => {
            onModeChange("custom");
            onEnsureIettLoaded();
          }}
          className={`rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
            plannerMode === "custom"
              ? "bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Kendim Oluştur
        </button>
        <button
          type="button"
          onClick={() => onModeChange("manual")}
          className={`rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
            plannerMode === "manual"
              ? "bg-amber-500 text-slate-950 shadow-sm"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          Karayolu
        </button>
      </div>

      {/* Gövde */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {/* Seçilen Noktalar + Hızlı Başlangıç Araçları (Otomatik ve Karayolu modlarında) */}
        {plannerMode !== "custom" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Rota Noktaları ({waypoints.length})
            </span>
            <div className="flex items-center gap-2">
              {waypoints.length >= 2 && (
                <button
                  type="button"
                  onClick={onSwapWaypoints}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300 dark:hover:text-teal-200"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  Ters Çevir
                </button>
              )}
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
          </div>

          {waypoints.length < 2 && (
            <div className="space-y-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                  <Navigation className="h-3.5 w-3.5 text-amber-500" />
                  {waypoints.length === 0
                    ? "Başlangıç için konum veya semt seçin:"
                    : "Başka bir nokta veya hızlı semt ekleyin:"}
                </span>
                <button
                  type="button"
                  disabled={isLocating}
                  onClick={() => {
                    setIsLocating(true);
                    onUseCurrentLocation();
                    window.setTimeout(() => setIsLocating(false), 1800);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
                >
                  <Locate className="h-3 w-3" />
                  Konumum
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {QUICK_HUBS.map((hub) => (
                  <button
                    key={hub.label}
                    type="button"
                    onClick={() => onSetOriginPreset(hub)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-teal-500/60 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-teal-200"
                  >
                    + {hub.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {waypoints.length > 0 && (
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
        )}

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

        {/* MOD 1: ADIM ADIM TOPLU TAŞIMA REHBERİ */}
        {plannerMode === "transit" && (
          <>
            {!hasEnoughPoints ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                Adım adım toplu taşıma yol tarifi için Başlangıç (A) ve Varış (B)
                noktalarını seçin.
              </div>
            ) : !transitItinerary ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs text-amber-800 dark:text-amber-200">
                Seçilen noktalar arasında aktif raylı sistem / metrobüs rotası
                hesaplanıyor veya bulunamadı.
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Multi-Modal Alternatif Kartları (Önerilen / Alternatif) */}
                {transitAlternatives.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Rota Alternatifleri ({transitAlternatives.length})
                    </span>
                    <div className="grid grid-cols-1 gap-1.5">
                      {transitAlternatives.map((alt) => {
                        const isActive =
                          selectedAltId === alt.id ||
                          (!selectedAltId && alt.badge === "recommended");
                        return (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => onSelectAlt?.(alt.id)}
                            className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors ${
                              isActive
                                ? "border-teal-500 bg-teal-500/10 dark:border-teal-400/70 dark:bg-teal-950/30"
                                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                    alt.badge === "recommended"
                                      ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {alt.badge === "recommended"
                                    ? "Önerilen"
                                    : "Alternatif"}
                                </span>
                                {alt.hasLongWalkWarning && (
                                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                                    Uzun yürüyüş
                                  </span>
                                )}
                                <span className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                                  {alt.label}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                                {alt.subtitle} · {alt.itinerary.transferCount} aktarma · İstanbulkart {formatTry(alt.itinerary.totalFareTry)}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                                {formatMinutesTr(alt.itinerary.totalDurationMin)}
                              </p>
                              <p className="font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                                {formatTry(alt.itinerary.totalFareTry)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => void handleReportMissingLine()}
                        disabled={
                          missingReportStatus === "sending" ||
                          missingReportStatus === "sent"
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-800 transition-colors hover:bg-amber-500/20 disabled:opacity-60 dark:text-amber-300"
                      >
                        {missingReportStatus === "sent"
                          ? "Bildirildi"
                          : missingReportStatus === "sending"
                          ? "Gönderiliyor..."
                          : "Eksik hat bildir"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Özet Kartı */}
                <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-br from-slate-50 to-slate-100 p-3 dark:from-slate-900 dark:to-slate-950">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      Toplu Taşıma Özeti
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {transitItinerary.transferCount} Aktarma
                      </span>
                      {transitItinerary.metrobusTierId && (
                        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          Metrobüs {transitItinerary.metrobusTierId} durak
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-800">
                    <div className="px-1">
                      <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <Clock className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                        Süre
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                        {formatMinutesTr(transitItinerary.totalDurationMin)}
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <MapPin className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                        Mesafe
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {transitItinerary.totalDistanceKm} km
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        <CreditCard className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                        Ücret
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                        {formatTry(transitItinerary.totalFareTry)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Rotayı Toplulukla Paylaş & Linki Kopyala */}
                <div className="space-y-2">
                  {!showShareForm ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const fromLbl = waypoints[0]?.label.split("(")[0]?.trim() || "Başlangıç";
                          const toLbl =
                            waypoints[waypoints.length - 1]?.label.split("(")[0]?.trim() ||
                            "Varış";
                          setShareTitle(`${fromLbl} → ${toLbl} Rotası`);
                          setShowShareForm(true);
                        }}
                        className="col-span-2 flex items-center justify-center gap-1.5 rounded-2xl border border-teal-500/40 bg-teal-600 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Toplulukla Paylaş</span>
                      </button>
                      {onCopyRouteLink && (
                        <button
                          type="button"
                          onClick={onCopyRouteLink}
                          title="Rota Linkini Kopyala"
                          className="col-span-1 flex items-center justify-center gap-1 rounded-2xl border border-slate-300 bg-white py-2 text-[11px] font-semibold text-slate-700 hover:border-teal-500/50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Link</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!shareTitle.trim()) return;
                        setIsSharing(true);
                        try {
                          const ok = await onShareRoute({
                            title: shareTitle.trim(),
                            description:
                              shareDesc.trim() ||
                              `${transitItinerary.usedLineCodes.join(" → ") || "Yürüyüş"} (${transitItinerary.totalDurationMin} dk, ${transitItinerary.totalDistanceKm} km)`,
                            visibility: shareVisibility,
                            routeData: {
                              waypoints,
                              steps: transitItinerary.steps,
                              totalDurationMin: transitItinerary.totalDurationMin,
                              totalDistanceKm: transitItinerary.totalDistanceKm,
                              transferCount: transitItinerary.transferCount,
                              totalFareTry: transitItinerary.totalFareTry,
                              cardType,
                              usedLineCodes: transitItinerary.usedLineCodes,
                            },
                          });
                          if (ok) {
                            setShowShareForm(false);
                            setShareTitle("");
                            setShareDesc("");
                          }
                        } finally {
                          setIsSharing(false);
                        }
                      }}
                      className="space-y-2 rounded-2xl border border-teal-500/35 bg-white p-3 dark:bg-slate-900"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                          Rotayı Paylaş
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowShareForm(false)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        value={shareTitle}
                        onChange={(e) => setShareTitle(e.target.value)}
                        placeholder="Rota başlığı..."
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={shareDesc}
                        onChange={(e) => setShareDesc(e.target.value)}
                        placeholder="Rota notu / tavsiyesi (opsiyonel)..."
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShareVisibility("public")}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold ${
                            shareVisibility === "public"
                              ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          <Globe className="h-3 w-3" />
                          Herkese Açık
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareVisibility("private")}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold ${
                            shareVisibility === "private"
                              ? "bg-amber-500 text-slate-950"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          <Lock className="h-3 w-3" />
                          Sadece Ben
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={isSharing || !shareTitle.trim()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950"
                      >
                        {isSharing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5" />
                        )}
                        <span>{isSharing ? "Paylaşılıyor..." : "Yayınla"}</span>
                      </button>
                    </form>
                  )}
                </div>

                {/* Adım Kartları */}
                <ol className="space-y-2">
                  {transitItinerary.steps.map((step, index) => (
                    <li
                      key={step.id}
                      className="relative flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 text-xs shadow-sm dark:border-slate-800/90 dark:bg-slate-900/75 dark:shadow-none"
                    >
                      {/* Adım İkonu / Hat Rozeti */}
                      {step.kind === "transit" ? (
                        <span
                          className="mt-0.5 inline-flex min-w-[52px] shrink-0 items-center justify-center rounded-xl px-2 py-1 text-[10px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: step.lineColor || "#0ea5e9" }}
                        >
                          {step.lineCode}
                        </span>
                      ) : step.kind === "transfer" ? (
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                          <Repeat className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <Footprints className="h-3.5 w-3.5" />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold leading-snug text-slate-900 dark:text-slate-100">
                            {index + 1}. {step.title}
                          </p>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            {step.durationMin} dk
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                          {step.subtitle}
                        </p>
                        {step.kind === "transit" && step.fareTry !== undefined && (
                          <p className="mt-1 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-300">
                            Biniş / Aktarma Ücreti: {formatTry(step.fareTry)}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}

        {/* MOD 1.5: KENDİM OLUŞTUR (ADIM ADIM ÖZEL ROTA & ALTERNATİFLER) */}
        {plannerMode === "custom" && (
          <CustomRouteBuilder
            railNetwork={railNetwork}
            iettRoutes={iettRoutes}
            isLoadingIett={isLoadingIett}
            cardType={cardType}
            showTraffic={showTraffic}
            steps={customSteps}
            alternatives={savedAlternatives}
            onStepsChange={onCustomStepsChange}
            onAlternativesChange={onSavedAlternativesChange}
            onShareRoute={onShareRoute}
            onUseAsEventRoute={onUseAsEventRoute}
            onEnsureIettLoaded={onEnsureIettLoaded}
          />
        )}

        {/* MOD 2: MANUEL ARAÇ ZİNCİRİ & OSRM KARAYOLU */}
        {plannerMode === "manual" && (
          <div className="space-y-3">
            {hasMetrobusManual && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
                <label
                  htmlFor="metrobus-tier-select"
                  className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-200"
                >
                  <span>Metrobüs Durak Kademesi</span>
                  <span className="font-mono">
                    {formatTry(
                      (
                        fares.metrobusTiers.find(
                          (t) => t.id === metrobusTierId
                        ) ?? fares.metrobusTiers[3]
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Araç Zinciri
                </span>
                <span className="text-[10px] text-slate-500">
                  Aktarma indirimi otomatik
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/50">
                {vehicles.length === 0 ? (
                  <span className="text-[11px] text-slate-500">
                    Aşağıdan araç ekleyin...
                  </span>
                ) : (
                  vehicles.map((v, idx) => {
                    const meta = VEHICLE_OPTIONS.find((opt) => opt.id === v);
                    const price = manualFareBreakdown.legPrices[idx] ?? 0;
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

            <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-br from-slate-50 to-slate-100 p-3 shadow-inner dark:from-slate-900 dark:to-slate-950">
              <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Karayolu &amp; Ücret Özeti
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
                      {formatTry(manualFareBreakdown.total)}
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
                      {formatTry(manualFareBreakdown.total)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Anlık Durum Etiketleri (2 saatlik TTL sinyalleri) */}
        <StatusSignalsPanel username={username} onNotify={onNotify} />
      </div>
    </section>
  );
}
