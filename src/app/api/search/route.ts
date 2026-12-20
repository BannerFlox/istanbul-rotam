import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  CURATED_TRANSIT_LINES,
  ISTANBUL_TRANSFER_HUBS,
} from "@/data/customTransitCatalog";
import { normalizeTr } from "@/lib/searchNormalize";
import { distanceMeters } from "@/lib/transitRouter";
import { PlaceCategoryKind } from "@/lib/tomtom";

export interface ApiSearchResult {
  placeId: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  kind: PlaceCategoryKind;
  source: "local" | "tomtom" | "osm";
  sourceLabel: "Yerel" | "TomTom" | "OSM";
  detailTag?: "Durak" | "Hat" | "Semt";
}

interface RailStationMinimal {
  id: string;
  name: string;
  lat: number;
  lng: number;
  isTransfer?: boolean;
}

let cachedRailStations: RailStationMinimal[] | null = null;

function loadRailStations(): RailStationMinimal[] {
  if (cachedRailStations) return cachedRailStations;
  try {
    const filePath = path.join(process.cwd(), "public", "data", "rail-network.json");
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as { stations?: RailStationMinimal[] };
    cachedRailStations = Array.isArray(parsed.stations) ? parsed.stations : [];
  } catch (err) {
    console.warn("[/api/search] rail-network.json okunamadı:", err);
    cachedRailStations = [];
  }
  return cachedRailStations;
}

function classifyKind(text: string): PlaceCategoryKind {
  const n = normalizeTr(text);
  if (
    n.includes("metro") ||
    n.includes("subway") ||
    n.includes("railway") ||
    n.includes("marmaray") ||
    n.includes("tram") ||
    n.includes("station")
  ) {
    return "metro";
  }
  if (n.includes("bus") || n.includes("otobus") || n.includes("iett") || n.includes("durak")) {
    return "bus";
  }
  if (n.includes("cafe") || n.includes("coffee") || n.includes("kafe") || n.includes("kahve")) {
    return "cafe";
  }
  if (
    n.includes("museum") ||
    n.includes("historic") ||
    n.includes("monument") ||
    n.includes("kulesi") ||
    n.includes("saray") ||
    n.includes("cami") ||
    n.includes("muze")
  ) {
    return "historic";
  }
  if (n.includes("park") || n.includes("garden") || n.includes("koru") || n.includes("sahil")) {
    return "park";
  }
  return "address";
}

function deduplicate(items: ApiSearchResult[]): ApiSearchResult[] {
  const unique: ApiSearchResult[] = [];
  for (const item of items) {
    const normName = normalizeTr(item.name);
    const dup = unique.some((u) => {
      if (normalizeTr(u.name) === normName) return true;
      return distanceMeters(u.lat, u.lng, item.lat, item.lng) <= 80;
    });
    if (!dup) unique.push(item);
  }
  return unique;
}

function searchLocal(query: string): ApiSearchResult[] {
  const q = normalizeTr(query);
  const hits: ApiSearchResult[] = [];

  for (const st of loadRailStations()) {
    if (normalizeTr(st.name).includes(q)) {
      hits.push({
        placeId: `rail-${st.id}`,
        name: st.name,
        displayName: st.isTransfer
          ? "İstanbul · Raylı Sistem Aktarma Merkezi"
          : "İstanbul · Raylı Sistem İstasyonu",
        lat: st.lat,
        lng: st.lng,
        kind: "metro",
        source: "local",
        sourceLabel: "Yerel",
        detailTag: "Durak",
      });
    }
    if (hits.length >= 6) break;
  }

  for (const line of CURATED_TRANSIT_LINES) {
    const codeNorm = normalizeTr(line.code);
    const nameNorm = normalizeTr(line.name);
    if (codeNorm.includes(q) || nameNorm.includes(q)) {
      const mid = line.stops[Math.floor(line.stops.length / 2)] ?? line.stops[0];
      if (mid) {
        hits.push({
          placeId: `line-${line.code}`,
          name: `${line.code} · ${line.name}`,
          displayName: `${line.vehicle === "ferry" ? "Vapur" : "İETT"} Hattı (${line.stops.length} durak)`,
          lat: mid.lat,
          lng: mid.lng,
          kind: line.vehicle === "ferry" ? "address" : "bus",
          source: "local",
          sourceLabel: "Yerel",
          detailTag: "Hat",
        });
      }
    }
    for (const stop of line.stops) {
      if (normalizeTr(stop.name).includes(q)) {
        hits.push({
          placeId: `curstop-${line.code}-${stop.name}`,
          name: stop.name,
          displayName: `İstanbul · ${line.code} Durağı`,
          lat: stop.lat,
          lng: stop.lng,
          kind: "bus",
          source: "local",
          sourceLabel: "Yerel",
          detailTag: "Durak",
        });
      }
      if (hits.length >= 12) break;
    }
    if (hits.length >= 12) break;
  }

  for (const [hubKey, coords] of Object.entries(ISTANBUL_TRANSFER_HUBS)) {
    if (hits.length >= 14) break;
    if (normalizeTr(hubKey).includes(q)) {
      const title = hubKey
        .split(" ")
        .map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1))
        .join(" ");
      hits.push({
        placeId: `hub-${hubKey}`,
        name: title,
        displayName: "İstanbul · Semt / Ulaşım Noktası",
        lat: coords[0],
        lng: coords[1],
        kind: normalizeTr(hubKey).includes("metro") ? "metro" : "address",
        source: "local",
        sourceLabel: "Yerel",
        detailTag: "Semt",
      });
    }
  }

  return deduplicate(hits).slice(0, 6);
}

