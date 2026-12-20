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
  )}&tileSize=256&language=tr-TR`;
}

export function getTomTomTrafficFlowUrl(apiKey: string): string {
  return `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(
    apiKey
  )}&thickness=8`;
}

export interface TomTomSearchResultItem {
  id: string;
  score?: number;
  poi?: { name?: string };
  address?: {
    freeformAddress?: string;
    municipality?: string;
    countrySubdivision?: string;
  };
  position: { lat: number; lon: number };
}

export async function searchTomTomFuzzy(
  query: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<
  Array<{
    placeId: string | number;
    name: string;
    displayName: string;
    lat: number;
    lng: number;
  }>
> {
  const params = new URLSearchParams({
    key: apiKey,
    countrySet: "TR",
    lat: "41.0082",
    lon: "28.9784",
    radius: "50000",
    limit: "6",
    language: "tr-TR",
    typeahead: "true",
  });

  const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(
    query
  )}.json?${params.toString()}`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error("TomTom arama servisi yanıt vermedi.");
  }

  const json = (await res.json()) as { results?: TomTomSearchResultItem[] };
  const items = json.results ?? [];

  return items.map((item, idx) => {
    const name =
      item.poi?.name ||
      item.address?.freeformAddress?.split(",")[0]?.trim() ||
      query;
    const displayName =
      item.address?.freeformAddress ||
      [item.address?.municipality, item.address?.countrySubdivision]
        .filter(Boolean)
        .join(", ") ||
      "İstanbul";
    return {
      placeId: item.id || `tt-${idx}`,
      name,
      displayName,
      lat: item.position.lat,
      lng: item.position.lon,
    };
  });
}
