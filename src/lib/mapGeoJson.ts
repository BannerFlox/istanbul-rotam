import type { Feature, FeatureCollection, Geometry, LineString, Point } from "geojson";
import type { StyleSpecification } from "maplibre-gl";
import { BasemapId, getBasemapById } from "@/data/basemaps";
import {
  getTomTomApiKey,
  getTomTomTileUrl,
  getTomTomTrafficFlowUrl,
  TrafficIncident,
} from "@/lib/tomtom";
import {
  CustomRouteStep,
  EventLiveLocation,
  GroupEvent,
  IettRoute,
  PlacePost,
  RailLine,
  RailNetworkData,
  RailNetworkStation,
  RouteWaypoint,
  ThemeMode,
  TransitItinerary,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";

export function emptyFeatureCollection<G extends Geometry = Geometry>(): FeatureCollection<G> {
  return {
    type: "FeatureCollection",
    features: [],
  };
}

export type TransitLoadStatus = "loading" | "ready" | "fallback" | "error";

/**
 * İstanbul koordinatları için [lng, lat] sırasını doğrular ve ters gelmişse düzeltir.
 * İstanbul yaklaşık: lng 27.5–30.5, lat 40.5–41.7
 */
export function ensureLngLatPair(
  pair: readonly [number, number],
  context = "coordinate"
): [number, number] | null {
  const a = Number(pair[0]);
  const b = Number(pair[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

  // Ters [lat, lng] tespiti (örn. [41.03, 28.99])
  if (a >= 39 && a <= 43 && b >= 26 && b <= 32) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[MapLibre] Ters [lat, lng] koordinatı düzeltildi (${context}):`, [a, b]);
    }
    return [b, a];
  }

  return [a, b];
}

function normalizeFeatureCollectionCoords<T extends FeatureCollection>(
  fc: T,
  context: string
): T {
  const features = fc.features
    .map((f) => {
      if (!f || !f.geometry) return null;
      if (f.geometry.type === "Point") {
        const fixed = ensureLngLatPair(
          f.geometry.coordinates as [number, number],
          `${context}:Point`
        );
        if (!fixed) return null;
        return {
          ...f,
          geometry: { ...f.geometry, coordinates: fixed },
        };
      }
      if (f.geometry.type === "LineString") {
        const fixedCoords = (f.geometry.coordinates as [number, number][])
          .map((c) => ensureLngLatPair(c, `${context}:LineString`))
          .filter((c): c is [number, number] => Boolean(c));
        if (fixedCoords.length < 2) return null;
        return {
          ...f,
          geometry: { ...f.geometry, coordinates: fixedCoords },
        };
      }
      return f;
    })
    .filter((f): f is NonNullable<typeof f> => Boolean(f));

  return {
    ...fc,
    features,
  };
}

export async function fetchWithTimeout(
  url: string,
  timeoutMs = 6000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    window.clearTimeout(timer);
  }
}

export interface TransitGeoJsonLoadResult {
  lines: FeatureCollection<LineString>;
  stations: FeatureCollection<Point>;
  status: TransitLoadStatus;
  sourceLabel: string;
  error?: string;
}

export async function loadTransitFallbackGeoJson(
  url = "/data/transit-fallback.geojson",
  timeoutMs = 6000
): Promise<TransitGeoJsonLoadResult> {
  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = (await res.json()) as FeatureCollection;
    if (!raw || raw.type !== "FeatureCollection" || !Array.isArray(raw.features)) {
      throw new Error("Geçersiz GeoJSON FeatureCollection şeması");
    }

    const normalized = normalizeFeatureCollectionCoords(raw, "transit-fallback");
    const lines: Feature<LineString>[] = [];
    const stations: Feature<Point>[] = [];

    for (const f of normalized.features) {
      const props = (f.properties ?? {}) as Record<string, unknown>;
      const isConstruction = props.status === "construction";
      if (f.geometry.type === "LineString") {
        lines.push({
          type: "Feature",
          geometry: f.geometry as LineString,
          properties: {
            ...props,
            isConstruction,
            isFocused: false,
            isDimmed: false,
          },
        });
      } else if (f.geometry.type === "Point") {
        stations.push({
          type: "Feature",
          geometry: f.geometry as Point,
          properties: {
            ...props,
            isConstruction,
            isFocused: false,
            isDimmed: false,
          },
        });
      }
    }

    if (lines.length === 0) {
      throw new Error("Fallback GeoJSON içinde hat geometrisi bulunamadı");
    }

    return {
      lines: { type: "FeatureCollection", features: lines },
      stations: { type: "FeatureCollection", features: stations },
      status: "fallback",
      sourceLabel: "transit-fallback.geojson",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Toplu taşıma verisi alınamadı";
    console.warn("[MapLibre] transit-fallback.geojson yüklenemedi:", message);
    const built = buildRailNetworkGeoJson(FALLBACK_RAIL_NETWORK, true, null);
    return {
      lines: built.lines,
      stations: built.stations,
      status: "error",
      sourceLabel: "statik bellek fallback",
      error: message,
    };
  }
}

/**
 * Yerel/İBB Açık Veri kaynaklı raylı sistem verisi için güvenli yükleyici.
 * Ağ veya JSON hatasında haritayı çökertmeden asgari M7/ana hat fallback verisi döndürür.
 */
export const FALLBACK_RAIL_NETWORK: RailNetworkData = {
  lines: [
    {
      id: "M7",
      code: "M7",
      name: "M7 Yıldız – Mahmutbey",
      terminals: "Kabataş / Yıldız – Mahmutbey (Uzatma Dahil)",
      type: "Metro",
      status: "active",
      color: "#E83E8C",
      stationIds: [
        "m7-yildiz",
        "m7-fulya",
        "m7-mecidiyekoy",
        "m7-caglayan",
        "m7-kagithane",
        "m7-alibeykoy",
        "m7-mahmutbey",
      ],
      spurStationIds: null,
    },
    {
      id: "M7-EXT",
      code: "M7",
      name: "M7 Kabataş – Yıldız Uzatması (İnşaat)",
      terminals: "Kabataş – Beşiktaş – Yıldız",
      type: "Metro",
      status: "construction",
      color: "#E83E8C",
      stationIds: ["m7-kabatas", "m7-besiktas", "m7-yildiz"],
      spurStationIds: null,
    },
  ],
  stations: [
    {
      id: "m7-kabatas",
      name: "Kabataş",
      lat: 41.0345,
      lng: 28.9927,
      lineIds: ["M7-EXT"],
      activeLineIds: [],
      constructionLineIds: ["M7-EXT"],
      isTransfer: true,
      isTerminal: true,
      status: "construction",
    },
    {
      id: "m7-besiktas",
      name: "Beşiktaş",
      lat: 41.0427,
      lng: 29.0067,
      lineIds: ["M7-EXT"],
      activeLineIds: [],
      constructionLineIds: ["M7-EXT"],
      isTransfer: true,
      isTerminal: false,
      status: "construction",
    },
    {
      id: "m7-yildiz",
      name: "Yıldız",
      lat: 41.0508,
      lng: 29.0089,
      lineIds: ["M7", "M7-EXT"],
      activeLineIds: ["M7"],
      constructionLineIds: ["M7-EXT"],
      isTransfer: false,
      isTerminal: true,
      status: "active",
    },
    {
      id: "m7-fulya",
      name: "Fulya",
      lat: 41.0589,
      lng: 28.9998,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: false,
      isTerminal: false,
      status: "active",
    },
    {
      id: "m7-mecidiyekoy",
      name: "Mecidiyeköy",
      lat: 41.0669,
      lng: 28.9953,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: true,
      isTerminal: false,
      status: "active",
    },
    {
      id: "m7-caglayan",
      name: "Çağlayan",
      lat: 41.0697,
      lng: 28.9822,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: false,
      isTerminal: false,
      status: "active",
    },
    {
      id: "m7-kagithane",
      name: "Kağıthane",
      lat: 41.0772,
      lng: 28.9693,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: true,
      isTerminal: false,
      status: "active",
    },
    {
      id: "m7-alibeykoy",
      name: "Alibeyköy",
      lat: 41.0793,
      lng: 28.9482,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: true,
      isTerminal: false,
      status: "active",
    },
    {
      id: "m7-mahmutbey",
      name: "Mahmutbey",
      lat: 41.0558,
      lng: 28.8312,
      lineIds: ["M7"],
      activeLineIds: ["M7"],
      constructionLineIds: [],
      isTransfer: true,
      isTerminal: true,
      status: "active",
    },
  ],
  transfers: [],
};

export async function loadRailNetworkWithFallback(
  url = "/data/rail-network.json",
  timeoutMs = 6000
): Promise<{
  data: RailNetworkData | null;
  geoJson: TransitGeoJsonLoadResult;
}> {
  try {
    const res = await fetchWithTimeout(url, timeoutMs);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = (await res.json()) as RailNetworkData;
    if (
      parsed &&
      Array.isArray(parsed.lines) &&
      Array.isArray(parsed.stations) &&
      parsed.lines.length > 0
    ) {
      const built = buildRailNetworkGeoJson(parsed, true, null);
      return {
        data: parsed,
        geoJson: {
          lines: built.lines,
          stations: built.stations,
          status: "ready",
          sourceLabel: "rail-network.json",
        },
      };
    }
    throw new Error("Geçersiz raylı sistem veri şeması");
  } catch (err) {
    console.warn(
      "[MapLibre] Raylı sistem verisi yüklenemedi, transit-fallback.geojson deneniyor:",
      err
    );
    const fallbackGeoJson = await loadTransitFallbackGeoJson();
    return {
      data: fallbackGeoJson.status === "error" ? FALLBACK_RAIL_NETWORK : null,
      geoJson: fallbackGeoJson,
    };
  }
}

export function buildMapLibreStyle(options: {
  basemapId: BasemapId;
  theme: ThemeMode;
  showTraffic: boolean;
}): StyleSpecification {
  const { basemapId, theme, showTraffic } = options;
  const basemap = getBasemapById(basemapId);
  const apiKey = getTomTomApiKey();

  let baseTiles: string[];
  let attribution = basemap.attribution.replace(/<[^>]+>/g, "");

  if (basemapId === "dark" || (basemapId === "voyager" && theme === "dark")) {
    if (apiKey) {
      baseTiles = [getTomTomTileUrl(apiKey, "dark")];
      attribution = "© TomTom";
    } else {
      baseTiles = [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
      ];
      attribution = "© OpenStreetMap © CARTO";
    }
  } else if (basemapId === "voyager") {
    if (apiKey) {
      baseTiles = [getTomTomTileUrl(apiKey, "light")];
      attribution = "© TomTom";
    } else {
      baseTiles = [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png",
      ];
      attribution = "© OpenStreetMap © CARTO";
    }
  } else if (basemapId === "topo") {
    baseTiles = [
      "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
      "https://b.tile.opentopomap.org/{z}/{x}/{y}.png",
    ];
  } else {
    baseTiles = [basemap.url];
  }

  const sources: StyleSpecification["sources"] = {
    basemap: {
      type: "raster",
      tiles: baseTiles,
      tileSize: 256,
      maxzoom: basemap.maxZoom,
      attribution,
    },
  };

  const layers: StyleSpecification["layers"] = [
    {
      id: "basemap-layer",
      type: "raster",
      source: "basemap",
      paint: {
        "raster-opacity": 1,
      },
    },
  ];

  if (basemap.overlayUrl) {
    sources["basemap-overlay"] = {
      type: "raster",
      tiles: [basemap.overlayUrl],
      tileSize: 256,
      maxzoom: basemap.maxZoom,
    };
    layers.push({
      id: "basemap-overlay-layer",
      type: "raster",
      source: "basemap-overlay",
      paint: { "raster-opacity": 0.9 },
    });
  }

  if (apiKey) {
    sources["tomtom-traffic"] = {
      type: "raster",
      tiles: [getTomTomTrafficFlowUrl(apiKey)],
      tileSize: 256,
      maxzoom: 19,
    };
    layers.push({
      id: "tomtom-traffic-layer",
      type: "raster",
      source: "tomtom-traffic",
      layout: {
        visibility: showTraffic ? "visible" : "none",
      },
      paint: { "raster-opacity": 0.78 },
    });
  }

  return {
    version: 8,
    name: `istanbul-rotam-${basemapId}-${theme}`,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources,
    layers,
  };
}

export function buildRailNetworkGeoJson(
  railNetwork: RailNetworkData | null,
  showConstructionLines: boolean,
  focusedLine: RailLine | null
): {
  lines: FeatureCollection<LineString>;
  stations: FeatureCollection<Point>;
} {
  if (!railNetwork) {
    return {
      lines: emptyFeatureCollection<LineString>(),
      stations: emptyFeatureCollection<Point>(),
    };
  }

  const stationById = new Map<string, RailNetworkStation>();
  for (const s of railNetwork.stations) {
    stationById.set(s.id, s);
  }

  const lineFeatures: Feature<LineString>[] = [];
  const visibleStationIds = new Set<string>();

  for (const line of railNetwork.lines) {
    const isConstruction = line.status === "construction";
    if (isConstruction && !showConstructionLines) continue;

    const isFocused = focusedLine ? focusedLine.id === line.id : false;
    const isDimmed = focusedLine ? focusedLine.id !== line.id : false;

    const coords = line.stationIds
      .map((sid) => stationById.get(sid))
      .filter((s): s is RailNetworkStation => Boolean(s))
      .map((s) => {
        visibleStationIds.add(s.id);
        return [s.lng, s.lat];
      });

    if (coords.length >= 2) {
      lineFeatures.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: coords },
        properties: {
          id: line.id,
          code: line.code,
          name: line.name,
          terminals: line.terminals,
          type: line.type,
          status: line.status,
          color: line.color || "#0F2942",
          isConstruction,
          isFocused,
          isDimmed,
        },
      });
    }

    if (Array.isArray(line.spurStationIds) && line.spurStationIds.length >= 2) {
      const spurCoords = line.spurStationIds
        .map((sid) => stationById.get(sid))
        .filter((s): s is RailNetworkStation => Boolean(s))
        .map((s) => {
          visibleStationIds.add(s.id);
          return [s.lng, s.lat];
        });
      if (spurCoords.length >= 2) {
        lineFeatures.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: spurCoords },
          properties: {
            id: `${line.id}-spur`,
            code: line.code,
            name: `${line.name} (Şube)`,
            terminals: line.terminals,
            type: line.type,
            status: line.status,
            color: line.color || "#0F2942",
            isConstruction,
            isFocused,
            isDimmed,
          },
        });
      }
    }
  }

  const stationFeatures: Feature<Point>[] = [];
  for (const s of railNetwork.stations) {
    if (!visibleStationIds.has(s.id)) continue;
    const isConstruction = s.status === "construction";
    if (isConstruction && !showConstructionLines) continue;
    const isFocused = focusedLine
      ? s.lineIds.includes(focusedLine.id)
      : false;
    const isDimmed = focusedLine
      ? !s.lineIds.includes(focusedLine.id)
      : false;

    stationFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        status: s.status,
        isTransfer: s.isTransfer,
        isTerminal: s.isTerminal,
        isConstruction,
        isFocused,
        isDimmed,
        lineCodes: s.lineIds.join(", "),
      },
    });
  }

  return {
    lines: { type: "FeatureCollection", features: lineFeatures },
    stations: { type: "FeatureCollection", features: stationFeatures },
  };
}

export function buildIettRoutesGeoJson(
  iettRoutes: IettRoute[]
): FeatureCollection<LineString> {
  const features: Feature<LineString>[] = [];
  for (const route of iettRoutes) {
    if (!Array.isArray(route.coordinates) || route.coordinates.length < 2) {
      continue;
    }
    const coords = route.coordinates.map(([lat, lng]) => [lng, lat]);
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: coords },
      properties: {
        id: `${route.code}-${route.direction || route.name}`,
        code: route.code,
        name: route.name,
        color: "#0284C7",
      },
    });
  }
  return { type: "FeatureCollection", features };
}

export function buildMultiLegRouteGeoJson(options: {
  transitItinerary: TransitItinerary | null;
  customRouteSteps: CustomRouteStep[];
  routeData: CalculatedRouteData | null;
  waypoints: RouteWaypoint[];
}): {
  lines: FeatureCollection<LineString>;
  points: FeatureCollection<Point>;
} {
  const { transitItinerary, customRouteSteps, routeData, waypoints } = options;
  const lineFeatures: Feature<LineString>[] = [];
  const pointFeatures: Feature<Point>[] = [];

  if (transitItinerary && transitItinerary.steps.length > 0) {
    for (let i = 0; i < transitItinerary.steps.length; i++) {
      const step = transitItinerary.steps[i];
      if (Array.isArray(step.coordinates) && step.coordinates.length >= 2) {
        lineFeatures.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: step.coordinates.map(([lat, lng]) => [lng, lat]),
          },
          properties: {
            id: `transit-leg-${i}`,
            mode: step.kind,
            color: step.lineColor || (step.kind === "walk" ? "#64748B" : "#0F2942"),
            isWalk: step.kind === "walk",
            label: step.title || step.lineCode || "",
          },
        });
      }
    }
  } else if (customRouteSteps.length > 0) {
    for (let i = 0; i < customRouteSteps.length; i++) {
      const step = customRouteSteps[i];
      if (Array.isArray(step.coordinates) && step.coordinates.length >= 2) {
        lineFeatures.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: step.coordinates.map(([lat, lng]) => [lng, lat]),
          },
          properties: {
            id: `custom-leg-${i}`,
            mode: step.vehicle,
            color: step.lineColor || "#D97706",
            isWalk: step.vehicle === "walk",
            label: step.lineName || step.lineCode,
          },
        });
      }
    }
  } else if (routeData && routeData.coordinates.length >= 2) {
    lineFeatures.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: routeData.coordinates.map(([lat, lng]) => [lng, lat]),
      },
      properties: {
        id: "calculated-route",
        mode: "route",
        color: "#0F2942",
        isWalk: false,
        label: `${routeData.distanceKm} km`,
      },
    });
  }

  waypoints.forEach((wp, idx) => {
    const isStart = idx === 0;
    const isEnd = idx === waypoints.length - 1 && waypoints.length > 1;
    pointFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [wp.lng, wp.lat] },
      properties: {
        id: wp.id || `wp-${idx}`,
        label: wp.label || (isStart ? "Başlangıç" : isEnd ? "Varış" : `Durak ${idx + 1}`),
        order: idx + 1,
        role: isStart ? "start" : isEnd ? "end" : "mid",
        color: isStart ? "#059669" : isEnd ? "#E11D48" : "#D97706",
      },
    });
  });

  return {
    lines: { type: "FeatureCollection", features: lineFeatures },
    points: { type: "FeatureCollection", features: pointFeatures },
  };
}

export function buildGroupEventGeoJson(
  activeEvent: GroupEvent | null,
  draftEventWaypoints: RouteWaypoint[],
  liveLocations: EventLiveLocation[]
): {
  lines: FeatureCollection<LineString>;
  points: FeatureCollection<Point>;
} {
  const lineFeatures: Feature<LineString>[] = [];
  const pointFeatures: Feature<Point>[] = [];

  if (
    activeEvent?.routeData?.coordinates &&
    activeEvent.routeData.coordinates.length >= 2
  ) {
    lineFeatures.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: activeEvent.routeData.coordinates.map(([lat, lng]) => [lng, lat]),
      },
      properties: {
        id: `event-${activeEvent.id}`,
        title: activeEvent.title,
        kind: "event",
        color: "#7C3AED",
      },
    });
  }

  if (draftEventWaypoints.length >= 2) {
    lineFeatures.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: draftEventWaypoints.map((wp) => [wp.lng, wp.lat]),
      },
      properties: {
        id: "draft-event-line",
        title: "Taslak Yürüyüş Rotası",
        kind: "draft",
        color: "#D97706",
      },
    });
  }

  draftEventWaypoints.forEach((wp, idx) => {
    pointFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [wp.lng, wp.lat] },
      properties: {
        id: `draft-wp-${idx}`,
        label: wp.label || `Nokta ${idx + 1}`,
        kind: "draft-wp",
        color: "#D97706",
      },
    });
  });

  liveLocations.forEach((loc) => {
    pointFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [loc.lng, loc.lat] },
      properties: {
        id: `live-${loc.userId}`,
        label: `@${loc.username}`,
        kind: "member",
        color: "#10B981",
      },
    });
  });

  return {
    lines: { type: "FeatureCollection", features: lineFeatures },
    points: { type: "FeatureCollection", features: pointFeatures },
  };
}

export function buildPostsGeoJson(
  posts: PlacePost[],
  selectedPostId: string | null
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: posts
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .map((post) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [post.lng, post.lat] },
        properties: {
          id: post.id,
          title: post.title,
          district: post.district || "İstanbul",
          username: post.username,
          likes: post.likes,
          postType: post.postType,
          isSelected: post.id === selectedPostId,
          color:
            post.id === selectedPostId
              ? "#E11D48"
              : post.postType === "route"
              ? "#D97706"
              : post.postType === "review"
              ? "#0284C7"
              : "#0F2942",
        },
      })),
  };
}

export function buildIncidentsGeoJson(
  incidents: TrafficIncident[]
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: incidents
      .filter((inc) => Number.isFinite(inc.lat) && Number.isFinite(inc.lng))
      .map((inc) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [inc.lng, inc.lat] },
        properties: {
          id: inc.id,
          title: inc.title,
          description: inc.description,
          severity: inc.severity,
          color:
            inc.severity === "high"
              ? "#E11D48"
              : inc.severity === "medium"
              ? "#F59E0B"
              : "#0EA5E9",
        },
      })),
  };
}

export function buildUserLocationGeoJson(
  userLocation: { lat: number; lng: number; accuracy: number } | null
): FeatureCollection<Point> {
  if (!userLocation) return emptyFeatureCollection<Point>();
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [userLocation.lng, userLocation.lat],
        },
        properties: {
          accuracy: Math.round(userLocation.accuracy || 0),
        },
      },
    ],
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