async function fetchTomTom(
  query: string,
  apiKey: string,
  signal: AbortSignal
): Promise<ApiSearchResult[]> {
  if (!apiKey) {
    console.warn("[/api/search] NEXT_PUBLIC_TOMTOM_API_KEY tanımlı değil; TomTom atlandı.");
    return [];
  }

  const params = new URLSearchParams({
    key: apiKey,
    countrySet: "TR",
    lat: "41.0082",
    lon: "28.9784",
    radius: "65000",
    limit: "10",
    language: "tr-TR",
  });

  const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(
    query
  )}.json?${params.toString()}`;

  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.warn(
      `[/api/search] TomTom HTTP ${res.status} hatası: ${body.slice(0, 180)}`
    );
    return [];
  }

  const json = (await res.json()) as {
    results?: Array<{
      id?: string;
      poi?: { name?: string; categories?: string[] };
      address?: {
        freeformAddress?: string;
        streetName?: string;
        municipalitySubdivision?: string;
        municipality?: string;
      };
      position: { lat: number; lon: number };
    }>;
  };

  return (json.results ?? []).map((item, idx) => {
    const name =
      item.poi?.name ||
      item.address?.freeformAddress?.split(",")[0]?.trim() ||
      query;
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
      placeId: `tt-${item.id || idx}`,
      name,
      displayName,
      lat: item.position.lat,
      lng: item.position.lon,
      kind: classifyKind(`${(item.poi?.categories ?? []).join(" ")} ${name}`),
      source: "tomtom",
      sourceLabel: "TomTom",
    };
  });
}

async function fetchNominatim(
  query: string,
  signal: AbortSignal
): Promise<ApiSearchResult[]> {
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    q: query,
    viewbox: "28.0,41.4,29.9,40.8",
    bounded: "1",
    countrycodes: "tr",
    limit: "10",
    "accept-language": "tr",
  });

  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const res = await fetch(url, {
    signal,
    cache: "no-store",
    headers: {
      "User-Agent": "IstanbulRotam/1.0 (https://istanbul-rotam.vercel.app)",
      "Accept-Language": "tr-TR,tr;q=0.9",
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.warn(
      `[/api/search] Nominatim HTTP ${res.status} hatası: ${body.slice(0, 180)}`
    );
    return [];
  }

  const data = (await res.json()) as Array<{
    place_id: number;
    name?: string;
    display_name: string;
    type?: string;
    category?: string;
    lat: string;
    lon: string;
    address?: {
      road?: string;
      neighbourhood?: string;
      suburb?: string;
      town?: string;
      city_district?: string;
      county?: string;
    };
  }>;

  return data.map((item) => {
    const name =
      item.name?.trim() ||
      item.display_name.split(",")[0]?.trim() ||
      query;
    const addrParts = [
      item.address?.road,
      item.address?.neighbourhood || item.address?.suburb,
      item.address?.city_district || item.address?.town || item.address?.county,
    ].filter(Boolean);
    const displayName =
      addrParts.length > 0 ? addrParts.join(", ") : item.display_name;

    return {
      placeId: `osm-${item.place_id}`,
      name,
      displayName,
      lat: Number(item.lat),
      lng: Number(item.lon),
      kind: classifyKind(`${item.category ?? ""} ${item.type ?? ""} ${name}`),
      source: "osm",
      sourceLabel: "OSM",
    };
  });
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json({
      results: [],
      sources: { local: 0, tomtom: 0, osm: 0 },
    });
  }

  const localHits = searchLocal(query);
  const tomtomKey = process.env.NEXT_PUBLIC_TOMTOM_API_KEY?.trim() ?? "";

  const [tomtomSettled, osmSettled] = await Promise.allSettled([
    fetchTomTom(query, tomtomKey, AbortSignal.timeout(5000)),
    fetchNominatim(query, AbortSignal.timeout(5500)),
  ]);

  const tomtomHits =
    tomtomSettled.status === "fulfilled"
      ? tomtomSettled.value
      : (console.warn("[/api/search] TomTom promise hatası:", tomtomSettled.reason),
        []);

  const osmHits =
    osmSettled.status === "fulfilled"
      ? osmSettled.value
      : (console.warn("[/api/search] Nominatim promise hatası:", osmSettled.reason),
        []);

  const merged = deduplicate([
    ...localHits,
    ...tomtomHits,
    ...osmHits,
  ]).slice(0, 15);

  return NextResponse.json({
    results: merged,
    sources: {
      local: localHits.length,
      tomtom: tomtomHits.length,
      osm: osmHits.length,
    },
  });
}
