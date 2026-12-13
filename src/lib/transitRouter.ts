import faresData from "@/data/fares.json";
import {
  CardType,
  MetrobusTierId,
  RailLine,
  RailNetworkData,
  RailNetworkStation,
  TransitFaresConfig,
  TransitItinerary,
  TransitRouteStep,
} from "@/types";

const fares = faresData as TransitFaresConfig;

export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getMetrobusTierForStops(stopCount: number): MetrobusTierId {
  if (stopCount <= 1) return "1";
  if (stopCount === 2) return "2";
  if (stopCount === 3) return "3";
  if (stopCount <= 9) return "4-9";
  if (stopCount <= 15) return "10-15";
  if (stopCount <= 21) return "16-21";
  if (stopCount <= 27) return "22-27";
  if (stopCount <= 33) return "28-33";
  return "34-43+";
}

function getTransferFee(cardType: CardType, boardingIdx: number): number {
  const tier = fares.cards[cardType];
  if (boardingIdx === 0) return tier.ilk_basim;
  if (boardingIdx === 1) return tier.aktarma_1;
  if (boardingIdx === 2) return tier.aktarma_2;
  return tier.aktarma_3_5;
}

export function computeStepFare(
  cardType: CardType,
  lineId: string,
  stopCount: number,
  boardingIdx: number
): number {
  if (lineId === "MBS") {
    const tierId = getMetrobusTierForStops(stopCount);
    const tierObj =
      fares.metrobusTiers.find((t) => t.id === tierId) ?? fares.metrobusTiers[3];
    const fullMetrobus = tierObj[cardType];
    if (boardingIdx === 0) return fullMetrobus;
    return Math.min(fullMetrobus, getTransferFee(cardType, boardingIdx));
  }
  return getTransferFee(cardType, boardingIdx);
}

interface GraphEdge {
  toState: string;
  cost: number;
  kind: "ride" | "transfer";
  lineId?: string;
  walkMin?: number;
}

function getMinutesPerStop(lineType: string): number {
  if (lineType === "Marmaray") return 2.5;
  if (lineType === "Metrobüs") return 2.0;
  if (lineType === "Tramvay") return 2.4;
  if (lineType === "Füniküler" || lineType === "Teleferik") return 3.0;
  return 2.1; // Metro
}

function buildActiveGraph(network: RailNetworkData) {
  const stationMap = new Map<string, RailNetworkStation>();
  for (const s of network.stations) {
    stationMap.set(s.id, s);
  }

  const activeLines = network.lines.filter((l) => l.status === "active");
  const lineMap = new Map<string, RailLine>();
  for (const l of activeLines) {
    lineMap.set(l.id, l);
  }

  // Adjacency: stateKey = `${stationId}::${lineId}`
  const adj = new Map<string, GraphEdge[]>();
  const addEdge = (from: string, edge: GraphEdge) => {
    const list = adj.get(from);
    if (list) list.push(edge);
    else adj.set(from, [edge]);
  };

  for (const line of activeLines) {
    const perStopMin = getMinutesPerStop(line.type);
    const addSequence = (ids: string[]) => {
      for (let i = 0; i < ids.length - 1; i++) {
        const a = `${ids[i]}::${line.id}`;
        const b = `${ids[i + 1]}::${line.id}`;
        addEdge(a, { toState: b, cost: perStopMin, kind: "ride", lineId: line.id });
        addEdge(b, { toState: a, cost: perStopMin, kind: "ride", lineId: line.id });
      }
    };
    addSequence(line.stationIds);
    if (line.spurStationIds && line.spurStationIds.length >= 2) {
      addSequence(line.spurStationIds);
    }
  }

  // Same-station line transfers (only active lines)
  for (const st of network.stations) {
    if (st.activeLineIds.length >= 2) {
      for (let i = 0; i < st.activeLineIds.length; i++) {
        for (let j = i + 1; j < st.activeLineIds.length; j++) {
          const l1 = st.activeLineIds[i];
          const l2 = st.activeLineIds[j];
          const s1 = `${st.id}::${l1}`;
          const s2 = `${st.id}::${l2}`;
          addEdge(s1, { toState: s2, cost: 6.5, kind: "transfer", walkMin: 2 });
          addEdge(s2, { toState: s1, cost: 6.5, kind: "transfer", walkMin: 2 });
        }
      }
    }
  }

  // Walking transfers between nearby active stations
  for (const [idA, idB, walkMin] of network.transfers) {
    const stA = stationMap.get(idA);
    const stB = stationMap.get(idB);
    if (!stA || !stB) continue;
    if (stA.activeLineIds.length === 0 || stB.activeLineIds.length === 0) continue;

    for (const lA of stA.activeLineIds) {
      for (const lB of stB.activeLineIds) {
        if (lA === lB) continue;
        const sA = `${idA}::${lA}`;
        const sB = `${idB}::${lB}`;
        const transferPenalty = walkMin + 5.5;
        addEdge(sA, { toState: sB, cost: transferPenalty, kind: "transfer", walkMin });
        addEdge(sB, { toState: sA, cost: transferPenalty, kind: "transfer", walkMin });
      }
    }
  }

  return { stationMap, lineMap, activeLines, adj };
}

