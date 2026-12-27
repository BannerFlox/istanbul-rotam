"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Crosshair, Loader2, Minus, Plus, RotateCcw } from "lucide-react";
import { BasemapId } from "@/data/basemaps";
import {
  getTomTomApiKey,
  getTomTomTrafficFlowUrl,
  TrafficIncident,
} from "@/lib/tomtom";
import { mergeCatalogIntoRailNetwork } from "@/lib/transitCatalog";
import {
  getYandexMapsApiKey,
  loadYandexMaps,
  YMapsCollection,
  YMapsGeoObject,
  YMapsMap,
  YMapsNamespace,
} from "@/lib/yandexMaps";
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

const ISTANBUL_CENTER: [number, number] = [41.0082, 28.9784];
const ISTANBUL_DEFAULT_ZOOM = 12;

interface YandexIstanbulMapProps {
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
  onFallback?: (reason: string) => void;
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

export default function YandexIstanbulMap({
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
  onFallback,
  onViewportCenterChange,
  onResetViewRef,
  onLocateMe,
  onTopoFallback,
  onAddPostAtIncident,
  onRouteFromUserLocation,
  mapResizeTick = 0,
  layersFab,
}: YandexIstanbulMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<YMapsMap | null>(null);
  const ymapsRef = useRef<YMapsNamespace | null>(null);

  const railLinesColRef = useRef<YMapsCollection | null>(null);
  const railStationsColRef = useRef<YMapsCollection | null>(null);
  const iettColRef = useRef<YMapsCollection | null>(null);
  const routeColRef = useRef<YMapsCollection | null>(null);
  const eventColRef = useRef<YMapsCollection | null>(null);
  const liveColRef = useRef<YMapsCollection | null>(null);
  const postsColRef = useRef<YMapsCollection | null>(null);
  const searchColRef = useRef<YMapsCollection | null>(null);
  const incidentsColRef = useRef<YMapsCollection | null>(null);
  const userLocationColRef = useRef<YMapsCollection | null>(null);
  const tomtomTrafficLayerRef = useRef<unknown | null>(null);
  const rasterOverlayLayerRef = useRef<unknown | null>(null);
  const postPlacemarkMapRef = useRef<Map<string, YMapsGeoObject>>(new Map());
  const searchPlacemarkRef = useRef<YMapsGeoObject | null>(null);

  const [isMapReady, setIsMapReady] = useState(false);
  const [topoFallbackActive, setTopoFallbackActive] = useState(false);

  // Güncel callback ve state ref'leri (event listener kapanmaları önlenir)
  const routeModeRef = useRef(routeMode);
  const eventDrawModeRef = useRef(eventDrawMode);
  const onMapClickForRouteRef = useRef(onMapClickForRoute);
  const onMapClickForEventRouteRef = useRef(onMapClickForEventRoute);
  const onSelectPostRef = useRef(onSelectPost);
  const onConstructionNoticeRef = useRef(onConstructionNotice);
  const onAddPostAtLocationRef = useRef(onAddPostAtLocation);
  const onAddWaypointFromPlaceRef = useRef(onAddWaypointFromPlace);
  const onFallbackRef = useRef(onFallback);
  const onViewportCenterChangeRef = useRef(onViewportCenterChange);
  const onResetViewRefProp = useRef(onResetViewRef);
  const onTopoFallbackRef = useRef(onTopoFallback);
  const searchedPlaceRef = useRef(searchedPlace);

  useEffect(() => {
    routeModeRef.current = routeMode;
    eventDrawModeRef.current = eventDrawMode;
    onMapClickForRouteRef.current = onMapClickForRoute;
    onMapClickForEventRouteRef.current = onMapClickForEventRoute;
    onSelectPostRef.current = onSelectPost;
    onConstructionNoticeRef.current = onConstructionNotice;
    onAddPostAtLocationRef.current = onAddPostAtLocation;
    onAddWaypointFromPlaceRef.current = onAddWaypointFromPlace;
    onFallbackRef.current = onFallback;
    onViewportCenterChangeRef.current = onViewportCenterChange;
    onResetViewRefProp.current = onResetViewRef;
    onTopoFallbackRef.current = onTopoFallback;
    searchedPlaceRef.current = searchedPlace;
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

  const lineMap = useMemo(() => {
    const m = new Map<string, RailLine>();
    if (effectiveRailNetwork) {
      for (const l of effectiveRailNetwork.lines) m.set(l.id, l);
    }
    return m;
  }, [effectiveRailNetwork]);

  // 1. Yandex Maps tekil başlatma (double init korumalı)
  useEffect(() => {
    let cancelled = false;
    const apiKey = getYandexMapsApiKey();

    if (!apiKey) {
      onFallbackRef.current?.(
        "Yandex Maps API anahtarı bulunamadı; güvenli harita görünümü bekleniyor."
      );
      return;
    }

    const containerEl = containerRef.current;
    if (!containerEl) return;

    let resizeObserver: ResizeObserver | null = null;
    let tileMonitorTimer: number | null = null;
    let handleWindowResize: (() => void) | null = null;
    let handleDelegatedClick: ((e: MouseEvent) => void) | null = null;

    loadYandexMaps(apiKey)
      .then((ymaps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;

        // Olası eski DOM kalıntısını temizle
        containerRef.current.innerHTML = "";

        const map = new ymaps.Map(
          containerRef.current,
          {
            center: ISTANBUL_CENTER,
            zoom: ISTANBUL_DEFAULT_ZOOM,
            type:
              basemapId === "satellite"
                ? "yandex#satellite"
                : basemapId === "hybrid"
                ? "yandex#hybrid"
                : "yandex#map",
            controls: [],
          },
          {
            suppressMapOpenBlock: true,
            traffic: false, // Yandex'in kendi trafik katmanı kapalı; TomTom overlay kullanılıyor
          }
        );

        mapRef.current = map;
        ymapsRef.current = ymaps;

        const railLinesCol = new ymaps.GeoObjectCollection();
        const railStationsCol = new ymaps.GeoObjectCollection();
        const iettCol = new ymaps.GeoObjectCollection();
        const routeCol = new ymaps.GeoObjectCollection();
        const eventCol = new ymaps.GeoObjectCollection();
        const liveCol = new ymaps.GeoObjectCollection();
        const postsCol = new ymaps.GeoObjectCollection();
        const searchCol = new ymaps.GeoObjectCollection();
        const incidentsCol = new ymaps.GeoObjectCollection();
        const userLocationCol = new ymaps.GeoObjectCollection();

        railLinesColRef.current = railLinesCol;
        railStationsColRef.current = railStationsCol;
        iettColRef.current = iettCol;
        routeColRef.current = routeCol;
        eventColRef.current = eventCol;
        liveColRef.current = liveCol;
        postsColRef.current = postsCol;
        searchColRef.current = searchCol;
        incidentsColRef.current = incidentsCol;
        userLocationColRef.current = userLocationCol;

        map.geoObjects.add(iettCol);
        map.geoObjects.add(railLinesCol);
        map.geoObjects.add(railStationsCol);
        map.geoObjects.add(routeCol);
        map.geoObjects.add(eventCol);
        map.geoObjects.add(incidentsCol);
        map.geoObjects.add(postsCol);
        map.geoObjects.add(liveCol);
        map.geoObjects.add(userLocationCol);
        map.geoObjects.add(searchCol);

        // Harita tıklaması (Etkinlik rota çizimi veya rota modu)
        map.events.add("click", (e) => {
          const coords = e.get("coords") as [number, number] | undefined;
          if (!coords || coords.length < 2) return;
          const lat = Number(coords[0].toFixed(6));
          const lng = Number(coords[1].toFixed(6));
          if (eventDrawModeRef.current !== "none") {
            onMapClickForEventRouteRef.current(lat, lng);
          } else if (routeModeRef.current) {
            onMapClickForRouteRef.current(lat, lng);
          }
        });

        // Harita merkezi değişiminde yakınlık keşfi
        map.events.add("actionend", () => {
          const c = (
            map as unknown as { getCenter?: () => [number, number] }
          ).getCenter?.();
          if (c && c.length >= 2) {
            onViewportCenterChangeRef.current?.(c[0], c[1]);
          }
        });

        // Balon içindeki buton delegasyonu
        handleDelegatedClick = (ev: MouseEvent) => {
          const target = (ev.target as HTMLElement | null)?.closest(
            "[data-ymaps-action]"
          ) as HTMLElement | null;
          if (!target) return;
          const action = target.dataset.ymapsAction;
          const place = searchedPlaceRef.current;
          if (!place) return;
          if (action === "add-post") {
            onAddPostAtLocationRef.current(place);
          } else if (action === "add-waypoint") {
            onAddWaypointFromPlaceRef.current(place);
          }
        };
        containerRef.current.addEventListener("click", handleDelegatedClick);

        // Merkeze dön referansı
        onResetViewRefProp.current?.(() => {
          map.balloon.close();
          map.setCenter(ISTANBUL_CENTER, ISTANBUL_DEFAULT_ZOOM, {
            duration: 600,
          });
        });

        // Yeniden boyutlandırma ve tema/çekmece hizalaması
        handleWindowResize = () => {
          map.container.fitToViewport();
        };
        window.addEventListener("resize", handleWindowResize);

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => {
            map.container.fitToViewport();
          });
          resizeObserver.observe(containerRef.current);
        }

        // Yandex karo yükleme sağlığı kontrolü (403/ağ hatası yakalama)
        let failedTiles = 0;
        let loadedTiles = 0;
        const onImgError = (ev: Event) => {
          const el = ev.target as HTMLElement | null;
          if (el?.tagName === "IMG") failedTiles += 1;
        };
        const onImgLoad = (ev: Event) => {
          const el = ev.target as HTMLElement | null;
          if (el?.tagName === "IMG") loadedTiles += 1;
        };
        containerRef.current.addEventListener("error", onImgError, true);
        containerRef.current.addEventListener("load", onImgLoad, true);

        tileMonitorTimer = window.setTimeout(() => {
          if (cancelled) return;
          if (loadedTiles === 0 && failedTiles >= 4) {
            onFallbackRef.current?.(
              "Yandex harita karoları yüklenemedi (API anahtarı veya ağ kısıtı). Yedek OpenStreetMap katmanı açıldı."
            );
          }
        }, 5500);

        setIsMapReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Yandex Haritalar başlatılamadı.";
        onFallbackRef.current?.(`${msg} Yedek OpenStreetMap görünümü açıldı.`);
      });

    return () => {
      cancelled = true;
      setIsMapReady(false);
      if (tileMonitorTimer) window.clearTimeout(tileMonitorTimer);
      if (resizeObserver) resizeObserver.disconnect();
      if (handleWindowResize) {
        window.removeEventListener("resize", handleWindowResize);
      }
      if (handleDelegatedClick && containerEl) {
        containerEl.removeEventListener("click", handleDelegatedClick);
      }
      if (mapRef.current) {
        try {
          mapRef.current.destroy();
        } catch {
          // yoksay
        }
        mapRef.current = null;
      }
      ymapsRef.current = null;
    };
  }, []);

  // 2. Raylı Sistemler Hatları & İstasyonları katmanı senkronizasyonu
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const linesCol = railLinesColRef.current;
    const stationsCol = railStationsColRef.current;
    if (!isMapReady || !ymaps || !linesCol || !stationsCol) return;

    linesCol.removeAll();
    stationsCol.removeAll();

    if (!showRailNetwork || !railNetwork) return;

    // Yapımı devam eden hatlar (opacity 0.35 + dash)
    if (showConstructionLines) {
      for (const line of railNetwork.lines) {
        if (line.status !== "construction") continue;
        const coords = line.stationIds
          .map((sid) => stationMap.get(sid))
          .filter((s): s is RailNetworkStation => Boolean(s))
          .map((s): [number, number] => [s.lat, s.lng]);

        if (coords.length < 2) continue;

        const poly = new ymaps.Polyline(
          coords,
          {
            hintContent: `${escapeHtml(line.code)} · ${escapeHtml(
              line.terminals
            )} (Yapımı Devam Ediyor)`,
            balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:250px;">
              <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(244,63,94,0.18);color:#fb7185;font-weight:700;font-size:10px;margin-bottom:6px;">Yapımı Devam Ediyor (Henüz Açılmadı)</span>
              <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(
                line.name
              )}</div>
              <div>Güzergah: <strong>${escapeHtml(line.terminals)}</strong></div>
              <div style="opacity:0.75;font-size:11px;margin-top:4px;">Bu hat henüz açılmadığı için rota hesaplamasına dahil edilmez.</div>
            </div>`,
          },
          {
            strokeColor: line.color,
            strokeWidth: 3.5,
            strokeOpacity: 0.35,
            strokeStyle: "dash",
          }
        );

        poly.events.add("click", () => {
          onConstructionNoticeRef.current(line.name);
        });
        linesCol.add(poly);
      }
    }

    // Aktif işletmedeki hatlar (opacity 0.95 + kalın)
    for (const line of railNetwork.lines) {
      if (line.status !== "active") continue;

      const addActivePolyline = (ids: string[], labelSuffix = "") => {
        const coords = ids
          .map((sid) => stationMap.get(sid))
          .filter((s): s is RailNetworkStation => Boolean(s))
          .map((s): [number, number] => [s.lat, s.lng]);

        if (coords.length < 2) return;

        const poly = new ymaps.Polyline(
          coords,
          {
            hintContent: `${escapeHtml(line.code)} · ${escapeHtml(
              line.terminals
            )}${labelSuffix}`,
            balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:250px;">
              <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${
                line.color
              };color:#ffffff;font-weight:700;font-size:10px;margin-bottom:6px;">${escapeHtml(
              line.code
            )} · İşletmede</span>
              <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(
                line.name
              )}</div>
              <div>Başlangıç–Bitiş: <strong>${escapeHtml(
                line.terminals
              )}</strong></div>
            </div>`,
          },
          {
            strokeColor: line.color,
            strokeWidth: line.type === "Metrobüs" ? 3.5 : 4.5,
            strokeOpacity: line.type === "Metrobüs" ? 0.8 : 0.95,
          }
        );
        linesCol.add(poly);
      };

      addActivePolyline(line.stationIds);
      if (line.spurStationIds && line.spurStationIds.length >= 2) {
        addActivePolyline(line.spurStationIds, " (Seyrantepe)");
      }
    }

