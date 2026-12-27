import faresData from "@/data/fares.json";
import {
  getMergedTransitLines,
  mergeCatalogIntoRailNetwork,
} from "@/lib/transitCatalog";
import {
  distanceMeters,
  findStepByStepTransitRoute,
} from "@/lib/transitRouter";
import {
  CardType,
  CuratedTransitLine,
  RailNetworkData,
  RouteWaypoint,
  TransitFaresConfig,
  TransitItinerary,
  TransitRouteStep,
} from "@/types";

const fares = faresData as TransitFaresConfig;

export const DEFAULT_MAX_WALK_METERS = 750;
export const LONG_WALK_WARNING_METERS = 800;

export interface MultiModalAlternative {
  id: string;
  badge: "recommended" | "alternative";
  label: string;
  subtitle: string;
  totalWalkMeters: number;
  hasLongWalkWarning: boolean;
  itinerary: TransitItinerary;
}

function computeTotalWalkMeters(itinerary: TransitItinerary): number {
  let walkM = 0;
  for (const step of itinerary.steps) {
    if (step.kind === "walk") {
      walkM += step.distanceMeters || 0;
    }
  }
  return Math.round(walkM);
}

/**
 * Akıllı rota skoru (düşük = daha iyi):
 * - Toplam süreye dengeli ağırlık
 * - 750 m üzeri yürüyüşe yüksek ceza puanı
 * - Aktarma sayısına ölçülü ceza puanı
 */
function scoreItinerary(itinerary: TransitItinerary): number {
  const walkM = computeTotalWalkMeters(itinerary);
  const baseDuration = itinerary.totalDurationMin;
  const transferPenalty = itinerary.transferCount * 7.5;
  const normalWalkPenalty = Math.min(walkM, DEFAULT_MAX_WALK_METERS) * 0.012;
  const excessWalk = Math.max(0, walkM - DEFAULT_MAX_WALK_METERS);
  const excessWalkPenalty = excessWalk * 0.065 + (walkM > LONG_WALK_WARNING_METERS ? 18 : 0);
  const noTransitPenalty = itinerary.boardingCount === 0 && walkM > LONG_WALK_WARNING_METERS ? 80 : 0;

  return baseDuration + transferPenalty + normalWalkPenalty + excessWalkPenalty + noTransitPenalty;
}

function getTransferFee(cardType: CardType, boardingIdx: number): number {
  const tier = fares.cards[cardType];
  if (boardingIdx === 0) return tier.ilk_basim;
  if (boardingIdx === 1) return tier.aktarma_1;
  if (boardingIdx === 2) return tier.aktarma_2;
  return tier.aktarma_3_5;
}

function nearestStopOnLine(
  line: CuratedTransitLine,
  lat: number,
  lng: number
): { index: number; distM: number } {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < line.stops.length; i++) {
    const st = line.stops[i];
    const d = distanceMeters(lat, lng, st.lat, st.lng);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return { index: bestIdx, distM: bestDist };
}

