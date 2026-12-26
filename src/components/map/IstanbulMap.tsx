"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapMouseEvent,
  Popup,
} from "maplibre-gl";
import { Crosshair, Loader2, Minus, Plus, RotateCcw } from "lucide-react";
import { BasemapId } from "@/data/basemaps";
import {
  buildGroupEventGeoJson,
  buildIettRoutesGeoJson,
  buildIncidentsGeoJson,
  buildMapLibreStyle,
  buildMultiLegRouteGeoJson,
  buildPostsGeoJson,
  buildRailNetworkGeoJson,
  buildUserLocationGeoJson,
  emptyFeatureCollection,
  escapeHtml,
  loadRailNetworkWithFallback,
  TransitGeoJsonLoadResult,
  TransitLoadStatus,
} from "@/lib/mapGeoJson";
import { TrafficIncident } from "@/lib/tomtom";
import {
  CustomRouteStep,
  EventLiveLocation,
  GroupEvent,
  IettRoute,
  PlacePost,
  PlannerMode,
  RailLine,
  RailNetworkData,
  RouteWaypoint,
  ThemeMode,
  TransitItinerary,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";
import { NominatimPlace } from "@/components/map/LocationSearch";

export const ISTANBUL_CENTER: [number, number] = [41.0082, 28.9784];
export const ISTANBUL_DEFAULT_ZOOM = 12;

export interface IstanbulMapProps {
  posts: PlacePost[];
  selectedPostId: string | null;
  selectionTick: number;
  railNetwork: RailNetworkData | null;
  showRailNetwork: boolean;
  showConstructionLines: boolean;
  showTraffic?: boolean;
  basemapId?: BasemapId;
  showTrafficIncidents?: boolean;
  trafficIncidents?: TrafficIncident[];
  userLocation?: { lat: number; lng: number; accuracy: number } | null;
  isTrackingUser?: boolean;
  isLocatingUser?: boolean;
  userFollowTick?: number;
  theme?: ThemeMode;
  focusedLine: RailLine | null;
  focusLineTick: number;
  iettRoutes: IettRoute[];
  showIettRoutes: boolean;
  routeMode: boolean;
  plannerMode: PlannerMode;
  waypoints: RouteWaypoint[];
  transitItinerary: TransitItinerary | null;
  customRouteSteps: CustomRouteStep[];
  routeData: CalculatedRouteData | null;
  searchedPlace: NominatimPlace | null;
  searchTick: number;
  activeEvent: GroupEvent | null;
  eventDrawMode: "none" | "create" | "edit";
  draftEventWaypoints: RouteWaypoint[];
  liveLocations: EventLiveLocation[];
  onSelectPost: (postId: string) => void;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onMapClickForEventRoute: (lat: number, lng: number) => void;
  onAddPostAtLocation: (place: NominatimPlace) => void;
  onAddWaypointFromPlace: (place: NominatimPlace) => void;
  onConstructionNotice: (name: string) => void;
  onViewportCenterChange?: (lat: number, lng: number) => void;
  onResetViewRef?: (resetFn: () => void) => void;
  onLocateMe?: () => void;
  onTrafficError?: () => void;
  onAddPostAtIncident?: (inc: TrafficIncident) => void;
  onRouteFromUserLocation?: () => void;
  mapResizeTick?: number;
  layersFab?: React.ReactNode;
}

const SOURCE_IDS = {
  railLines: "src-rail-lines",
  railStations: "src-rail-stations",
  iettRoutes: "src-iett-routes",
  routeLines: "src-route-lines",
  routePoints: "src-route-points",
  eventLines: "src-event-lines",
  eventPoints: "src-event-points",
  posts: "src-posts",
  incidents: "src-incidents",
  userLocation: "src-user-location",
  searchedPlace: "src-searched-place",
} as const;

function upsertSourceData(
  map: MapLibreMap,
  sourceId: string,
  data: GeoJSON.FeatureCollection
) {
  const existing = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (!existing) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[MapLibre] Eksik sourceId tespit edildi: "${sourceId}"`);
    }
    return;
  }
  existing.setData(data);
}

function setLayerVisibilitySafe(
  map: MapLibreMap,
  layerId: string,
  visible: boolean,
  optional = false
) {
  if (!map.getLayer(layerId)) {
    if (!optional && process.env.NODE_ENV !== "production") {
      console.warn(`[MapLibre] Eksik layerId tespit edildi: "${layerId}"`);
    }
    return;
  }
  try {
    map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
  } catch (err) {
    console.warn(`[MapLibre] setLayoutProperty başarısız (${layerId}):`, err);
  }
}

const LAYER_Z_ORDER = [
  "tomtom-traffic-layer",
  "layer-iett-lines",
  "layer-rail-active",
  "layer-rail-construction",
  "layer-rail-stations",
  "layer-rail-station-labels",
  "layer-event-lines",
  "layer-route-casing",
  "layer-route-lines",
  "layer-route-points",
  "layer-event-points",
  "layer-incidents",
  "layer-user-halo",
  "layer-user-dot",
  "layer-posts",
  "layer-searched-place",
] as const;

function enforceLayerZOrder(map: MapLibreMap) {
  for (const layerId of LAYER_Z_ORDER) {
    if (map.getLayer(layerId)) {
      try {
        map.moveLayer(layerId);
      } catch {
        // Stil geçişi esnasında sessizce atla; idle/styledata'da tekrar uygulanır
      }
    }
  }
}

export default function IstanbulMap(props: IstanbulMapProps) {
  const {
    posts,
    selectedPostId,
    selectionTick,
    railNetwork,
    showRailNetwork,
    showConstructionLines,
    showTraffic = false,
    basemapId = "voyager",
    showTrafficIncidents = false,
    trafficIncidents = [],
    userLocation = null,
    isTrackingUser = false,
    isLocatingUser = false,
    userFollowTick = 0,
    theme = "light",
    focusedLine,
    focusLineTick,
    iettRoutes,
    showIettRoutes,
    routeMode,
    plannerMode,
    waypoints,
    transitItinerary,
    customRouteSteps,
    routeData,
    searchedPlace,
    searchTick,
    activeEvent,
    eventDrawMode,
    draftEventWaypoints,
    liveLocations,
    onSelectPost,
    onMapClickForRoute,
    onMapClickForEventRoute,
    onAddPostAtLocation,
    onAddWaypointFromPlace,
    onConstructionNotice,
    onViewportCenterChange,
    onResetViewRef,
    onLocateMe,
    onAddPostAtIncident,
    onRouteFromUserLocation,
    mapResizeTick = 0,
    layersFab,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const styleReadyRef = useRef(false);
  const [styleVersion, setStyleVersion] = useState(0);
  const [fallbackRailNetwork, setFallbackRailNetwork] =
    useState<RailNetworkData | null>(null);
  const [fallbackTransitGeoJson, setFallbackTransitGeoJson] =
    useState<TransitGeoJsonLoadResult | null>(null);
  const [transitStatus, setTransitStatus] = useState<TransitLoadStatus>(
    railNetwork && railNetwork.lines.length > 0 ? "ready" : "loading"
  );
  const [transitStatusDetail, setTransitStatusDetail] = useState<string>("");

  // Event handler ref'leri (eski closure'lardan kaçınmak için)
  const callbacksRef = useRef({
    routeMode,
    plannerMode,
    eventDrawMode,
    posts,
    trafficIncidents,
    onSelectPost,
    onMapClickForRoute,
    onMapClickForEventRoute,
    onAddPostAtLocation,
    onAddWaypointFromPlace,
    onConstructionNotice,
    onViewportCenterChange,
    onAddPostAtIncident,
    onRouteFromUserLocation,
  });

  useEffect(() => {
    callbacksRef.current = {
      routeMode,
      plannerMode,
      eventDrawMode,
      posts,
      trafficIncidents,
      onSelectPost,
      onMapClickForRoute,
      onMapClickForEventRoute,
      onAddPostAtLocation,
      onAddWaypointFromPlace,
      onConstructionNotice,
      onViewportCenterChange,
      onAddPostAtIncident,
      onRouteFromUserLocation,
    };
  });

  // Dışarıdan railNetwork gelmezse veya boşsa güvenli fetch + fallback yükleyici
  useEffect(() => {
    if (railNetwork && railNetwork.lines.length > 0) {
      setTransitStatus("ready");
      setTransitStatusDetail("rail-network.json");
      return;
    }
    let mounted = true;
    setTransitStatus("loading");
    setTransitStatusDetail("");
    void loadRailNetworkWithFallback().then(({ data, geoJson }) => {
      if (!mounted) return;
      if (data) setFallbackRailNetwork(data);
      setFallbackTransitGeoJson(geoJson);
      setTransitStatus(geoJson.status);
      setTransitStatusDetail(geoJson.error || geoJson.sourceLabel);
    });
    return () => {
      mounted = false;
    };
  }, [railNetwork]);

  const effectiveRailNetwork =
    railNetwork && railNetwork.lines.length > 0
      ? railNetwork
      : fallbackRailNetwork;

  const railGeoJson = useMemo(() => {
    if (effectiveRailNetwork) {
      return buildRailNetworkGeoJson(
        effectiveRailNetwork,
        showConstructionLines,
        focusedLine
      );
    }
    if (fallbackTransitGeoJson) {
      return {
        lines: fallbackTransitGeoJson.lines,
        stations: fallbackTransitGeoJson.stations,
      };
    }
    return {
      lines: emptyFeatureCollection<GeoJSON.LineString>(),
      stations: emptyFeatureCollection<GeoJSON.Point>(),
    };
  }, [effectiveRailNetwork, fallbackTransitGeoJson, showConstructionLines, focusedLine]);

  const iettGeoJson = useMemo(
    () => buildIettRoutesGeoJson(iettRoutes),
    [iettRoutes]
  );

  const routeGeoJson = useMemo(
    () =>
      buildMultiLegRouteGeoJson({
        transitItinerary,
        customRouteSteps,
        routeData,
        waypoints,
      }),
    [transitItinerary, customRouteSteps, routeData, waypoints]
  );

  const eventGeoJson = useMemo(
    () =>
      buildGroupEventGeoJson(activeEvent, draftEventWaypoints, liveLocations),
    [activeEvent, draftEventWaypoints, liveLocations]
  );

  const postsGeoJson = useMemo(
    () => buildPostsGeoJson(posts, selectedPostId),
    [posts, selectedPostId]
  );

  const incidentsGeoJson = useMemo(
    () => buildIncidentsGeoJson(trafficIncidents),
    [trafficIncidents]
  );

  // Tek bir state nesnesinden visibility yönetimi
  const layerVisibility = useMemo(
    () => ({
      traffic: showTraffic,
      rail: showRailNetwork,
      construction: showRailNetwork && showConstructionLines,
      iett: showIettRoutes,
      incidents: showTrafficIncidents,
      posts: true,
      route: true,
      event: true,
      user: true,
      searchedPlace: Boolean(searchedPlace),
    }),
    [
      showTraffic,
      showRailNetwork,
      showConstructionLines,
      showIettRoutes,
      showTrafficIncidents,
      searchedPlace,
    ]
  );

  const userLocGeoJson = useMemo(
    () => buildUserLocationGeoJson(userLocation),
    [userLocation]
  );

  const searchedPlaceGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () =>
      searchedPlace
        ? {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: {
                  type: "Point",
                  coordinates: [searchedPlace.lng, searchedPlace.lat],
                },
                properties: {
                  name: searchedPlace.name,
                  displayName: searchedPlace.displayName,
                },
              },
            ],
          }
        : emptyFeatureCollection<GeoJSON.Point>(),
    [searchedPlace]
  );

  // Stil değiştiğinde tüm GeoJSON kaynaklarını ve katmanlarını güvenli biçimde kur
  const ensureOverlayLayers = (map: MapLibreMap) => {
    const addEmptySource = (id: string) => {
      if (!map.getSource(id)) {
        map.addSource(id, {
          type: "geojson",
          data: emptyFeatureCollection(),
        });
      }
    };

    Object.values(SOURCE_IDS).forEach(addEmptySource);

    // 1) İETT hatları
    if (!map.getLayer("layer-iett-lines")) {
      map.addLayer({
        id: "layer-iett-lines",
        type: "line",
        source: SOURCE_IDS.iettRoutes,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 2.2,
          "line-opacity": 0.65,
        },
      });
    }

    // 2) Raylı sistem hatları (aktif)
    if (!map.getLayer("layer-rail-active")) {
      map.addLayer({
        id: "layer-rail-active",
        type: "line",
        source: SOURCE_IDS.railLines,
        filter: ["==", ["get", "isConstruction"], false],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["get", "isFocused"], 6.5, 4],
          "line-opacity": ["case", ["get", "isDimmed"], 0.22, 0.92],
        },
      });
    }

    // 3) Raylı sistem hatları (inşaat / planlanan uzatmalar - kesikli)
    if (!map.getLayer("layer-rail-construction")) {
      map.addLayer({
        id: "layer-rail-construction",
        type: "line",
        source: SOURCE_IDS.railLines,
        filter: ["==", ["get", "isConstruction"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["get", "isFocused"], 5.5, 3.5],
          "line-dasharray": [2.2, 2.2],
          "line-opacity": ["case", ["get", "isDimmed"], 0.18, 0.78],
        },
      });
    }

    // 4) Raylı sistem istasyonları (circle + symbol)
    if (!map.getLayer("layer-rail-stations")) {
      map.addLayer({
        id: "layer-rail-stations",
        type: "circle",
        source: SOURCE_IDS.railStations,
        paint: {
          "circle-radius": [
            "case",
            ["get", "isTransfer"],
            6,
            ["get", "isTerminal"],
            5.2,
            3.8,
          ],
          "circle-color": [
            "case",
            ["get", "isConstruction"],
            "#F8FAFC",
            "#FFFFFF",
          ],
          "circle-stroke-width": ["case", ["get", "isTransfer"], 2.5, 1.8],
          "circle-stroke-color": [
            "case",
            ["get", "isConstruction"],
            "#D97706",
            "#0F2942",
          ],
          "circle-opacity": ["case", ["get", "isDimmed"], 0.25, 0.96],
        },
      });
    }

    if (!map.getLayer("layer-rail-station-labels")) {
      map.addLayer({
        id: "layer-rail-station-labels",
        type: "symbol",
        source: SOURCE_IDS.railStations,
        minzoom: 12.6,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.2],
          "text-anchor": "top",
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": theme === "dark" ? "#E2E8F0" : "#0F2942",
          "text-halo-color": theme === "dark" ? "#0B1220" : "#FFFFFF",
          "text-halo-width": 1.6,
        },
      });
    }

    // 5) Canlı grup yürüyüşü / etkinlik izi
    if (!map.getLayer("layer-event-lines")) {
      map.addLayer({
        id: "layer-event-lines",
        type: "line",
        source: SOURCE_IDS.eventLines,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 4.5,
          "line-dasharray": [1.5, 1.5],
          "line-opacity": 0.9,
        },
      });
    }

    // 6) Çok bacaklı rota çizimi
    if (!map.getLayer("layer-route-casing")) {
      map.addLayer({
        id: "layer-route-casing",
        type: "line",
        source: SOURCE_IDS.routeLines,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#FFFFFF",
          "line-width": 8.5,
          "line-opacity": 0.88,
        },
      });
    }
    if (!map.getLayer("layer-route-lines")) {
      map.addLayer({
        id: "layer-route-lines",
        type: "line",
        source: SOURCE_IDS.routeLines,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["get", "isWalk"], 3.8, 5.2],
          "line-opacity": 0.95,
        },
      });
    }

    // 7) Rota durak noktaları (waypoints)
    if (!map.getLayer("layer-route-points")) {
      map.addLayer({
        id: "layer-route-points",
        type: "circle",
        source: SOURCE_IDS.routePoints,
        paint: {
          "circle-radius": 8,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // 8) Grup etkinliği canlı konumlar / taslak noktalar
    if (!map.getLayer("layer-event-points")) {
      map.addLayer({
        id: "layer-event-points",
        type: "circle",
        source: SOURCE_IDS.eventPoints,
        paint: {
          "circle-radius": 7,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // 9) Trafik olayları (TomTom incidents)
    if (!map.getLayer("layer-incidents")) {
      map.addLayer({
        id: "layer-incidents",
        type: "circle",
        source: SOURCE_IDS.incidents,
        paint: {
          "circle-radius": 7.5,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2.2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // 10) Kullanıcı konumu + doğruluk halkası
    if (!map.getLayer("layer-user-halo")) {
      map.addLayer({
        id: "layer-user-halo",
        type: "circle",
        source: SOURCE_IDS.userLocation,
        paint: {
          "circle-radius": 22,
          "circle-color": "#0284C7",
          "circle-opacity": 0.18,
          "circle-stroke-width": 1.2,
          "circle-stroke-color": "#0284C7",
          "circle-stroke-opacity": 0.45,
        },
      });
    }
    if (!map.getLayer("layer-user-dot")) {
      map.addLayer({
        id: "layer-user-dot",
        type: "circle",
        source: SOURCE_IDS.userLocation,
        paint: {
          "circle-radius": 7,
          "circle-color": "#0284C7",
          "circle-stroke-width": 3,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // 11) Gönderiler / kullanıcı raporları
    if (!map.getLayer("layer-posts")) {
      map.addLayer({
        id: "layer-posts",
        type: "circle",
        source: SOURCE_IDS.posts,
        paint: {
          "circle-radius": ["case", ["get", "isSelected"], 11, 8],
          "circle-color": ["get", "color"],
          "circle-stroke-width": ["case", ["get", "isSelected"], 3.5, 2.5],
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // 12) Aranan mekan
    if (!map.getLayer("layer-searched-place")) {
      map.addLayer({
        id: "layer-searched-place",
        type: "circle",
        source: SOURCE_IDS.searchedPlace,
        paint: {
          "circle-radius": 10,
          "circle-color": "#D97706",
          "circle-stroke-width": 3,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }
  };

  // Harita başlatma ve cleanup
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initialStyle = buildMapLibreStyle({
      basemapId,
      theme,
      showTraffic,
    });

    const map = new maplibregl.Map({
      container,
      style: initialStyle,
      center: [ISTANBUL_CENTER[1], ISTANBUL_CENTER[0]],
      zoom: ISTANBUL_DEFAULT_ZOOM,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    const closePopup = () => {
      if (popupRef.current) {
        popupRef.current.remove();
        popupRef.current = null;
      }
    };

    const handleLoad = () => {
      styleReadyRef.current = true;
      ensureOverlayLayers(map);
      enforceLayerZOrder(map);
      setStyleVersion((v) => v + 1);
    };

    const handleStyleGuard = () => {
      if (!map.isStyleLoaded()) return;
      ensureOverlayLayers(map);
      enforceLayerZOrder(map);
      if (!styleReadyRef.current) {
        styleReadyRef.current = true;
      }
      setStyleVersion((v) => v + 1);
    };

    map.on("load", handleLoad);
    map.on("styledata", handleStyleGuard);
    map.on("idle", handleStyleGuard);

    map.on("moveend", () => {
      const c = map.getCenter();
      callbacksRef.current.onViewportCenterChange?.(c.lat, c.lng);
    });

    // Tıklama etkileşimleri
    map.on("click", (e: MapMouseEvent) => {
      const cb = callbacksRef.current;
      if (cb.eventDrawMode !== "none") {
        cb.onMapClickForEventRoute(e.lngLat.lat, e.lngLat.lng);
        return;
      }

      const clickableLayers = [
        "layer-posts",
        "layer-incidents",
        "layer-rail-stations",
        "layer-rail-active",
        "layer-rail-construction",
        "layer-user-dot",
        "layer-searched-place",
      ].filter((id) => Boolean(map.getLayer(id)));

      const hits =
        clickableLayers.length > 0
          ? map.queryRenderedFeatures(e.point, { layers: clickableLayers })
          : [];

      if (hits.length === 0) {
        if (cb.routeMode) {
          cb.onMapClickForRoute(e.lngLat.lat, e.lngLat.lng);
        }
        return;
      }

      const top = hits[0];
      const layerId = top.layer.id;
      const props = (top.properties ?? {}) as Record<string, unknown>;
      closePopup();

      if (layerId === "layer-posts") {
        const postId = String(props.id ?? "");
        const post = cb.posts.find((p) => p.id === postId);
        if (!post) return;
        cb.onSelectPost(post.id);

        const wrap = document.createElement("div");
        wrap.className = "p-1 text-xs min-w-[180px]";
        wrap.innerHTML = `
          <div style="font-weight:700;color:#0F2942;margin-bottom:2px;">${escapeHtml(post.title)}</div>
          <div style="color:#475569;font-size:11px;margin-bottom:6px;">@${escapeHtml(post.username)} · ${escapeHtml(String(post.district || "İstanbul"))}</div>
        `;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Detayı Aç";
        btn.style.cssText =
          "background:#0F2942;color:#fff;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;";
        btn.onclick = () => cb.onSelectPost(post.id);
        wrap.appendChild(btn);

        popupRef.current = new maplibregl.Popup({ offset: 14, maxWidth: "260px" })
          .setLngLat([post.lng, post.lat])
          .setDOMContent(wrap)
          .addTo(map);
        return;
      }

      if (layerId === "layer-incidents") {
        const incId = String(props.id ?? "");
        const inc = cb.trafficIncidents.find((i) => i.id === incId);
        if (!inc) return;
        const wrap = document.createElement("div");
        wrap.className = "p-1 text-xs min-w-[180px]";
        wrap.innerHTML = `
          <div style="font-weight:700;color:#E11D48;margin-bottom:2px;">${escapeHtml(inc.title)}</div>
          <div style="color:#475569;font-size:11px;margin-bottom:6px;">${escapeHtml(inc.description)}</div>
        `;
        if (cb.onAddPostAtIncident) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = "Olay Bildir";
          btn.style.cssText =
            "background:#E11D48;color:#fff;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;";
          btn.onclick = () => cb.onAddPostAtIncident?.(inc);
          wrap.appendChild(btn);
        }
        popupRef.current = new maplibregl.Popup({ offset: 12, maxWidth: "260px" })
          .setLngLat([inc.lng, inc.lat])
          .setDOMContent(wrap)
          .addTo(map);
        return;
      }

      if (layerId === "layer-rail-stations") {
        const name = String(props.name ?? "İstasyon");
        const status =
          props.status === "construction" ? "İnşaat / Planlanan" : "Aktif İstasyon";
        const lineCodes = String(props.lineCodes ?? "");
        if (props.status === "construction") {
          cb.onConstructionNotice(name);
        }
        popupRef.current = new maplibregl.Popup({ offset: 10 })
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="font-size:12px;padding:2px;">
              <div style="font-weight:700;color:#0F2942;">${escapeHtml(name)}</div>
              <div style="color:#475569;font-size:11px;">${escapeHtml(status)}${lineCodes ? ` · ${escapeHtml(lineCodes)}` : ""}</div>
            </div>`
          )
          .addTo(map);
        return;
      }

      if (layerId === "layer-rail-active" || layerId === "layer-rail-construction") {
        const name = String(props.name ?? "Raylı Sistem Hattı");
        const terminals = String(props.terminals ?? "");
        if (layerId === "layer-rail-construction") {
          cb.onConstructionNotice(name);
        }
        popupRef.current = new maplibregl.Popup({ offset: 8 })
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="font-size:12px;padding:2px;">
              <div style="font-weight:700;color:${escapeHtml(String(props.color || "#0F2942"))}">${escapeHtml(name)}</div>
              <div style="color:#475569;font-size:11px;">${escapeHtml(terminals)}</div>
            </div>`
          )
          .addTo(map);
        return;
      }

      if (layerId === "layer-user-dot" && cb.onRouteFromUserLocation) {
        const wrap = document.createElement("div");
        wrap.className = "p-1 text-xs";
        wrap.innerHTML = `<div style="font-weight:700;color:#0284C7;margin-bottom:4px;">Konumunuz</div>`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Buradan Rota Planla";
        btn.style.cssText =
          "background:#0284C7;color:#fff;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;";
        btn.onclick = () => cb.onRouteFromUserLocation?.();
        wrap.appendChild(btn);
        popupRef.current = new maplibregl.Popup({ offset: 12 })
          .setLngLat(e.lngLat)
          .setDOMContent(wrap)
          .addTo(map);
      }
    });

    // Cursor hover göstergesi
    const hoverLayers = [
      "layer-posts",
      "layer-incidents",
      "layer-rail-stations",
      "layer-rail-active",
      "layer-rail-construction",
    ];
    map.on("mousemove", (e: MapMouseEvent) => {
      const existing = hoverLayers.filter((id) => Boolean(map.getLayer(id)));
      if (existing.length === 0) return;
      const features = map.queryRenderedFeatures(e.point, { layers: existing });
      map.getCanvas().style.cursor =
        features.length > 0 ||
        callbacksRef.current.routeMode ||
        callbacksRef.current.eventDrawMode !== "none"
          ? "pointer"
          : "";
    });

    // ResizeObserver ile kapsayıcı değişimlerinde map.resize()
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        map.resize();
      });
      resizeObserver.observe(container);
    }

    const handleWindowResize = () => map.resize();
    window.addEventListener("resize", handleWindowResize);

    // Reset view ref
    onResetViewRef?.(() => {
      map.flyTo({
        center: [ISTANBUL_CENTER[1], ISTANBUL_CENTER[0]],
        zoom: ISTANBUL_DEFAULT_ZOOM,
        duration: 600,
      });
    });

    return () => {
      window.removeEventListener("resize", handleWindowResize);
      resizeObserver?.disconnect();
      map.off("load", handleLoad);
      map.off("styledata", handleStyleGuard);
      map.off("idle", handleStyleGuard);
      closePopup();
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tema / basemap değişiminde stili güncelle (showTraffic setLayoutProperty ile yönetilir)
  const firstStyleRenderRef = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (firstStyleRenderRef.current) {
      firstStyleRenderRef.current = false;
      return;
    }

    const nextStyle = buildMapLibreStyle({ basemapId, theme, showTraffic });
    styleReadyRef.current = false;
    map.setStyle(nextStyle);

    const onStyleLoad = () => {
      styleReadyRef.current = true;
      ensureOverlayLayers(map);
      enforceLayerZOrder(map);
      setStyleVersion((v) => v + 1);
    };
    map.once("style.load", onStyleLoad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemapId, theme]);

  // Tüm GeoJSON kaynaklarını, katman visibility'lerini ve z-order'ı tek merkezden senkronize et
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    ensureOverlayLayers(map);

    upsertSourceData(map, SOURCE_IDS.railLines, railGeoJson.lines);
    upsertSourceData(map, SOURCE_IDS.railStations, railGeoJson.stations);
    upsertSourceData(map, SOURCE_IDS.iettRoutes, iettGeoJson);
    upsertSourceData(map, SOURCE_IDS.routeLines, routeGeoJson.lines);
    upsertSourceData(map, SOURCE_IDS.routePoints, routeGeoJson.points);
    upsertSourceData(map, SOURCE_IDS.eventLines, eventGeoJson.lines);
    upsertSourceData(map, SOURCE_IDS.eventPoints, eventGeoJson.points);
    upsertSourceData(map, SOURCE_IDS.posts, postsGeoJson);
    upsertSourceData(map, SOURCE_IDS.incidents, incidentsGeoJson);
    upsertSourceData(map, SOURCE_IDS.userLocation, userLocGeoJson);
    upsertSourceData(map, SOURCE_IDS.searchedPlace, searchedPlaceGeoJson);

    setLayerVisibilitySafe(map, "tomtom-traffic-layer", layerVisibility.traffic, true);
    setLayerVisibilitySafe(map, "layer-iett-lines", layerVisibility.iett);
    setLayerVisibilitySafe(map, "layer-rail-active", layerVisibility.rail);
    setLayerVisibilitySafe(map, "layer-rail-construction", layerVisibility.construction);
    setLayerVisibilitySafe(map, "layer-rail-stations", layerVisibility.rail);
    setLayerVisibilitySafe(map, "layer-rail-station-labels", layerVisibility.rail);
    setLayerVisibilitySafe(map, "layer-event-lines", layerVisibility.event);
    setLayerVisibilitySafe(map, "layer-route-casing", layerVisibility.route);
    setLayerVisibilitySafe(map, "layer-route-lines", layerVisibility.route);
    setLayerVisibilitySafe(map, "layer-route-points", layerVisibility.route);
    setLayerVisibilitySafe(map, "layer-event-points", layerVisibility.event);
    setLayerVisibilitySafe(map, "layer-incidents", layerVisibility.incidents);
    setLayerVisibilitySafe(map, "layer-user-halo", layerVisibility.user);
    setLayerVisibilitySafe(map, "layer-user-dot", layerVisibility.user);
    setLayerVisibilitySafe(map, "layer-posts", layerVisibility.posts);
    setLayerVisibilitySafe(map, "layer-searched-place", layerVisibility.searchedPlace);

    enforceLayerZOrder(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    styleVersion,
    railGeoJson,
    iettGeoJson,
    routeGeoJson,
    eventGeoJson,
    postsGeoJson,
    incidentsGeoJson,
    userLocGeoJson,
    searchedPlaceGeoJson,
    layerVisibility,
  ]);

  // Sidebar / layout resize tetiği
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.resize(), 80);
    return () => window.clearTimeout(t);
  }, [mapResizeTick]);

  // Seçili gönderiye odaklan
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPostId) return;
    const post = posts.find((p) => p.id === selectedPostId);
    if (!post) return;
    map.flyTo({ center: [post.lng, post.lat], zoom: Math.max(map.getZoom(), 14), duration: 600 });
  }, [selectedPostId, selectionTick, posts]);

  // Odaklanılan metro hattına fitBounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedLine || !effectiveRailNetwork) return;
    const stationMap = new Map(effectiveRailNetwork.stations.map((s) => [s.id, s]));
    const pts = focusedLine.stationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    if (pts.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    pts.forEach((p) => bounds.extend([p.lng, p.lat]));
    map.fitBounds(bounds, { padding: 56, duration: 700, maxZoom: 14 });
  }, [focusedLine, focusLineTick, effectiveRailNetwork]);

  // Aranan mekana odaklan + popup
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !searchedPlace) return;
    map.flyTo({
      center: [searchedPlace.lng, searchedPlace.lat],
      zoom: Math.max(map.getZoom(), 15),
      duration: 600,
    });

    const wrap = document.createElement("div");
    wrap.className = "p-1 text-xs min-w-[190px]";
    wrap.innerHTML = `
      <div style="font-weight:700;color:#0F2942;margin-bottom:2px;">${escapeHtml(searchedPlace.name)}</div>
      <div style="color:#475569;font-size:11px;margin-bottom:6px;">${escapeHtml(searchedPlace.displayName)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;"></div>
    `;
    const btnRow = wrap.querySelector("div:last-child")!;
    const addPostBtn = document.createElement("button");
    addPostBtn.type = "button";
    addPostBtn.textContent = "Gönderi Ekle";
    addPostBtn.style.cssText =
      "background:#0F2942;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;";
    addPostBtn.onclick = () => onAddPostAtLocation(searchedPlace);

    const addWpBtn = document.createElement("button");
    addWpBtn.type = "button";
    addWpBtn.textContent = "Rotaya Ekle";
    addWpBtn.style.cssText =
      "background:#D97706;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;";
    addWpBtn.onclick = () => onAddWaypointFromPlace(searchedPlace);

    btnRow.appendChild(addPostBtn);
    btnRow.appendChild(addWpBtn);

    popupRef.current?.remove();
    popupRef.current = new maplibregl.Popup({ offset: 14, maxWidth: "260px" })
      .setLngLat([searchedPlace.lng, searchedPlace.lat])
      .setDOMContent(wrap)
      .addTo(map);
  }, [searchedPlace, searchTick, onAddPostAtLocation, onAddWaypointFromPlace]);

  // Kullanıcı konum takibi
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation || (!isTrackingUser && userFollowTick === 0)) return;
    map.flyTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: Math.max(map.getZoom(), 14.5),
      duration: 500,
    });
  }, [userLocation, isTrackingUser, userFollowTick]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Sol alt toplu taşıma yükleme durumu rozeti */}
      {showRailNetwork && transitStatus !== "ready" && (
        <div
          role="status"
          className={`pointer-events-auto absolute bottom-20 left-3 z-[1050] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-md backdrop-blur-md sm:bottom-5 sm:left-4 ${
            transitStatus === "loading"
              ? "border-sky-500/30 bg-white/90 text-[#0F2942] dark:bg-slate-900/90 dark:text-sky-200"
              : transitStatus === "fallback"
              ? "border-amber-500/40 bg-amber-50/95 text-amber-800 dark:bg-slate-900/90 dark:text-amber-300"
              : "border-rose-500/40 bg-rose-50/95 text-[#E11D48] dark:bg-slate-900/90 dark:text-rose-300"
          }`}
          title={transitStatusDetail || undefined}
        >
          {transitStatus === "loading" && (
            <Loader2 className="h-3 w-3 animate-spin text-[#0284C7]" />
          )}
          <span
            className={`h-2 w-2 rounded-full ${
              transitStatus === "loading"
                ? "bg-sky-500"
                : transitStatus === "fallback"
                ? "bg-amber-500"
                : "bg-[#E11D48]"
            }`}
          />
          <span>
            {transitStatus === "loading"
              ? "Toplu taşıma yükleniyor..."
              : transitStatus === "fallback"
              ? "Fallback aktif"
              : "Toplu taşıma hatası"}
          </span>
        </div>
      )}

      {/* Sağ alt yakınlaştırma / konum / sıfırlama kontrolleri */}
      <div className="pointer-events-auto absolute bottom-20 right-3 z-[1050] flex flex-col items-end gap-2 sm:bottom-5 sm:right-4">
        {layersFab}

        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
            aria-label="Yakınlaştır"
            className="flex h-9 w-9 items-center justify-center text-[#0F2942] hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-white/10" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
            aria-label="Uzaklaştır"
            className="flex h-9 w-9 items-center justify-center text-[#0F2942] hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-white/10" />
          <button
            type="button"
            onClick={() =>
              mapRef.current?.flyTo({
                center: [ISTANBUL_CENTER[1], ISTANBUL_CENTER[0]],
                zoom: ISTANBUL_DEFAULT_ZOOM,
                duration: 500,
              })
            }
            aria-label="İstanbul görünümüne sıfırla"
            className="flex h-9 w-9 items-center justify-center text-[#0F2942] hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onLocateMe && (
            <>
              <div className="h-px bg-slate-200/80 dark:bg-white/10" />
              <button
                type="button"
                onClick={onLocateMe}
                aria-label="Konumumu bul"
                className="flex h-9 w-9 items-center justify-center text-[#0284C7] hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-slate-800"
              >
                {isLocatingUser ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Crosshair className="h-4 w-4" />
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
