"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Bus,
  CalendarPlus,
  Clock,
  CreditCard,
  Footprints,
  Globe,
  GripVertical,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Repeat,
  Share2,
  Ship,
  Sparkles,
  Train,
  TrainFront,
  Trash2,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import faresData from "@/data/fares.json";
import {
  buildCustomStep,
  calculateCustomRouteSummary,
  convertCustomStepsToEventRouteData,
  convertCustomStepsToSharedRouteData,
  getAvailableLinesForVehicle,
  getStopsForLine,
  inferMetrobusTierId,
} from "@/lib/customRouteCalculator";
import {
  CardType,
  CustomRouteStep,
  EventRouteData,
  IettRoute,
  MetrobusTierId,
  PostVisibility,
  RailNetworkData,
  SavedRouteAlternative,
  SharedRouteData,
  TransitFaresConfig,
  TransitVehicle,
} from "@/types";
import { formatTry } from "./TransitFarePanel";
import { formatMinutesTr } from "./RoutePlanner";

const fares = faresData as TransitFaresConfig;

const CUSTOM_VEHICLE_TABS: Array<{ id: TransitVehicle; label: string }> = [
  { id: "metro", label: "Metro" },
  { id: "tram", label: "Tramvay" },
  { id: "marmaray", label: "Marmaray" },
  { id: "metrobus", label: "Metrobüs" },
  { id: "bus", label: "İETT" },
  { id: "ferry", label: "Vapur" },
  { id: "walk", label: "Yürüyüş" },
];

function MiniVehicleIcon({ vehicle }: { vehicle: TransitVehicle }) {
  switch (vehicle) {
    case "metro":
    case "tram":
      return <TrainFront className="h-3 w-3" />;
    case "marmaray":
      return <Train className="h-3 w-3" />;
    case "bus":
    case "metrobus":
      return <Bus className="h-3 w-3" />;
    case "ferry":
      return <Ship className="h-3 w-3" />;
    case "walk":
      return <Footprints className="h-3 w-3" />;
  }
}

interface CustomRouteBuilderProps {
  railNetwork: RailNetworkData | null;
  iettRoutes: IettRoute[];
  isLoadingIett: boolean;
  cardType: CardType;
  showTraffic?: boolean;
  steps: CustomRouteStep[];
  alternatives: SavedRouteAlternative[];
  onStepsChange: (steps: CustomRouteStep[]) => void;
  onAlternativesChange: (alts: SavedRouteAlternative[]) => void;
  onShareRoute: (payload: {
    title: string;
    description: string;
    visibility: PostVisibility;
    routeData: SharedRouteData;
  }) => Promise<boolean>;
  onUseAsEventRoute: (title: string, routeData: EventRouteData) => void;
  onEnsureIettLoaded: () => void;
}

