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
    radius: "50000",
    limit: "6",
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
