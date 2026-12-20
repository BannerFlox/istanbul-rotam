import faresData from "@/data/fares.json";
import {
  CURATED_TRANSIT_LINES,
  resolveStopCoordinate,
} from "@/data/customTransitCatalog";
import {
  CardType,
  CustomRouteStep,
  CustomRouteSummary,
  EventRouteData,
  IettRoute,
  MetrobusTierId,
  RailNetworkData,
  RouteWaypoint,
  SharedRouteData,
  TransitFaresConfig,
  TransitRouteStep,
  TransitVehicle,
} from "@/types";
import { haversineDistanceKm } from "@/components/transit/RoutePlanner";

const fares = faresData as TransitFaresConfig;

export function getVehicleDefaultColor(vehicle: TransitVehicle): string {
  switch (vehicle) {
    case "metro":
      return "#0284c7";
    case "tram":
      return "#e11d48";
    case "marmaray":
      return "#64748b";
    case "metrobus":
      return "#0ea5e9";
    case "bus":
      return "#f59e0b";
    case "ferry":
      return "#06b6d4";
    case "walk":
      return "#64748b";
  }
}

export function inferMetrobusTierId(stopCount: number): MetrobusTierId {
  const s = Math.max(1, stopCount);
  if (s <= 1) return "1";
  if (s === 2) return "2";
  if (s === 3) return "3";
  if (s <= 9) return "4-9";
  if (s <= 15) return "10-15";
  if (s <= 21) return "16-21";
  if (s <= 27) return "22-27";
  if (s <= 33) return "28-33";
  return "34-43+";
}

export interface SelectableLineOption {
  id: string;
  code: string;
  name: string;
  color: string;
  vehicle: TransitVehicle;
  source: "rail" | "curated" | "iett";
}

export function getAvailableLinesForVehicle(
  vehicle: TransitVehicle,
  railNetwork: RailNetworkData | null,
  iettRoutes: IettRoute[]
): SelectableLineOption[] {
  if (vehicle === "walk") return [];

  if (
    vehicle === "metro" ||
    vehicle === "tram" ||
    vehicle === "marmaray" ||
    vehicle === "metrobus"
  ) {
    if (!railNetwork) return [];
    return railNetwork.lines
      .filter((line) => {
        if (line.status !== "active") return false;
        const typeLower = line.type.toLocaleLowerCase("tr-TR");
        if (vehicle === "metro") {
          return typeLower.includes("metro") && !typeLower.includes("metrobüs");
        }
        if (vehicle === "tram") {
          return (
            typeLower.includes("tramvay") ||
            typeLower.includes("füniküler") ||
            typeLower.includes("teleferik")
          );
        }
        if (vehicle === "marmaray") {
          return typeLower.includes("marmaray");
        }
        return typeLower.includes("metrobüs");
      })
      .map((line) => ({
        id: `rail:${line.id}`,
        code: line.code,
        name: line.terminals || line.name,
        color: line.color,
        vehicle,
        source: "rail" as const,
      }));
  }

  if (vehicle === "ferry") {
    return CURATED_TRANSIT_LINES.filter((l) => l.vehicle === "ferry").map(
      (l) => ({
        id: `curated:${l.code}`,
        code: l.code,
        name: l.name,
        color: l.color,
        vehicle: "ferry" as const,
        source: "curated" as const,
      })
    );
  }

  // İETT Otobüs: Önce kürasyonlu popüler hatlar (50L, 49Z, 15F vb.), sonra public/data/iett-routes.json içindeki tüm diğer hatlar
  const seenCodes = new Set<string>();
  const options: SelectableLineOption[] = [];

  for (const l of CURATED_TRANSIT_LINES) {
    if (l.vehicle !== "bus") continue;
    const key = l.code.toLocaleUpperCase("tr-TR");
    seenCodes.add(key);
    options.push({
      id: `curated:${l.code}`,
      code: l.code,
      name: l.name,
      color: l.color,
      vehicle: "bus",
      source: "curated",
    });
  }

  for (const r of iettRoutes) {
    const key = r.code.trim().toLocaleUpperCase("tr-TR");
    if (!key || seenCodes.has(key)) continue;
    seenCodes.add(key);
    options.push({
      id: `iett:${r.code}`,
      code: r.code,
      name: r.name || r.routeName || `${r.start} - ${r.end}`,
      color: "#f59e0b",
      vehicle: "bus",
      source: "iett",
    });
  }

  return options;
}

export interface SelectableStop {
  name: string;
  lat: number;
  lng: number;
}

