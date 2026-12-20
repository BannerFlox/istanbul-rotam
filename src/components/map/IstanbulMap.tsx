"use client";

import "leaflet/dist/leaflet.css";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  AlertCircle,
  AlertTriangle,
  Bus,
  Crosshair,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Repeat,
  Route as RouteIcon,
  TrainFront,
  User,
} from "lucide-react";
import {
  getTomTomApiKey,
  getTomTomTileUrl,
  getTomTomTrafficFlowUrl,
  TrafficIncident,
} from "@/lib/tomtom";
import { BasemapId, getBasemapById } from "@/data/basemaps";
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

interface IstanbulMapProps {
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

function MapResizeSync({ resizeTick }: { resizeTick: number }) {
  const map = useMap();

  useEffect(() => {
    const id = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 60);
    return () => window.clearTimeout(id);
  }, [map, resizeTick]);

  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
      });
    });
    observer.observe(container);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [map]);

  return null;
}

function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: "istanbul-user-gps-pin",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;">
      <span style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(59,130,246,0.35);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>
      <span style="position:relative;width:13px;height:13px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 10px rgba(37,99,235,0.65);"></span>
    </div>`,
  });
}

function UserLocationFollower({
  userLocation,
  userFollowTick,
}: {
  userLocation: { lat: number; lng: number; accuracy: number } | null;
  userFollowTick: number;
}) {
  const map = useMap();
  const lastTickRef = useRef(0);

  useEffect(() => {
    if (!userLocation || userFollowTick <= 0 || userFollowTick === lastTickRef.current) {
      return;
    }
    lastTickRef.current = userFollowTick;
    map.flyTo([userLocation.lat, userLocation.lng], 15, { duration: 1.0 });
  }, [map, userLocation, userFollowTick]);

  return null;
}

function TomTomTrafficLayer({
  apiKey,
  onTrafficError,
}: {
  apiKey: string;
  onTrafficError?: () => void;
}) {
  const map = useMap();
  const warnedRef = useRef(false);

  useEffect(() => {
    if (!apiKey) return;

    const paneName = "trafficPane";
    let pane = map.getPane(paneName);
    if (!pane) {
      pane = map.createPane(paneName);
      pane.style.zIndex = "450";
      pane.style.pointerEvents = "none";
    }

    const layer = L.tileLayer(getTomTomTrafficFlowUrl(apiKey), {
      pane: paneName,
      opacity: 0.9,
      maxZoom: 19,
      minZoom: 6,
      updateWhenZooming: false,
      updateWhenIdle: true,
    });

    const handleTileError = () => {
      if (warnedRef.current) return;
      warnedRef.current = true;
      console.warn(
        "TomTom canlı trafik katmanı yüklenemedi; katman güvenli biçimde gizlendi."
      );
      if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
      onTrafficError?.();
    };

    const handleZoomEnd = () => {
      if (map.hasLayer(layer)) {
        layer.redraw();
      }
    };

    layer.on("tileerror", handleTileError);
    layer.addTo(map);
    map.on("zoomend", handleZoomEnd);

    return () => {
      layer.off("tileerror", handleTileError);
      map.off("zoomend", handleZoomEnd);
      if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    };
  }, [map, apiKey, onTrafficError]);

  return null;
}

function createPinIcon(isActive: boolean): L.DivIcon {
  return L.divIcon({
    className: "istanbul-custom-pin",
    iconSize: isActive ? [38, 38] : [28, 28],
    iconAnchor: isActive ? [19, 19] : [14, 14],
    popupAnchor: [0, isActive ? -20 : -14],
    html: isActive
      ? `<div class="pin-wrapper pin-active">
           <span class="pin-pulse"></span>
           <span class="pin-core"></span>
         </div>`
      : `<div class="pin-wrapper">
           <span class="pin-core"></span>
         </div>`,
  });
}

function createWaypointIcon(
  label: string,
  variant: "start" | "mid" | "end"
): L.DivIcon {
  const bg =
    variant === "start"
      ? "#10b981"
      : variant === "end"
      ? "#f59e0b"
      : "#38bdf8";
  return L.divIcon({
    className: "istanbul-custom-pin",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#020617;font-weight:800;font-size:12px;border:2px solid #020617;box-shadow:0 6px 16px rgba(0,0,0,0.55);">${label}</div>`,
  });
}

