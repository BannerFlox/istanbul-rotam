"use client";

import dynamic from "next/dynamic";
import { Compass } from "lucide-react";
import {
  IettRoute,
  PlacePost,
  RailLine,
  RailNetworkData,
  RouteWaypoint,
  TransitItinerary,
} from "@/types";
import { CalculatedRouteData } from "@/components/transit/RoutePlanner";
import { NominatimPlace } from "@/components/map/LocationSearch";

const IstanbulMap = dynamic(() => import("./IstanbulMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-100 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-teal-300">
        <Compass className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
        İstanbul haritası yükleniyor...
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
  plannerMode: "transit" | "manual";
  waypoints: RouteWaypoint[];
  transitItinerary: TransitItinerary | null;
  routeData: CalculatedRouteData | null;
  searchedPlace: NominatimPlace | null;
  searchTick: number;
  onSelectPost: (postId: string) => void;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onAddPostAtLocation: (place: NominatimPlace) => void;
  onAddWaypointFromPlace: (place: NominatimPlace) => void;
  onConstructionNotice: (name: string) => void;
  onResetViewRef?: (resetFn: () => void) => void;
}

export function DynamicIstanbulMap(props: DynamicIstanbulMapProps) {
  return <IstanbulMap {...props} />;
}