function getLineDirectionLabel(
  line: RailLine,
  fromStationId: string,
  nextStationId: string,
  stationMap: Map<string, RailNetworkStation>
): string {
  if (line.spurStationIds && line.spurStationIds.includes(nextStationId)) {
    const lastSpurId = line.spurStationIds[line.spurStationIds.length - 1];
    if (nextStationId !== fromStationId && lastSpurId !== fromStationId) {
      return stationMap.get(lastSpurId)?.name ?? line.terminals;
    }
  }

  const idxFrom = line.stationIds.indexOf(fromStationId);
  const idxNext = line.stationIds.indexOf(nextStationId);
  if (idxFrom !== -1 && idxNext !== -1) {
    const terminalId =
      idxNext > idxFrom
        ? line.stationIds[line.stationIds.length - 1]
        : line.stationIds[0];
    return stationMap.get(terminalId)?.name ?? line.terminals;
  }
  return line.terminals;
}

export function findStepByStepTransitRoute(
  network: RailNetworkData,
  origin: { lat: number; lng: number; label: string },
  destination: { lat: number; lng: number; label: string },
  cardType: CardType
): TransitItinerary | null {
  const { stationMap, lineMap, adj } = buildActiveGraph(network);
  const activeStations = network.stations.filter(
    (s) => s.activeLineIds.length > 0
  );
  if (activeStations.length === 0) return null;

  const directDistM = distanceMeters(
    origin.lat,
    origin.lng,
    destination.lat,
    destination.lng
  );

  // Yakın başlangıç ve varış aday istasyonları (en yakın 5 istasyon)
  const originCandidates = activeStations
    .map((s) => ({
      station: s,
      distM: distanceMeters(origin.lat, origin.lng, s.lat, s.lng),
    }))
    .sort((a, b) => a.distM - b.distM)
    .slice(0, 5);

  const destCandidates = activeStations
    .map((s) => ({
      station: s,
      distM: distanceMeters(destination.lat, destination.lng, s.lat, s.lng),
    }))
    .sort((a, b) => a.distM - b.distM)
    .slice(0, 5);

  // Çok kısa mesafede (< 550m) doğrudan yürüyüş öner
  if (directDistM < 550) {
    const walkMin = Math.max(1, Math.round((directDistM * 1.2) / 78));
    return {
      steps: [
        {
          id: "walk-direct",
          kind: "walk",
          title: `${destination.label} noktasına yürü`,
          subtitle: `Kısa mesafe yürüyüş (${Math.round(directDistM)} m)`,
          durationMin: walkMin,
          distanceMeters: Math.round(directDistM),
          coordinates: [
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ],
        },
      ],
      totalDurationMin: walkMin,
      totalDistanceKm: Number(((directDistM * 1.2) / 1000).toFixed(2)),
      transferCount: 0,
      boardingCount: 0,
      metrobusStopCount: 0,
      metrobusTierId: null,
      totalFareTry: 0,
      usedLineCodes: [],
    };
  }

  // Dijkstra
  const dist = new Map<string, number>();
  const prev = new Map<
    string,
    { prevState: string; edge: GraphEdge } | null
  >();
  const visited = new Set<string>();
  const queue: Array<{ state: string; cost: number }> = [];

  const START_KEY = "__ORIGIN__";

  dist.set(START_KEY, 0);
  prev.set(START_KEY, null);
  queue.push({ state: START_KEY, cost: 0 });

  for (const cand of originCandidates) {
    const walkMin = Math.max(1, Math.round((cand.distM * 1.22) / 78));
    for (const lid of cand.station.activeLineIds) {
      const stateKey = `${cand.station.id}::${lid}`;
      dist.set(stateKey, walkMin);
      prev.set(stateKey, {
        prevState: START_KEY,
        edge: { toState: stateKey, cost: walkMin, kind: "transfer", walkMin },
      });
      queue.push({ state: stateKey, cost: walkMin });
    }
  }

  const destTargetCosts = new Map<string, number>();
  for (const cand of destCandidates) {
    const walkMin = Math.max(1, Math.round((cand.distM * 1.22) / 78));
    for (const lid of cand.station.activeLineIds) {
      destTargetCosts.set(`${cand.station.id}::${lid}`, walkMin);
    }
  }

  let bestEndCost = Infinity;
  let bestLastState: string | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    if (visited.has(current.state)) continue;
    visited.add(current.state);

    if (current.cost > bestEndCost) break;

    const endWalk = destTargetCosts.get(current.state);
    if (endWalk !== undefined) {
      const totalC = current.cost + endWalk;
      if (totalC < bestEndCost) {
        bestEndCost = totalC;
        bestLastState = current.state;
      }
    }

    const neighbors = adj.get(current.state) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.toState)) continue;
      const nextCost = current.cost + edge.cost;
      if (nextCost < (dist.get(edge.toState) ?? Infinity)) {
        dist.set(edge.toState, nextCost);
        prev.set(edge.toState, { prevState: current.state, edge });
        queue.push({ state: edge.toState, cost: nextCost });
      }
    }
  }

  if (!bestLastState || bestEndCost === Infinity) {
    return null;
  }

  // Yolu geriye doğru çıkar
  const statePath: string[] = [];
  const edgePath: GraphEdge[] = [];
  let cursor: string | null = bestLastState;
  while (cursor && cursor !== START_KEY) {
    statePath.unshift(cursor);
    const info = prev.get(cursor);
    if (!info) break;
    if (info.prevState !== START_KEY) {
      edgePath.unshift(info.edge);
    }
    cursor = info.prevState;
  }

  if (statePath.length === 0) return null;

  // Ardışık aynı hat binişlerini grupla
  interface RideSegment {
    lineId: string;
    stationIds: string[];
    durationMin: number;
  }
  const rawEvents: Array<
    | { kind: "ride"; segment: RideSegment }
    | { kind: "transfer"; fromId: string; toId: string; fromLine: string; toLine: string; walkMin: number }
  > = [];

  for (let i = 0; i < edgePath.length; i++) {
    const edge = edgePath[i];
    const fromStId = statePath[i].split("::")[0];
    const fromLineId = statePath[i].split("::")[1];
    const toStId = statePath[i + 1].split("::")[0];
    const toLineId = statePath[i + 1].split("::")[1];

    if (edge.kind === "ride" && edge.lineId) {
      const last = rawEvents[rawEvents.length - 1];
      if (last && last.kind === "ride" && last.segment.lineId === edge.lineId) {
        last.segment.stationIds.push(toStId);
        last.segment.durationMin += edge.cost;
      } else {
        rawEvents.push({
          kind: "ride",
          segment: {
            lineId: edge.lineId,
            stationIds: [fromStId, toStId],
            durationMin: edge.cost,
          },
        });
      }
    } else if (edge.kind === "transfer") {
      rawEvents.push({
        kind: "transfer",
        fromId: fromStId,
        toId: toStId,
        fromLine: fromLineId,
        toLine: toLineId,
        walkMin: edge.walkMin ?? 2,
      });
    }
  }

  // Eğer hiç ride segmenti yoksa (sadece yürüme) kısa yürüyüş döndür
  const rideEvents = rawEvents.filter((e) => e.kind === "ride");
  if (rideEvents.length === 0) {
    const walkMin = Math.max(1, Math.round((directDistM * 1.2) / 78));
    return {
      steps: [
        {
          id: "walk-only",
          kind: "walk",
          title: `${destination.label} noktasına yürü`,
          subtitle: `Toplu taşımaya gerek kalmadan yürüyüş (${Math.round(directDistM)} m)`,
          durationMin: walkMin,
          distanceMeters: Math.round(directDistM),
          coordinates: [
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ],
        },
      ],
      totalDurationMin: walkMin,
      totalDistanceKm: Number(((directDistM * 1.2) / 1000).toFixed(2)),
      transferCount: 0,
      boardingCount: 0,
      metrobusStopCount: 0,
      metrobusTierId: null,
      totalFareTry: 0,
      usedLineCodes: [],
    };
  }

  const firstBoardStationId = rideEvents[0].segment.stationIds[0];
  const lastSegment = rideEvents[rideEvents.length - 1].segment;
  const lastAlightStationId =
    lastSegment.stationIds[lastSegment.stationIds.length - 1];

  const firstStation = stationMap.get(firstBoardStationId)!;
  const lastStation = stationMap.get(lastAlightStationId)!;

  const steps: TransitRouteStep[] = [];
  let totalDistM = 0;
  let totalMin = 0;
  let totalKurus = 0;
  let boardingIdx = 0;
  let metrobusStopCount = 0;
  let metrobusTierId: MetrobusTierId | null = null;
  const usedLineCodes: string[] = [];

  // 1. Başlangıç yürüyüşü
  const startWalkDist = Math.round(
    distanceMeters(origin.lat, origin.lng, firstStation.lat, firstStation.lng) *
      1.2
  );
  const startWalkMin = Math.max(1, Math.round(startWalkDist / 78));
  if (startWalkDist > 40) {
    steps.push({
      id: "step-walk-start",
      kind: "walk",
      title: `${firstStation.name} durağına yürü`,
      subtitle: `${origin.label} konumundan en yakın biniş durağına (${startWalkDist} m)`,
      durationMin: startWalkMin,
      distanceMeters: startWalkDist,
      coordinates: [
        [origin.lat, origin.lng],
        [firstStation.lat, firstStation.lng],
      ],
    });
    totalDistM += startWalkDist;
    totalMin += startWalkMin;
  }

  // 2. Toplu taşıma ve aktarma adımları
  for (let idx = 0; idx < rawEvents.length; idx++) {
    const ev = rawEvents[idx];
    if (ev.kind === "ride") {
      const seg = ev.segment;
      const line = lineMap.get(seg.lineId);
      if (!line) continue;

      const fromSt = stationMap.get(seg.stationIds[0])!;
      const toSt = stationMap.get(seg.stationIds[seg.stationIds.length - 1])!;
      const nextStId = seg.stationIds[1] ?? seg.stationIds[0];
      const direction = getLineDirectionLabel(
        line,
        fromSt.id,
        nextStId,
        stationMap
      );
      const stopCount = Math.max(1, seg.stationIds.length - 1);
      const coords: [number, number][] = seg.stationIds
        .map((sid) => stationMap.get(sid))
        .filter((s): s is RailNetworkStation => Boolean(s))
        .map((s) => [s.lat, s.lng]);

      let segDist = 0;
      for (let k = 0; k < coords.length - 1; k++) {
        segDist += distanceMeters(
          coords[k][0],
          coords[k][1],
          coords[k + 1][0],
          coords[k + 1][1]
        );
      }

      const stepFare = computeStepFare(cardType, line.id, stopCount, boardingIdx);
      const kurus = Math.round(stepFare * 100);
      totalKurus += kurus;
      if (line.id === "MBS") {
        metrobusStopCount += stopCount;
        metrobusTierId = getMetrobusTierForStops(metrobusStopCount);
      }

      const stepDur = Math.max(2, Math.round(seg.durationMin));
      steps.push({
        id: `step-ride-${idx}`,
        kind: "transit",
        title: `${line.code} · ${direction} yönü`,
        subtitle: `${fromSt.name} → ${toSt.name} (${stopCount} durak)`,
        lineId: line.id,
        lineCode: line.code,
        lineType: line.type,
        lineColor: line.color,
        direction,
        fromStation: fromSt.name,
        toStation: toSt.name,
        stopCount,
        durationMin: stepDur,
        distanceMeters: Math.round(segDist),
        fareTry: kurus / 100,
        coordinates: coords,
      });

      usedLineCodes.push(line.code);
      totalDistM += segDist;
      totalMin += stepDur;
      boardingIdx += 1;
    } else if (ev.kind === "transfer") {
      // Sadece önceki veya sonraki adımda gerçek bir biniş varsa aktarma kartı ekle
      const hasRideBefore = rawEvents.slice(0, idx).some((e) => e.kind === "ride");
      const hasRideAfter = rawEvents.slice(idx + 1).some((e) => e.kind === "ride");
      if (!hasRideBefore || !hasRideAfter) continue;

      const stA = stationMap.get(ev.fromId);
      const stB = stationMap.get(ev.toId);
      const nextLine = lineMap.get(ev.toLine);
      if (!stA || !stB || !nextLine) continue;

      const transferDist = Math.round(
        distanceMeters(stA.lat, stA.lng, stB.lat, stB.lng)
      );

      steps.push({
        id: `step-transfer-${idx}`,
        kind: "transfer",
        title: `${stA.name} istasyonunda aktarma`,
        subtitle: `${nextLine.code} (${nextLine.terminals}) hattına geçiş`,
        lineCode: nextLine.code,
        lineColor: nextLine.color,
        durationMin: ev.walkMin,
        distanceMeters: transferDist,
        coordinates:
          stA.id !== stB.id
            ? [
                [stA.lat, stA.lng],
                [stB.lat, stB.lng],
              ]
            : [],
      });
      totalDistM += transferDist;
      totalMin += ev.walkMin;
    }
  }

  // 3. Son varış yürüyüşü
  const endWalkDist = Math.round(
    distanceMeters(lastStation.lat, lastStation.lng, destination.lat, destination.lng) *
      1.2
  );
  const endWalkMin = Math.max(1, Math.round(endWalkDist / 78));
  if (endWalkDist > 40) {
    steps.push({
      id: "step-walk-end",
      kind: "walk",
      title: `${destination.label} noktasına yürü`,
      subtitle: `${lastStation.name} durağından varış noktasına (${endWalkDist} m)`,
      durationMin: endWalkMin,
      distanceMeters: endWalkDist,
      coordinates: [
        [lastStation.lat, lastStation.lng],
        [destination.lat, destination.lng],
      ],
    });
    totalDistM += endWalkDist;
    totalMin += endWalkMin;
  }

  return {
    steps,
    totalDurationMin: totalMin,
    totalDistanceKm: Number((totalDistM / 1000).toFixed(2)),
    transferCount: Math.max(0, boardingIdx - 1),
    boardingCount: boardingIdx,
    metrobusStopCount,
    metrobusTierId,
    totalFareTry: totalKurus / 100,
    usedLineCodes,
  };
}
