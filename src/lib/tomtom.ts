export function getTomTomApiKey(): string {
  return process.env.NEXT_PUBLIC_TOMTOM_API_KEY?.trim() ?? "";
}

export function getTomTomTileUrl(
  apiKey: string,
  theme: "dark" | "light"
): string {
  const style = theme === "dark" ? "night" : "main";
  return `https://api.tomtom.com/map/1/tile/basic/${style}/{z}/{x}/{y}.png?key=${encodeURIComponent(
    apiKey
  )}&tileSize=256`;
}

export function getTomTomTrafficFlowUrl(apiKey: string): string {
  return `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(
    apiKey
  )}&tileSize=256`;
}

export type PlaceCategoryKind =
  | "metro"
  | "bus"
  | "cafe"
  | "historic"
  | "park"
  | "address";

export interface TomTomSearchResultItem {
  id: string;
  type?: string;
  poi?: {
    name?: string;
    categories?: string[];
  };
  address?: {
    freeformAddress?: string;
    streetName?: string;
    municipalitySubdivision?: string;
    municipality?: string;
    countrySubdivision?: string;
  };
  position: { lat: number; lon: number };
}

export interface SearchPlaceResult {
  placeId: string | number;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  kind?: PlaceCategoryKind;
}

function classifyTomTomKind(item: TomTomSearchResultItem): PlaceCategoryKind {
  const cats = (item.poi?.categories ?? []).join(" ").toLocaleLowerCase("tr-TR");
  const name = (item.poi?.name ?? "").toLocaleLowerCase("tr-TR");
  const text = `${cats} ${name}`;

  if (
    text.includes("metro") ||
    text.includes("subway") ||
    text.includes("railway") ||
    text.includes("marmaray") ||
    text.includes("tram")
  ) {
    return "metro";
  }
  if (text.includes("bus") || text.includes("otobüs") || text.includes("iett") || text.includes("durak")) {
    return "bus";
  }
  if (text.includes("cafe") || text.includes("coffee") || text.includes("kafe") || text.includes("kahve")) {
    return "cafe";
  }
  if (
    text.includes("museum") ||
    text.includes("historic") ||
    text.includes("monument") ||
    text.includes("kulesi") ||
    text.includes("saray") ||
    text.includes("cami") ||
    text.includes("müze")
  ) {
    return "historic";
  }
  if (text.includes("park") || text.includes("garden") || text.includes("koru") || text.includes("sahil")) {
    return "park";
  }
  return "address";
}

export async function searchTomTomFuzzy(
  query: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<SearchPlaceResult[]> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2 || !apiKey) return [];

  const params = new URLSearchParams({
    key: apiKey,
    countrySet: "TR",
    lat: "41.0082",
    lon: "28.9784",
    radius: "65000",
    limit: "8",
    language: "tr-TR",
  });

  const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(
    cleanQuery
  )}.json?${params.toString()}`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    return [];
  }

  const json = (await res.json()) as { results?: TomTomSearchResultItem[] };
  const items = json.results ?? [];

  return items.map((item, idx) => {
    const name =
      item.poi?.name ||
      item.address?.freeformAddress?.split(",")[0]?.trim() ||
      cleanQuery;
    const subParts = [
      item.address?.streetName,
      item.address?.municipalitySubdivision,
      item.address?.municipality,
    ].filter(Boolean);
    const displayName =
      subParts.length > 0
        ? subParts.join(", ")
        : item.address?.freeformAddress || "İstanbul";

    return {
      placeId: item.id || `tt-${idx}`,
      name,
      displayName,
      lat: item.position.lat,
      lng: item.position.lon,
      kind: classifyTomTomKind(item),
    };
  });
}

export interface TrafficIncident {
  id: string;
  title: string;
  description: string;
  lat: number;
  lng: number;
  severity: "low" | "medium" | "high";
  roadLabel?: string;
}

let incidentsWarnedOnce = false;

export async function fetchTomTomTrafficIncidents(
  apiKey: string,
  signal?: AbortSignal
): Promise<TrafficIncident[]> {
  if (!apiKey) return [];

  try {
    const params = new URLSearchParams({
      key: apiKey,
      bbox: "28.60,40.85,29.45,41.22",
      language: "tr-TR",
      timeValidityFilter: "present",
    });

    const url = `https://api.tomtom.com/traffic/services/5/incidentDetails?${params.toString()}`;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      if (!incidentsWarnedOnce) {
        incidentsWarnedOnce = true;
        console.warn(
          `TomTom trafik olayları alınamadı (HTTP ${res.status}); olay katmanı güvenli biçimde gizlendi.`
        );
      }
      return [];
    }

    const json = (await res.json()) as {
      incidents?: Array<{
        geometry?: { type?: string; coordinates?: unknown };
        properties?: {
          id?: string;
          iconCategory?: number;
          magnitudeOfDelay?: number;
          events?: Array<{ description?: string }>;
          from?: string;
          to?: string;
        };
      }>;
    };

    const items = json.incidents ?? [];
    const results: TrafficIncident[] = [];

    for (let i = 0; i < Math.min(items.length, 40); i++) {
      const inc = items[i];
      const coords = inc.geometry?.coordinates;
      let lng: number | null = null;
      let lat: number | null = null;

      if (inc.geometry?.type === "Point" && Array.isArray(coords) && coords.length >= 2) {
        lng = Number(coords[0]);
        lat = Number(coords[1]);
      } else if (
        inc.geometry?.type === "LineString" &&
        Array.isArray(coords) &&
        Array.isArray(coords[0])
      ) {
        const mid = coords[Math.floor(coords.length / 2)] as number[];
        if (mid && mid.length >= 2) {
          lng = Number(mid[0]);
          lat = Number(mid[1]);
        }
      }

      if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
        continue;
      }

      const props = inc.properties ?? {};
      const mag = props.magnitudeOfDelay ?? 1;
      const severity: TrafficIncident["severity"] =
        mag >= 3 ? "high" : mag === 2 ? "medium" : "low";
      const eventText =
        props.events?.[0]?.description ||
        (severity === "high"
          ? "Yüksek gecikme / yol olayı"
          : severity === "medium"
          ? "Orta düzey trafik olayı"
          : "Trafik uyarısı");
      const roadLabel = [props.from, props.to].filter(Boolean).join(" → ");

      results.push({
        id: props.id || `inc-${i}`,
        title: eventText,
        description: roadLabel || "İstanbul trafik akış olayı",
        lat,
        lng,
        severity,
        roadLabel: roadLabel || undefined,
      });
    }

    return results;
  } catch {
    if (!incidentsWarnedOnce) {
      incidentsWarnedOnce = true;
      console.warn(
        "TomTom trafik olayları servisine erişilemedi; katman güvenli biçimde gizlendi."
      );
    }
    return [];
  }
}