    // İstasyonlar ve aktarma halkaları
    for (const station of railNetwork.stations) {
      const isConstructionOnly = station.status === "construction";
      if (isConstructionOnly && !showConstructionLines) continue;

      const primaryColor = isConstructionOnly
        ? lineMap.get(station.constructionLineIds[0])?.color ?? "#94a3b8"
        : lineMap.get(station.activeLineIds[0])?.color ?? "#14b8a6";

      const activeLineObjs = station.activeLineIds
        .map((id) => lineMap.get(id))
        .filter((l): l is RailLine => Boolean(l));

      const constLineObjs = station.constructionLineIds
        .map((id) => lineMap.get(id))
        .filter((l): l is RailLine => Boolean(l));

      const activeBadges = activeLineObjs
        .map(
          (l) =>
            `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:${l.color};color:#fff;font-weight:700;font-size:10px;margin:2px 3px 2px 0;">${escapeHtml(
              l.code
            )}</span>`
        )
        .join("");

      const constBadges =
        showConstructionLines && constLineObjs.length > 0
          ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.25);font-size:10px;">
               <div style="color:#fb7185;font-weight:600;margin-bottom:2px;">Yapımı Devam Eden Hatlar:</div>
               ${constLineObjs
                 .map(
                   (l) =>
                     `<span style="display:inline-block;padding:1px 6px;border-radius:999px;border:1px dashed ${l.color};color:${l.color};font-size:10px;margin-right:3px;">${escapeHtml(
                       l.code
                     )}</span>`
                 )
                 .join("")}
             </div>`
          : "";

      const statusLabel = isConstructionOnly
        ? `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(244,63,94,0.18);color:#fb7185;font-weight:700;font-size:10px;margin-bottom:4px;">Yapımı Devam Ediyor (Henüz Açılmadı)</span>`
        : station.isTransfer
        ? `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(245,158,11,0.2);color:#f59e0b;font-weight:700;font-size:10px;margin-bottom:4px;">Aktarma İstasyonu</span>`
        : station.isTerminal
        ? `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(148,163,184,0.2);font-weight:700;font-size:10px;margin-bottom:4px;">Hat Başı / Sonu</span>`
        : "";