export function CustomRouteBuilder({
  railNetwork,
  iettRoutes,
  isLoadingIett,
  cardType,
  showTraffic = false,
  steps,
  alternatives,
  onStepsChange,
  onAlternativesChange,
  onShareRoute,
  onUseAsEventRoute,
  onEnsureIettLoaded,
}: CustomRouteBuilderProps) {
  const [isAddFormOpen, setIsAddFormOpen] = useState(steps.length === 0);
  const [vehicle, setVehicle] = useState<TransitVehicle>("metro");
  const [lineSearch, setLineSearch] = useState("");
  const [selectedLineId, setSelectedLineId] = useState<string>("");
  const [isCustomLine, setIsCustomLine] = useState(false);
  const [customLineCode, setCustomLineCode] = useState("");
  const [customLineName, setCustomLineName] = useState("");
  const [fromStop, setFromStop] = useState("");
  const [toStop, setToStop] = useState("");
  const [walkDurationMin, setWalkDurationMin] = useState("8");
  const [metrobusTierOverride, setMetrobusTierOverride] = useState<
    MetrobusTierId | ""
  >("");

  // Drag & Drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Alternative save state
  const [altName, setAltName] = useState("");

  // Share form state (for current route or specific alternative)
  const [shareTarget, setShareTarget] = useState<{
    title: string;
    steps: CustomRouteStep[];
  } | null>(null);
  const [shareDesc, setShareDesc] = useState("");
  const [shareVisibility, setShareVisibility] =
    useState<PostVisibility>("public");
  const [isSharing, setIsSharing] = useState(false);

  const lineOptions = useMemo(
    () => getAvailableLinesForVehicle(vehicle, railNetwork, iettRoutes),
    [vehicle, railNetwork, iettRoutes]
  );

  const filteredLineOptions = useMemo(() => {
    const q = lineSearch.trim().toLocaleUpperCase("tr-TR");
    if (!q) return lineOptions.slice(0, 80);
    return lineOptions
      .filter(
        (l) =>
          l.code.toLocaleUpperCase("tr-TR").includes(q) ||
          l.name.toLocaleUpperCase("tr-TR").includes(q)
      )
      .slice(0, 80);
  }, [lineOptions, lineSearch]);

  const activeLineOption = useMemo(
    () =>
      lineOptions.find((l) => l.id === selectedLineId) ??
      filteredLineOptions[0] ??
      null,
    [lineOptions, filteredLineOptions, selectedLineId]
  );

  const lineStops = useMemo(
    () => getStopsForLine(activeLineOption, railNetwork, iettRoutes),
    [activeLineOption, railNetwork, iettRoutes]
  );

  const summary = useMemo(
    () => calculateCustomRouteSummary(steps, cardType),
    [steps, cardType]
  );

  const altSummaries = useMemo(
    () =>
      alternatives.map((alt) => ({
        alt,
        summary: calculateCustomRouteSummary(alt.steps, cardType),
      })),
    [alternatives, cardType]
  );

  const minDuration = useMemo(() => {
    if (altSummaries.length < 2) return null;
    return Math.min(...altSummaries.map((x) => x.summary.totalDurationMin));
  }, [altSummaries]);

  const minFare = useMemo(() => {
    if (altSummaries.length < 2) return null;
    return Math.min(...altSummaries.map((x) => x.summary.totalFareTry));
  }, [altSummaries]);

  const effectiveFromStop = useMemo(() => {
    if (isCustomLine || vehicle === "walk") return fromStop;
    if (fromStop && lineStops.some((s) => s.name === fromStop)) return fromStop;
    const prevEnd = steps[steps.length - 1]?.toStop;
    if (prevEnd) {
      const match = lineStops.find((s) =>
        s.name
          .toLocaleLowerCase("tr-TR")
          .includes(prevEnd.split("/")[0].trim().toLocaleLowerCase("tr-TR"))
      );
      if (match) return match.name;
    }
    return lineStops[0]?.name ?? "";
  }, [isCustomLine, vehicle, fromStop, lineStops, steps]);

  const effectiveToStop = useMemo(() => {
    if (isCustomLine || vehicle === "walk") return toStop;
    if (
      toStop &&
      toStop !== effectiveFromStop &&
      lineStops.some((s) => s.name === toStop)
    ) {
      return toStop;
    }
    const candidate = lineStops.find((s) => s.name !== effectiveFromStop);
    return candidate?.name ?? lineStops[lineStops.length - 1]?.name ?? "";
  }, [isCustomLine, vehicle, toStop, effectiveFromStop, lineStops]);

  const handleVehicleChange = (next: TransitVehicle) => {
    setVehicle(next);
    setSelectedLineId("");
    setLineSearch("");
    setIsCustomLine(false);
    setMetrobusTierOverride("");
    const prevEnd = steps[steps.length - 1]?.toStop ?? "";
    if (next === "walk") {
      setFromStop(prevEnd);
      setToStop("");
    } else {
      setFromStop("");
      setToStop("");
    }
    if (next === "bus") {
      onEnsureIettLoaded();
    }
  };

  const handleAddStep = () => {
    const startName = effectiveFromStop.trim();
    const endName = effectiveToStop.trim();

    if (vehicle === "walk") {
      if (!startName || !endName) return;
      const newStep = buildCustomStep({
        vehicle: "walk",
        lineOption: null,
        stops: [],
        fromStopName: startName,
        toStopName: endName,
        customDurationMin: Math.max(1, Number(walkDurationMin) || 8),
        railNetwork,
        iettRoutes,
      });
      onStepsChange([...steps, newStep]);
      setFromStop(endName);
      setToStop("");
      return;
    }

    if (isCustomLine) {
      if (!customLineCode.trim() || !startName || !endName) return;
      const newStep = buildCustomStep({
        vehicle,
        lineOption: null,
        stops: [],
        fromStopName: startName,
        toStopName: endName,
        isCustomLine: true,
        customLineCode: customLineCode.trim(),
        customLineName: customLineName.trim(),
        metrobusTierId:
          vehicle === "metrobus"
            ? metrobusTierOverride || "4-9"
            : undefined,
        railNetwork,
        iettRoutes,
      });
      onStepsChange([...steps, newStep]);
      setCustomLineCode("");
      setCustomLineName("");
      setFromStop(endName);
      setToStop("");
      setIsCustomLine(false);
      return;
    }

    if (!activeLineOption || !startName || !endName) return;

    const i1 = lineStops.findIndex((s) => s.name === startName);
    const i2 = lineStops.findIndex((s) => s.name === endName);
    const inferredTier =
      vehicle === "metrobus"
        ? metrobusTierOverride ||
          inferMetrobusTierId(
            i1 >= 0 && i2 >= 0 ? Math.max(1, Math.abs(i2 - i1)) : 4
          )
        : undefined;

    const newStep = buildCustomStep({
      vehicle,
      lineOption: activeLineOption,
      stops: lineStops,
      fromStopName: startName,
      toStopName: endName,
      metrobusTierId: inferredTier,
      railNetwork,
      iettRoutes,
    });
    onStepsChange([...steps, newStep]);
    setFromStop("");
    setToStop("");
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onStepsChange(next);
  };

  const handleDropStep = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const next = [...steps];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    onStepsChange(next);
    setDragIndex(null);
  };

  const handleSaveAlternative = () => {
    if (steps.length === 0) return;
    const defaultLabel = `Alternatif ${alternatives.length + 1}: ${
      summary.usedLineCodes.length > 0
        ? summary.usedLineCodes.join(" + ")
        : "Yürüyüş"
    }`;
    const newAlt: SavedRouteAlternative = {
      id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: altName.trim() || defaultLabel,
      steps: summary.stepsWithFares.map((s) => ({ ...s })),
      createdAt: new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
    onAlternativesChange([...alternatives, newAlt]);
    setAltName("");
  };

  const canSubmitStep =
    vehicle === "walk"
      ? Boolean(effectiveFromStop.trim() && effectiveToStop.trim())
      : isCustomLine
      ? Boolean(
          customLineCode.trim() &&
            effectiveFromStop.trim() &&
            effectiveToStop.trim()
        )
      : Boolean(
          activeLineOption &&
            effectiveFromStop.trim() &&
            effectiveToStop.trim()
        );

  return (
    <div className="space-y-3">
      {/* Adım Ekle (+) Paneli */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
        <button
          type="button"
          onClick={() => setIsAddFormOpen((prev) => !prev)}
          className="flex w-full items-center justify-between text-xs font-bold text-slate-900 dark:text-white"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
              <Plus className="h-3.5 w-3.5" />
            </span>
            Adım Ekle (+)
          </span>
          <span className="text-[10px] font-medium text-teal-700 dark:text-teal-300">
            {isAddFormOpen ? "Gizle" : "Aç"}
          </span>
        </button>

        {isAddFormOpen && (
          <div className="mt-2.5 space-y-2.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
            {/* Araç / Hat Tipi */}
            <div className="flex flex-wrap gap-1">
              {CUSTOM_VEHICLE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleVehicleChange(tab.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                    vehicle === tab.id
                      ? "border-teal-500 bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                  }`}
                >
                  <MiniVehicleIcon vehicle={tab.id} />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {vehicle === "walk" ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={fromStop}
                  onChange={(e) => setFromStop(e.target.value)}
                  placeholder="Başlangıç noktası..."
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="text"
                  value={toStop}
                  onChange={(e) => setToStop(e.target.value)}
                  placeholder="Varış noktası..."
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={walkDurationMin}
                    onChange={(e) => setWalkDurationMin(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-900 focus:outline-none dark:text-white"
                  />
                  <span className="shrink-0 text-[10px] text-slate-500">dk</span>
                </div>
              </div>
            ) : (
              <>
                {/* Hat Seçimi / Özel Hat Ekle */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isCustomLine ? "Özel Hat Bilgileri" : "Hat Seçimi"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomLine((prev) => !prev);
                      setFromStop(steps[steps.length - 1]?.toStop ?? "");
                      setToStop("");
                    }}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      isCustomLine
                        ? "border-amber-500 bg-amber-500 text-slate-950"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    }`}
                  >
                    {isCustomLine ? "Listeden Seç" : "+ Özel Hat Ekle"}
                  </button>
                </div>

                {isCustomLine ? (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={customLineCode}
                        onChange={(e) => setCustomLineCode(e.target.value)}
                        placeholder="Kod (50L, 49Z)"
                        className="col-span-1 rounded-xl border border-amber-400/60 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase text-slate-900 focus:border-amber-500 focus:outline-none dark:border-amber-500/40 dark:bg-slate-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={customLineName}
                        onChange={(e) => setCustomLineName(e.target.value)}
                        placeholder="Hat adı (opsiyonel)"
                        className="col-span-2 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={fromStop}
                        onChange={(e) => setFromStop(e.target.value)}
                        placeholder="Biniş durağı (ör. Alibeyköy)"
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={toStop}
                        onChange={(e) => setToStop(e.target.value)}
                        placeholder="İniş durağı (ör. Beşiktaş)"
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <p className="text-[10px] text-amber-700 dark:text-amber-300">
                      Standart İETT tarifesinden otomatik fiyatlandırılır (aktarma indirimi dahil).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(vehicle === "bus" || lineOptions.length > 8) && (
                      <div className="relative">
                        <input
                          type="text"
                          value={lineSearch}
                          onChange={(e) => {
                            setLineSearch(e.target.value);
                            setSelectedLineId("");
                          }}
                          placeholder={
                            vehicle === "bus"
                              ? "Hat ara: 50L, 49Z, 15F, Beşiktaş..."
                              : "Hat ara..."
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                        {isLoadingIett && vehicle === "bus" && (
                          <Loader2 className="absolute right-2.5 top-2 h-3.5 w-3.5 animate-spin text-teal-500" />
                        )}
                      </div>
                    )}

                    <select
                      value={activeLineOption?.id ?? ""}
                      onChange={(e) => {
                        setSelectedLineId(e.target.value);
                        setFromStop("");
                        setToStop("");
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {filteredLineOptions.length === 0 ? (
                        <option value="">
                          Eşleşen hat bulunamadı — Özel Hat Ekle kullanın
                        </option>
                      ) : (
                        filteredLineOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.code} — {opt.name}
                          </option>
                        ))
                      )}
                    </select>

                    {/* Durak Seçimi */}
                    {lineStops.length >= 2 && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                            Biniş Durağı
                          </label>
                          <select
                            value={effectiveFromStop}
                            onChange={(e) => setFromStop(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            {lineStops.map((st, idx) => (
                              <option key={`${st.name}-${idx}`} value={st.name}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium text-slate-500">
                            İniş Durağı
                          </label>
                          <select
                            value={effectiveToStop}
                            onChange={(e) => setToStop(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            {lineStops.map((st, idx) => (
                              <option key={`${st.name}-${idx}`} value={st.name}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {vehicle === "metrobus" && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5">
                    <span className="text-[10px] font-semibold text-sky-800 dark:text-sky-200">
                      Metrobüs Kademesi
                    </span>
                    <select
                      value={metrobusTierOverride}
                      onChange={(e) =>
                        setMetrobusTierOverride(
                          e.target.value as MetrobusTierId | ""
                        )
                      }
                      className="rounded-lg border border-sky-500/30 bg-white px-2 py-1 text-[10px] text-slate-900 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="">Otomatik (Durağa Göre)</option>
                      {fares.metrobusTiers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label} ({formatTry(t[cardType])})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              disabled={!canSubmitStep}
              onClick={handleAddStep}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Rotaya Adım Ekle</span>
            </button>
          </div>
        )}
      </div>

      {/* Oluşturulan Adım Zinciri */}
      {steps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-400">
          Örn: 1. Adım <strong>M7</strong> (Yeşilpınar → Alibeyköy), 2. Adım{" "}
          <strong>50L</strong> (Alibeyköy → Beşiktaş / Tüpraş Stadyumu).
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Anlık Maliyet & Süre Özeti */}
          <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-br from-slate-50 to-slate-100 p-3 dark:from-slate-900 dark:to-slate-950">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                Özel Rota Özeti ({fares.effectiveDate})
              </span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {summary.transferCount} Aktarma · {summary.totalWalkMin} dk Yürüyüş
              </span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-800">
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <Clock className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                  Süre
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                  {formatMinutesTr(summary.totalDurationMin)}
                </p>
              </div>
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                  Mesafe
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {summary.totalDistanceKm} km
                </p>
              </div>
              <div className="px-1">
                <p className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  Ücret
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-300">
                  {formatTry(summary.totalFareTry)}
                </p>
              </div>
            </div>
          </div>

          {/* Sürükle-Bırak / Oklarla Sıralanabilir Adım Listesi */}
          <ol className="space-y-1.5">
            {summary.stepsWithFares.map((step, index) => (
              <li
                key={step.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropStep(index)}
                className={`flex items-start gap-2 rounded-2xl border bg-white p-2 text-xs shadow-sm transition-colors dark:bg-slate-900/75 dark:shadow-none ${
                  dragIndex === index
                    ? "border-teal-500 opacity-70"
                    : "border-slate-200 dark:border-slate-800/90"
                }`}
              >
                <span
                  title="Sürükleyerek sırala"
                  className="mt-1 cursor-grab text-slate-400 active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </span>

                <span
                  className="mt-0.5 inline-flex min-w-[46px] shrink-0 items-center justify-center rounded-xl px-1.5 py-1 text-[10px] font-bold text-white shadow-sm"
                  style={{ backgroundColor: step.lineColor }}
                >
                  {step.vehicle === "walk" ? (
                    <Footprints className="h-3 w-3" />
                  ) : (
                    step.lineCode
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {index + 1}. {step.fromStop} → {step.toStop}
                    </p>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                      {step.estimatedDurationMin} dk
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{step.lineName}</span>
                    {step.isCustomLine && (
                      <span className="rounded bg-amber-500/15 px-1 py-0.2 font-semibold text-amber-700 dark:text-amber-300">
                        Özel Hat
                      </span>
                    )}
                    {showTraffic && (step.vehicle === "bus" || step.vehicle === "metrobus") && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-700 dark:text-rose-300">
                        Trafik Yavaşlaması Riski
                      </span>
                    )}
                    <span className="font-mono font-semibold text-amber-600 dark:text-amber-300">
                      {step.fareTry === 0 ? "0₺" : formatTry(step.fareTry ?? 0)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-center gap-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveStep(index, -1)}
                    aria-label="Yukarı taşı"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === steps.length - 1}
                    onClick={() => handleMoveStep(index, 1)}
                    aria-label="Aşağı taşı"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStepsChange(steps.filter((s) => s.id !== step.id))
                    }
                    aria-label="Adımı sil"
                    className="rounded p-0.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </li>
            ))}
          </ol>

          {/* Alternatif Olarak Kaydet & Hızlı Eylemler */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={altName}
                onChange={(e) => setAltName(e.target.value)}
                placeholder={`Alternatif ${alternatives.length + 1} adı (opsiyonel)`}
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveAlternative}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Alternatif Kaydet</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setShareTarget({
                    title: `${steps[0].fromStop} → ${steps[steps.length - 1].toStop} (${summary.usedLineCodes.join(" + ") || "Yürüyüş"})`,
                    steps: summary.stepsWithFares,
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-teal-500/40 bg-teal-600 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <Share2 className="h-3 w-3" />
                <span>Rotayı Paylaş</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUseAsEventRoute(
                    `${steps[0].fromStop} → ${steps[steps.length - 1].toStop}`,
                    convertCustomStepsToEventRouteData(summary)
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-500/40 bg-indigo-500/15 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-200"
              >
                <CalendarPlus className="h-3 w-3" />
                <span>Etkinlik Rotası Yap</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kaydedilen Rota Alternatifleri Karşılaştırma */}
      {altSummaries.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Alternatif Karşılaştırması ({altSummaries.length})
            </span>
            <button
              type="button"
              onClick={() => onAlternativesChange([])}
              className="text-[10px] font-medium text-rose-600 hover:underline dark:text-rose-300"
            >
              Temizle
            </button>
          </div>

          <div className="space-y-2">
            {altSummaries.map(({ alt, summary: aSum }) => {
              const isFastest =
                minDuration !== null && aSum.totalDurationMin === minDuration;
              const isCheapest =
                minFare !== null && aSum.totalFareTry === minFare;

              return (
                <div
                  key={alt.id}
                  className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                        {alt.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {aSum.stepsWithFares.map((st, sIdx) => (
                          <span
                            key={`${alt.id}-b-${sIdx}`}
                            className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-bold text-white"
                            style={{ backgroundColor: st.lineColor }}
                          >
                            {st.vehicle === "walk" ? "Yürü" : st.lineCode}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onAlternativesChange(
                          alternatives.filter((x) => x.id !== alt.id)
                        )
                      }
                      aria-label="Alternatifi sil"
                      className="rounded p-1 text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>

                  {/* En Hızlı / En Ekonomik Rozetleri */}
                  {(isFastest || isCheapest) && (
                    <div className="flex flex-wrap gap-1">
                      {isFastest && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Zap className="h-2.5 w-2.5" />
                          En Hızlı
                        </span>
                      )}
                      {isCheapest && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                          <Wallet className="h-2.5 w-2.5" />
                          En Ekonomik
                        </span>
                      )}
                    </div>
                  )}

                  {/* Metrikler */}
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-white p-1.5 text-center text-[10px] dark:bg-slate-900">
                    <div>
                      <p className="text-[9px] text-slate-500">Süre</p>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {aSum.totalDurationMin} dk
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-500">Ücret</p>
                      <p className="font-mono font-bold text-amber-600 dark:text-amber-300">
                        {formatTry(aSum.totalFareTry)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-500">Aktarma</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        <Repeat className="mr-0.5 inline h-2.5 w-2.5" />
                        {aSum.transferCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-500">Yürüyüş</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {aSum.totalWalkMin} dk
                      </p>
                    </div>
                  </div>

                  {/* Aksiyonlar */}
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => onStepsChange(alt.steps)}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-teal-500/60 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Haritada Göster
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setShareTarget({
                          title: alt.name,
                          steps: aSum.stepsWithFares,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
                    >
                      <Share2 className="h-2.5 w-2.5" />
                      Paylaş
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUseAsEventRoute(
                          alt.name,
                          convertCustomStepsToEventRouteData(aSum)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-200"
                    >
                      <CalendarPlus className="h-2.5 w-2.5" />
                      Etkinlik Yap
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Paylaşım Formu */}
      {shareTarget && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!shareTarget.title.trim()) return;
            setIsSharing(true);
            try {
              const targetSummary = calculateCustomRouteSummary(
                shareTarget.steps,
                cardType
              );
              const ok = await onShareRoute({
                title: shareTarget.title.trim(),
                description:
                  shareDesc.trim() ||
                  `${targetSummary.usedLineCodes.join(" → ") || "Yürüyüş"} · ${targetSummary.totalDurationMin} dk · ${formatTry(targetSummary.totalFareTry)}`,
                visibility: shareVisibility,
                routeData: convertCustomStepsToSharedRouteData(
                  targetSummary,
                  cardType
                ),
              });
              if (ok) {
                setShareTarget(null);
                setShareDesc("");
              }
            } finally {
              setIsSharing(false);
            }
          }}
          className="space-y-2 rounded-2xl border border-teal-500/40 bg-white p-3 shadow-sm dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
              Rotayı Toplulukla Paylaş
            </span>
            <button
              type="button"
              onClick={() => setShareTarget(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            required
            value={shareTarget.title}
            onChange={(e) =>
              setShareTarget({ ...shareTarget, title: e.target.value })
            }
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
            disabled={isSharing || !shareTarget.title.trim()}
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
  );
}
