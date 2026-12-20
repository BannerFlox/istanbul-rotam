"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { AlertTriangle, Compass, X } from "lucide-react";
import { getYandexMapsApiKey } from "@/lib/yandexMaps";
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
  TransitItinerary,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";
import { NominatimPlace } from "@/components/map/LocationSearch";

const YandexIstanbulMap = dynamic(() => import("./YandexIstanbulMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-100 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300">
        <Compass className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
        Yandex Haritalar hazırlanıyor...
      </p>
    </div>
  ),
});

const FallbackLeafletMap = dynamic(() => import("./IstanbulMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-100 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300">
        <Compass className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
        Yedek İstanbul haritası yükleniyor...
      </p>
    </div>
  ),
});

interface DynamicIstanbulMapProps {
  posts: PlacePost[];
  selectedPostId: string | null;
  selectionTick: number;
  railNetwork: RailNetworkData | null;
  showRailNetwork: boolean;
  showConstructionLines: boolean;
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
}

export function DynamicIstanbulMap(props: DynamicIstanbulMapProps) {
  const hasApiKey = Boolean(getYandexMapsApiKey());
  const [fallbackReason, setFallbackReason] = useState<string | null>(() =>
    hasApiKey
      ? null
      : "NEXT_PUBLIC_YANDEX_MAPS_API_KEY tanımlı olmadığı için güvenli yedek OpenStreetMap katmanı gösteriliyor."
  );
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const handleYandexFallback = useCallback((reason: string) => {
    setFallbackReason(reason);
    setBannerDismissed(false);
  }, []);

  const useFallback = !hasApiKey || fallbackReason !== null;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {useFallback ? (
        <FallbackLeafletMap {...props} />
      ) : (
        <YandexIstanbulMap {...props} onFallback={handleYandexFallback} />
      )}

      {useFallback && fallbackReason && !bannerDismissed && (
        <div
          role="status"
          className="pointer-events-auto absolute bottom-20 left-1/2 z-[1060] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-white/95 px-3.5 py-2.5 text-xs text-amber-900 shadow-xl backdrop-blur-md sm:bottom-4 dark:bg-slate-900/95 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="flex-1 leading-snug">{fallbackReason}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Uyarıyı kapat"
            className="rounded-lg p-0.5 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