function createLiveAvatarIcon(username: string): L.DivIcon {
  const initials = username.slice(0, 2).toUpperCase();
  return L.divIcon({
    className: "istanbul-custom-pin",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;">
             <span class="pin-pulse" style="background:rgba(16,185,129,0.4);"></span>
             <span style="position:relative;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:#10b981;color:#022c22;font-weight:800;font-size:10px;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${initials}</span>
           </div>`,
  });
}

function createSearchIcon(): L.DivIcon {
  return L.divIcon({
    className: "istanbul-custom-pin",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
    html: `<div class="pin-wrapper">
             <span class="pin-pulse" style="background:rgba(56,189,248,0.35);"></span>
             <span class="pin-core" style="width:18px;height:18px;background:#38bdf8;border-color:#082f49;"></span>
           </div>`,
  });
}

interface MapControllerProps {
  selectedPost: PlacePost | null;
  selectionTick: number;
  searchedPlace: NominatimPlace | null;
  searchTick: number;
  focusedLine: RailLine | null;
  focusLineTick: number;
  stationMap: Map<string, RailNetworkStation>;
  transitItinerary: TransitItinerary | null;
  plannerMode: PlannerMode;
  routeMode: boolean;
  eventDrawMode: "none" | "create" | "edit";
  activeEvent: GroupEvent | null;
  markerRefs: React.MutableRefObject<Record<string, L.Marker | null>>;
  searchMarkerRef: React.MutableRefObject<L.Marker | null>;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onMapClickForEventRoute: (lat: number, lng: number) => void;
  onViewportCenterChange?: (lat: number, lng: number) => void;
  onResetViewRef?: (resetFn: () => void) => void;
}

function MapController({
  selectedPost,
  selectionTick,
  searchedPlace,
  searchTick,
  focusedLine,
  focusLineTick,
  stationMap,
  transitItinerary,
  plannerMode,
  routeMode,
  eventDrawMode,
  activeEvent,
  markerRefs,
  searchMarkerRef,
  onMapClickForRoute,
  onMapClickForEventRoute,
  onViewportCenterChange,
  onResetViewRef,
}: MapControllerProps) {
  const map = useMap();

  useMapEvents({
    click(e) {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      if (eventDrawMode !== "none") {
        onMapClickForEventRoute(lat, lng);
      } else if (routeMode) {
        onMapClickForRoute(lat, lng);
      }
    },
    moveend() {
      const c = map.getCenter();
      onViewportCenterChange?.(c.lat, c.lng);
    },
  });

  useEffect(() => {
    if (onResetViewRef) {
      onResetViewRef(() => {
        map.flyTo(ISTANBUL_CENTER, ISTANBUL_DEFAULT_ZOOM, { duration: 1.0 });
        map.closePopup();
      });
    }
  }, [map, onResetViewRef]);

  useEffect(() => {
    const handleResize = () => {
      map.invalidateSize();
    };
    const timer = window.setTimeout(handleResize, 250);
    window.addEventListener("resize", handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [map]);

  useEffect(() => {
    if (!selectedPost) return;

    map.flyTo([selectedPost.lat, selectedPost.lng], 15, {
      duration: 1.15,
      easeLinearity: 0.25,
    });

    const marker = markerRefs.current[selectedPost.id];
    if (marker) {
      const popupTimer = window.setTimeout(() => {
        marker.openPopup();
      }, 280);
      return () => window.clearTimeout(popupTimer);
    }
  }, [map, selectedPost, selectionTick, markerRefs]);

  useEffect(() => {
    if (!searchedPlace) return;

    map.flyTo([searchedPlace.lat, searchedPlace.lng], 15, {
      duration: 1.1,
    });

    const timer = window.setTimeout(() => {
      searchMarkerRef.current?.openPopup();
    }, 320);
    return () => window.clearTimeout(timer);
  }, [map, searchedPlace, searchTick, searchMarkerRef]);

  useEffect(() => {
    if (!focusedLine) return;
    const pts = focusedLine.stationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is RailNetworkStation => Boolean(s))
      .map((s): [number, number] => [s.lat, s.lng]);

    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [45, 45], duration: 0.9 });
    }
  }, [map, focusedLine, focusLineTick, stationMap]);

  useEffect(() => {
    if (plannerMode !== "transit" || !transitItinerary) return;
    const pts = transitItinerary.steps.flatMap((s) => s.coordinates);
    if (pts.length >= 2) {
      map.fitBounds(pts, { padding: [55, 55], maxZoom: 15, duration: 0.9 });
    }
  }, [map, transitItinerary, plannerMode]);

  useEffect(() => {
    if (!activeEvent || activeEvent.routeData.coordinates.length < 2) return;
    map.fitBounds(activeEvent.routeData.coordinates, {
      padding: [55, 55],
      maxZoom: 15,
      duration: 0.9,
    });
  }, [map, activeEvent]);

  return null;
}

function ZoomControlButtons({
  onLocateMe,
  isTrackingUser = false,
  isLocatingUser = false,
  layersFab,
}: {
  onLocateMe?: () => void;
  isTrackingUser?: boolean;
  isLocatingUser?: boolean;
  layersFab?: React.ReactNode;
}) {
  const map = useMap();
  return (
    <div className="pointer-events-auto absolute bottom-20 right-3 z-[1045] flex flex-col items-end gap-2 sm:bottom-5 sm:right-4">
      {layersFab}
      {onLocateMe && (
        <button
          type="button"
          onClick={onLocateMe}
          aria-busy={isLocatingUser}
          aria-label={
            isLocatingUser
              ? "Konum aranıyor"
              : isTrackingUser
              ? "Canlı konum takibini kapat"
              : "Konumuma git"
          }
          title={
            isLocatingUser
              ? "Konum aranıyor..."
              : isTrackingUser
              ? "Takibi Kapat"
              : "Konumuma Git"
          }
          className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-xl backdrop-blur-md transition-all active:scale-95 ${
            isTrackingUser
              ? "border-blue-500 bg-blue-600 text-white hover:bg-blue-500"
              : "border-slate-200 bg-white/95 text-teal-600 hover:bg-white dark:border-slate-800 dark:bg-slate-950/90 dark:text-teal-400 dark:hover:bg-slate-900"
          } ${isLocatingUser ? "animate-pulse" : ""}`}
        >
          {isLocatingUser ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Crosshair className="h-5 w-5" />
          )}
        </button>
      )}
      <div className="flex flex-col overflow-hidden rounded-full border border-slate-200 bg-white/95 shadow-xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label="Yakınlaştır"
          title="Yakınlaştır"
          className="flex h-10 w-10 items-center justify-center border-b border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 active:scale-95 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Uzaklaştır"
          title="Uzaklaştır"
          className="flex h-10 w-10 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 active:scale-95 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function IstanbulMap({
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
  theme = "dark",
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
  onTrafficError,
  onAddPostAtIncident,
  onRouteFromUserLocation,
  mapResizeTick = 0,
  layersFab,
}: IstanbulMapProps) {
  const markerRefs = useRef<Record<string, L.Marker | null>>({});
  const searchMarkerRef = useRef<L.Marker | null>(null);
  const tomtomKey = getTomTomApiKey();
  const activeBasemap = useMemo(() => getBasemapById(basemapId), [basemapId]);
  const [failedTileWarnedId, setFailedTileWarnedId] = useState<string | null>(null);
  const [useOsmFallback, setUseOsmFallback] = useState(false);

  const isTomTomBase =
    Boolean(tomtomKey) &&
    !useOsmFallback &&
    (activeBasemap.id === "voyager" || activeBasemap.id === "dark");

  const resolvedTileUrl = isTomTomBase
    ? getTomTomTileUrl(tomtomKey, activeBasemap.id === "dark" ? "dark" : "light")
    : activeBasemap.url;

  const resolvedAttribution = isTomTomBase
    ? '&copy; <a href="https://www.tomtom.com">TomTom</a>'
    : activeBasemap.attribution;

  const canvasRenderer = useMemo(() => L.canvas({ padding: 0.5 }), []);
  const defaultIcon = useMemo(() => createPinIcon(false), []);
  const activeIcon = useMemo(() => createPinIcon(true), []);
  const searchIcon = useMemo(() => createSearchIcon(), []);
  const userGpsIcon = useMemo(() => createUserGpsIcon(), []);

  const selectedPost = useMemo(
    () => posts.find((post) => post.id === selectedPostId) ?? null,
    [posts, selectedPostId]
  );

  const stationMap = useMemo(() => {
    const map = new Map<string, RailNetworkStation>();
    if (railNetwork) {
      for (const s of railNetwork.stations) {
        map.set(s.id, s);
      }
    }
    return map;
  }, [railNetwork]);

  const lineMap = useMemo(() => {
    const map = new Map<string, RailLine>();
    if (railNetwork) {
      for (const l of railNetwork.lines) {
        map.set(l.id, l);
      }
    }
    return map;
  }, [railNetwork]);

  const activeRailLines = useMemo(
    () => railNetwork?.lines.filter((l) => l.status === "active") ?? [],
    [railNetwork]
  );

  const constructionRailLines = useMemo(
    () => railNetwork?.lines.filter((l) => l.status === "construction") ?? [],
    [railNetwork]
  );

  return (
    <div className="relative h-full w-full bg-slate-200 dark:bg-slate-950">
      <MapContainer
        center={ISTANBUL_CENTER}
        zoom={ISTANBUL_DEFAULT_ZOOM}
        scrollWheelZoom
        zoomControl={false}
        className={`h-full w-full istanbul-map-container ${
          routeMode || eventDrawMode !== "none" ? "cursor-crosshair" : ""
        }`}
      >
        <TileLayer
          key={`base-${activeBasemap.id}-${isTomTomBase ? "tt" : "osm"}`}
          attribution={resolvedAttribution}
          url={resolvedTileUrl}
          maxZoom={activeBasemap.maxZoom}
          zIndex={1}
          eventHandlers={{
            tileerror: () => {
              if (failedTileWarnedId === activeBasemap.id) return;
              setFailedTileWarnedId(activeBasemap.id);
              console.warn(
                `Altlık harita (${activeBasemap.label}) yüklenirken karo hatası oluştu.`
              );
              if (isTomTomBase) {
                setUseOsmFallback(true);
              }
            },
          }}
        />

        {activeBasemap.overlayUrl && (
          <TileLayer
            key={`overlay-${activeBasemap.id}`}
            url={activeBasemap.overlayUrl}
            maxZoom={activeBasemap.maxZoom}
            zIndex={2}
            opacity={0.95}
          />
        )}

        <UserLocationFollower
          userLocation={userLocation}
          userFollowTick={userFollowTick}
        />

        <MapResizeSync resizeTick={mapResizeTick} />

        {userLocation && (
          <>
            <Circle
              center={[userLocation.lat, userLocation.lng]}
              radius={Math.min(Math.max(userLocation.accuracy, 15), 250)}
              pathOptions={{
                color: "#2563eb",
                weight: 1.5,
                fillColor: "#3b82f6",
                fillOpacity: 0.16,
              }}
            />
            <Marker
              position={[userLocation.lat, userLocation.lng]}
              icon={userGpsIcon}
              zIndexOffset={1350}
            >
              <Popup className="istanbul-dark-popup" maxWidth={220}>
                <div className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                  <p className="font-bold text-blue-600 dark:text-blue-400">
                    Canlı Konumunuz
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    ±{Math.round(userLocation.accuracy)}m hassasiyet
                  </p>
                  {onRouteFromUserLocation && (
                    <button
                      type="button"
                      onClick={onRouteFromUserLocation}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-500"
                    >
                      <RouteIcon className="h-3 w-3" />
                      Buradan Rota Çiz
                    </button>
                  )}
                </div>
              </Popup>
            </Marker>
          </>
        )}

        {showTrafficIncidents &&
          trafficIncidents.map((inc) => {
            const color =
              inc.severity === "high"
                ? "#ef4444"
                : inc.severity === "medium"
                ? "#f59e0b"
                : "#eab308";
            return (
              <CircleMarker
                key={`tt-inc-${inc.id}`}
                center={[inc.lat, inc.lng]}
                radius={7}
                pathOptions={{
                  color: "#ffffff",
                  weight: 2,
                  fillColor: color,
                  fillOpacity: 0.95,
                }}
              >
                <Popup className="istanbul-dark-popup" maxWidth={240}>
                  <div className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                    <div className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" />
                      Trafik Olayı
                    </div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {inc.title}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {inc.description}
                    </p>
                    {onAddPostAtIncident && (
                      <button
                        type="button"
                        onClick={() => onAddPostAtIncident(inc)}
                        className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-teal-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-teal-500"
                      >
                        <Plus className="h-3 w-3" />
                        Anı / Yorum Ekle
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

        {showTraffic && tomtomKey && (
          <TomTomTrafficLayer
            apiKey={tomtomKey}
            onTrafficError={onTrafficError}
          />
        )}

        <MapController
          selectedPost={selectedPost}
          selectionTick={selectionTick}
          searchedPlace={searchedPlace}
          searchTick={searchTick}
          focusedLine={focusedLine}
          focusLineTick={focusLineTick}
          stationMap={stationMap}
          transitItinerary={transitItinerary}
          plannerMode={plannerMode}
          routeMode={routeMode}
          eventDrawMode={eventDrawMode}
          activeEvent={activeEvent}
          markerRefs={markerRefs}
          searchMarkerRef={searchMarkerRef}
          onMapClickForRoute={onMapClickForRoute}
          onMapClickForEventRoute={onMapClickForEventRoute}
          onViewportCenterChange={onViewportCenterChange}
          onResetViewRef={onResetViewRef}
        />

        <ZoomControlButtons
          onLocateMe={onLocateMe}
          isTrackingUser={isTrackingUser}
          isLocatingUser={isLocatingUser}
          layersFab={layersFab}
        />

        {/* İETT Hat Güzergahları Katmanı */}
        {showIettRoutes &&
          iettRoutes.map((route) => (
            <Polyline
              key={`iett-${route.code}`}
              positions={route.coordinates}
              renderer={canvasRenderer}
              pathOptions={{
                color: "#f59e0b",
                weight: 2.2,
                opacity: 0.45,
              }}
            >
              <Popup className="istanbul-dark-popup" maxWidth={260}>
                <div className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                      <Bus className="h-3 w-3" />
                      {route.code}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {route.direction || "Güzergah"}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {route.name}
                  </p>
                  {route.routeName && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {route.routeName}
                    </p>
                  )}
                </div>
              </Popup>
            </Polyline>
          ))}

        {/* YAPIMI DEVAM EDEN RAYLI SİSTEM HATLARI (Düşük Opaklık 0.35 + Kesikli) */}
        {showRailNetwork &&
          showConstructionLines &&
          constructionRailLines.map((line) => {
            const coords = line.stationIds
              .map((sid) => stationMap.get(sid))
              .filter((s): s is RailNetworkStation => Boolean(s))
              .map((s): [number, number] => [s.lat, s.lng]);
            if (coords.length < 2) return null;

            return (
              <Polyline
                key={`rail-const-${line.id}`}
                positions={coords}
                pathOptions={{
                  color: line.color,
                  weight: 3.5,
                  opacity: 0.35,
                  dashArray: "7 7",
                }}
                eventHandlers={{
                  click: () => onConstructionNotice(line.name),
                }}
              >
                <Tooltip sticky>
                  <span className="text-xs font-semibold">
                    {line.code} · {line.terminals} (Yapımı Devam Ediyor)
                  </span>
                </Tooltip>
                <Popup className="istanbul-dark-popup" maxWidth={270}>
                  <div className="space-y-2 text-xs text-slate-900 dark:text-slate-100">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                      <AlertCircle className="h-3 w-3" />
                      Yapımı Devam Ediyor (Henüz Açılmadı)
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {line.name}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Güzergah: <strong>{line.terminals}</strong>
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Bu hat işletmeye açılmadığı için aktif rota hesaplamasına
                      dahil edilmez.
                    </p>
                  </div>
                </Popup>
              </Polyline>
            );
          })}

        {/* MEVCUT (İŞLETMEDEKİ) RAYLI SİSTEM HATLARI (Canlı Opaklık 0.95 + Kalın) */}
        {showRailNetwork &&
          activeRailLines.map((line) => {
            const coords = line.stationIds
              .map((sid) => stationMap.get(sid))
              .filter((s): s is RailNetworkStation => Boolean(s))
              .map((s): [number, number] => [s.lat, s.lng]);

            const spurCoords = line.spurStationIds
              ? line.spurStationIds
                  .map((sid) => stationMap.get(sid))
                  .filter((s): s is RailNetworkStation => Boolean(s))
                  .map((s): [number, number] => [s.lat, s.lng])
              : [];

            return (
              <Fragment key={`rail-act-${line.id}`}>
                {coords.length >= 2 && (
                  <Polyline
                    positions={coords}
                    pathOptions={{
                      color: line.color,
                      weight: line.type === "Metrobüs" ? 3.5 : 4.5,
                      opacity: line.type === "Metrobüs" ? 0.8 : 0.95,
                    }}
                  >
                    <Tooltip sticky>
                      <span className="text-xs font-semibold">
                        {line.code} · {line.terminals}
                      </span>
                    </Tooltip>
                    <Popup className="istanbul-dark-popup" maxWidth={270}>
                      <div className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: line.color }}
                          >
                            <TrainFront className="h-3 w-3" />
                            {line.code}
                          </span>
                          <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                            İşletmede · {line.stationIds.length} durak
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {line.name}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Başlangıç–Bitiş: <strong>{line.terminals}</strong>
                        </p>
                      </div>
                    </Popup>
                  </Polyline>
                )}

                {spurCoords.length >= 2 && (
                  <Polyline
                    positions={spurCoords}
                    pathOptions={{
                      color: line.color,
                      weight: 4.5,
                      opacity: 0.95,
                    }}
                  >
                    <Tooltip sticky>
                      <span className="text-xs font-semibold">
                        {line.code} · Sanayi Mah. – Seyrantepe Kolu
                      </span>
                    </Tooltip>
                  </Polyline>
                )}
              </Fragment>
            );
          })}

        {/* İSTASYONLAR, TERMİNALLER VE AKTARMA HALKALARI */}
        {showRailNetwork &&
          railNetwork?.stations.map((station) => {
            const isConstructionOnly = station.status === "construction";
            if (isConstructionOnly && !showConstructionLines) return null;

            const primaryColor = isConstructionOnly
              ? lineMap.get(station.constructionLineIds[0])?.color ?? "#94a3b8"
              : lineMap.get(station.activeLineIds[0])?.color ?? "#14b8a6";

            const activeLineObjects = station.activeLineIds
              .map((lid) => lineMap.get(lid))
              .filter((l): l is RailLine => Boolean(l));

            const constructionLineObjects = station.constructionLineIds
              .map((lid) => lineMap.get(lid))
              .filter((l): l is RailLine => Boolean(l));

            const stationPopup = (
              <Popup className="istanbul-dark-popup" maxWidth={275}>
                <div className="space-y-2 text-xs text-slate-900 dark:text-slate-100">
                  {isConstructionOnly ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                      <AlertCircle className="h-3 w-3" />
                      Yapımı Devam Ediyor (Henüz Açılmadı)
                    </span>
                  ) : station.isTransfer ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                      <Repeat className="h-3 w-3" />
                      Aktarma İstasyonu
                    </span>
                  ) : station.isTerminal ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      Hat Başı / Sonu
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-300">
                      İstasyon / Durak
                    </span>
                  )}

                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {station.name}
                  </p>

                  {activeLineObjects.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        Geçen Aktif Hatlar
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {activeLineObjects.map((l) => (
                          <span
                            key={l.id}
                            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: l.color }}
                          >
                            {l.code}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {showConstructionLines && constructionLineObjects.length > 0 && (
                    <div className="space-y-1 border-t border-slate-200 pt-1.5 dark:border-slate-800">
                      <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                        Yapımı Devam Eden Hat Bağlantısı:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {constructionLineObjects.map((l) => (
                          <span
                            key={l.id}
                            className="inline-flex items-center rounded-full border border-dashed px-2 py-0.5 text-[10px] font-semibold opacity-75"
                            style={{ borderColor: l.color, color: l.color }}
                          >
                            {l.code}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Popup>
            );

            if (isConstructionOnly) {
              return (
                <CircleMarker
                  key={station.id}
                  center={[station.lat, station.lng]}
                  radius={3.8}
                  renderer={canvasRenderer}
                  pathOptions={{
                    color: primaryColor,
                    weight: 1.5,
                    opacity: 0.35,
                    fillColor: "#ffffff",
                    fillOpacity: 0.35,
                  }}
                  eventHandlers={{
                    click: () => onConstructionNotice(station.name),
                  }}
                >
                  <Tooltip>
                    <span className="text-xs">
                      {station.name} (Yapımı Devam Ediyor)
                    </span>
                  </Tooltip>
                  {stationPopup}
                </CircleMarker>
              );
            }

            if (station.isTransfer) {
              // Çift / Birleşik Aktarma Halkası
              return (
                <Fragment key={station.id}>
                  <CircleMarker
                    center={[station.lat, station.lng]}
                    radius={7.5}
                    renderer={canvasRenderer}
                    pathOptions={{
                      color: "#0f172a",
                      weight: 2.2,
                      fillColor: "#ffffff",
                      fillOpacity: 1,
                    }}
                  >
                    <Tooltip>
                      <span className="text-xs font-semibold">
                        {station.name} (
                        {activeLineObjects.map((l) => l.code).join(" · ")})
                      </span>
                    </Tooltip>
                    {stationPopup}
                  </CircleMarker>
                  <CircleMarker
                    center={[station.lat, station.lng]}
                    radius={3.8}
                    renderer={canvasRenderer}
                    interactive={false}
                    pathOptions={{
                      color: primaryColor,
                      weight: 2,
                      fillColor: "#ffffff",
                      fillOpacity: 1,
                    }}
                  />
                </Fragment>
              );
            }

            if (station.isTerminal) {
              // Hat Başı-Sonu (Terminal)
              return (
                <CircleMarker
                  key={station.id}
                  center={[station.lat, station.lng]}
                  radius={5.5}
                  renderer={canvasRenderer}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#0f172a",
                    fillOpacity: 1,
                  }}
                >
                  <Tooltip>
                    <span className="text-xs font-semibold">
                      {station.name} (
                      {activeLineObjects.map((l) => l.code).join(" · ")})
                    </span>
                  </Tooltip>
                  {stationPopup}
                </CircleMarker>
              );
            }

            // Normal İstasyon-Durak
            return (
              <CircleMarker
                key={station.id}
                center={[station.lat, station.lng]}
                radius={3.8}
                renderer={canvasRenderer}
                pathOptions={{
                  color: primaryColor,
                  weight: 2,
                  fillColor: "#ffffff",
                  fillOpacity: 0.96,
                }}
              >
                <Tooltip>
                  <span className="text-xs">
                    {station.name} (
                    {activeLineObjects.map((l) => l.code).join(" · ")})
                  </span>
                </Tooltip>
                {stationPopup}
              </CircleMarker>
            );
          })}

        {/* ADIM ADIM TOPLU TAŞIMA ROTA ÇİZİMİ */}
        {plannerMode === "transit" &&
          transitItinerary &&
          transitItinerary.steps.map((step) => {
            if (step.coordinates.length < 2) return null;
            const isWalkOrTransfer =
              step.kind === "walk" || step.kind === "transfer";
            return (
              <Polyline
                key={`itin-line-${step.id}`}
                positions={step.coordinates}
                pathOptions={{
                  color: isWalkOrTransfer
                    ? "#38bdf8"
                    : step.lineColor ?? "#14b8a6",
                  weight: isWalkOrTransfer ? 4 : 7,
                  opacity: 0.98,
                  dashArray: isWalkOrTransfer ? "6 8" : undefined,
                }}
              >
                <Tooltip sticky>
                  <span className="text-xs font-semibold">
                    {step.title} · {step.durationMin} dk
                  </span>
                </Tooltip>
              </Polyline>
            );
          })}

        {/* KENDİM OLUŞTUR (ÖZEL ROTA) ADIM ÇİZİMLERİ */}
        {plannerMode === "custom" &&
          customRouteSteps.length > 0 &&
          customRouteSteps.map((step, idx) => {
            if (step.coordinates.length < 2) return null;
            const isWalk = step.vehicle === "walk";
            const startPt = step.coordinates[0];
            const endPt = step.coordinates[step.coordinates.length - 1];
            return (
              <Fragment key={`custom-step-${step.id}`}>
                <Polyline
                  positions={step.coordinates}
                  pathOptions={{
                    color: step.lineColor || "#f59e0b",
                    weight: isWalk ? 4 : 6,
                    opacity: isWalk ? 0.85 : 0.95,
                    dashArray: isWalk ? "7 7" : undefined,
                  }}
                >
                  <Tooltip sticky>
                    <span className="text-xs font-semibold">
                      {idx + 1}. {step.lineCode}: {step.fromStop} → {step.toStop} ({step.estimatedDurationMin} dk)
                    </span>
                  </Tooltip>
                </Polyline>
                <CircleMarker
                  center={startPt}
                  radius={5}
                  pathOptions={{
                    color: "#020617",
                    weight: 2,
                    fillColor: step.lineColor || "#10b981",
                    fillOpacity: 1,
                  }}
                >
                  <Tooltip>{step.fromStop}</Tooltip>
                </CircleMarker>
                <CircleMarker
                  center={endPt}
                  radius={5}
                  pathOptions={{
                    color: "#020617",
                    weight: 2,
                    fillColor: step.lineColor || "#f59e0b",
                    fillOpacity: 1,
                  }}
                >
                  <Tooltip>{step.toStop}</Tooltip>
                </CircleMarker>
              </Fragment>
            );
          })}

        {/* MANUEL / OSRM KARAYOLU ROTA ÇİZİMİ */}
        {plannerMode === "manual" &&
          routeData &&
          routeData.coordinates.length >= 2 && (
            <Polyline
              positions={routeData.coordinates}
              pathOptions={{
                color: routeData.isFallback ? "#f59e0b" : "#14b8a6",
                weight: 5,
                opacity: 0.92,
                dashArray: routeData.isFallback ? "8 8" : undefined,
              }}
            />
          )}

        {/* Rota Noktaları */}
        {waypoints.map((wp, idx) => {
          const label =
            idx === 0
              ? "A"
              : idx === waypoints.length - 1
              ? "B"
              : String(idx);
          const variant =
            idx === 0
              ? "start"
              : idx === waypoints.length - 1
              ? "end"
              : "mid";
          return (
            <Marker
              key={wp.id}
              position={[wp.lat, wp.lng]}
              icon={createWaypointIcon(label, variant)}
              zIndexOffset={1200}
            >
              <Popup className="istanbul-dark-popup" maxWidth={220}>
                <div className="text-xs text-slate-900 dark:text-slate-100">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {wp.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* AKTİF GRUP ETKİNLİĞİ ROTASI & TASLAK ÇİZİM */}
        {eventDrawMode === "none" &&
          activeEvent &&
          activeEvent.routeData.coordinates.length >= 2 && (
            <>
              <Polyline
                positions={activeEvent.routeData.coordinates}
                pathOptions={{
                  color: "#ec4899",
                  weight: 6,
                  opacity: 0.95,
                }}
              >
                <Tooltip sticky>
                  <span className="text-xs font-semibold">
                    {activeEvent.title} · {activeEvent.routeData.distanceKm} km
                  </span>
                </Tooltip>
              </Polyline>
              {activeEvent.routeData.waypoints.map((wp, idx) => (
                <Marker
                  key={`ev-wp-${wp.id}`}
                  position={[wp.lat, wp.lng]}
                  icon={createWaypointIcon(
                    idx === 0
                      ? "A"
                      : idx === activeEvent.routeData.waypoints.length - 1
                      ? "B"
                      : String(idx),
                    idx === 0
                      ? "start"
                      : idx === activeEvent.routeData.waypoints.length - 1
                      ? "end"
                      : "mid"
                  )}
                  zIndexOffset={1250}
                />
              ))}
            </>
          )}

        {eventDrawMode !== "none" && draftEventWaypoints.length > 0 && (
          <>
            {draftEventWaypoints.length >= 2 && (
              <Polyline
                positions={draftEventWaypoints.map((w) => [w.lat, w.lng])}
                pathOptions={{
                  color: "#f59e0b",
                  weight: 5,
                  opacity: 0.9,
                  dashArray: "7 7",
                }}
              />
            )}
            {draftEventWaypoints.map((wp, idx) => (
              <Marker
                key={`draft-wp-${wp.id}`}
                position={[wp.lat, wp.lng]}
                icon={createWaypointIcon(
                  idx === 0
                    ? "A"
                    : idx === draftEventWaypoints.length - 1
                    ? "B"
                    : String(idx),
                  idx === 0
                    ? "start"
                    : idx === draftEventWaypoints.length - 1
                    ? "end"
                    : "mid"
                )}
                zIndexOffset={1280}
              />
            ))}
          </>
        )}

        {/* GRUP ETKİNLİĞİ CANLI KATILIMCI KONUMLARI */}
        {liveLocations.map((loc) => (
          <Marker
            key={`live-${loc.userId}`}
            position={[loc.lat, loc.lng]}
            icon={createLiveAvatarIcon(loc.username)}
            zIndexOffset={1350}
          >
            <Tooltip permanent direction="top" offset={[0, -16]}>
              <span className="text-[10px] font-bold">@{loc.username}</span>
            </Tooltip>
            <Popup className="istanbul-dark-popup" maxWidth={200}>
              <div className="text-xs text-slate-900 dark:text-slate-100">
                <p className="font-bold text-emerald-600 dark:text-emerald-300">
                  ● Canlı Konum
                </p>
                <p className="font-semibold">@{loc.username}</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Nominatim ile Aranan Konum Pini */}
        {searchedPlace && (
          <Marker
            position={[searchedPlace.lat, searchedPlace.lng]}
            icon={searchIcon}
            zIndexOffset={1100}
            ref={searchMarkerRef}
          >
            <Popup className="istanbul-dark-popup" maxWidth={260} minWidth={220}>
              <div className="space-y-2.5 text-xs text-slate-900 dark:text-slate-100">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    <MapPin className="h-3 w-3" />
                    Aranan Konum
                  </span>
                  <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {searchedPlace.name}
                  </h4>
                  <p className="line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                    {searchedPlace.displayName}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAddPostAtLocation(searchedPlace)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Buraya Deneyim Ekle
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddWaypointFromPlace(searchedPlace)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
                  >
                    <RouteIcon className="h-3.5 w-3.5" />
                    Rota Noktası Yap
                  </button>
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Sosyal Keşif Gönderi Pinleri */}
        {posts.map((post) => {
          const isSelected = post.id === selectedPostId;
          return (
            <Marker
              key={post.id}
              position={[post.lat, post.lng]}
              icon={isSelected ? activeIcon : defaultIcon}
              zIndexOffset={isSelected ? 1000 : 100}
              ref={(ref) => {
                markerRefs.current[post.id] = ref;
              }}
              eventHandlers={{
                click: () => onSelectPost(post.id),
              }}
            >
              <Popup className="istanbul-dark-popup" maxWidth={290} minWidth={240}>
                <div className="space-y-2 text-slate-900 dark:text-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300">
                      <MapPin className="h-3 w-3" />
                      {post.district}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-300">
                      <Heart className="h-3 w-3 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" />
                      {post.likes}
                    </span>
                  </div>

                  <h4 className="text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                    {post.title}
                  </h4>

                  <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {post.description}
                  </p>

                  {post.transitTip && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-slate-700/70 dark:bg-slate-900/90 dark:text-amber-200/90">
                      <TrainFront className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{post.transitTip}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3" />@{post.username}
                    </span>
                    <span>{post.createdAt}</span>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