function buildDirectBusItinerary(
  transitLines: CuratedTransitLine[],
  origin: RouteWaypoint,
  destination: RouteWaypoint,
  cardType: CardType
): TransitItinerary | null {
  let best: {
    line: CuratedTransitLine;
    fromIdx: number;
    toIdx: number;
    walkStart: number;
    walkEnd: number;
    totalScore: number;
  } | null = null;

  for (const line of transitLines) {
    if (line.stops.length < 2) continue;
    const s = nearestStopOnLine(line, origin.lat, origin.lng);
    const e = nearestStopOnLine(line, destination.lat, destination.lng);
    if (s.index === e.index) continue;
    if (s.distM > 2200 || e.distM > 2200) continue;

    const totalWalk = s.distM + e.distM;
    const stopDiff = Math.abs(e.index - s.index);
    const walkPenalty =
      totalWalk > DEFAULT_MAX_WALK_METERS
        ? (totalWalk - DEFAULT_MAX_WALK_METERS) * 3.2
        : 0;
    const score = totalWalk * 1.4 + walkPenalty + stopDiff * 180;
    if (!best || score < best.totalScore) {
      best = {
        line,
        fromIdx: s.index,
        toIdx: e.index,
        walkStart: s.distM,
        walkEnd: e.distM,
        totalScore: score,
      };
    }
  }

  if (!best) return null;

  const { line, fromIdx, toIdx, walkStart, walkEnd } = best;
  const slice = line.stops.slice(
    Math.min(fromIdx, toIdx),
    Math.max(fromIdx, toIdx) + 1
  );
  if (fromIdx > toIdx) slice.reverse();

  const fromStop = slice[0];
  const toStop = slice[slice.length - 1];
  const coords: [number, number][] = slice.map((st) => [st.lat, st.lng]);

  let rideDistM = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    rideDistM += distanceMeters(
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1]
    );
  }
  const rideDistAdj = Math.round(rideDistM * 1.15);
  const rideMin = Math.max(
    4,
    Math.round((rideDistAdj / 1000 / 18) * 60 + 2)
  );
  const startWalkMin = Math.max(1, Math.round((walkStart * 1.2) / 78));
  const endWalkMin = Math.max(1, Math.round((walkEnd * 1.2) / 78));
  const busFare = getTransferFee(cardType, 0);

  const steps: TransitRouteStep[] = [];
  if (walkStart > 40) {
    steps.push({
      id: `mm-bus-walk-start-${line.code}`,
      kind: "walk",
      title: `${fromStop.name} durağına yürü`,
      subtitle: `${origin.label} → ${fromStop.name} (${Math.round(walkStart)} m)`,
      durationMin: startWalkMin,
      distanceMeters: Math.round(walkStart),
      coordinates: [
        [origin.lat, origin.lng],
        [fromStop.lat, fromStop.lng],
      ],
    });
  }

  steps.push({
    id: `mm-bus-ride-${line.code}`,
    kind: "transit",
    title: `${line.vehicle === "ferry" ? "Vapur" : "Otobüs"} (${line.code}) · ${toStop.name} yönü`,
    subtitle: `${fromStop.name} → ${toStop.name} (${slice.length - 1} durak)`,
    lineCode: line.code,
    lineType: line.vehicle === "ferry" ? "Vapur" : "İETT Otobüs",
    lineColor: line.vehicle === "ferry" ? "#06b6d4" : "#f97316",
    fromStation: fromStop.name,
    toStation: toStop.name,
    stopCount: slice.length - 1,
    durationMin: rideMin,
    distanceMeters: rideDistAdj,
    fareTry: busFare,
    coordinates: coords,
  });

  if (walkEnd > 40) {
    steps.push({
      id: `mm-bus-walk-end-${line.code}`,
      kind: "walk",
      title: `${destination.label} noktasına yürü`,
      subtitle: `${toStop.name} durağından varış (${Math.round(walkEnd)} m)`,
      durationMin: endWalkMin,
      distanceMeters: Math.round(walkEnd),
      coordinates: [
        [toStop.lat, toStop.lng],
        [destination.lat, destination.lng],
      ],
    });
  }

  const totalDistM = walkStart + rideDistAdj + walkEnd;
  const totalMin =
    (walkStart > 40 ? startWalkMin : 0) +
    rideMin +
    (walkEnd > 40 ? endWalkMin : 0);

  return {
    steps,
    totalDurationMin: totalMin,
    totalDistanceKm: Number((totalDistM / 1000).toFixed(2)),
    transferCount: 0,
    boardingCount: 1,
    metrobusStopCount: 0,
    metrobusTierId: null,
    totalFareTry: busFare,
    usedLineCodes: [line.code],
  };
}