export function getStopsForLine(
  lineOption: SelectableLineOption | null,
  railNetwork: RailNetworkData | null,
  iettRoutes: IettRoute[]
): SelectableStop[] {
  if (!lineOption) return [];

  if (lineOption.source === "rail" && railNetwork) {
    const rawId = lineOption.id.replace("rail:", "");
    const line = railNetwork.lines.find((l) => l.id === rawId);
    if (!line) return [];
    const stationMap = new Map(railNetwork.stations.map((s) => [s.id, s]));
    const stops: SelectableStop[] = [];
    for (const sid of line.stationIds) {
      const st = stationMap.get(sid);
      if (st) {
        stops.push({ name: st.name, lat: st.lat, lng: st.lng });
      }
    }
    return stops;
  }

  if (lineOption.source === "curated") {
    const rawCode = lineOption.id.replace("curated:", "");
    const found = CURATED_TRANSIT_LINES.find((l) => l.code === rawCode);
    return found ? found.stops.map((s) => ({ ...s })) : [];
  }

  if (lineOption.source === "iett") {
    const rawCode = lineOption.id.replace("iett:", "");
    const match = iettRoutes.find((r) => r.code === rawCode);
    if (!match || !match.coordinates || match.coordinates.length === 0) return [];
    const first = match.coordinates[0];
    const last = match.coordinates[match.coordinates.length - 1];
    const stops: SelectableStop[] = [
      { name: match.start || "Başlangıç Durağı", lat: first[0], lng: first[1] },
    ];
    if (match.coordinates.length >= 6) {
      const midIdx = Math.floor(match.coordinates.length / 2);
      const mid = match.coordinates[midIdx];
      stops.push({ name: "Ara Bölge / Merkez", lat: mid[0], lng: mid[1] });
    }
    stops.push({
      name: match.end || "Bitiş Durağı",
      lat: last[0],
      lng: last[1],
    });
    return stops;
  }

  return [];
}

function findNearestCoordIndex(
  coords: [number, number][],
  target: [number, number]
): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineDistanceKm(
      coords[i][0],
      coords[i][1],
      target[0],
      target[1]
    );
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function computePolylineDistanceKm(coords: [number, number][]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineDistanceKm(
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1]
    );
  }
  return Number(total.toFixed(2));
}

