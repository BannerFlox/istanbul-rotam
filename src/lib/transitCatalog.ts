import transitCatalogJson from "../../public/data/transit-catalog.json";
import { CURATED_TRANSIT_LINES } from "@/data/customTransitCatalog";
import {
  CuratedTransitLine,
  CuratedTransitStop,
  RailLine,
  RailNetworkData,
  RailNetworkStation,
} from "@/types";

export interface CatalogTransitLine extends Omit<CuratedTransitLine, "vehicle"> {
  vehicle: "bus" | "ferry" | "metro" | "tram" | "marmaray" | "metrobus";
  status?: "active" | "fallback";
  terminals?: string;
}

interface RawCatalogFile {
  version?: string;
  source?: string;
  transitLines?: CatalogTransitLine[];
}

const rawCatalog = transitCatalogJson as unknown as RawCatalogFile;

/**
 * Mevcut CURATED_TRANSIT_LINES ile public/data/transit-catalog.json içindeki
 * tüm hatları kod bazında tekilleştirerek birleştirir (M12 dahil).
 */
export function getMergedTransitLines(
  extraLines: CatalogTransitLine[] = []
): CatalogTransitLine[] {
  const byCode = new Map<string, CatalogTransitLine>();

  for (const line of CURATED_TRANSIT_LINES) {
    byCode.set(line.code.toUpperCase(), {
      ...line,
      status: "active",
    });
  }

  for (const line of rawCatalog.transitLines ?? []) {
    if (!line || !line.code || !Array.isArray(line.stops) || line.stops.length < 2) {
      continue;
    }
    byCode.set(line.code.toUpperCase(), {
      ...line,
      status: line.status ?? "active",
    });
  }

  for (const line of extraLines) {
    if (!line || !line.code || !Array.isArray(line.stops) || line.stops.length < 2) {
      continue;
    }
    byCode.set(line.code.toUpperCase(), {
      ...line,
      status: line.status ?? "active",
    });
  }

  return Array.from(byCode.values());
}

/**
 * Raylı sistem verisi geldiğinde eksik veya katalogda 'active' işaretli metro hatlarını
 * (ör. M12) genel transitLines dizisinden dinamik olarak birleştirir.
 */
export function mergeCatalogIntoRailNetwork(
  network: RailNetworkData | null
): RailNetworkData | null {
  if (!network) return null;

  const catalogLines = (rawCatalog.transitLines ?? []).filter(
    (l) => l.vehicle === "metro" || l.vehicle === "tram" || l.vehicle === "marmaray"
  );

  if (catalogLines.length === 0) return network;

  const lines: RailLine[] = [...network.lines];
  const stations: RailNetworkStation[] = [...network.stations];
  const stationByName = new Map<string, RailNetworkStation>();
  for (const st of stations) {
    stationByName.set(st.name.toLocaleLowerCase("tr-TR"), st);
  }

  for (const cLine of catalogLines) {
    const existingIdx = lines.findIndex(
      (l) => l.code.toUpperCase() === cLine.code.toUpperCase()
    );

    const stopIds: string[] = [];
    for (let i = 0; i < cLine.stops.length; i++) {
      const stop: CuratedTransitStop = cLine.stops[i];
      const key = stop.name.toLocaleLowerCase("tr-TR");
      const existingStation = stationByName.get(key);

      if (existingStation) {
        if (!existingStation.lineIds.includes(cLine.code)) {
          existingStation.lineIds = [...existingStation.lineIds, cLine.code];
        }
        if (
          cLine.status !== "fallback" &&
          !existingStation.activeLineIds.includes(cLine.code)
        ) {
          existingStation.activeLineIds = [
            ...existingStation.activeLineIds,
            cLine.code,
          ];
          existingStation.status = "active";
        }
        stopIds.push(existingStation.id);
      } else {
        const newId = `cat-${cLine.code.toLowerCase()}-${i}`;
        const newStation: RailNetworkStation = {
          id: newId,
          name: stop.name,
          lat: stop.lat,
          lng: stop.lng,
          lineIds: [cLine.code],
          activeLineIds: cLine.status === "fallback" ? [] : [cLine.code],
          constructionLineIds: cLine.status === "fallback" ? [cLine.code] : [],
          isTransfer: false,
          isTerminal: i === 0 || i === cLine.stops.length - 1,
          status: cLine.status === "fallback" ? "construction" : "active",
        };
        stations.push(newStation);
        stationByName.set(key, newStation);
        stopIds.push(newId);
      }
    }

    const railLineEntry: RailLine = {
      id: cLine.code,
      code: cLine.code,
      name: cLine.name,
      terminals:
        cLine.terminals ||
        `${cLine.stops[0].name} – ${cLine.stops[cLine.stops.length - 1].name}`,
      type: cLine.vehicle === "marmaray" ? "Marmaray" : cLine.vehicle === "tram" ? "Tramvay" : "Metro",
      status: cLine.status === "fallback" ? "construction" : "active",
      color: cLine.color || "#009999",
      stationIds: stopIds,
      spurStationIds: null,
    };

    if (existingIdx >= 0) {
      lines[existingIdx] = {
        ...lines[existingIdx],
        ...railLineEntry,
      };
    } else {
      lines.push(railLineEntry);
    }
  }

  return {
    lines,
    stations,
    transfers: network.transfers,
  };
}