function buildRailPlusBusItinerary(
  railNetwork: RailNetworkData,
  transitLines: CuratedTransitLine[],
  origin: RouteWaypoint,
  destination: RouteWaypoint,
  cardType: CardType
): TransitItinerary | null {
  // En yakın başlangıç/varış otobüs durağı kombinasyonu ile karma (Raylı + Otobüs) dene
  let bestBusLeg: {
    line: CuratedTransitLine;
    boardIdx: number;
    alightIdx: number;
    walkToDest: number;
    score: number;
  } | null = null;

  for (const line of transitLines) {
    if (line.vehicle !== "bus" || line.stops.length < 2) continue;
    const endMatch = nearestStopOnLine(line, destination.lat, destination.lng);
    if (endMatch.distM > 1400) continue;

    for (let i = 0; i < line.stops.length; i++) {
      if (i === endMatch.index) continue;
      const st = line.stops[i];
      const distToOrigin = distanceMeters(origin.lat, origin.lng, st.lat, st.lng);
      const busLegDist = distanceMeters(
        st.lat,
        st.lng,
        line.stops[endMatch.index].lat,
        line.stops[endMatch.index].lng
      );
      if (distToOrigin < 800 || busLegDist < 900) continue;

      const score = endMatch.distM * 1.6 + busLegDist * 0.4;
      if (!bestBusLeg || score < bestBusLeg.score) {
        bestBusLeg = {
          line,
          boardIdx: i,
          alightIdx: endMatch.index,
          walkToDest: endMatch.distM,
          score,
        };
      }
    }
  }

  if (!bestBusLeg) return null;

  const { line, boardIdx, alightIdx, walkToDest } = bestBusLeg;
  const hubStop = line.stops[boardIdx];
  const destStop = line.stops[alightIdx];

  const railLeg = findStepByStepTransitRoute(
    railNetwork,
    origin,
    {
      label: hubStop.name,
      lat: hubStop.lat,
      lng: hubStop.lng,
    },
    cardType
  );

  if (!railLeg || railLeg.boardingCount === 0) return null;

  const slice = line.stops.slice(
    Math.min(boardIdx, alightIdx),
    Math.max(boardIdx, alightIdx) + 1
  );
  if (boardIdx > alightIdx) slice.reverse();
  const coords: [number, number][] = slice.map((st) => [st.lat, st.lng]);

  let busDistM = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    busDistM += distanceMeters(
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1]
    );
  }
  const busDistAdj = Math.round(busDistM * 1.15);
  const busMin = Math.max(4, Math.round((busDistAdj / 1000 / 18) * 60 + 2));
  const transferFee = getTransferFee(cardType, railLeg.boardingCount);
  const endWalkMin = Math.max(1, Math.round((walkToDest * 1.2) / 78));

  const steps: TransitRouteStep[] = [
    ...railLeg.steps,
    {
      id: `mm-transfer-to-${line.code}`,
      kind: "transfer",
      title: `${hubStop.name} aktarma`,
      subtitle: `Otobüs (${line.code}) hattına geçiş`,
      lineCode: line.code,
      lineColor: "#f97316",
      durationMin: 3,
      distanceMeters: 120,
      coordinates: [],
    },
    {
      id: `mm-combo-bus-${line.code}`,
      kind: "transit",
      title: `Otobüs (${line.code}) · ${destStop.name} yönü`,
      subtitle: `${hubStop.name} → ${destStop.name} (${slice.length - 1} durak)`,
      lineCode: line.code,
      lineType: "İETT Otobüs",
      lineColor: "#f97316",
      fromStation: hubStop.name,
      toStation: destStop.name,
      stopCount: slice.length - 1,
      durationMin: busMin,
      distanceMeters: busDistAdj,
      fareTry: transferFee,
      coordinates: coords,
    },
  ];

  if (walkToDest > 40) {
    steps.push({
      id: `mm-combo-walk-end`,
      kind: "walk",
      title: `${destination.label} noktasına yürü`,
      subtitle: `${destStop.name} durağından varış (${Math.round(walkToDest)} m)`,
      durationMin: endWalkMin,
      distanceMeters: Math.round(walkToDest),
      coordinates: [
        [destStop.lat, destStop.lng],
        [destination.lat, destination.lng],
      ],
    });
  }

  return {
    steps,
    totalDurationMin:
      railLeg.totalDurationMin + 3 + busMin + (walkToDest > 40 ? endWalkMin : 0),
    totalDistanceKm: Number(
      (railLeg.totalDistanceKm + (busDistAdj + walkToDest) / 1000).toFixed(2)
    ),
    transferCount: railLeg.transferCount + 1,
    boardingCount: railLeg.boardingCount + 1,
    metrobusStopCount: railLeg.metrobusStopCount,
    metrobusTierId: railLeg.metrobusTierId,
    totalFareTry: Number((railLeg.totalFareTry + transferFee).toFixed(2)),
    usedLineCodes: [...railLeg.usedLineCodes, line.code],
  };
}