export function buildCustomStep(params: {
  vehicle: TransitVehicle;
  lineOption: SelectableLineOption | null;
  stops: SelectableStop[];
  fromStopName: string;
  toStopName: string;
  isCustomLine?: boolean;
  customLineCode?: string;
  customLineName?: string;
  customDurationMin?: number;
  metrobusTierId?: MetrobusTierId;
  railNetwork: RailNetworkData | null;
  iettRoutes: IettRoute[];
}): CustomRouteStep {
  const {
    vehicle,
    lineOption,
    stops,
    fromStopName,
    toStopName,
    isCustomLine,
    customLineCode,
    customLineName,
    customDurationMin,
    metrobusTierId,
    railNetwork,
    iettRoutes,
  } = params;

  const lineCode =
    vehicle === "walk"
      ? "YÜRÜYÜŞ"
      : isCustomLine
      ? (customLineCode || "ÖZEL").trim().toLocaleUpperCase("tr-TR")
      : lineOption?.code || "HAT";

  const lineName =
    vehicle === "walk"
      ? "Yürüyüş Etabı"
      : isCustomLine
      ? customLineName?.trim() || `${fromStopName} - ${toStopName}`
      : lineOption?.name || `${fromStopName} - ${toStopName}`;

  const lineColor =
    vehicle === "walk"
      ? "#64748b"
      : isCustomLine
      ? getVehicleDefaultColor(vehicle)
      : lineOption?.color || getVehicleDefaultColor(vehicle);

  const railStations = railNetwork?.stations ?? [];
  const fromStopObj = stops.find((s) => s.name === fromStopName);
  const toStopObj = stops.find((s) => s.name === toStopName);

  const resolvedFrom: [number, number] | null = fromStopObj
    ? [fromStopObj.lat, fromStopObj.lng]
    : resolveStopCoordinate(fromStopName, railStations);
  const resolvedTo: [number, number] | null = toStopObj
    ? [toStopObj.lat, toStopObj.lng]
    : resolveStopCoordinate(toStopName, railStations);

  let coordinates: [number, number][] = [];
  let stopCount = 1;

  // 1) Raylı sistem veya Metrobüs: Duraklar arasındaki gerçek istasyon dizisini çıkar
  if (lineOption?.source === "rail" && stops.length > 0) {
    const i1 = stops.findIndex((s) => s.name === fromStopName);
    const i2 = stops.findIndex((s) => s.name === toStopName);
    if (i1 >= 0 && i2 >= 0) {
      const start = Math.min(i1, i2);
      const end = Math.max(i1, i2);
      const slice = stops.slice(start, end + 1);
      if (i1 > i2) slice.reverse();
      coordinates = slice.map((s) => [s.lat, s.lng]);
      stopCount = Math.max(1, end - start);
    }
  }

  // 2) İETT Otobüs: public/data/iett-routes.json içinde gerçek güzergah polylini varsa dilimle
  if (coordinates.length < 2 && vehicle === "bus" && lineCode) {
    const codeNorm = lineCode.toLocaleUpperCase("tr-TR");
    const iettMatch = iettRoutes.find(
      (r) => r.code.trim().toLocaleUpperCase("tr-TR") === codeNorm
    );
    if (iettMatch && iettMatch.coordinates.length >= 2) {
      if (resolvedFrom && resolvedTo) {
        const idx1 = findNearestCoordIndex(iettMatch.coordinates, resolvedFrom);
        const idx2 = findNearestCoordIndex(iettMatch.coordinates, resolvedTo);
        if (idx1 !== idx2) {
          const start = Math.min(idx1, idx2);
          const end = Math.max(idx1, idx2);
          const slice = iettMatch.coordinates.slice(start, end + 1);
          if (idx1 > idx2) slice.reverse();
          coordinates = slice;
        } else {
          coordinates = [resolvedFrom, resolvedTo];
        }
      } else {
        coordinates = iettMatch.coordinates.slice(0, 80);
      }
    }
  }

  // 3) Fallback: Çözümlenen iki koordinat arasında düz çizgi
  if (coordinates.length < 2 && resolvedFrom && resolvedTo) {
    coordinates = [resolvedFrom, resolvedTo];
  }

  const rawDistKm =
    coordinates.length >= 2 ? computePolylineDistanceKm(coordinates) : 0;

  // Eğer iki nokta arasındaki koordinatlar çözümlenemediyse makul varsayılan değer kullan
  const distanceKm =
    rawDistKm > 0
      ? Number((vehicle === "bus" ? rawDistKm * 1.1 : rawDistKm).toFixed(2))
      : vehicle === "walk"
      ? 0.6
      : 4.2;

  const avgSpeedKmh =
    vehicle === "walk"
      ? 4.8
      : vehicle === "metro" || vehicle === "marmaray"
      ? 36
      : vehicle === "metrobus"
      ? 34
      : vehicle === "tram"
      ? 22
      : vehicle === "ferry"
      ? 20
      : 18;

  const computedDurationMin =
    customDurationMin && customDurationMin > 0
      ? Math.round(customDurationMin)
      : vehicle === "metro" || vehicle === "tram" || vehicle === "marmaray"
      ? Math.max(3, Math.round(stopCount * 2.2 + 2))
      : Math.max(3, Math.round((distanceKm / avgSpeedKmh) * 60 + (vehicle === "bus" ? 3 : 0)));

  const effectiveMetrobusTier: MetrobusTierId | undefined =
    vehicle === "metrobus"
      ? metrobusTierId || inferMetrobusTierId(stopCount)
      : undefined;

  return {
    id: `cstep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    vehicle,
    lineCode,
    lineName,
    lineColor,
    fromStop: fromStopName.trim() || "Başlangıç",
    toStop: toStopName.trim() || "Bitiş",
    fromLat: resolvedFrom?.[0],
    fromLng: resolvedFrom?.[1],
    toLat: resolvedTo?.[0],
    toLng: resolvedTo?.[1],
    isCustomLine: Boolean(isCustomLine),
    metrobusTierId: effectiveMetrobusTier,
    stopCount,
    estimatedDurationMin: computedDurationMin,
    estimatedDistanceKm: distanceKm,
    coordinates,
  };
}

export function calculateCustomRouteSummary(
  steps: CustomRouteStep[],
  cardType: CardType
): CustomRouteSummary {
  const tier = fares.cards[cardType];
  let totalKurus = 0;
  let totalDurationMin = 0;
  let totalDistanceKm = 0;
  let totalWalkMin = 0;
  let boardingCount = 0;
  const usedLineCodes: string[] = [];

  const getTransferAmount = (idx: number): number => {
    if (idx === 0) return tier.ilk_basim;
    if (idx === 1) return tier.aktarma_1;
    if (idx === 2) return tier.aktarma_2;
    return tier.aktarma_3_5;
  };

  const stepsWithFares = steps.map((step) => {
    totalDurationMin += step.estimatedDurationMin;
    totalDistanceKm += step.estimatedDistanceKm;

    if (step.vehicle === "walk") {
      totalWalkMin += step.estimatedDurationMin;
      return { ...step, fareTry: 0 };
    }

    let legFare = 0;
    if (step.vehicle === "metrobus") {
      const mTier =
        fares.metrobusTiers.find(
          (t) => t.id === (step.metrobusTierId ?? "4-9")
        ) ?? fares.metrobusTiers[3];
      const fullMetrobus = mTier[cardType];
      if (boardingCount === 0) {
        legFare = fullMetrobus;
      } else {
        legFare = Math.min(fullMetrobus, getTransferAmount(boardingCount));
      }
    } else {
      // Standart İETT, Özel Hat, Metro, Tramvay, Marmaray, Vapur — 20.07.2026 tarifesi
      legFare = getTransferAmount(boardingCount);
    }

    const kurus = Math.round(legFare * 100);
    totalKurus += kurus;
    boardingCount += 1;
    usedLineCodes.push(step.lineCode);

    return {
      ...step,
      fareTry: kurus / 100,
    };
  });

  return {
    stepsWithFares,
    totalDurationMin,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    totalWalkMin,
    transferCount: Math.max(0, boardingCount - 1),
    boardingCount,
    totalFareTry: totalKurus / 100,
    usedLineCodes,
  };
}

export function convertCustomStepsToSharedRouteData(
  summary: CustomRouteSummary,
  cardType: CardType
): SharedRouteData {
  const transitSteps: TransitRouteStep[] = summary.stepsWithFares.map((s) => ({
    id: s.id,
    kind: s.vehicle === "walk" ? "walk" : "transit",
    title:
      s.vehicle === "walk"
        ? `Yürüyüş (${s.fromStop} → ${s.toStop})`
        : `${s.lineCode}: ${s.fromStop} → ${s.toStop}`,
    subtitle: s.lineName,
    lineCode: s.lineCode,
    lineType: s.vehicle,
    lineColor: s.lineColor,
    fromStation: s.fromStop,
    toStation: s.toStop,
    stopCount: s.stopCount,
    durationMin: s.estimatedDurationMin,
    distanceMeters: Math.round(s.estimatedDistanceKm * 1000),
    fareTry: s.fareTry,
    coordinates: s.coordinates,
  }));

  const waypoints: RouteWaypoint[] = [];
  summary.stepsWithFares.forEach((s, idx) => {
    const firstCoord = s.coordinates[0];
    const lastCoord = s.coordinates[s.coordinates.length - 1];
    if (idx === 0 && firstCoord) {
      waypoints.push({
        id: `cwp-start-${idx}`,
        label: s.fromStop,
        lat: firstCoord[0],
        lng: firstCoord[1],
      });
    }
    if (lastCoord) {
      waypoints.push({
        id: `cwp-end-${idx}`,
        label: s.toStop,
        lat: lastCoord[0],
        lng: lastCoord[1],
      });
    }
  });

  if (waypoints.length === 0) {
    waypoints.push({
      id: "cwp-fallback-0",
      label: summary.stepsWithFares[0]?.fromStop || "İstanbul",
      lat: 41.0082,
      lng: 28.9784,
    });
  }

  return {
    waypoints,
    steps: transitSteps,
    totalDurationMin: summary.totalDurationMin,
    totalDistanceKm: summary.totalDistanceKm,
    transferCount: summary.transferCount,
    totalFareTry: summary.totalFareTry,
    cardType,
    usedLineCodes: summary.usedLineCodes,
  };
}

export function convertCustomStepsToEventRouteData(
  summary: CustomRouteSummary
): EventRouteData {
  const allCoords: [number, number][] = [];
  const waypoints: RouteWaypoint[] = [];

  summary.stepsWithFares.forEach((s, idx) => {
    s.coordinates.forEach((pt) => {
      const prev = allCoords[allCoords.length - 1];
      if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
        allCoords.push(pt);
      }
    });

    const first = s.coordinates[0];
    const last = s.coordinates[s.coordinates.length - 1];
    if (idx === 0 && first) {
      waypoints.push({
        id: `evwp-start-${idx}`,
        label: s.fromStop,
        lat: first[0],
        lng: first[1],
      });
    }
    if (last) {
      waypoints.push({
        id: `evwp-end-${idx}`,
        label: s.toStop,
        lat: last[0],
        lng: last[1],
      });
    }
  });

  return {
    waypoints,
    coordinates: allCoords,
    distanceKm: summary.totalDistanceKm,
    durationMin: Math.max(1, summary.totalDurationMin),
  };
}
