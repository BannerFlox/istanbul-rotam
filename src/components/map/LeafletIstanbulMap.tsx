"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Crosshair, Loader2, Minus, Plus, RotateCcw } from "lucide-react";
import { BasemapId, getBasemapById } from "@/data/basemaps";
import {
  getTomTomApiKey,
  getTomTomTrafficFlowUrl,
  TrafficIncident,
} from "@/lib/tomtom";
import { mergeCatalogIntoRailNetwork } from "@/lib/transitCatalog";
import {
  CustomRouteStep,
  EventLiveLocation,
  GroupEvent,
  IettRoute,
  PlacePost,
  PlannerMode,
  RailLine,
  RailNetworkData,
  RailNetworkStation,
  RouteWaypoint,
  ThemeMode,
  TransitItinerary,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";
import { NominatimPlace } from "@/components/map/LocationSearch";

export const ISTANBUL_CENTER: [number, number] = [41.0082, 28.9784];
export const ISTANBUL_DEFAULT_ZOOM = 12;

export interface LeafletIstanbulMapProps {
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
  onTopoFallback?: (reason: string) => void;
  onAddPostAtIncident?: (inc: TrafficIncident) => void;
  onRouteFromUserLocation?: () => void;
  mapResizeTick?: number;
  layersFab?: React.ReactNode;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export default function LeafletIstanbulMap(props: LeafletIstanbulMapProps) {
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
    onTrafficError,
    onTopoFallback,
    onAddPostAtIncident,
    onRouteFromUserLocation,
    mapResizeTick = 0,
    layersFab,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basePaneRef = useRef<HTMLElement | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const baseLayerUrlRef = useRef<string>("");
  const pendingBaseLayerRef = useRef<L.TileLayer | null>(null);
  const overlayTileLayerRef = useRef<L.TileLayer | null>(null);
  const trafficLayerRef = useRef<L.TileLayer | null>(null);

  const iettGroupRef = useRef<L.LayerGroup | null>(null);
  const railLinesGroupRef = useRef<L.LayerGroup | null>(null);
  const railStationsGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const eventGroupRef = useRef<L.LayerGroup | null>(null);
  const incidentsGroupRef = useRef<L.LayerGroup | null>(null);
  const postsGroupRef = useRef<L.LayerGroup | null>(null);
  const userGroupRef = useRef<L.LayerGroup | null>(null);
  const searchGroupRef = useRef<L.LayerGroup | null>(null);

  const callbacksRef = useRef({
    routeMode,
    eventDrawMode,
    onSelectPost,
    onMapClickForRoute,
    onMapClickForEventRoute,
    onAddPostAtLocation,
    onAddWaypointFromPlace,
    onConstructionNotice,
    onViewportCenterChange,
    onTrafficError,
    onTopoFallback,
    onAddPostAtIncident,
    onRouteFromUserLocation,
  });

  useEffect(() => {
    callbacksRef.current = {
      routeMode,
      eventDrawMode,
      onSelectPost,
      onMapClickForRoute,
      onMapClickForEventRoute,
      onAddPostAtLocation,
      onAddWaypointFromPlace,
      onConstructionNotice,
      onViewportCenterChange,
      onTrafficError,
      onTopoFallback,
      onAddPostAtIncident,
      onRouteFromUserLocation,
    };
  });

  const effectiveRailNetwork = useMemo(
    () => mergeCatalogIntoRailNetwork(railNetwork),
    [railNetwork]
  );

  const stationMap = useMemo(() => {
    const m = new Map<string, RailNetworkStation>();
    if (effectiveRailNetwork) {
      for (const s of effectiveRailNetwork.stations) m.set(s.id, s);
    }
    return m;
  }, [effectiveRailNetwork]);

  // 1) Tekil Leaflet harita başlatma & temizlik
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: ISTANBUL_CENTER,
      zoom: ISTANBUL_DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
    });

    // Dedicated pane for base tiles so dark filter NEVER touches TomTom traffic, rail, IETT, markers, or popups
    const basePane = map.createPane("baseTilePane");
    basePane.style.zIndex = "100";
    basePane.style.background = basemapId === "dark" ? "#0b1017" : "";
    basePane.style.filter =
      basemapId === "dark"
        ? "invert(1) hue-rotate(180deg) brightness(0.62) contrast(1.28) saturate(0.75)"
        : "none";
    basePaneRef.current = basePane;

    mapRef.current = map;

    // Create initial base TileLayer immediately on mount (never 0 base layers)
    const initialBm = getBasemapById(basemapId);
    const initialBaseLayer = L.tileLayer(initialBm.url, {
      pane: "baseTilePane",
      attribution: initialBm.attribution,
      maxZoom: initialBm.maxZoom,
      subdomains: initialBm.url.includes("{s}") ? ["a", "b", "c"] : [],
      detectRetina: false,
    });
    initialBaseLayer.addTo(map);
    baseLayerRef.current = initialBaseLayer;
    baseLayerUrlRef.current = initialBm.url;

    if (initialBm.overlayUrl) {
      const overlay = L.tileLayer(initialBm.overlayUrl, {
        pane: "baseTilePane",
        maxZoom: initialBm.maxZoom,
        opacity: 0.92,
        zIndex: 110,
      });
      overlay.addTo(map);
      overlayTileLayerRef.current = overlay;
    }

    iettGroupRef.current = L.layerGroup().addTo(map);
    railLinesGroupRef.current = L.layerGroup().addTo(map);
    railStationsGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    eventGroupRef.current = L.layerGroup().addTo(map);
    incidentsGroupRef.current = L.layerGroup().addTo(map);
    postsGroupRef.current = L.layerGroup().addTo(map);
    userGroupRef.current = L.layerGroup().addTo(map);
    searchGroupRef.current = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      if (callbacksRef.current.eventDrawMode !== "none") {
        callbacksRef.current.onMapClickForEventRoute(lat, lng);
      } else if (callbacksRef.current.routeMode) {
        callbacksRef.current.onMapClickForRoute(lat, lng);
      }
    });

    map.on("moveend", () => {
      const c = map.getCenter();
      callbacksRef.current.onViewportCenterChange?.(c.lat, c.lng);
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(el);
    }

    const handleWindowResize = () => map.invalidateSize({ animate: false });
    window.addEventListener("resize", handleWindowResize);

    onResetViewRef?.(() => {
      map.flyTo(ISTANBUL_CENTER, ISTANBUL_DEFAULT_ZOOM, { duration: 0.55 });
    });

    return () => {
      window.removeEventListener("resize", handleWindowResize);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      basePaneRef.current = null;
      baseLayerRef.current = null;
      baseLayerUrlRef.current = "";
      pendingBaseLayerRef.current = null;
      overlayTileLayerRef.current = null;
      trafficLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2) Tek kaynaklı, cross-fade korumalı Altlık Modu (aynı URL'de katmanı silmez, beyaz ekran bırakmaz)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const bm = getBasemapById(basemapId);

    // Eski etiket overlay'ini güncelle
    if (overlayTileLayerRef.current) {
      map.removeLayer(overlayTileLayerRef.current);
      overlayTileLayerRef.current = null;
    }

    // Aynı tile URL kullanılıyorsa (ör. Normal ↔ Koyu OSM), mevcut katmanı kesinlikle silme!
    if (baseLayerRef.current && baseLayerUrlRef.current === bm.url) {
      if (pendingBaseLayerRef.current) {
        map.removeLayer(pendingBaseLayerRef.current);
        pendingBaseLayerRef.current = null;
      }
      if (bm.overlayUrl) {
        const overlay = L.tileLayer(bm.overlayUrl, {
          pane: "baseTilePane",
          maxZoom: bm.maxZoom,
          opacity: 0.92,
          zIndex: 110,
        });
        overlay.addTo(map);
        overlayTileLayerRef.current = overlay;
      }
      window.requestAnimationFrame(() => {
        map.invalidateSize({ pan: false, animate: false });
      });
      return;
    }

    // Daha önce bekleyen yarım yüklenmiş katmanı temizle
    if (pendingBaseLayerRef.current) {
      map.removeLayer(pendingBaseLayerRef.current);
      pendingBaseLayerRef.current = null;
    }

    const nextLayer = L.tileLayer(bm.url, {
      pane: "baseTilePane",
      attribution: bm.attribution,
      maxZoom: bm.maxZoom,
      subdomains: bm.url.includes("{s}") ? ["a", "b", "c"] : [],
      detectRetina: false,
      zIndex: 100,
    });

    // İlk yüklemede doğrudan ana katman yap; sonraki geçişlerde cross-fade uygula
    if (!baseLayerRef.current) {
      nextLayer.addTo(map);
      nextLayer.bringToBack();
      baseLayerRef.current = nextLayer;
      baseLayerUrlRef.current = bm.url;
    } else {
      pendingBaseLayerRef.current = nextLayer;
      nextLayer.addTo(map);
      // Yeni katman yüklendiğinde eski katmanı kaldır (beyaz ekran sıfır!)
      nextLayer.once("load", () => {
        if (pendingBaseLayerRef.current !== nextLayer || !mapRef.current) return;
        const old = baseLayerRef.current;
        baseLayerRef.current = nextLayer;
        baseLayerUrlRef.current = bm.url;
        pendingBaseLayerRef.current = null;
        if (old && old !== nextLayer) {
          mapRef.current.removeLayer(old);
        }
        nextLayer.bringToBack();
      });
    }

    // Tek seferlik tileerror fallback: çalışan katmanı asla düşürme
    let fallbackTriggered = false;
    let errorCount = 0;
    nextLayer.on("tileerror", (ev: L.TileErrorEvent) => {
      if (pendingBaseLayerRef.current === nextLayer && ev.tile) {
        ev.tile.style.visibility = "hidden";
      }
      errorCount += 1;
      if (fallbackTriggered) return;

      if (basemapId === "topo" && errorCount >= 1) {
        fallbackTriggered = true;
        if (pendingBaseLayerRef.current === nextLayer && mapRef.current) {
          mapRef.current.removeLayer(nextLayer);
          pendingBaseLayerRef.current = null;
        }
        callbacksRef.current.onTopoFallback?.(
          "Topo altlığı şu an yanıt vermiyor, Normal haritaya geçildi"
        );
        return;
      }

      if (errorCount < 2) return;
      fallbackTriggered = true;

      if (bm.fallbackUrl && mapRef.current) {
        if (pendingBaseLayerRef.current === nextLayer) {
          mapRef.current.removeLayer(nextLayer);
          pendingBaseLayerRef.current = null;
        }
        if (baseLayerUrlRef.current !== bm.fallbackUrl) {
          const fbLayer = L.tileLayer(bm.fallbackUrl, {
            pane: "baseTilePane",
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 19,
            subdomains: bm.fallbackUrl.includes("{s}") ? ["a", "b", "c"] : [],
            detectRetina: false,
            zIndex: 100,
          });
          const prev = baseLayerRef.current;
          fbLayer.addTo(mapRef.current);
          fbLayer.bringToBack();
          baseLayerRef.current = fbLayer;
          baseLayerUrlRef.current = bm.fallbackUrl;
          if (prev && prev !== fbLayer) {
            mapRef.current.removeLayer(prev);
          }
        }
      }
    });

    if (bm.overlayUrl) {
      const overlay = L.tileLayer(bm.overlayUrl, {
        pane: "baseTilePane",
        maxZoom: bm.maxZoom,
        opacity: 0.92,
        zIndex: 110,
      });
      overlay.addTo(map);
      overlayTileLayerRef.current = overlay;
    }
  }, [basemapId]);

  // 3) TomTom Traffic Flow Overlay (EPSG:3857 birebir hizalı)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (trafficLayerRef.current) {
      map.removeLayer(trafficLayerRef.current);
      trafficLayerRef.current = null;
    }

    const apiKey = getTomTomApiKey();
    if (!showTraffic || !apiKey) return;

    let errorCount = 0;
    const layer = L.tileLayer(getTomTomTrafficFlowUrl(apiKey), {
      maxZoom: 19,
      opacity: 0.82,
      zIndex: 350,
    });

    layer.on("tileerror", () => {
      errorCount += 1;
      if (errorCount === 5) {
        callbacksRef.current.onTrafficError?.();
      }
    });

    layer.addTo(map);
    trafficLayerRef.current = layer;

    return () => {
      if (trafficLayerRef.current && mapRef.current) {
        mapRef.current.removeLayer(trafficLayerRef.current);
        trafficLayerRef.current = null;
      }
    };
  }, [showTraffic]);

  // 4) İETT Hat Güzergahları (Raylı sistemden bağımsız)
  useEffect(() => {
    const group = iettGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showIettRoutes || iettRoutes.length === 0) return;

    for (const route of iettRoutes) {
      if (!Array.isArray(route.coordinates) || route.coordinates.length < 2) {
        continue;
      }
      const poly = L.polyline(route.coordinates, {
        color: "#f59e0b",
        weight: 2.6,
        opacity: 0.72,
      });
      poly.bindTooltip(`${route.code} · ${route.name}`, { sticky: true });
      poly.addTo(group);
    }
  }, [showIettRoutes, iettRoutes]);

  // 5) Raylı Sistemler Ağ Haritası (M12 aktif!) + Duraklar
  useEffect(() => {
    const linesGroup = railLinesGroupRef.current;
    const stationsGroup = railStationsGroupRef.current;
    if (!linesGroup || !stationsGroup) return;

    linesGroup.clearLayers();
    stationsGroup.clearLayers();
    if (!showRailNetwork || !effectiveRailNetwork) return;

    const visibleStationIds = new Set<string>();

    for (const line of effectiveRailNetwork.lines) {
      const isConstruction = line.status === "construction";
      if (isConstruction && !showConstructionLines) continue;

      const isFocused = focusedLine ? focusedLine.id === line.id : false;
      const isDimmed = focusedLine ? focusedLine.id !== line.id : false;

      const addSegment = (ids: string[]) => {
        const coords: [number, number][] = [];
        for (const sid of ids) {
          const st = stationMap.get(sid);
          if (!st) continue;
          visibleStationIds.add(st.id);
          coords.push([st.lat, st.lng]);
        }
        if (coords.length < 2) return;

        const poly = L.polyline(coords, {
          color: line.color || "#0F2942",
          weight: isFocused ? 6 : isConstruction ? 3.2 : 4,
          opacity: isDimmed ? 0.2 : isConstruction ? 0.72 : 0.92,
          dashArray: isConstruction ? "6 7" : undefined,
        });
        poly.bindPopup(
          `<div style="font-size:12px;line-height:1.35;">
            <strong style="color:${escapeHtml(line.color || "#0F2942")}">${escapeHtml(line.code)}</strong> · ${escapeHtml(line.name)}<br/>
            <span style="color:#64748b;font-size:11px;">${escapeHtml(line.terminals)}${isConstruction ? " (İnşaat)" : ""}</span>
          </div>`
        );
        poly.on("click", () => {
          if (isConstruction) {
            callbacksRef.current.onConstructionNotice(line.name);
          }
        });
        poly.addTo(linesGroup);
      };

      addSegment(line.stationIds);
      if (line.spurStationIds && line.spurStationIds.length >= 2) {
        addSegment(line.spurStationIds);
      }
    }

    for (const st of effectiveRailNetwork.stations) {
      if (!visibleStationIds.has(st.id)) continue;
      const isConstruction = st.status === "construction";
      if (isConstruction && !showConstructionLines) continue;
      const isDimmed = focusedLine
        ? !st.lineIds.includes(focusedLine.id)
        : false;

      const marker = L.circleMarker([st.lat, st.lng], {
        radius: st.isTransfer ? 5.5 : st.isTerminal ? 5 : 3.6,
        fillColor: "#FFFFFF",
        color: isConstruction ? "#D97706" : "#0F2942",
        weight: st.isTransfer ? 2.5 : 1.8,
        fillOpacity: isDimmed ? 0.25 : 0.98,
        opacity: isDimmed ? 0.25 : 1,
      });

      marker.bindTooltip(
        `${st.name}${st.lineIds.length > 0 ? ` (${st.lineIds.join(", ")})` : ""}`,
        { direction: "top", offset: [0, -6] }
      );
      marker.on("click", () => {
        if (isConstruction) {
          callbacksRef.current.onConstructionNotice(st.name);
        }
      });
      marker.addTo(stationsGroup);
    }
  }, [
    showRailNetwork,
    showConstructionLines,
    effectiveRailNetwork,
    stationMap,
    focusedLine,
  ]);

  // Odaklanılan metro hattına fitBounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedLine) return;
    const pts = focusedLine.stationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is RailNetworkStation => Boolean(s));
    if (pts.length === 0) return;
    const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
  }, [focusedLine, focusLineTick, stationMap]);

  // 6) Rota Çizimi (Çok bacaklı / özel / manuel)
  useEffect(() => {
    const group = routeGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (transitItinerary && transitItinerary.steps.length > 0) {
      for (const step of transitItinerary.steps) {
        if (!Array.isArray(step.coordinates) || step.coordinates.length < 2) continue;
        L.polyline(step.coordinates, {
          color: "#FFFFFF",
          weight: 8,
          opacity: 0.85,
        }).addTo(group);
        L.polyline(step.coordinates, {
          color: step.lineColor || (step.kind === "walk" ? "#64748B" : "#0F2942"),
          weight: step.kind === "walk" ? 3.5 : 5,
          dashArray: step.kind === "walk" ? "5 7" : undefined,
          opacity: 0.95,
        })
          .bindTooltip(step.title, { sticky: true })
          .addTo(group);
      }
    } else if (customRouteSteps.length > 0) {
      for (const step of customRouteSteps) {
        if (!Array.isArray(step.coordinates) || step.coordinates.length < 2) continue;
        L.polyline(step.coordinates, {
          color: "#FFFFFF",
          weight: 8,
          opacity: 0.85,
        }).addTo(group);
        L.polyline(step.coordinates, {
          color: step.lineColor || "#D97706",
          weight: 5,
          opacity: 0.95,
        })
          .bindTooltip(step.lineName || step.lineCode, { sticky: true })
          .addTo(group);
      }
    } else if (routeData && routeData.coordinates.length >= 2) {
      L.polyline(routeData.coordinates, {
        color: "#FFFFFF",
        weight: 8,
        opacity: 0.85,
      }).addTo(group);
      L.polyline(routeData.coordinates, {
        color: "#0F2942",
        weight: 5,
        opacity: 0.95,
      }).addTo(group);
    }

    waypoints.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === waypoints.length - 1 && waypoints.length > 1;
      const color = isStart ? "#059669" : isEnd ? "#E11D48" : "#D97706";
      L.circleMarker([wp.lat, wp.lng], {
        radius: 8,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2.5,
        fillOpacity: 1,
      })
        .bindTooltip(wp.label || (isStart ? "Başlangıç" : isEnd ? "Varış" : `Durak ${idx + 1}`))
        .addTo(group);
    });
  }, [transitItinerary, customRouteSteps, routeData, waypoints]);

  // 7) Grup Etkinliği ve Canlı Katılımcılar
  useEffect(() => {
    const group = eventGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (
      activeEvent?.routeData?.coordinates &&
      activeEvent.routeData.coordinates.length >= 2
    ) {
      L.polyline(activeEvent.routeData.coordinates, {
        color: "#7C3AED",
        weight: 4.5,
        dashArray: "6 6",
      })
        .bindTooltip(activeEvent.title, { sticky: true })
        .addTo(group);
    }

    if (draftEventWaypoints.length >= 2) {
      L.polyline(
        draftEventWaypoints.map((w) => [w.lat, w.lng] as [number, number]),
        { color: "#D97706", weight: 4, dashArray: "5 5" }
      ).addTo(group);
    }

    for (const loc of liveLocations) {
      L.circleMarker([loc.lat, loc.lng], {
        radius: 6.5,
        fillColor: "#10B981",
        color: "#FFFFFF",
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(`@${loc.username}`)
        .addTo(group);
    }
  }, [activeEvent, draftEventWaypoints, liveLocations]);

  // 8) TomTom Trafik Olayları (Incidents)
  useEffect(() => {
    const group = incidentsGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showTrafficIncidents || trafficIncidents.length === 0) return;

    for (const inc of trafficIncidents) {
      const color =
        inc.severity === "high"
          ? "#E11D48"
          : inc.severity === "medium"
          ? "#F59E0B"
          : "#0284C7";
      const marker = L.circleMarker([inc.lat, inc.lng], {
        radius: 7,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2,
        fillOpacity: 0.95,
      });

      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <div style="font-size:12px;line-height:1.35;">
          <div style="font-weight:700;color:${color};margin-bottom:2px;">${escapeHtml(inc.title)}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(inc.description)}</div>
        </div>
      `;
      if (callbacksRef.current.onAddPostAtIncident) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Olay Bildir";
        btn.style.cssText =
          "margin-top:6px;background:#E11D48;color:#fff;border:none;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:600;cursor:pointer;";
        btn.onclick = () => callbacksRef.current.onAddPostAtIncident?.(inc);
        wrap.appendChild(btn);
      }

      marker.bindPopup(wrap);
      marker.addTo(group);
    }
  }, [showTrafficIncidents, trafficIncidents]);

  // 9) Gönderiler
  useEffect(() => {
    const group = postsGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const post of posts) {
      if (!Number.isFinite(post.lat) || !Number.isFinite(post.lng)) continue;
      const isSelected = post.id === selectedPostId;
      const color = isSelected
        ? "#E11D48"
        : post.postType === "route"
        ? "#D97706"
        : post.postType === "review"
        ? "#0284C7"
        : "#0F2942";

      const marker = L.circleMarker([post.lat, post.lng], {
        radius: isSelected ? 10 : 7.5,
        fillColor: color,
        color: "#FFFFFF",
        weight: isSelected ? 3 : 2,
        fillOpacity: 0.96,
      });

      const wrap = document.createElement("div");
      wrap.innerHTML = `
        <div style="font-size:12px;line-height:1.35;min-width:160px;">
          <div style="font-weight:700;color:#0F2942;margin-bottom:2px;">${escapeHtml(post.title)}</div>
          <div style="font-size:11px;color:#475569;">@${escapeHtml(post.username)} · ${escapeHtml(String(post.district || "İstanbul"))}</div>
        </div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Detayı Aç";
      btn.style.cssText =
        "margin-top:6px;background:#0F2942;color:#fff;border:none;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:600;cursor:pointer;";
      btn.onclick = () => callbacksRef.current.onSelectPost(post.id);
      wrap.appendChild(btn);

      marker.bindPopup(wrap);
      marker.on("click", () => callbacksRef.current.onSelectPost(post.id));
      marker.addTo(group);
    }
  }, [posts, selectedPostId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPostId) return;
    const post = posts.find((p) => p.id === selectedPostId);
    if (!post) return;
    map.flyTo([post.lat, post.lng], Math.max(map.getZoom(), 14), { duration: 0.55 });
  }, [selectedPostId, selectionTick, posts]);

  // 10) Kullanıcı Konumu
  useEffect(() => {
    const map = mapRef.current;
    const group = userGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!userLocation) return;

    L.circle([userLocation.lat, userLocation.lng], {
      radius: Math.max(25, Math.min(userLocation.accuracy || 40, 250)),
      color: "#0284C7",
      weight: 1.2,
      fillColor: "#0284C7",
      fillOpacity: 0.14,
    }).addTo(group);

    const dot = L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 7,
      fillColor: "#0284C7",
      color: "#FFFFFF",
      weight: 2.5,
      fillOpacity: 1,
    });
    dot.bindTooltip(`Konumunuz (~${Math.round(userLocation.accuracy || 0)} m)`);
    dot.on("click", () => callbacksRef.current.onRouteFromUserLocation?.());
    dot.addTo(group);

    if (isTrackingUser || userFollowTick > 0) {
      map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 14.5), {
        duration: 0.45,
      });
    }
  }, [userLocation, isTrackingUser, userFollowTick]);

  // 11) Aranan Mekan (Dünya geneli flyTo!)
  useEffect(() => {
    const map = mapRef.current;
    const group = searchGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!searchedPlace) return;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div style="font-size:12px;line-height:1.35;min-width:185px;">
        <div style="font-weight:700;color:#0F2942;margin-bottom:2px;">${escapeHtml(searchedPlace.name)}</div>
        <div style="font-size:11px;color:#475569;margin-bottom:6px;">${escapeHtml(searchedPlace.displayName)}</div>
      </div>
    `;
    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

    const addPostBtn = document.createElement("button");
    addPostBtn.type = "button";
    addPostBtn.textContent = "Gönderi Ekle";
    addPostBtn.style.cssText =
      "background:#0F2942;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;";
    addPostBtn.onclick = () => callbacksRef.current.onAddPostAtLocation(searchedPlace);

    const addWpBtn = document.createElement("button");
    addWpBtn.type = "button";
    addWpBtn.textContent = "Rotaya Ekle";
    addWpBtn.style.cssText =
      "background:#D97706;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;";
    addWpBtn.onclick = () => callbacksRef.current.onAddWaypointFromPlace(searchedPlace);

    btnRow.appendChild(addPostBtn);
    btnRow.appendChild(addWpBtn);
    wrap.appendChild(btnRow);

    const marker = L.circleMarker([searchedPlace.lat, searchedPlace.lng], {
      radius: 9,
      fillColor: "#D97706",
      color: "#FFFFFF",
      weight: 3,
      fillOpacity: 1,
    });
    marker.bindPopup(wrap);
    marker.addTo(group);

    map.flyTo([searchedPlace.lat, searchedPlace.lng], 15, { duration: 0.7 });
    const t = window.setTimeout(() => {
      marker.openPopup();
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchedPlace, searchTick]);

  // 12) Rota modu ve sidebar/layout resize senkronu (haritayı unmount etmeden)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let rafId = 0;
    const t = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        map.invalidateSize({ pan: false, animate: false });
      });
    }, 50);
    return () => {
      window.clearTimeout(t);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mapResizeTick, routeMode]);

  const useDarkTileFilter =
    basemapId === "dark" || (basemapId === "transit" && theme === "dark");

  // Single-source inline DOM filter sync on baseTilePane (guarantees zero selector mismatch)
  useEffect(() => {
    const pane = basePaneRef.current;
    if (!pane) return;
    if (useDarkTileFilter) {
      pane.style.background = "#0b1017";
      pane.style.filter =
        "invert(1) hue-rotate(180deg) brightness(0.62) contrast(1.28) saturate(0.75)";
    } else {
      pane.style.background = "";
      pane.style.filter = "none";
    }
  }, [useDarkTileFilter]);

  return (
    <div className="relative h-full w-full min-h-[300px] overflow-hidden">
      <div
        ref={containerRef}
        className={`istanbul-map-container h-full w-full ${
          useDarkTileFilter ? "istanbul-dark-base-tiles" : ""
        } ${routeMode || eventDrawMode !== "none" ? "cursor-crosshair" : ""}`}
      />

      {/* Sağ alt yakınlaştırma / sıfırlama / konum / katmanlar */}
      <div className="pointer-events-auto absolute bottom-20 right-3 z-[1025] flex flex-col items-end gap-2 sm:bottom-5 sm:right-4">
        {layersFab}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-[#090d14]/90">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Yakınlaştır"
            title="Yakınlaştır"
            className="border-b border-slate-200 p-2 text-[#0F2942] transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Uzaklaştır"
            title="Uzaklaştır"
            className="border-b border-slate-200 p-2 text-[#0F2942] transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              mapRef.current?.flyTo(ISTANBUL_CENTER, ISTANBUL_DEFAULT_ZOOM, {
                duration: 0.5,
              })
            }
            aria-label="İstanbul görünümüne sıfırla"
            title="İstanbul görünümüne sıfırla"
            className="p-2 text-[#0F2942] transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onLocateMe && (
            <button
              type="button"
              onClick={onLocateMe}
              aria-label="Konumumu bul"
              title="Konumumu bul"
              className="border-t border-slate-200 p-2 text-[#0284C7] transition-colors hover:bg-sky-50 dark:border-slate-800 dark:text-sky-400 dark:hover:bg-slate-900"
            >
              {isLocatingUser ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
