"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import {
  Bus,
  Heart,
  MapPin,
  Plus,
  Route as RouteIcon,
  TrainFront,
  User,
} from "lucide-react";
import {
  IettRoute,
  PlacePost,
  RailStation,
  RouteWaypoint,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";
import { NominatimPlace } from "@/components/map/LocationSearch";

export const ISTANBUL_CENTER: [number, number] = [41.0082, 28.9784];
export const ISTANBUL_DEFAULT_ZOOM = 12;

interface IstanbulMapProps {
  posts: PlacePost[];
  selectedPostId: string | null;
  selectionTick: number;
  railStations: RailStation[];
  showRailStations: boolean;
  iettRoutes: IettRoute[];
  showIettRoutes: boolean;
  routeMode: boolean;
  waypoints: RouteWaypoint[];
  routeData: CalculatedRouteData | null;
  searchedPlace: NominatimPlace | null;
  searchTick: number;
  onSelectPost: (postId: string) => void;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onAddPostAtLocation: (place: NominatimPlace) => void;
  onAddWaypointFromPlace: (place: NominatimPlace) => void;
  onResetViewRef?: (resetFn: () => void) => void;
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

function createWaypointIcon(label: string, variant: "start" | "mid" | "end"): L.DivIcon {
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

function getRailColor(type: string): string {
  const lower = type.toLocaleLowerCase("tr-TR");
  if (lower.includes("banliyö") || lower.includes("marmaray")) return "#f59e0b";
  if (lower.includes("tramvay")) return "#10b981";
  if (lower.includes("metro")) return "#38bdf8";
  return "#fb7185";
}

interface MapControllerProps {
  selectedPost: PlacePost | null;
  selectionTick: number;
  searchedPlace: NominatimPlace | null;
  searchTick: number;
  routeMode: boolean;
  markerRefs: React.MutableRefObject<Record<string, L.Marker | null>>;
  searchMarkerRef: React.MutableRefObject<L.Marker | null>;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onResetViewRef?: (resetFn: () => void) => void;
}

function MapController({
  selectedPost,
  selectionTick,
  searchedPlace,
  searchTick,
  routeMode,
  markerRefs,
  searchMarkerRef,
  onMapClickForRoute,
  onResetViewRef,
}: MapControllerProps) {
  const map = useMap();

  useMapEvents({
    click(e) {
      if (routeMode) {
        onMapClickForRoute(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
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

  return null;
}

export default function IstanbulMap({
  posts,
  selectedPostId,
  selectionTick,
  railStations,
  showRailStations,
  iettRoutes,
  showIettRoutes,
  routeMode,
  waypoints,
  routeData,
  searchedPlace,
  searchTick,
  onSelectPost,
  onMapClickForRoute,
  onAddPostAtLocation,
  onAddWaypointFromPlace,
  onResetViewRef,
}: IstanbulMapProps) {
  const markerRefs = useRef<Record<string, L.Marker | null>>({});
  const searchMarkerRef = useRef<L.Marker | null>(null);

  const canvasRenderer = useMemo(() => L.canvas({ padding: 0.5 }), []);
  const defaultIcon = useMemo(() => createPinIcon(false), []);
  const activeIcon = useMemo(() => createPinIcon(true), []);
  const searchIcon = useMemo(() => createSearchIcon(), []);

  const selectedPost = useMemo(
    () => posts.find((post) => post.id === selectedPostId) ?? null,
    [posts, selectedPostId]
  );

  return (
    <div className="relative h-full w-full bg-slate-200 dark:bg-slate-950">
      <MapContainer
        center={ISTANBUL_CENTER}
        zoom={ISTANBUL_DEFAULT_ZOOM}
        scrollWheelZoom
        zoomControl={false}
        className={`h-full w-full istanbul-map-container ${
          routeMode ? "cursor-crosshair" : ""
        }`}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          selectedPost={selectedPost}
          selectionTick={selectionTick}
          searchedPlace={searchedPlace}
          searchTick={searchTick}
          routeMode={routeMode}
          markerRefs={markerRefs}
          searchMarkerRef={searchMarkerRef}
          onMapClickForRoute={onMapClickForRoute}
          onResetViewRef={onResetViewRef}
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
                opacity: 0.55,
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

        {/* Raylı Sistem İstasyonları Katmanı */}
        {showRailStations &&
          railStations.map((station) => {
            const color = getRailColor(station.type);
            return (
              <CircleMarker
                key={station.id}
                center={[station.lat, station.lng]}
                radius={5.5}
                renderer={canvasRenderer}
                pathOptions={{
                  color: "#020617",
                  weight: 1.5,
                  fillColor: color,
                  fillOpacity: 0.92,
                }}
              >
                <Popup className="istanbul-dark-popup" maxWidth={260}>
                  <div className="space-y-1.5 text-xs text-slate-900 dark:text-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-950"
                        style={{ backgroundColor: color }}
                      >
                        <TrainFront className="h-3 w-3" />
                        {station.type}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {station.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {station.name}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {station.line}
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

        {/* Hesaplanan Rota Çizgisi */}
        {routeData && routeData.coordinates.length >= 2 && (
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