      let iconHtml = "";
      let iconOffset: [number, number] = [-5, -5];
      let hitRadius = 7;

      if (isConstructionOnly) {
        iconHtml = `<div style="width:9px;height:9px;border-radius:999px;background:#fff;border:2px solid ${primaryColor};opacity:0.4;"></div>`;
        iconOffset = [-4, -4];
      } else if (station.isTransfer) {
        iconHtml = `<div style="width:16px;height:16px;border-radius:999px;background:#fff;border:2.5px solid #0f172a;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.45);"><div style="width:8px;height:8px;border-radius:999px;background:#fff;border:2px solid ${primaryColor};"></div></div>`;
        iconOffset = [-8, -8];
        hitRadius = 10;
      } else if (station.isTerminal) {
        iconHtml = `<div style="width:12px;height:12px;border-radius:999px;background:#0f172a;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.45);"></div>`;
        iconOffset = [-6, -6];
        hitRadius = 8;
      } else {
        iconHtml = `<div style="width:9px;height:9px;border-radius:999px;background:#fff;border:2px solid ${primaryColor};"></div>`;
        iconOffset = [-4, -4];
      }

      const layout = ymaps.templateLayoutFactory.createClass(iconHtml);

      const pm = new ymaps.Placemark(
        [station.lat, station.lng],
        {
          hintContent: isConstructionOnly
            ? `${escapeHtml(station.name)} (Yapımı Devam Ediyor)`
            : `${escapeHtml(station.name)} (${escapeHtml(
                activeLineObjs.map((l) => l.code).join(" · ")
              )})`,
          balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:250px;">
            ${statusLabel}
            <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(
              station.name
            )}</div>
            <div>${activeBadges}</div>
            ${constBadges}
          </div>`,
        },
        {
          iconLayout: layout,
          iconOffset,
          iconShape: {
            type: "Circle",
            coordinates: [0, 0],
            radius: hitRadius,
          },
          zIndex: station.isTransfer ? 420 : station.isTerminal ? 400 : 350,
        }
      );

      if (isConstructionOnly) {
        pm.events.add("click", () => {
          onConstructionNoticeRef.current(station.name);
        });
      }

      stationsCol.add(pm);
    }
  }, [
    isMapReady,
    railNetwork,
    showRailNetwork,
    showConstructionLines,
    stationMap,
    lineMap,
  ]);

  // 3. İETT Hat Güzergahları senkronizasyonu
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const iettCol = iettColRef.current;
    if (!isMapReady || !ymaps || !iettCol) return;

    iettCol.removeAll();
    if (!showIettRoutes) return;

    // Yüksek performans için filtre yoksa ilk 250 hattı, filtre varsa tüm eşleşenleri çiz
    const visibleRoutes =
      iettRoutes.length > 250 ? iettRoutes.slice(0, 250) : iettRoutes;

    for (const route of visibleRoutes) {
      if (route.coordinates.length < 2) continue;
      const poly = new ymaps.Polyline(
        route.coordinates,
        {
          hintContent: `${escapeHtml(route.code)} · ${escapeHtml(route.name)}`,
          balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:250px;">
            <span style="display:inline-block;padding:2px 7px;border-radius:6px;background:rgba(245,158,11,0.2);color:#f59e0b;font-weight:700;font-family:monospace;">${escapeHtml(
              route.code
            )}</span>
            <div style="font-weight:700;margin-top:5px;">${escapeHtml(
              route.name
            )}</div>
            ${
              route.routeName
                ? `<div style="font-size:11px;opacity:0.8;margin-top:2px;">${escapeHtml(
                    route.routeName
                  )}</div>`
                : ""
            }
          </div>`,
        },
        {
          strokeColor: "#f59e0b",
          strokeWidth: 2.2,
          strokeOpacity: 0.45,
        }
      );
      iettCol.add(poly);
    }
  }, [isMapReady, showIettRoutes, iettRoutes]);

  // 4. Adım Adım Toplu Taşıma veya Manuel Rota + Waypoint'ler
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const routeCol = routeColRef.current;
    const map = mapRef.current;
    if (!isMapReady || !ymaps || !routeCol || !map) return;

    routeCol.removeAll();

    if (plannerMode === "transit" && transitItinerary) {
      const allPts: [number, number][] = [];
      for (const step of transitItinerary.steps) {
        if (step.coordinates.length < 2) continue;
        allPts.push(...step.coordinates);
        const isWalk = step.kind === "walk" || step.kind === "transfer";
        const poly = new ymaps.Polyline(
          step.coordinates,
          {
            hintContent: `${escapeHtml(step.title)} · ${step.durationMin} dk`,
          },
          {
            strokeColor: isWalk ? "#38bdf8" : step.lineColor ?? "#14b8a6",
            strokeWidth: isWalk ? 4 : 7,
            strokeOpacity: 0.96,
            strokeStyle: isWalk ? "dash" : "solid",
          }
        );
        routeCol.add(poly);
      }

      if (allPts.length >= 2) {
        let minLat = 90,
          maxLat = -90,
          minLng = 180,
          maxLng = -180;
        for (const [lat, lng] of allPts) {
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
          if (lng < minLng) minLng = lng;
          if (lng > maxLng) maxLng = lng;
        }
        map.setBounds(
          [
            [minLat, minLng],
            [maxLat, maxLng],
          ],
          { checkZoomRange: true, zoomMargin: 55, duration: 750 }
        );
      }
    } else if (
      plannerMode === "manual" &&
      routeData &&
      routeData.coordinates.length >= 2
    ) {
      const poly = new ymaps.Polyline(
        routeData.coordinates,
        {},
        {
          strokeColor: routeData.isFallback ? "#f59e0b" : "#14b8a6",
          strokeWidth: 5,
          strokeOpacity: 0.92,
          strokeStyle: routeData.isFallback ? "dash" : "solid",
        }
      );
      routeCol.add(poly);
    }

    // Kendim Oluştur (Özel Rota) adım çizimleri
    if (plannerMode === "custom" && customRouteSteps.length > 0) {
      customRouteSteps.forEach((step, idx) => {
        if (step.coordinates.length < 2) return;
        const isWalk = step.vehicle === "walk";
        const poly = new ymaps.Polyline(
          step.coordinates,
          {
            hintContent: escapeHtml(
              `${idx + 1}. ${step.lineCode}: ${step.fromStop} → ${step.toStop} (${step.estimatedDurationMin} dk)`
            ),
          },
          {
            strokeColor: step.lineColor || "#f59e0b",
            strokeWidth: isWalk ? 4 : 6,
            strokeOpacity: isWalk ? 0.85 : 0.95,
            ...(isWalk ? { strokeStyle: "dash" } : {}),
          }
        );
        routeCol.add(poly);
        const startPt = step.coordinates[0];
        const endPt = step.coordinates[step.coordinates.length - 1];
        routeCol.add(
          new ymaps.Placemark(
            startPt,
            { hintContent: escapeHtml(step.fromStop) },
            {
              preset: "islands#circleDotIcon",
              iconColor: step.lineColor || "#10b981",
              zIndex: 1180,
            }
          )
        );
        routeCol.add(
          new ymaps.Placemark(
            endPt,
            { hintContent: escapeHtml(step.toStop) },
            {
              preset: "islands#circleDotIcon",
              iconColor: step.lineColor || "#f59e0b",
              zIndex: 1180,
            }
          )
        );
      });
    }

    // Waypoint A / B / Ara Durak pinleri
    waypoints.forEach((wp, idx) => {
      const label =
        idx === 0 ? "A" : idx === waypoints.length - 1 ? "B" : String(idx);
      const bg =
        idx === 0
          ? "#10b981"
          : idx === waypoints.length - 1
          ? "#f59e0b"
          : "#38bdf8";
      const layout = ymaps.templateLayoutFactory.createClass(
        `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#020617;font-weight:800;font-size:12px;border:2px solid #020617;box-shadow:0 6px 16px rgba(0,0,0,0.55);">${label}</div>`
      );
      const pm = new ymaps.Placemark(
        [wp.lat, wp.lng],
        {
          hintContent: escapeHtml(wp.label),
          balloonContent: `<div style="font-size:12px;"><strong>${escapeHtml(
            wp.label
          )}</strong><div style="font-family:monospace;font-size:10px;opacity:0.75;margin-top:2px;">${wp.lat.toFixed(
            5
          )}, ${wp.lng.toFixed(5)}</div></div>`,
        },
        {
          iconLayout: layout,
          iconOffset: [-14, -14],
          iconShape: { type: "Circle", coordinates: [0, 0], radius: 15 },
          zIndex: 1200,
        }
      );
      routeCol.add(pm);
    });
  }, [isMapReady, plannerMode, transitItinerary, customRouteSteps, routeData, waypoints]);

  // 4b. Grup Etkinliği Rotası & Canlı Katılımcı Konumları
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const eventCol = eventColRef.current;
    const map = mapRef.current;
    if (!isMapReady || !ymaps || !eventCol || !map) return;

    eventCol.removeAll();

    if (eventDrawMode !== "none" && draftEventWaypoints.length > 0) {
      if (draftEventWaypoints.length >= 2) {
        const poly = new ymaps.Polyline(
          draftEventWaypoints.map((w) => [w.lat, w.lng]),
          {},
          {
            strokeColor: "#f59e0b",
            strokeWidth: 5,
            strokeOpacity: 0.92,
            strokeStyle: "dash",
          }
        );
        eventCol.add(poly);
      }
      draftEventWaypoints.forEach((wp, idx) => {
        const label =
          idx === 0
            ? "A"
            : idx === draftEventWaypoints.length - 1
            ? "B"
            : String(idx);
        const bg =
          idx === 0
            ? "#10b981"
            : idx === draftEventWaypoints.length - 1
            ? "#f59e0b"
            : "#38bdf8";
        const layout = ymaps.templateLayoutFactory.createClass(
          `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#020617;font-weight:800;font-size:12px;border:2px solid #020617;">${label}</div>`
        );
        eventCol.add(
          new ymaps.Placemark(
            [wp.lat, wp.lng],
            { hintContent: escapeHtml(wp.label) },
            { iconLayout: layout, iconOffset: [-14, -14], zIndex: 1280 }
          )
        );
      });
      return;
    }

    if (activeEvent && activeEvent.routeData.coordinates.length >= 2) {
      const poly = new ymaps.Polyline(
        activeEvent.routeData.coordinates,
        {
          hintContent: `${escapeHtml(activeEvent.title)} · ${
            activeEvent.routeData.distanceKm
          } km`,
        },
        {
          strokeColor: "#ec4899",
          strokeWidth: 6,
          strokeOpacity: 0.95,
        }
      );
      eventCol.add(poly);

      activeEvent.routeData.waypoints.forEach((wp, idx) => {
        const label =
          idx === 0
            ? "A"
            : idx === activeEvent.routeData.waypoints.length - 1
            ? "B"
            : String(idx);
        const bg =
          idx === 0
            ? "#10b981"
            : idx === activeEvent.routeData.waypoints.length - 1
            ? "#f59e0b"
            : "#38bdf8";
        const layout = ymaps.templateLayoutFactory.createClass(
          `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${bg};color:#020617;font-weight:800;font-size:12px;border:2px solid #020617;">${label}</div>`
        );
        eventCol.add(
          new ymaps.Placemark(
            [wp.lat, wp.lng],
            { hintContent: escapeHtml(wp.label) },
            { iconLayout: layout, iconOffset: [-14, -14], zIndex: 1250 }
          )
        );
      });

      let minLat = 90,
        maxLat = -90,
        minLng = 180,
        maxLng = -180;
      for (const [lat, lng] of activeEvent.routeData.coordinates) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      }
      map.setBounds(
        [
          [minLat, minLng],
          [maxLat, maxLng],
        ],
        { checkZoomRange: true, zoomMargin: 55, duration: 750 }
      );
    }
  }, [isMapReady, activeEvent, eventDrawMode, draftEventWaypoints]);

  useEffect(() => {
    const ymaps = ymapsRef.current;
    const liveCol = liveColRef.current;
    if (!isMapReady || !ymaps || !liveCol) return;

    liveCol.removeAll();
    for (const loc of liveLocations) {
      const initials = escapeHtml(loc.username.slice(0, 2).toUpperCase());
      const layout = ymaps.templateLayoutFactory.createClass(
        `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;">
           <span class="pin-pulse" style="background:rgba(16,185,129,0.4);"></span>
           <span style="position:relative;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:#10b981;color:#022c22;font-weight:800;font-size:10px;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${initials}</span>
         </div>`
      );
      liveCol.add(
        new ymaps.Placemark(
          [loc.lat, loc.lng],
          {
            hintContent: `@${escapeHtml(loc.username)} (Canlı Konum)`,
            balloonContent: `<div style="font-size:12px;"><strong style="color:#10b981;">● Canlı Konum</strong><div style="font-weight:700;">@${escapeHtml(
              loc.username
            )}</div></div>`,
          },
          {
            iconLayout: layout,
            iconOffset: [-17, -17],
            iconShape: { type: "Circle", coordinates: [0, 0], radius: 18 },
            zIndex: 1350,
          }
        )
      );
    }
  }, [isMapReady, liveLocations]);

  // 5. Mekan Deneyimi Pinleri senkronizasyonu
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const postsCol = postsColRef.current;
    if (!isMapReady || !ymaps || !postsCol) return;

    postsCol.removeAll();
    postPlacemarkMapRef.current.clear();

    for (const post of posts) {
      const isSelected = post.id === selectedPostId;
      const html = isSelected
        ? `<div class="pin-wrapper pin-active" style="width:38px;height:38px;"><span class="pin-pulse"></span><span class="pin-core"></span></div>`
        : `<div class="pin-wrapper" style="width:28px;height:28px;"><span class="pin-core"></span></div>`;

      const layout = ymaps.templateLayoutFactory.createClass(html);

      const transitBlock = post.transitTip
        ? `<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,0.12);font-size:11px;">🚇 ${escapeHtml(
            post.transitTip
          )}</div>`
        : "";

      const pm = new ymaps.Placemark(
        [post.lat, post.lng],
        {
          hintContent: `${escapeHtml(post.title)} (${escapeHtml(
            post.district
          )})`,
          balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:260px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <span style="padding:2px 8px;border-radius:999px;background:rgba(20,184,166,0.18);color:#14b8a6;font-weight:600;font-size:11px;">${escapeHtml(
                post.district
              )}</span>
              <span style="font-size:11px;color:#f43f5e;">♥ ${post.likes}</span>
            </div>
            <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(
              post.title
            )}</div>
            <div style="opacity:0.88;">${escapeHtml(post.description)}</div>
            ${transitBlock}
            <div style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.25);display:flex;justify-content:space-between;font-size:11px;opacity:0.75;">
              <span>@${escapeHtml(post.username)}</span>
              <span>${escapeHtml(post.createdAt)}</span>
            </div>
          </div>`,
        },
        {
          iconLayout: layout,
          iconOffset: isSelected ? [-19, -19] : [-14, -14],
          iconShape: {
            type: "Circle",
            coordinates: [0, 0],
            radius: isSelected ? 20 : 15,
          },
          zIndex: isSelected ? 1050 : 600,
        }
      );

      pm.events.add("click", () => {
        onSelectPostRef.current(post.id);
      });

      postsCol.add(pm);
      postPlacemarkMapRef.current.set(post.id, pm);
    }
  }, [isMapReady, posts, selectedPostId]);

  // 6. Seçili gönderiye odaklan & balonu aç
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !selectedPostId) return;

    const post = posts.find((p) => p.id === selectedPostId);
    if (!post) return;

    map.setCenter([post.lat, post.lng], 15, {
      checkZoomRange: true,
      duration: 700,
    });

    const timer = window.setTimeout(() => {
      const pm = postPlacemarkMapRef.current.get(selectedPostId);
      pm?.balloon?.open();
    }, 320);

    return () => window.clearTimeout(timer);
  }, [isMapReady, selectedPostId, selectionTick, posts]);

  // 7. Lejanttan hat seçildiğinde hat sınırlarına odaklan
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !focusedLine) return;

    const pts = focusedLine.stationIds
      .map((id) => stationMap.get(id))
      .filter((s): s is RailNetworkStation => Boolean(s))
      .map((s): [number, number] => [s.lat, s.lng]);

    if (pts.length < 2) return;
    let minLat = 90,
      maxLat = -90,
      minLng = 180,
      maxLng = -180;
    for (const [lat, lng] of pts) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }

    map.setBounds(
      [
        [minLat, minLng],
        [maxLat, maxLng],
      ],
      { checkZoomRange: true, zoomMargin: 45, duration: 700 }
    );
  }, [isMapReady, focusedLine, focusLineTick, stationMap]);

  // 8. Nominatim arama pini ve odaklama
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const map = mapRef.current;
    const searchCol = searchColRef.current;
    if (!isMapReady || !ymaps || !map || !searchCol) return;

    searchCol.removeAll();
    searchPlacemarkRef.current = null;

    if (!searchedPlace) return;

    const layout = ymaps.templateLayoutFactory.createClass(
      `<div class="pin-wrapper" style="width:34px;height:34px;">
         <span class="pin-pulse" style="background:rgba(56,189,248,0.35);"></span>
         <span class="pin-core" style="width:18px;height:18px;background:#38bdf8;border-color:#082f49;"></span>
       </div>`
    );

    const pm = new ymaps.Placemark(
      [searchedPlace.lat, searchedPlace.lng],
      {
        hintContent: escapeHtml(searchedPlace.name),
        balloonContent: `<div style="font-size:12px;line-height:1.45;max-width:250px;">
          <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(56,189,248,0.2);color:#38bdf8;font-weight:600;font-size:10px;margin-bottom:4px;">Aranan Konum</span>
          <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(
            searchedPlace.name
          )}</div>
          <div style="font-size:11px;opacity:0.75;margin-bottom:8px;">${escapeHtml(
            searchedPlace.displayName
          )}</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button type="button" data-ymaps-action="add-post" style="padding:6px 10px;border-radius:10px;border:none;background:#14b8a6;color:#020617;font-weight:700;font-size:11px;cursor:pointer;">+ Buraya Deneyim Ekle</button>
            <button type="button" data-ymaps-action="add-waypoint" style="padding:6px 10px;border-radius:10px;border:1px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.15);color:#f59e0b;font-weight:700;font-size:11px;cursor:pointer;">Rota Noktası Yap</button>
          </div>
        </div>`,
      },
      {
        iconLayout: layout,
        iconOffset: [-17, -17],
        iconShape: { type: "Circle", coordinates: [0, 0], radius: 18 },
        zIndex: 1100,
      }
    );

    searchCol.add(pm);
    searchPlacemarkRef.current = pm;

    map.setCenter([searchedPlace.lat, searchedPlace.lng], 15, {
      checkZoomRange: true,
      duration: 700,
    });

    const timer = window.setTimeout(() => {
      pm.balloon?.open();
    }, 320);

    return () => window.clearTimeout(timer);
  }, [isMapReady, searchedPlace, searchTick]);

  // TomTom Traffic Flow tile katmanı (Yandex traffic: false iken sphericalMercator projeksiyonu ile hizalı overlay)
  useEffect(() => {
    const map = mapRef.current;
    const ymaps = ymapsRef.current;
    if (!isMapReady || !map || !ymaps || !map.layers || !ymaps.Layer) return;

    const apiKey = getTomTomApiKey();
    const removeTrafficLayer = () => {
      if (tomtomTrafficLayerRef.current && map.layers) {
        try {
          map.layers.remove(tomtomTrafficLayerRef.current);
        } catch {
          // Zaten kaldırılmış olabilir
        }
        tomtomTrafficLayerRef.current = null;
      }
    };

    if (!showTraffic || !apiKey) {
      removeTrafficLayer();
      return;
    }

    removeTrafficLayer();

    const baseTemplate = getTomTomTrafficFlowUrl(apiKey);
    const getFlowTileUrl = (tileNumber: [number, number], zoom: number): string => {
      if (zoom < 1 || zoom > 19) return "";
      const maxTile = Math.pow(2, zoom);
      const x = ((tileNumber[0] % maxTile) + maxTile) % maxTile;
      const y = tileNumber[1];
      if (y < 0 || y >= maxTile) return "";
      return baseTemplate
        .replace("{z}", String(zoom))
        .replace("{x}", String(x))
        .replace("{y}", String(y));
    };

    const layerOptions: Record<string, unknown> = {
      tileTransparent: true,
      zIndex: 260,
      brightness: 1,
    };
    if (ymaps.projection?.sphericalMercator) {
      layerOptions.projection = ymaps.projection.sphericalMercator;
    }

    const trafficLayer = new ymaps.Layer(getFlowTileUrl, layerOptions);
    map.layers.add(trafficLayer);
    tomtomTrafficLayerRef.current = trafficLayer;

    // Pan / zoom / container resize sonrası katmanı temiz hizala
    const handleRealign = () => {
      try {
        trafficLayer.update?.();
      } catch {
        // sessizce geç
      }
    };
    map.events.add("actionend", handleRealign);
    map.events.add("boundschange", handleRealign);

    return () => {
      map.events.remove("actionend", handleRealign);
      map.events.remove("boundschange", handleRealign);
      removeTrafficLayer();
    };
  }, [isMapReady, showTraffic]);

  // Koyu / açık mod değişiminde TomTom trafik katmanı görünürlüğü ve panel temizliği
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    map.container.fitToViewport();
  }, [isMapReady, theme]);

  // Basemap (Normal / Koyu / Uydu / Hibrit / Topo / Toplu Ulaşım) değişimi
  useEffect(() => {
    const map = mapRef.current;
    const ymaps = ymapsRef.current;
    if (!isMapReady || !map) return;

    let cancelled = false;
    setTopoFallbackActive(false);

    // Önceki raster overlay'i her geçişte kesin temizle (parçalı uydu kalıntısını önler)
    const removeOverlay = () => {
      if (rasterOverlayLayerRef.current && map.layers) {
        try {
          map.layers.remove(rasterOverlayLayerRef.current);
        } catch {
          // Zaten kaldırılmış olabilir
        }
        rasterOverlayLayerRef.current = null;
      }
    };
    removeOverlay();

    // Topo ve Toplu Ulaşım dahil uydu dışındaki tüm modlarda önce temiz yandex#map altlığına dön
    const nextType =
      basemapId === "satellite"
        ? "yandex#satellite"
        : basemapId === "hybrid"
        ? "yandex#hybrid"
        : "yandex#map";
    if (typeof map.setType === "function") {
      try {
        map.setType(nextType);
      } catch {
        // Tip değişimi desteklenmiyorsa atla
      }
    }

    // Topo modunda OpenTopoMap'i önce probe et; başarısızsa parçalı görüntü bırakmadan yedek altlık rozetini göster
    if (basemapId === "topo" && map.layers && ymaps?.Layer) {
      const probeUrl = "https://a.tile.opentopomap.org/12/2377/1535.png";
      const probeImg = new Image();
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled || cancelled) return;
        settled = true;
        setTopoFallbackActive(true);
        onTopoFallbackRef.current?.("Topo altlığı şu an yanıt vermiyor, Normal haritaya geçildi");
      }, 4000);

      probeImg.onload = () => {
        if (settled || cancelled || !map.layers || !ymaps.Layer) return;
        settled = true;
        window.clearTimeout(timer);

        const subdomains = ["a", "b", "c"];
        const topoTileUrl = (tileNumber: [number, number], zoom: number): string => {
          if (zoom < 1 || zoom > 17) return "";
          const maxTile = Math.pow(2, zoom);
          const x = ((tileNumber[0] % maxTile) + maxTile) % maxTile;
          const y = tileNumber[1];
          if (y < 0 || y >= maxTile) return "";
          const sub = subdomains[Math.abs(x + y) % subdomains.length];
          return `https://${sub}.tile.opentopomap.org/${zoom}/${x}/${y}.png`;
        };

        const layerOptions: Record<string, unknown> = {
          tileTransparent: false,
          zIndex: 120,
        };
        if (ymaps.projection?.sphericalMercator) {
          layerOptions.projection = ymaps.projection.sphericalMercator;
        }

        try {
          const overlay = new ymaps.Layer(topoTileUrl, layerOptions);
          map.layers.add(overlay);
          rasterOverlayLayerRef.current = overlay;
        } catch {
          setTopoFallbackActive(true);
          onTopoFallbackRef.current?.("Topo altlığı şu an yanıt vermiyor, Normal haritaya geçildi");
        }
      };

      probeImg.onerror = () => {
        if (settled || cancelled) return;
        settled = true;
        window.clearTimeout(timer);
        setTopoFallbackActive(true);
        onTopoFallbackRef.current?.("Topo altlığı şu an yanıt vermiyor, Normal haritaya geçildi");
      };

      probeImg.src = probeUrl;

      return () => {
        cancelled = true;
        window.clearTimeout(timer);
        removeOverlay();
      };
    }

    return () => {
      cancelled = true;
      removeOverlay();
    };
  }, [isMapReady, basemapId]);

  // TomTom Trafik Olayları (Incidents) katmanı
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const col = incidentsColRef.current;
    if (!isMapReady || !ymaps || !col) return;
    col.removeAll();
    if (!showTrafficIncidents || trafficIncidents.length === 0) return;

    for (const inc of trafficIncidents) {
      const color =
        inc.severity === "high"
          ? "#E11D48"
          : inc.severity === "medium"
          ? "#F59E0B"
          : "#0284C7";
      const pm = new ymaps.Placemark(
        [inc.lat, inc.lng],
        {
          hintContent: inc.title,
          balloonContent: `<div style="font-family:system-ui,sans-serif;font-size:12px;max-width:220px;">
            <div style="font-weight:700;color:${color};margin-bottom:3px;">${escapeHtml(inc.title)}</div>
            <div style="color:#475569;font-size:11px;">${escapeHtml(inc.description)}</div>
          </div>`,
        },
        {
          preset: "islands#circleDotIcon",
          iconColor: color,
          zIndex: 980,
        }
      );
      if (onAddPostAtIncident) {
        pm.events.add("click", () => onAddPostAtIncident(inc));
      }
      col.add(pm);
    }
  }, [isMapReady, showTrafficIncidents, trafficIncidents, onAddPostAtIncident]);

  // Kullanıcı konumu marker'ı
  useEffect(() => {
    const ymaps = ymapsRef.current;
    const map = mapRef.current;
    const col = userLocationColRef.current;
    if (!isMapReady || !ymaps || !map || !col) return;
    col.removeAll();
    if (!userLocation) return;

    const pm = new ymaps.Placemark(
      [userLocation.lat, userLocation.lng],
      {
        hintContent: `Konumunuz (~${Math.round(userLocation.accuracy || 0)} m)`,
        balloonContent: `<div style="font-family:system-ui,sans-serif;font-size:12px;">
          <div style="font-weight:700;color:#0284C7;">Konumunuz</div>
          <div style="font-size:11px;color:#475569;">Doğruluk: ~${Math.round(userLocation.accuracy || 0)} m</div>
        </div>`,
      },
      {
        preset: "islands#circleDotIcon",
        iconColor: "#0284C7",
        zIndex: 1050,
      }
    );
    if (onRouteFromUserLocation) {
      pm.events.add("click", () => onRouteFromUserLocation());
    }
    col.add(pm);

    if (isTrackingUser || userFollowTick > 0) {
      map.panTo([userLocation.lat, userLocation.lng], { duration: 400 });
    }
  }, [
    isMapReady,
    userLocation,
    isTrackingUser,
    userFollowTick,
    onRouteFromUserLocation,
  ]);

  // Sidebar / kapsayıcı boyut değişiminde yeniden hizalama
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    const t = window.setTimeout(() => map.container.fitToViewport(), 80);
    return () => window.clearTimeout(t);
  }, [isMapReady, mapResizeTick]);

  const handleZoomIn = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.min(19, map.getZoom() + 1), { duration: 220 });
  };

  const handleZoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.max(9, map.getZoom() - 1), { duration: 220 });
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className={`yandex-map-wrapper h-full w-full ${
          basemapId === "satellite" || basemapId === "hybrid"
            ? "ymaps-satellite-mode"
            : basemapId === "dark"
            ? "ymaps-dark-mode"
            : ""
        } ${routeMode || eventDrawMode !== "none" ? "cursor-crosshair" : ""}`}
      />

      {!isMapReady && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-100/90 text-slate-600 dark:bg-slate-950/90 dark:text-slate-300">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300">
            <Compass className="h-6 w-6 animate-spin" />
          </div>
          <p className="text-sm font-medium">Yandex Haritalar yükleniyor...</p>
        </div>
      )}

      {/* Topo Fallback Rozeti */}
      {basemapId === "topo" && topoFallbackActive && (
        <div
          role="status"
          className="pointer-events-auto absolute bottom-20 right-16 z-[1040] inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-50/95 px-3 py-1.5 text-[11px] font-semibold text-amber-800 shadow-md backdrop-blur-md sm:bottom-5 sm:right-20 dark:bg-[#090d14]/95 dark:text-amber-300"
        >
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span>Topo tile yüklenemedi, yedek altlık aktif</span>
        </div>
      )}

      {/* Özel Yakınlaştırma / Uzaklaştırma Kontrolleri */}
      <div className="pointer-events-auto absolute bottom-32 right-3 z-[1025] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md sm:bottom-16 sm:right-4 dark:border-slate-800 dark:bg-slate-950/90">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Yakınlaştır"
          title="Yakınlaştır"
          className="border-b border-slate-200 p-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Uzaklaştır"
          title="Uzaklaştır"
          className="p-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