export function findMultiModalAlternatives(
  railNetwork: RailNetworkData | null,
  origin: RouteWaypoint,
  destination: RouteWaypoint,
  cardType: CardType
): MultiModalAlternative[] {
  const effectiveRailNetwork = mergeCatalogIntoRailNetwork(railNetwork);
  const transitLines: CuratedTransitLine[] = getMergedTransitLines().filter(
    (l): l is CuratedTransitLine => l.vehicle === "bus" || l.vehicle === "ferry"
  );

  const directDistM = distanceMeters(
    origin.lat,
    origin.lng,
    destination.lat,
    destination.lng
  );

  const candidates: Array<{
    id: string;
    label: string;
    subtitle: string;
    itinerary: TransitItinerary;
  }> = [];

  const railOnly = effectiveRailNetwork
    ? findStepByStepTransitRoute(effectiveRailNetwork, origin, destination, cardType)
    : null;

  const isWalkOnlyRail =
    railOnly !== null && railOnly.boardingCount === 0;

  // 1) Direkt İETT / Vapur / Metro katalog adayı (M12 + tüm transitLines)
  const directBus = buildDirectBusItinerary(
    transitLines,
    origin,
    destination,
    cardType
  );
  if (directBus) {
    candidates.push({
      id: "alt-direct-bus",
      label: `Direkt ${directBus.usedLineCodes[0]}`,
      subtitle: "Tek vasıta, aktarmasız ulaşım",
      itinerary: directBus,
    });
  }

  // 2) Raylı + İETT Karma (Multi-Modal) adayı
  if (effectiveRailNetwork && directDistM > 750) {
    const combo = buildRailPlusBusItinerary(
      effectiveRailNetwork,
      transitLines,
      origin,
      destination,
      cardType
    );
    if (
      combo &&
      !candidates.some(
        (c) =>
          c.itinerary.usedLineCodes.join("→") ===
          combo.usedLineCodes.join("→")
      )
    ) {
      candidates.push({
        id: "alt-combo",
        label: `Karma (${combo.usedLineCodes.join(" → ")})`,
        subtitle: "Raylı Sistem + İETT besleme bağlantılı",
        itinerary: combo,
      });
    }
  }

  // 3) Sadece Raylı Sistem (750 m üzerinde asla salt yürüme önerme, besleme bağlantısı tercih edilsin)
  if (railOnly && (!isWalkOnlyRail || directDistM <= DEFAULT_MAX_WALK_METERS)) {
    const key = railOnly.usedLineCodes.join("→");
    if (
      !candidates.some(
        (c) => c.itinerary.usedLineCodes.join("→") === key
      )
    ) {
      candidates.push({
        id: "alt-rail-only",
        label: isWalkOnlyRail
          ? "Yürüyüş"
          : `Raylı (${railOnly.usedLineCodes.join(" → ")})`,
        subtitle: isWalkOnlyRail
          ? "Kısa mesafe yürüyüş rotası"
          : "Raylı Sistem / Metrobüs",
        itinerary: railOnly,
      });
    }
  }

  // Hiç toplu taşıma bağlantısı yoksa uyarı rozetiyle fallback ekle
  if (candidates.length === 0 && railOnly) {
    candidates.push({
      id: "alt-fallback-rail",
      label:
        railOnly.usedLineCodes.length > 0
          ? railOnly.usedLineCodes.join(" → ")
          : "Toplu Taşıma",
      subtitle: "En yakın aktif durak eşleşmesi",
      itinerary: railOnly,
    });
  }

  // Yürüyüş cezası ve aktarma dengesine göre sırala
  candidates.sort(
    (a, b) => scoreItinerary(a.itinerary) - scoreItinerary(b.itinerary)
  );

  return candidates.slice(0, 3).map((c, idx) => {
    const totalWalkMeters = computeTotalWalkMeters(c.itinerary);
    const hasLongWalkWarning = totalWalkMeters > LONG_WALK_WARNING_METERS;
    return {
      ...c,
      totalWalkMeters,
      hasLongWalkWarning,
      subtitle: hasLongWalkWarning
        ? `${c.subtitle} · Uzun yürüyüş (${Math.round(totalWalkMeters / 100) / 10} km)`
        : c.subtitle,
      badge: idx === 0 ? "recommended" : "alternative",
    };
  });
}

// --- Tek Tıkla Rota Paylaşım Linki (URL Query Param) ---
export interface SharedLinkPayload {
  mode: "transit" | "manual" | "custom";
  waypoints: Array<{ label: string; lat: number; lng: number }>;
  cardType?: CardType;
}

export function encodeRouteToQueryParam(payload: SharedLinkPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeRouteFromQueryParam(
  raw: string
): SharedLinkPayload | null {
  try {
    const padded = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + "=".repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(
      new TextDecoder().decode(bytes)
    ) as SharedLinkPayload;
    if (
      !parsed ||
      !Array.isArray(parsed.waypoints) ||
      parsed.waypoints.length < 1
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
