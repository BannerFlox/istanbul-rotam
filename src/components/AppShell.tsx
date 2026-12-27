"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookHeart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Layers,
  LogIn,
  Map as MapIcon,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Plus,
  Radar,
  Route as RouteIcon,
  ShieldCheck,
  Star,
  Sun,
  TrainFront,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { mockPosts } from "@/data/mockPosts";
import { CURATED_TRANSIT_LINES } from "@/data/customTransitCatalog";
import { playRouteUpdateChime } from "@/lib/audioAlert";
import { checkDeviceBanned, trackDevice } from "@/lib/device";
import { mergeCatalogIntoRailNetwork } from "@/lib/transitCatalog";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  fetchTomTomTrafficIncidents,
  getTomTomApiKey,
  TrafficIncident,
} from "@/lib/tomtom";
import {
  fetchLivePosts,
  formatRelativeDate,
  uploadPostMedia,
} from "@/lib/supabasePosts";
import {
  createCommunity,
  createGroupEvent,
  fetchCommunities,
  fetchEventLiveLocations,
  fetchGroupEvents,
  mapGroupEvent,
  toggleCommunityMembership,
  updateGroupEventRoute,
  upsertEventLiveLocation,
} from "@/lib/supabaseSocial";
import { distanceMeters } from "@/lib/transitRouter";
import {
  decodeRouteFromQueryParam,
  encodeRouteToQueryParam,
  findMultiModalAlternatives,
} from "@/lib/multimodalRouter";
import { ThematicRouteCollection } from "@/data/thematicCollections";
import { BASEMAP_STORAGE_KEY, BasemapId, getBasemapById } from "@/data/basemaps";
import {
  addSavedPlace,
  buildExplorerLeaderboard,
  computeBadgesAndPoints,
  createNotification,
  fetchNotifications,
  fetchSavedPlaces,
  mapNotificationRow,
  markAllNotificationsRead,
  markNotificationRead,
  readLocalSavedPlaces,
  removeSavedPlace,
  syncUserBadgesToSupabase,
} from "@/lib/supabaseFeatures";
import {
  AppNotification,
  AuthUserProfile,
  CardType,
  Community,
  CustomRouteStep,
  EventLiveLocation,
  EventRouteData,
  GroupEvent,
  IettRoute,
  MediaKind,
  MetrobusTierId,
  NewPostPayload,
  PlacePost,
  PlannerMode,
  PostVisibility,
  RailLine,
  RailNetworkData,
  RouteWaypoint,
  SavedPlace,
  SavedRouteAlternative,
  SharedRouteData,
  ToastMessage,
  TransitVehicle,
} from "@/types";
import { AuthModal } from "@/components/auth/AuthModal";
import {
  DiaryFilter,
  FeedSidebar,
  FeedTab,
} from "@/components/feed/FeedSidebar";
import { DynamicIstanbulMap } from "@/components/map/DynamicIstanbulMap";
import { LayerControl } from "@/components/map/LayerControl";
import {
  LocationSearch,
  NominatimPlace,
} from "@/components/map/LocationSearch";
import { NewPostModal } from "@/components/map/NewPostModal";
import { RailLegend } from "@/components/map/RailLegend";
import { DirectMessageModal } from "@/components/social/DirectMessageModal";
import { NotificationCenter } from "@/components/social/NotificationCenter";
import {
  CalculatedRouteData,
  RoutePlanner,
  fetchOsrmRoute,
} from "@/components/transit/RoutePlanner";
import { FareBudgetModal } from "@/components/transit/FareBudgetModal";
import { ToastContainer } from "@/components/ui/ToastContainer";

type MobileViewMode = "peek" | "full" | "map";

export function AppShell() {
  // Akış ve Kimlik Durumu
  const [posts, setPosts] = useState<PlacePost[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isLiveFeed, setIsLiveFeed] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Topluluk vs Kişisel Günlük Sekmesi
  const [feedTab, setFeedTab] = useState<FeedTab>("community");
  const [diaryFilter, setDiaryFilter] = useState<DiaryFilter>("all");

  // Seçim, Filtre ve Modal Durumu
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectionTick, setSelectionTick] = useState(0);
  const [lastSelectionSource, setLastSelectionSource] = useState<
    "feed" | "map" | null
  >(null);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(() => new Set());
  const [upvotedCommentIds, setUpvotedCommentIds] = useState<Set<string>>(
    () => new Set()
  );
  const [activeDistrict, setActiveDistrict] = useState<string>("Tümü");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isNewPostModalOpen, setIsNewPostModalOpen] = useState(false);
  const [newPostPrefill, setNewPostPrefill] = useState<{
    lat: number;
    lng: number;
    title?: string;
  } | null>(null);
  const [newPostCommunityContext, setNewPostCommunityContext] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [mobileMode, setMobileMode] = useState<MobileViewMode>("peek");

  // Direkt Mesajlaşma (DM), Topluluklar & Canlı Grup Etkinlikleri
  const [isDmOpen, setIsDmOpen] = useState(false);
  const [dmRecipient, setDmRecipient] = useState<{
    id?: string;
    username: string;
  } | null>(null);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(
    null
  );
  const [isLoadingCommunities, setIsLoadingCommunities] = useState(false);
  const [events, setEvents] = useState<GroupEvent[]>([]);
  const [activeEvent, setActiveEvent] = useState<GroupEvent | null>(null);
  const [liveLocations, setLiveLocations] = useState<EventLiveLocation[]>([]);
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const [eventDrawMode, setEventDrawMode] = useState<
    "none" | "create" | "edit"
  >("none");
  const [draftEventWaypoints, setDraftEventWaypoints] = useState<
    RouteWaypoint[]
  >([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const lastLocationSyncRef = useRef<number>(0);

  // Kayıtlı Yerler (Ev/Okul/İş) ve Bildirim Merkezi
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() =>
    typeof window !== "undefined" ? readLocalSavedPlaces() : []
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Yakınlık Keşfi (300m içinde topluluğa açık anılar)
  const [referenceCenter, setReferenceCenter] = useState<[number, number]>([
    41.0082, 28.9784,
  ]);
  const [hasMovedForProximity, setHasMovedForProximity] = useState(false);

  // İBB Raylı Sistemler & İETT Ulaşım Katmanları
  const [railNetwork, setRailNetwork] = useState<RailNetworkData | null>(null);
  const [showRailNetwork, setShowRailNetwork] = useState(true);
  const [showConstructionLines, setShowConstructionLines] = useState(true);
  const [isLoadingRail, setIsLoadingRail] = useState(false);
  const [focusedLine, setFocusedLine] = useState<RailLine | null>(null);
  const [focusLineTick, setFocusLineTick] = useState(0);

  const [iettRoutes, setIettRoutes] = useState<IettRoute[]>([]);
  const [showIettRoutes, setShowIettRoutes] = useState(false);
  const [isLoadingIett, setIsLoadingIett] = useState(false);
  const [iettFilterCode, setIettFilterCode] = useState("");

  // Rota Oluşturma Modu & Adım Adım Toplu Taşıma Rehberi
  const [routeMode, setRouteMode] = useState(false);
  const [plannerMode, setPlannerMode] = useState<PlannerMode>("transit");
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>([]);
  const [customSteps, setCustomSteps] = useState<CustomRouteStep[]>([]);
  const [savedAlternatives, setSavedAlternatives] = useState<
    SavedRouteAlternative[]
  >([]);
  const [routeResult, setRouteResult] = useState<{
    key: string;
    data: CalculatedRouteData;
  } | null>(null);
  const [cardType, setCardType] = useState<CardType>("tam");
  const [metrobusTierId, setMetrobusTierId] = useState<MetrobusTierId>("4-9");
  const [vehicles, setVehicles] = useState<TransitVehicle[]>(["metro", "bus"]);
  const [selectedAltId, setSelectedAltId] = useState<string | null>(null);

  const waypointsKey = useMemo(
    () =>
      `${waypoints.map((w) => `${w.lat},${w.lng}`).join(";")}|${vehicles.join(",")}`,
    [waypoints, vehicles]
  );

  const routeData = waypoints.length >= 2 ? routeResult?.data ?? null : null;
  const isCalculatingRoute =
    plannerMode === "manual" &&
    waypoints.length >= 2 &&
    routeResult?.key !== waypointsKey;

  const transitAlternatives = useMemo(() => {
    if (plannerMode !== "transit" || waypoints.length < 2) {
      return [];
    }
    const origin = waypoints[0];
    const destination = waypoints[waypoints.length - 1];
    return findMultiModalAlternatives(railNetwork, origin, destination, cardType);
  }, [plannerMode, railNetwork, waypoints, cardType]);

  const transitItinerary = useMemo(() => {
    if (transitAlternatives.length === 0) return null;
    if (selectedAltId) {
      const matched = transitAlternatives.find((a) => a.id === selectedAltId);
      if (matched) return matched.itinerary;
    }
    return transitAlternatives[0].itinerary;
  }, [transitAlternatives, selectedAltId]);

  // Nominatim Konum Arama
  const [searchedPlace, setSearchedPlace] = useState<NominatimPlace | null>(null);
  const [searchTick, setSearchTick] = useState(0);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);

  const nearestStopInfo = useMemo(() => {
    if (!searchedPlace) return null;
    let best: { name: string; kindLabel: string; distM: number } | null = null;

    if (railNetwork?.stations) {
      for (const st of railNetwork.stations) {
        if (st.status !== "active") continue;
        const d = distanceMeters(searchedPlace.lat, searchedPlace.lng, st.lat, st.lng);
        if (!best || d < best.distM) {
          best = { name: st.name, kindLabel: "Metro/Raylı", distM: d };
        }
      }
    }

    for (const line of CURATED_TRANSIT_LINES) {
      for (const st of line.stops) {
        const d = distanceMeters(searchedPlace.lat, searchedPlace.lng, st.lat, st.lng);
        if (!best || d < best.distM) {
          best = {
            name: `${st.name} (${line.code})`,
            kindLabel: line.vehicle === "ferry" ? "Vapur" : "Otobüs",
            distM: d,
          };
        }
      }
    }

    if (!best) return null;
    const distM = Math.round(best.distM);
    const walkMin = Math.max(1, Math.round((distM * 1.2) / 78));
    return {
      ...best,
      distText: distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${distM} m`,
      walkMin,
    };
  }, [searchedPlace, railNetwork]);

  // Toast Bildirimleri
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const resetMapViewRef = useRef<(() => void) | null>(null);

  const notify = useCallback(
    (type: ToastMessage["type"], text: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts([{ id, type, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem("istanbul-rotam-theme") === "light"
          ? "light"
          : "dark";
      } catch {
        return "dark";
      }
    }
    return "dark";
  });
  const [showTraffic, setShowTraffic] = useState(false);
  const [basemapId, setBasemapId] = useState<BasemapId>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(BASEMAP_STORAGE_KEY);
        if (stored) return getBasemapById(stored).id;
      } catch {
        // yoksay
      }
    }
    return "voyager";
  });
  const handleBasemapChange = useCallback(
    (nextId: BasemapId) => {
      setBasemapId(nextId);
      try {
        localStorage.setItem(BASEMAP_STORAGE_KEY, nextId);
      } catch {
        // yoksay
      }

      if (nextId === "dark") {
        setTheme("dark");
        if (typeof document !== "undefined") {
          document.documentElement.classList.add("dark");
        }
        try {
          localStorage.setItem("istanbul-rotam-theme", "dark");
        } catch {
          // yoksay
        }
      } else if (nextId === "voyager") {
        setTheme("light");
        if (typeof document !== "undefined") {
          document.documentElement.classList.remove("dark");
        }
        try {
          localStorage.setItem("istanbul-rotam-theme", "light");
        } catch {
          // yoksay
        }
      } else if (nextId === "transit") {
        setShowRailNetwork(true);
        setShowConstructionLines(true);
        if (!showIettRoutes) {
          void handleToggleIett();
        }
      }

      const bm = getBasemapById(nextId);
      notify("info", `Harita stili değiştirildi: ${bm.label}`);
    },
    [notify, showIettRoutes]
  );
  const [showTrafficIncidents, setShowTrafficIncidents] = useState(false);
  const [trafficIncidents, setTrafficIncidents] = useState<TrafficIncident[]>([]);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [isTrackingUser, setIsTrackingUser] = useState(false);
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [userFollowTick, setUserFollowTick] = useState(0);
  const userWatchIdRef = useRef<number | null>(null);
  const hasCenteredUserRef = useRef(false);
  const hasNotifiedFreshFixRef = useRef(false);
  const LAST_LOCATION_KEY = "istanbul-rotam-last-location";
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const SIDEBAR_WIDTH_KEY = "istanbul-rotam-sidebar-width";
  const DEFAULT_SIDEBAR_WIDTH = 380;
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
        if (!Number.isNaN(raw) && raw >= 280 && raw <= 560) return raw;
      } catch {
        // yoksay
      }
    }
    return DEFAULT_SIDEBAR_WIDTH;
  });
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [mapResizeTick, setMapResizeTick] = useState(0);
  const dragStartRef = useRef<{ x: number; startWidth: number } | null>(null);
  const [isFareModalOpen, setIsFareModalOpen] = useState(false);
  const hasTomTomKey = Boolean(getTomTomApiKey());

  // Paylaşılan rota linkini (?route=...) açılışta otomatik yükle
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("route");
    if (!raw) return;
    const decoded = decodeRouteFromQueryParam(raw);
    if (!decoded || decoded.waypoints.length === 0) return;

    const id = window.setTimeout(() => {
      setRouteMode(true);
      setPlannerMode(decoded.mode === "manual" ? "manual" : "transit");
      if (decoded.cardType) setCardType(decoded.cardType);
      setWaypoints(
        decoded.waypoints.map((w, idx) => ({
          id: `wp-link-${idx}-${Date.now()}`,
          label: w.label,
          lat: w.lat,
          lng: w.lng,
        }))
      );
      setMobileMode("map");
      notify("success", "Paylaşılan rota haritaya yüklendi!");
    }, 150);
    return () => window.clearTimeout(id);
  }, [notify]);

  const handleCopyRouteLink = useCallback(async () => {
    if (waypoints.length < 2) {
      notify("info", "Link kopyalamak için en az 2 nokta seçin.");
      return;
    }
    const encoded = encodeRouteToQueryParam({
      mode: plannerMode,
      cardType,
      waypoints: waypoints.map((w) => ({
        label: w.label,
        lat: Number(w.lat.toFixed(5)),
        lng: Number(w.lng.toFixed(5)),
      })),
    });
    const url = `${window.location.origin}${window.location.pathname}?route=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      notify("success", "Rota linki panoya kopyalandı!");
    } catch {
      notify("info", `Paylaşım linki hazır: ${url.slice(0, 56)}...`);
    }
  }, [waypoints, plannerMode, cardType, notify]);

  const handleSelectCollection = useCallback(
    (col: ThematicRouteCollection) => {
      setRouteMode(true);
      setPlannerMode("transit");
      setSelectedAltId(null);
      setWaypoints(col.waypoints);
      setMobileMode("map");
      notify("success", `"${col.title}" koleksiyon rotası haritada açıldı!`);
    },
    [notify]
  );

  const handleSplitPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setIsDraggingSplit(true);
      dragStartRef.current = {
        x: e.clientX,
        startWidth: isSidebarOpen ? sidebarWidth : 0,
      };
    },
    [isSidebarOpen, sidebarWidth]
  );

  const handleSplitPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current) return;
      const nextRaw =
        dragStartRef.current.startWidth + (e.clientX - dragStartRef.current.x);

      if (nextRaw < 160) {
        setIsSidebarOpen(false);
        return;
      }

      const maxWidth = Math.min(560, Math.round(window.innerWidth * 0.45));
      const clamped = Math.max(280, Math.min(maxWidth, nextRaw));
      setIsSidebarOpen(true);
      setSidebarWidth(clamped);
    },
    []
  );

  const handleSplitPointerUp = useCallback(() => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setIsDraggingSplit(false);
    setMapResizeTick((prev) => prev + 1);
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // yoksay
    }
  }, [sidebarWidth]);

  const handleSplitDoubleClick = useCallback(() => {
    setIsSidebarOpen(true);
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    setMapResizeTick((prev) => prev + 1);
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(DEFAULT_SIDEBAR_WIDTH));
    } catch {
      // yoksay
    }
  }, []);

  // Unmount sırasında canlı konum izlemeyi temizle
  useEffect(() => {
    return () => {
      if (userWatchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(userWatchIdRef.current);
      }
    };
  }, []);

  const handleToggleUserLocationTracking = useCallback(() => {
    if (!("geolocation" in navigator)) {
      notify("error", "Tarayıcınız konum servisini desteklemiyor.");
      return;
    }

    if (isTrackingUser && userWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(userWatchIdRef.current);
      userWatchIdRef.current = null;
      setIsTrackingUser(false);
      setIsLocatingUser(false);
      notify("info", "Canlı konum takibi kapatıldı.");
      return;
    }

    if (isLocatingUser) return;

    const persistLocation = (loc: { lat: number; lng: number; accuracy: number }) => {
      try {
        localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(loc));
      } catch {
        // sessizce geç
      }
    };

    const applyFix = (
      pos: GeolocationPosition,
      options: { isHighAccuracy: boolean }
    ) => {
      const nextLoc = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.max(10, pos.coords.accuracy || 25),
      };
      setUserLocation(nextLoc);
      setReferenceCenter([nextLoc.lat, nextLoc.lng]);
      setHasMovedForProximity(true);
      setIsLocatingUser(false);
      persistLocation(nextLoc);

      if (!hasCenteredUserRef.current) {
        hasCenteredUserRef.current = true;
        setUserFollowTick((prev) => prev + 1);
      }

      if (!hasNotifiedFreshFixRef.current) {
        hasNotifiedFreshFixRef.current = true;
        notify(
          "success",
          options.isHighAccuracy
            ? "Hassas canlı konumunuz bulundu."
            : "Konumunuz bulundu, hassas konum güncelleniyor..."
        );
      }
    };

    hasCenteredUserRef.current = false;
    hasNotifiedFreshFixRef.current = false;
    setIsTrackingUser(true);
    setIsLocatingUser(true);

    // 1) Önce localStorage'daki son konuma beklemeden odaklan
    try {
      const cachedRaw = localStorage.getItem(LAST_LOCATION_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as {
          lat: number;
          lng: number;
          accuracy?: number;
        };
        if (
          typeof cached.lat === "number" &&
          typeof cached.lng === "number" &&
          !Number.isNaN(cached.lat) &&
          !Number.isNaN(cached.lng)
        ) {
          setUserLocation({
            lat: cached.lat,
            lng: cached.lng,
            accuracy: Math.max(15, cached.accuracy || 80),
          });
          setReferenceCenter([cached.lat, cached.lng]);
          hasCenteredUserRef.current = true;
          setUserFollowTick((prev) => prev + 1);
        }
      }
    } catch {
      // önbellek okunamadıysa yoksay
    }

    // 2) Hızlı/önbellekli konum (enableHighAccuracy: false)
    navigator.geolocation.getCurrentPosition(
      (pos) => applyFix(pos, { isHighAccuracy: false }),
      () => {
        // Hızlı konum başarısızsa arka plandaki hassas watchPosition devam eder
      },
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 4000 }
    );

    // 3) Hemen ardından arka planda hassas konum takibi (enableHighAccuracy: true)
    userWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => applyFix(pos, { isHighAccuracy: true }),
      (err) => {
        if (userWatchIdRef.current !== null) {
          navigator.geolocation.clearWatch(userWatchIdRef.current);
          userWatchIdRef.current = null;
        }
        setIsTrackingUser(false);
        setIsLocatingUser(false);
        notify(
          "error",
          err.code === 1
            ? "Konum izni reddedildi (PERMISSION_DENIED). Tarayıcı ayarlarından izin verebilirsiniz."
            : err.code === 2
            ? "Konum bilgisi şu an kullanılamıyor (POSITION_UNAVAILABLE)."
            : err.code === 3
            ? "Konum isteği zaman aşımına uğradı (TIMEOUT). Tekrar deneyin."
            : "Konum alınamadı. Lütfen tekrar deneyin."
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  }, [isTrackingUser, isLocatingUser, notify]);

  const handleToggleTrafficIncidents = useCallback(async () => {
    const ttKey = getTomTomApiKey();
    if (!ttKey) {
      notify(
        "info",
        "Trafik olayları için NEXT_PUBLIC_TOMTOM_API_KEY tanımlanmalıdır."
      );
      return;
    }
    if (showTrafficIncidents) {
      setShowTrafficIncidents(false);
      return;
    }
    const items = await fetchTomTomTrafficIncidents(
      ttKey,
      AbortSignal.timeout(6000)
    );
    setTrafficIncidents(items);
    setShowTrafficIncidents(true);
    if (items.length > 0) {
      notify("info", `${items.length} aktif trafik olayı haritada gösteriliyor.`);
    } else {
      notify("info", "Şu an gösterilecek aktif trafik olayı alınamadı.");
    }
  }, [showTrafficIncidents, notify]);

  // Koyu / Açık Tema Değiştirici (localStorage kalıcı)
  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    const isCurrentlyDark = root.classList.contains("dark");
    const nextTheme = isCurrentlyDark ? "light" : "dark";
    root.classList.remove("dark", "light");
    root.classList.add(nextTheme);
    setTheme(nextTheme);
    try {
      localStorage.setItem("istanbul-rotam-theme", nextTheme);
    } catch {
      // localStorage erişilemiyorsa sessizce geç
    }
    notify(
      "info",
      nextTheme === "light"
        ? "Açık tema etkinleştirildi."
        : "Koyu tema etkinleştirildi."
    );
  }, [notify]);

  // Raylı Sistemler Ağ Haritası verisini yükle
  useEffect(() => {
    let active = true;
    fetch("/data/rail-network.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RailNetworkData | null) => {
        if (active && data) {
          setRailNetwork(mergeCatalogIntoRailNetwork(data));
        }
      })
      .catch(() => {
        // sessizce geç
      });
    return () => {
      active = false;
    };
  }, []);

  // Toplulukları yükle
  const loadCommunitiesList = useCallback(async (userId?: string | null) => {
    setIsLoadingCommunities(true);
    const list = await fetchCommunities(userId);
    setCommunities(list);
    setSelectedCommunity((prev) =>
      prev ? list.find((c) => c.id === prev.id) ?? prev : null
    );
    setIsLoadingCommunities(false);
  }, []);

  // Gönderileri Supabase'den veya yedek mockPosts'tan yükle
  const loadFeed = useCallback(async (userId?: string | null) => {
    setIsLoadingPosts(true);
    const result = await fetchLivePosts(userId);
    if (result.isLive && result.posts.length > 0) {
      setPosts(result.posts);
      setIsLiveFeed(true);
    } else {
      setPosts(
        mockPosts.map((p) => ({ ...p, comments: p.comments ?? [], isMock: true }))
      );
      setIsLiveFeed(false);
    }
    setIsLoadingPosts(false);
  }, []);

  // Auth oturumunu başlat ve dinle
  useEffect(() => {
    let mounted = true;

    async function initAuthAndFeed() {
      if (!isSupabaseConfigured) {
        if (mounted) {
          await loadFeed(null);
        }
        return;
      }

      const { data } = await supabase.auth.getSession();
      const sessionUser = data.session?.user ?? null;

      if (sessionUser && mounted) {
        let resolvedUsername =
          (sessionUser.user_metadata?.username as string | undefined) ||
          sessionUser.email?.split("@")[0] ||
          "istanbul_gezgin";

        const { data: profileRow } = await supabase
          .from("profiles")
          .select("username, role, is_banned")
          .eq("id", sessionUser.id)
          .maybeSingle();

        if (profileRow?.is_banned === true) {
          await supabase.auth.signOut();
          setCurrentUser(null);
          notify("error", "Hesabınız askıya alındı.");
          await Promise.all([loadFeed(null), loadCommunitiesList(null)]);
          return;
        }

        const deviceCheck = await checkDeviceBanned();
        if (deviceCheck.banned) {
          await supabase.auth.signOut();
          setCurrentUser(null);
          notify(
            "error",
            deviceCheck.message ||
              "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz"
          );
          await Promise.all([loadFeed(null), loadCommunitiesList(null)]);
          return;
        }

        void trackDevice(data.session?.access_token, deviceCheck.deviceHash);

        if (profileRow?.username) {
          resolvedUsername = profileRow.username;
        }

        setCurrentUser({
          id: sessionUser.id,
          email: sessionUser.email ?? "",
          username: resolvedUsername,
          role: profileRow?.role === "admin" ? "admin" : "user",
        });
        await Promise.all([
          loadFeed(sessionUser.id),
          loadCommunitiesList(sessionUser.id),
        ]);
      } else if (mounted) {
        await Promise.all([loadFeed(null), loadCommunitiesList(null)]);
      }
    }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const errParam = params.get("error");
      const oauthParam = params.get("oauth");
      if (errParam === "banned") {
        notify("error", "Hesabınız askıya alındı.");
        params.delete("error");
      } else if (errParam === "device_banned") {
        notify(
          "error",
          "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz."
        );
        params.delete("error");
      } else if (errParam === "oauth_exchange_failed") {
        notify("error", "Google ile giriş doğrulanamadı.");
        params.delete("error");
      } else if (oauthParam === "success") {
        notify("success", "Google hesabınızla giriş yapıldı.");
        params.delete("oauth");
      }
      if (errParam || oauthParam) {
        const cleanQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", cleanUrl);
      }
    }

    initAuthAndFeed();

    if (!isSupabaseConfigured) return;

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!mounted) return;
        const user = session?.user ?? null;
        if (user) {
          const fallbackName =
            (user.user_metadata?.username as string | undefined) ||
            user.email?.split("@")[0] ||
            "istanbul_gezgin";
          setCurrentUser({
            id: user.id,
            email: user.email ?? "",
            username: fallbackName,
          });
          await Promise.all([
            loadFeed(user.id),
            loadCommunitiesList(user.id),
          ]);
        } else {
          setCurrentUser(null);
          setFeedTab("community");
          setIsLiveTracking(false);
          await Promise.all([loadFeed(null), loadCommunitiesList(null)]);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadFeed, loadCommunitiesList]);

  // Seçili kullanıcı için kayıtlı yerler ve bildirimler
  useEffect(() => {
    let active = true;
    const uid = currentUser?.id ?? null;

    fetchSavedPlaces(uid).then((list) => {
      if (active) setSavedPlaces(list);
    });

    if (uid) {
      fetchNotifications(uid).then((list) => {
        if (active) setNotifications(list);
      });
    }

    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Gerçek zamanlı bildirim dinleyicisi (notifications)
  useEffect(() => {
    const uid = currentUser?.id;
    if (!isSupabaseConfigured || !uid) return;

    const channel = supabase
      .channel(`notifications-realtime-${uid}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${uid}`,
        },
        (payload) => {
          const incoming = mapNotificationRow(
            payload.new as Record<string, unknown>
          );
          setNotifications((prev) =>
            prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]
          );
          notify("info", `${incoming.title}: ${incoming.body}`);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, notify]);

  // Rozet & Katkı Puanı Hesabı (user_badges)
  const userStats = useMemo(() => {
    if (!currentUser) return null;
    const completedEventsCount = events.filter(
      (ev) => ev.creatorId === currentUser.id
    ).length;
    return computeBadgesAndPoints({
      userId: currentUser.id,
      username: currentUser.username,
      posts,
      completedEventsCount,
    });
  }, [currentUser, posts, events]);

  const leaderboard = useMemo(() => buildExplorerLeaderboard(posts), [posts]);

  useEffect(() => {
    if (!userStats || userStats.badges.length === 0) return;
    void syncUserBadgesToSupabase(userStats.badges);
  }, [userStats]);

  // Kayıtlı yerler (Ev / Okul / İş) işlemleri
  const handleAddSavedPlace = useCallback(
    async (place: Omit<SavedPlace, "id" | "userId" | "createdAt">) => {
      const { place: created } = await addSavedPlace(currentUser?.id, place);
      setSavedPlaces((prev) => [...prev, created]);
      notify("success", `"${created.label}" kayıtlı yerlerinize eklendi.`);
    },
    [currentUser?.id, notify]
  );

  const handleRemoveSavedPlace = useCallback(
    async (id: string) => {
      await removeSavedPlace(currentUser?.id, id);
      setSavedPlaces((prev) => prev.filter((p) => p.id !== id));
      notify("info", "Kayıtlı yer kaldırıldı.");
    },
    [currentUser?.id, notify]
  );

  const handleQuickRouteBetween = useCallback(
    (from: SavedPlace, to: SavedPlace) => {
      setRouteMode(true);
      setPlannerMode("transit");
      setWaypoints([
        { id: `sp-from-${from.id}-${Date.now()}`, label: from.label, lat: from.lat, lng: from.lng },
        { id: `sp-to-${to.id}-${Date.now()}`, label: to.label, lat: to.lat, lng: to.lng },
      ]);
      setMobileMode("map");
      notify("success", `${from.label} → ${to.label} rotası hesaplanıyor!`);
    },
    [notify]
  );

  const handleQuickRouteFromHere = useCallback(
    (to: SavedPlace) => {
      const originLat = userLocation?.lat ?? referenceCenter[0];
      const originLng = userLocation?.lng ?? referenceCenter[1];
      setRouteMode(true);
      setPlannerMode("transit");
      setWaypoints([
        {
          id: `sp-cur-${Date.now()}`,
          label: userLocation ? "Canlı Konumum" : "Mevcut Harita Konumu",
          lat: originLat,
          lng: originLng,
        },
        { id: `sp-to-${to.id}-${Date.now()}`, label: to.label, lat: to.lat, lng: to.lng },
      ]);
      setMobileMode("map");
      notify("success", `Buradan → ${to.label} rotası hesaplanıyor!`);
    },
    [userLocation, referenceCenter, notify]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await markAllNotificationsRead(currentUser.id);
    notify("info", "Tüm bildirimler okundu olarak işaretlendi.");
  }, [currentUser, notify]);

  const handleSelectNotification = useCallback(
    async (notif: AppNotification) => {
      if (currentUser && !notif.isRead) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        await markNotificationRead(currentUser.id, notif.id);
      }

      if (notif.targetType === "dm") {
        setDmRecipient(
          notif.targetUsername
            ? { id: notif.targetId ?? undefined, username: notif.targetUsername }
            : null
        );
        setIsDmOpen(true);
      } else if (notif.targetType === "post" && notif.targetId) {
        setFeedTab("community");
        setSelectedPostId(notif.targetId);
        setLastSelectionSource("map");
        setSelectionTick((prev) => prev + 1);
        setMobileMode("peek");
      } else if (notif.targetType === "event" || notif.targetType === "community") {
        setFeedTab("communities");
        setMobileMode("peek");
      }
    },
    [currentUser]
  );

  // Gerçek zamanlı yorum dinleyicisi
  useEffect(() => {
    if (!isSupabaseConfigured || !isLiveFeed) return;

    const channel = supabase
      .channel("public:comments-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments" },
        async () => {
          await loadFeed(currentUser?.id ?? null);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isLiveFeed, currentUser?.id, loadFeed]);

  // Seçili Grup Etkinliği Realtime Dinleyicisi (Canlı Konumlar + Lider Rota Güncelleme Bildirimi)
  useEffect(() => {
    const eventId = activeEvent?.id;
    if (!isSupabaseConfigured || !eventId) return;

    const channel = supabase
      .channel(`event-realtime-${eventId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_live_locations",
          filter: `event_id=eq.${eventId}`,
        },
        async () => {
          const fresh = await fetchEventLiveLocations(eventId);
          setLiveLocations(fresh);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "group_events",
          filter: `id=eq.${eventId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const updated = mapGroupEvent({
            id: String(row.id ?? eventId),
            community_id: String(row.community_id ?? activeEvent.communityId),
            creator_id: String(row.creator_id ?? activeEvent.creatorId),
            title: String(row.title ?? activeEvent.title),
            description:
              typeof row.description === "string" ? row.description : null,
            route_data:
              (row.route_data as EventRouteData | null | undefined) ?? null,
            status: typeof row.status === "string" ? row.status : "active",
            created_at:
              typeof row.created_at === "string"
                ? row.created_at
                : activeEvent.createdAt,
          });
          updated.creatorUsername = activeEvent.creatorUsername;

          setActiveEvent(updated);
          setEvents((prev) =>
            prev.map((ev) => (ev.id === updated.id ? updated : ev))
          );

          notify("info", "Etkinlik rotası lider tarafından güncellendi!");
          playRouteUpdateChime();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    activeEvent?.id,
    activeEvent?.communityId,
    activeEvent?.creatorId,
    activeEvent?.creatorUsername,
    activeEvent?.title,
    activeEvent?.createdAt,
    notify,
  ]);

  // Katılımcı Canlı Konum Takibi (navigator.geolocation.watchPosition -> event_live_locations)
  useEffect(() => {
    if (!isLiveTracking || !activeEvent?.id || !currentUser?.id) return;
    if (!("geolocation" in navigator)) return;

    const eventId = activeEvent.id;
    const userId = currentUser.id;
    lastLocationSyncRef.current = 0;

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastLocationSyncRef.current < 4000) return;
        lastLocationSyncRef.current = now;

        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));

        const res = await upsertEventLiveLocation(eventId, userId, lat, lng);
        if (res.ok) {
          const fresh = await fetchEventLiveLocations(eventId);
          setLiveLocations(fresh);
        }
      },
      () => {
        notify("error", "Canlı konum alınamadı. Konum iznini kontrol edin.");
        setIsLiveTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isLiveTracking, activeEvent?.id, currentUser?.id, notify]);

  // Manuel karayolu modunda OSRM / Haversine hesapla
  useEffect(() => {
    if (plannerMode !== "manual" || waypoints.length < 2) {
      return;
    }

    let cancelled = false;
    const currentKey = waypointsKey;

    fetchOsrmRoute(waypoints, vehicles).then((res) => {
      if (cancelled) return;
      setRouteResult({ key: currentKey, data: res });
      if (res.isFallback) {
        notify(
          "info",
          "OSRM sunucusu yavaş veya erişilemedi; Haversine şehir içi tahmini kullanıldı."
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [plannerMode, waypoints, vehicles, waypointsKey, notify]);

  // Sekme (Topluluk vs Günlüğüm) ve Arama/İlçe filtreleri
  const tabScopedPosts = useMemo(() => {
    if (feedTab === "diary") {
      if (!currentUser) return [];
      const mine = posts.filter((p) => p.userId === currentUser.id);
      if (diaryFilter === "public") {
        return mine.filter((p) => p.visibility === "public");
      }
      if (diaryFilter === "private") {
        return mine.filter((p) => p.visibility === "private");
      }
      if (diaryFilter === "review") {
        return mine.filter((p) => p.postType === "review");
      }
      if (diaryFilter === "route") {
        return mine.filter((p) => p.postType === "route");
      }
      return mine;
    }

    // Topluluk ve Topluluklar sekmelerinde yalnızca herkese açık gönderiler
    return posts.filter((p) => p.visibility !== "private");
  }, [posts, feedTab, diaryFilter, currentUser]);

  const communityPosts = useMemo(() => {
    if (!selectedCommunity) return [];
    return posts.filter(
      (p) => p.communityId === selectedCommunity.id && p.visibility !== "private"
    );
  }, [posts, selectedCommunity]);

  const allDistricts = useMemo(() => {
    const unique = Array.from(new Set(tabScopedPosts.map((p) => p.district)));
    return ["Tümü", ...unique];
  }, [tabScopedPosts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return tabScopedPosts.filter((post) => {
      if (feedTab === "community") {
        const matchesDistrict =
          activeDistrict === "Tümü" || post.district === activeDistrict;
        if (!matchesDistrict) return false;
      }
      if (!q) return true;
      return (
        post.title.toLocaleLowerCase("tr-TR").includes(q) ||
        post.description.toLocaleLowerCase("tr-TR").includes(q) ||
        post.district.toLocaleLowerCase("tr-TR").includes(q) ||
        post.username.toLocaleLowerCase("tr-TR").includes(q)
      );
    });
  }, [tabScopedPosts, feedTab, activeDistrict, searchQuery]);

  const filteredIettRoutes = useMemo(() => {
    const q = iettFilterCode.trim().toLocaleUpperCase("tr-TR");
    if (!q) return iettRoutes;
    return iettRoutes.filter(
      (r) =>
        r.code.toLocaleUpperCase("tr-TR").includes(q) ||
        r.name.toLocaleUpperCase("tr-TR").includes(q)
    );
  }, [iettRoutes, iettFilterCode]);

  // 300m Yakınlık Keşfi Hesabı
  const nearbyDistanceMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!hasMovedForProximity) return map;
    const [refLat, refLng] = referenceCenter;
    for (const post of filteredPosts) {
      if (post.visibility !== "public") continue;
      const d = distanceMeters(refLat, refLng, post.lat, post.lng);
      if (d <= 300) {
        map.set(post.id, d);
      }
    }
    return map;
  }, [filteredPosts, referenceCenter, hasMovedForProximity]);

  const handleViewportCenterChange = useCallback((lat: number, lng: number) => {
    setReferenceCenter([lat, lng]);
    setHasMovedForProximity(true);
  }, []);

  const handleFeedTabChange = useCallback(
    (tab: FeedTab) => {
      if (tab === "diary" && !currentUser) {
        notify("info", "Özel günlüğünüzü görmek için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return;
      }
      setFeedTab(tab);
      setActiveDistrict("Tümü");
      if (tab === "communities" && communities.length === 0) {
        void loadCommunitiesList(currentUser?.id ?? null);
      }
    },
    [currentUser, notify, communities.length, loadCommunitiesList]
  );

  // Direkt Mesajlaşma (DM) açma
  const handleMessageUser = useCallback(
    (userId: string | undefined, username: string) => {
      if (!currentUser) {
        notify("info", "Direkt mesaj göndermek için lütfen giriş yapın.");
        setIsAuthModalOpen(true);
        return;
      }
      if (userId && userId === currentUser.id) {
        notify("info", "Kendinize mesaj gönderemezsiniz.");
        return;
      }
      setDmRecipient({ id: userId, username });
      setIsDmOpen(true);
    },
    [currentUser, notify]
  );

  // Topluluk seçimi & etkinlik yükleme
  const handleSelectCommunity = useCallback(
    async (community: Community | null) => {
      setSelectedCommunity(community);
      setEvents([]);
      setActiveEvent(null);
      setLiveLocations([]);
      setIsLiveTracking(false);
      setEventDrawMode("none");
      setDraftEventWaypoints([]);
      if (!community) return;

      setIsLoadingEvents(true);
      const list = await fetchGroupEvents(community.id);
      setEvents(list);
      setIsLoadingEvents(false);
    },
    []
  );

  // Yeni Topluluk Oluşturma
  const handleCreateCommunity = useCallback(
    async (name: string, description: string): Promise<boolean> => {
      if (!currentUser) {
        notify("info", "Topluluk oluşturmak için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return false;
      }
      const res = await createCommunity(currentUser, name, description);
      if (!res.community) {
        notify("error", res.error || "Topluluk oluşturulamadı.");
        return false;
      }
      const created = res.community;
      setCommunities((prev) => [created, ...prev]);
      notify("success", `r/${created.name} topluluğu oluşturuldu!`);
      await handleSelectCommunity(created);
      return true;
    },
    [currentUser, notify, handleSelectCommunity]
  );

  // Topluluğa Katıl / Ayrıl
  const handleToggleJoinCommunity = useCallback(
    async (community: Community) => {
      if (!currentUser) {
        notify("info", "Topluluğa katılmak için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return;
      }
      const currentlyMember = Boolean(community.isMember);
      const res = await toggleCommunityMembership(
        community.id,
        currentUser.id,
        currentlyMember
      );
      if (!res.ok) {
        notify("error", res.error || "Üyelik güncellenemedi.");
        return;
      }
      const nextMember = !currentlyMember;
      const delta = nextMember ? 1 : -1;
      setCommunities((prev) =>
        prev.map((c) =>
          c.id === community.id
            ? {
                ...c,
                isMember: nextMember,
                memberCount: Math.max(0, c.memberCount + delta),
              }
            : c
        )
      );
      setSelectedCommunity((prev) =>
        prev && prev.id === community.id
          ? {
              ...prev,
              isMember: nextMember,
              memberCount: Math.max(0, prev.memberCount + delta),
            }
          : prev
      );
      notify(
        "success",
        nextMember
          ? `r/${community.name} topluluğuna katıldınız!`
          : `r/${community.name} topluluğundan ayrıldınız.`
      );
    },
    [currentUser, notify]
  );

  // Topluluk içinde yeni gönderi modalını açma
  const handleOpenNewPostForCommunity = useCallback(
    (community: Community) => {
      if (!currentUser) {
        notify("info", "Toplulukta paylaşım yapmak için lütfen giriş yapın.");
        setIsAuthModalOpen(true);
        return;
      }
      setNewPostCommunityContext({ id: community.id, name: community.name });
      setNewPostPrefill(null);
      setIsNewPostModalOpen(true);
    },
    [currentUser, notify]
  );

  // Grup Etkinliği Rota Çizimi & Düzenleme
  const handleStartEventRouteDraw = useCallback(
    (mode: "create" | "edit", event?: GroupEvent) => {
      if (!currentUser) {
        notify("info", "Etkinlik yönetmek için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return;
      }
      setRouteMode(false);
      if (mode === "edit" && event) {
        if (event.creatorId !== currentUser.id) {
          notify("error", "Sadece etkinlik lideri rotayı düzenleyebilir.");
          return;
        }
        setActiveEvent(event);
        setDraftEventWaypoints(event.routeData.waypoints ?? []);
        setEventDrawMode("edit");
        setMobileMode("map");
        notify(
          "info",
          "Rota düzenleme modu açık: Haritadan yeni durak ekleyebilir veya mevcut durakları silebilirsiniz."
        );
        return;
      }

      setDraftEventWaypoints([]);
      setEventDrawMode("create");
      setMobileMode("map");
      notify(
        "info",
        "Etkinlik rotası çizimi açık: Haritaya tıklayarak Başlangıç, Ara Duraklar ve Bitiş noktalarını işaretleyin."
      );
    },
    [currentUser, notify]
  );

  const handleCancelEventRouteDraw = useCallback(() => {
    setEventDrawMode("none");
    setDraftEventWaypoints([]);
  }, []);

  const handleMapClickForEventRoute = useCallback((lat: number, lng: number) => {
    setDraftEventWaypoints((prev) => {
      const idx = prev.length;
      const label = idx === 0 ? "Başlangıç" : `Durak ${idx}`;
      return [
        ...prev,
        {
          id: `ewp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          label,
          lat,
          lng,
        },
      ];
    });
  }, []);

  const buildEventRouteData = useCallback(
    async (wps: RouteWaypoint[]): Promise<EventRouteData> => {
      const labeled = wps.map((wp, idx) => ({
        ...wp,
        label:
          idx === 0
            ? "Başlangıç"
            : idx === wps.length - 1
            ? "Bitiş"
            : `Ara Durak ${idx}`,
      }));
      const res = await fetchOsrmRoute(labeled, ["walk"]);
      return {
        waypoints: labeled,
        coordinates: res.coordinates,
        distanceKm: res.distanceKm,
        durationMin: Math.max(1, Math.round(res.durationSeconds / 60)),
      };
    },
    []
  );

  const handleSaveNewEvent = useCallback(
    async (title: string, description: string): Promise<boolean> => {
      if (!currentUser || !selectedCommunity) return false;
      if (draftEventWaypoints.length < 2) {
        notify("error", "Haritada en az Başlangıç ve Bitiş noktası seçmelisiniz.");
        return false;
      }

      const routeData = await buildEventRouteData(draftEventWaypoints);
      const res = await createGroupEvent({
        communityId: selectedCommunity.id,
        creatorId: currentUser.id,
        creatorUsername: currentUser.username,
        title,
        description,
        routeData,
      });

      if (!res.event) {
        notify("error", res.error || "Etkinlik oluşturulamadı.");
        return false;
      }

      const created = res.event;
      setEvents((prev) => [created, ...prev]);
      setActiveEvent(created);
      setEventDrawMode("none");
      setDraftEventWaypoints([]);
      setMobileMode("map");
      notify("success", `"${created.title}" etkinliği haritada yayınlandı!`);
      return true;
    },
    [
      currentUser,
      selectedCommunity,
      draftEventWaypoints,
      buildEventRouteData,
      notify,
    ]
  );

  const handleSaveUpdatedEventRoute = useCallback(async (): Promise<boolean> => {
    if (!currentUser || !activeEvent) return false;
    if (activeEvent.creatorId !== currentUser.id) {
      notify("error", "Bu rotayı yalnızca etkinliği oluşturan lider güncelleyebilir.");
      return false;
    }
    if (draftEventWaypoints.length < 2) {
      notify("error", "Rota için en az 2 nokta seçilmelidir.");
      return false;
    }

    const routeData = await buildEventRouteData(draftEventWaypoints);
    const res = await updateGroupEventRoute(activeEvent.id, routeData);
    if (!res.ok) {
      notify("error", res.error || "Etkinlik rotası güncellenemedi.");
      return false;
    }

    const updatedEvent: GroupEvent = { ...activeEvent, routeData };
    setActiveEvent(updatedEvent);
    setEvents((prev) =>
      prev.map((ev) => (ev.id === updatedEvent.id ? updatedEvent : ev))
    );
    setEventDrawMode("none");
    setDraftEventWaypoints([]);

    // Katılımcılara notifications kaydı oluştur
    for (const loc of liveLocations) {
      if (loc.userId && loc.userId !== currentUser.id) {
        void createNotification({
          userId: loc.userId,
          type: "event_updated",
          title: "Etkinlik Rotası Güncellendi",
          body: `${updatedEvent.title} rotası lider tarafından güncellendi.`,
          targetType: "event",
          targetId: updatedEvent.id,
        });
      }
    }

    notify(
      "success",
      "Etkinlik rotası güncellendi ve tüm katılımcılara bildirim gönderildi!"
    );
    return true;
  }, [
    currentUser,
    activeEvent,
    draftEventWaypoints,
    liveLocations,
    buildEventRouteData,
    notify,
  ]);

  const handleSelectEvent = useCallback(async (event: GroupEvent | null) => {
    setActiveEvent(event);
    setIsLiveTracking(false);
    setLiveLocations([]);
    setEventDrawMode("none");
    setDraftEventWaypoints([]);
    if (!event) return;

    setMobileMode("map");
    const locs = await fetchEventLiveLocations(event.id);
    setLiveLocations(locs);
  }, []);

  const handleToggleLiveTracking = useCallback(
    async (event: GroupEvent) => {
      if (!currentUser) {
        notify("info", "Canlı konum paylaşmak için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return;
      }
      if (!("geolocation" in navigator)) {
        notify("error", "Tarayıcınız canlı konum servisini desteklemiyor.");
        return;
      }

      if (activeEvent?.id !== event.id) {
        setActiveEvent(event);
        setLiveLocations(await fetchEventLiveLocations(event.id));
        setIsLiveTracking(true);
        setMobileMode("map");
        notify("success", `"${event.title}" için canlı konum takibi açıldı!`);
        return;
      }

      const next = !isLiveTracking;
      setIsLiveTracking(next);
      if (next) {
        setMobileMode("map");
        notify("success", "Canlı konumunuz grup haritasında paylaşılıyor.");
      } else {
        notify("info", "Canlı konum paylaşımı durduruldu.");
      }
    },
    [currentUser, activeEvent?.id, isLiveTracking, notify]
  );

  const handleToggleRail = useCallback(async () => {
    if (!showRailNetwork && !railNetwork) {
      setIsLoadingRail(true);
      try {
        const res = await fetch("/data/rail-network.json");
        if (!res.ok) throw new Error("Raylı sistem ağ verisi yüklenemedi.");
        const data = (await res.json()) as RailNetworkData;
        setRailNetwork(mergeCatalogIntoRailNetwork(data));
        setShowRailNetwork(true);
      } catch {
        notify("error", "Raylı sistemler ağı yüklenirken hata oluştu.");
      } finally {
        setIsLoadingRail(false);
      }
      return;
    }
    setShowRailNetwork((prev) => !prev);
  }, [showRailNetwork, railNetwork, notify]);

  const handleToggleIett = useCallback(async () => {
    if (!showIettRoutes && iettRoutes.length === 0) {
      setIsLoadingIett(true);
      try {
        const res = await fetch("/data/iett-routes.json");
        if (!res.ok) throw new Error("İETT hat verisi yüklenemedi.");
        const data = (await res.json()) as IettRoute[];
        setIettRoutes(data);
        setShowIettRoutes(true);
        notify("success", `${data.length} İETT hat güzergahı yüklendi.`);
      } catch {
        notify("error", "İETT hat güzergahları yüklenirken hata oluştu.");
      } finally {
        setIsLoadingIett(false);
      }
      return;
    }
    setShowIettRoutes((prev) => !prev);
  }, [showIettRoutes, iettRoutes.length, notify]);

  const handleEnsureIettLoaded = useCallback(async () => {
    if (iettRoutes.length > 0 || isLoadingIett) return;
    setIsLoadingIett(true);
    try {
      const res = await fetch("/data/iett-routes.json");
      if (!res.ok) return;
      const data = (await res.json()) as IettRoute[];
      setIettRoutes(data);
    } catch {
      // Kürasyonlu hat listesi aktif kalır
    } finally {
      setIsLoadingIett(false);
    }
  }, [iettRoutes.length, isLoadingIett]);

  const handleUseCustomRouteAsEvent = useCallback(
    (title: string, eventRoute: EventRouteData) => {
      if (!currentUser) {
        notify("info", "Etkinlik rotası oluşturmak için giriş yapmalısınız.");
        setIsAuthModalOpen(true);
        return;
      }
      setRouteMode(false);
      setFeedTab("communities");
      if (communities.length === 0) {
        void loadCommunitiesList(currentUser.id);
      }
      setDraftEventWaypoints(
        eventRoute.waypoints.length >= 2
          ? eventRoute.waypoints
          : eventRoute.waypoints
      );
      setEventDrawMode("create");
      setMobileMode("peek");
      notify(
        "success",
        `"${title}" etkinlik taslağına aktarıldı. Bir topluluk seçip etkinliği kaydedebilirsiniz!`
      );
    },
    [currentUser, communities.length, loadCommunitiesList, notify]
  );

  const handleSelectFromFeed = useCallback((postId: string) => {
    setSelectedPostId(postId);
    setLastSelectionSource("feed");
    setSelectionTick((prev) => prev + 1);
    setMobileMode((prev) => (prev === "full" ? "peek" : prev));
  }, []);

  const handleSelectFromMap = useCallback((postId: string) => {
    setSelectedPostId(postId);
    setLastSelectionSource("map");
    setSelectionTick((prev) => prev + 1);
  }, []);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
    setCurrentUser(null);
    setFeedTab("community");
    notify("info", "Oturumunuz kapatıldı.");
  }, [notify]);

  const handleToggleLike = useCallback(
    async (postId: string) => {
      const targetPost = posts.find((p) => p.id === postId);
      if (!targetPost) return;

      if (!targetPost.isMock && isSupabaseConfigured) {
        if (!currentUser) {
          notify("info", "Gönderileri beğenmek için giriş yapmalısınız.");
          setIsAuthModalOpen(true);
          return;
        }

        const currentlyLiked = Boolean(
          targetPost.likedByMe || likedPostIds.has(postId)
        );

        setLikedPostIds((prev) => {
          const next = new Set(prev);
          if (currentlyLiked) next.delete(postId);
          else next.add(postId);
          return next;
        });

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  likedByMe: !currentlyLiked,
                  likes: Math.max(0, p.likes + (currentlyLiked ? -1 : 1)),
                }
              : p
          )
        );

        try {
          if (currentlyLiked) {
            const { error } = await supabase
              .from("likes")
              .delete()
              .eq("post_id", postId)
              .eq("user_id", currentUser.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from("likes")
              .insert({ post_id: postId, user_id: currentUser.id });
            if (error) throw error;
          }
        } catch {
          notify("error", "Beğeni güncellenirken veritabanı hatası oluştu.");
          await loadFeed(currentUser.id);
        }
        return;
      }

      setLikedPostIds((prev) => {
        const next = new Set(prev);
        const alreadyLiked = next.has(postId);
        if (alreadyLiked) next.delete(postId);
        else next.add(postId);

        setPosts((currentPosts) =>
          currentPosts.map((post) =>
            post.id === postId
              ? { ...post, likes: post.likes + (alreadyLiked ? -1 : 1) }
              : post
          )
        );
        return next;
      });
    },
    [posts, currentUser, likedPostIds, notify, loadFeed]
  );

  // Reddit tarzı iç içe yorum & rota puanı ekleme
  const handleAddComment = useCallback(
    async (
      postId: string,
      content: string,
      parentId: string | null = null,
      routeRating: number | null = null
    ): Promise<boolean> => {
      const targetPost = posts.find((p) => p.id === postId);
      if (!targetPost) return false;

      if (!currentUser) {
        notify("info", "Yorum veya yanıt yazmak için lütfen giriş yapın.");
        setIsAuthModalOpen(true);
        return false;
      }

      if (!targetPost.isMock && isSupabaseConfigured) {
        const { data, error } = await supabase
          .from("comments")
          .insert({
            post_id: postId,
            user_id: currentUser.id,
            content,
            comment_text: content,
            parent_id: parentId,
            upvotes: 0,
            route_rating: routeRating,
          })
          .select("id, created_at")
          .single();

        if (error) {
          notify("error", `Yorum kaydedilemedi: ${error.message}`);
          return false;
        }

        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: [
                    ...(p.comments ?? []),
                    {
                      id: data?.id ?? `c-${Date.now()}`,
                      postId,
                      userId: currentUser.id,
                      username: currentUser.username,
                      content,
                      parentId,
                      upvotes: 0,
                      routeRating,
                      createdAt: formatRelativeDate(data?.created_at),
                    },
                  ],
                }
              : p
          )
        );
        notify("success", parentId ? "Yanıtınız eklendi." : "Yorumunuz eklendi.");
        if (targetPost.userId && targetPost.userId !== currentUser.id) {
          void createNotification({
            userId: targetPost.userId,
            type: parentId ? "reply" : "comment",
            title: parentId
              ? `@${currentUser.username} yanıt verdi`
              : `@${currentUser.username} yorum yaptı`,
            body: `${targetPost.title}: ${content.slice(0, 80)}`,
            targetType: "post",
            targetId: targetPost.id,
          });
        }
        return true;
      }

      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: [
                  ...(p.comments ?? []),
                  {
                    id: `local-c-${Date.now()}`,
                    postId,
                    userId: currentUser.id,
                    username: currentUser.username,
                    content,
                    parentId,
                    upvotes: 0,
                    routeRating,
                    createdAt: "Az önce",
                  },
                ],
              }
            : p
        )
      );
      notify("success", parentId ? "Yanıtınız eklendi." : "Yorumunuz eklendi.");
      return true;
    },
    [posts, currentUser, notify]
  );

  // Yorum yukarı oy (Upvote)
  const handleUpvoteComment = useCallback(
    async (postId: string, commentId: string) => {
      const targetPost = posts.find((p) => p.id === postId);
      const targetComment = targetPost?.comments?.find(
        (c) => c.id === commentId
      );
      if (!targetPost || !targetComment) return;

      const alreadyUpvoted = upvotedCommentIds.has(commentId);
      const delta = alreadyUpvoted ? -1 : 1;
      const nextUpvotes = Math.max(0, targetComment.upvotes + delta);

      setUpvotedCommentIds((prev) => {
        const next = new Set(prev);
        if (alreadyUpvoted) next.delete(commentId);
        else next.add(commentId);
        return next;
      });

      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: (p.comments ?? []).map((c) =>
                  c.id === commentId ? { ...c, upvotes: nextUpvotes } : c
                ),
              }
            : p
        )
      );

      if (!targetPost.isMock && isSupabaseConfigured) {
        const { error } = await supabase
          .from("comments")
          .update({ upvotes: nextUpvotes })
          .eq("id", commentId);
        if (error) {
          notify("error", "Oy güncellenemedi.");
        }
      }
    },
    [posts, upvotedCommentIds, notify]
  );

  // Çoklu Medya, Görünürlük & Değerlendirme ile Gönderi Oluşturma
  const handleCreatePost = useCallback(
    async (payload: NewPostPayload): Promise<boolean> => {
      if (!currentUser) {
        notify("error", "Gönderi paylaşmak için giriş yapmalısınız.");
        return false;
      }

      const uploadedUrls: string[] = [];
      const uploadedTypes: MediaKind[] = [];

      if (payload.mediaFiles && payload.mediaFiles.length > 0) {
        for (const file of payload.mediaFiles) {
          const uploadRes = await uploadPostMedia(file, currentUser.id);
          if (!uploadRes.publicUrl) {
            notify(
              "error",
              `Medya yüklenemedi: ${uploadRes.error || "Storage hatası"}`
            );
            return false;
          }
          uploadedUrls.push(uploadRes.publicUrl);
          uploadedTypes.push(uploadRes.mediaType);
        }
      }

      const firstImageIndex = uploadedTypes.indexOf("image");
      const finalImageUrl =
        firstImageIndex >= 0
          ? uploadedUrls[firstImageIndex]
          : payload.imageUrl || "/images/places/default.svg";

      const { data: inserted, error } = await supabase
        .from("posts")
        .insert({
          user_id: currentUser.id,
          title: payload.title,
          description: payload.description,
          district: payload.district,
          image_url: finalImageUrl,
          media_urls: uploadedUrls,
          media_types: uploadedTypes,
          latitude: payload.lat,
          longitude: payload.lng,
          transit_hint: payload.transitTip ?? null,
          visibility: payload.visibility,
          post_type: payload.postType,
          pros: payload.pros ?? [],
          cons: payload.cons ?? [],
          rating: payload.rating ?? null,
          route_data: payload.routeData ?? null,
          community_id: payload.communityId ?? null,
        })
        .select("id, created_at")
        .single();

      if (error) {
        notify("error", `Gönderi kaydedilemedi: ${error.message}`);
        return false;
      }

      const createdPost: PlacePost = {
        id: inserted?.id ?? `post-${Date.now()}`,
        userId: currentUser.id,
        title: payload.title,
        description: payload.description,
        district: payload.district,
        imageUrl: finalImageUrl,
        mediaUrls: uploadedUrls.length > 0 ? uploadedUrls : [finalImageUrl],
        mediaTypes:
          uploadedTypes.length > 0 ? uploadedTypes : ["image"],
        lat: payload.lat,
        lng: payload.lng,
        username: currentUser.username,
        likes: 0,
        likedByMe: false,
        comments: [],
        createdAt: formatRelativeDate(inserted?.created_at),
        transitTip: payload.transitTip,
        visibility: payload.visibility,
        postType: payload.postType,
        pros: payload.pros ?? [],
        cons: payload.cons ?? [],
        rating: payload.rating ?? null,
        routeData: payload.routeData ?? null,
        communityId: payload.communityId ?? null,
        isMock: false,
      };

      setPosts((prev) =>
        isLiveFeed ? [createdPost, ...prev] : [createdPost]
      );
      setIsLiveFeed(true);
      if (payload.visibility === "private") {
        setFeedTab("diary");
      }
      setActiveDistrict("Tümü");
      setSearchQuery("");
      setSelectedPostId(createdPost.id);
      setLastSelectionSource("feed");
      setSelectionTick((prev) => prev + 1);
      setNewPostPrefill(null);
      setNewPostCommunityContext(null);

      notify(
        "success",
        payload.visibility === "private"
          ? "Anınız özel günlüğünüze kaydedildi!"
          : payload.communityId
          ? "Paylaşımınız topluluk akışına ve haritaya eklendi!"
          : "Paylaşımınız topluluk haritasına eklendi!"
      );
      return true;
    },
    [currentUser, isLiveFeed, notify]
  );

  // Rota Paylaşımı (post_type: 'route')
  const handleShareRoute = useCallback(
    async ({
      title,
      description,
      visibility,
      routeData: sharedRoute,
    }: {
      title: string;
      description: string;
      visibility: PostVisibility;
      routeData: SharedRouteData;
    }): Promise<boolean> => {
      if (!currentUser) {
        notify("info", "Rotayı paylaşmak için lütfen giriş yapın.");
        setIsAuthModalOpen(true);
        return false;
      }
      const origin = sharedRoute.waypoints[0];
      if (!origin) return false;

      return handleCreatePost({
        title,
        description,
        district: "İstanbul Rota",
        imageUrl: "/images/places/default.svg",
        lat: origin.lat,
        lng: origin.lng,
        username: currentUser.username,
        transitTip:
          sharedRoute.usedLineCodes.length > 0
            ? `${sharedRoute.usedLineCodes.join(" → ")} · ${sharedRoute.totalDurationMin} dk`
            : undefined,
        visibility,
        postType: "route",
        routeData: sharedRoute,
      });
    },
    [currentUser, handleCreatePost, notify]
  );

  // Paylaşılan Rotayı Haritada Açma
  const handleLoadSharedRoute = useCallback(
    (sharedRoute: SharedRouteData, title: string) => {
      setRouteMode(true);
      setPlannerMode("transit");
      setWaypoints(sharedRoute.waypoints);
      setCardType(sharedRoute.cardType || "tam");
      setMobileMode("map");
      notify("info", `"${title}" haritada rota rehberine yüklendi.`);
    },
    [notify]
  );

  const handleOpenNewPost = useCallback(() => {
    if (!currentUser) {
      notify("info", "Deneyim paylaşmak için lütfen giriş yapın.");
      setIsAuthModalOpen(true);
      return;
    }
    setNewPostCommunityContext(null);
    setNewPostPrefill(null);
    setIsNewPostModalOpen(true);
  }, [currentUser, notify]);

  const handleAddWaypointFromMap = useCallback((lat: number, lng: number) => {
    setWaypoints((prev) => {
      const nextIndex = prev.length;
      const label =
        nextIndex === 0
          ? `Başlangıç (${lat.toFixed(4)}, ${lng.toFixed(4)})`
          : `Nokta ${nextIndex} (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      return [
        ...prev,
        {
          id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          label,
          lat,
          lng,
        },
      ];
    });
  }, []);

  const handleSetOriginPreset = useCallback(
    (hub: { label: string; lat: number; lng: number }) => {
      setWaypoints((prev) => [
        {
          id: `wp-hub-${Date.now()}`,
          label: hub.label,
          lat: hub.lat,
          lng: hub.lng,
        },
        ...prev,
      ]);
    },
    []
  );

  const handleUseCurrentLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      notify("error", "Tarayıcınız konum servisini desteklemiyor.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setReferenceCenter([lat, lng]);
        setHasMovedForProximity(true);
        setWaypoints((prev) => [
          {
            id: `wp-gps-${Date.now()}`,
            label: "Mevcut Konumum",
            lat,
            lng,
          },
          ...prev,
        ]);
        notify("success", "Mevcut konumunuz başlangıç noktası olarak eklendi.");
      },
      () => {
        notify(
          "error",
          "Konum izni alınamadı. Haritadan veya semt listesinden seçebilirsiniz."
        );
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [notify]);

  const handleRouteToPost = useCallback(
    (post: PlacePost) => {
      setRouteMode(true);
      setPlannerMode("transit");
      setMobileMode("map");
      setWaypoints((prev) => {
        const dest: RouteWaypoint = {
          id: `wp-post-${post.id}-${Date.now()}`,
          label: `${post.title} (${post.district})`,
          lat: post.lat,
          lng: post.lng,
        };
        if (prev.length === 0) {
          return [dest];
        }
        if (prev.length === 1) {
          return [prev[0], dest];
        }
        return [...prev.slice(0, -1), dest];
      });
      notify(
        "info",
        `"${post.title}" varış noktası olarak rota rehberine eklendi.`
      );
    },
    [notify]
  );

  const handleSelectNominatimPlace = useCallback((place: NominatimPlace) => {
    setSearchedPlace(place);
    setSearchTick((prev) => prev + 1);
    setMobileMode("map");
  }, []);

  const handleAddPostAtLocation = useCallback(
    (place: NominatimPlace) => {
      if (!currentUser) {
        notify("info", "Deneyim eklemek için lütfen giriş yapın.");
        setIsAuthModalOpen(true);
        return;
      }
      setNewPostPrefill({
        lat: place.lat,
        lng: place.lng,
        title: place.name,
      });
      setIsNewPostModalOpen(true);
    },
    [currentUser, notify]
  );

  const handleAddWaypointFromPlace = useCallback(
    (place: NominatimPlace) => {
      setRouteMode(true);
      setWaypoints((prev) => [
        ...prev,
        {
          id: `wp-search-${Date.now()}`,
          label: place.name,
          lat: place.lat,
          lng: place.lng,
        },
      ]);
      notify("success", `"${place.name}" rota noktası olarak eklendi.`);
    },
    [notify]
  );

  const handleRegisterResetView = useCallback((fn: () => void) => {
    resetMapViewRef.current = fn;
  }, []);

  const activeLineCount =
    railNetwork?.lines.filter((l) => l.status === "active").length ?? 0;
  const constructionLineCount =
    railNetwork?.lines.filter((l) => l.status === "construction").length ?? 0;

  const nearbyCount = nearbyDistanceMap.size;

  const drawerHeightClass =
    mobileMode === "full"
      ? "h-[82dvh]"
      : mobileMode === "peek"
      ? "h-[45dvh]"
      : "h-[64px]";

  return (
    <div
      className={`relative h-dvh w-screen overflow-hidden bg-[#F5F7FA] text-slate-900 lg:flex dark:bg-[#0B1220] dark:text-slate-100 ${
        isDraggingSplit ? "select-none" : ""
      }`}
    >
      {/* Sol Panel (Masaüstünde Sürüklenebilir & Daraltılabilir) - Kaydırılabilir Sosyal Akış, Topluluklar & Günlüğüm */}
      <div
        style={isSidebarOpen ? { width: `${sidebarWidth}px` } : { width: "0px" }}
        className={`relative hidden h-full shrink-0 border-r border-slate-200 lg:block dark:border-slate-800/90 ${
          isDraggingSplit ? "" : "transition-[width] duration-200"
        } ${isSidebarOpen ? "" : "overflow-hidden border-r-0"}`}
      >
        {isSidebarOpen && (
        <FeedSidebar
          posts={filteredPosts}
          isLoading={isLoadingPosts}
          isLiveFeed={isLiveFeed}
          currentUser={currentUser}
          feedTab={feedTab}
          diaryFilter={diaryFilter}
          nearbyDistanceMap={nearbyDistanceMap}
          allDistricts={allDistricts}
          activeDistrict={activeDistrict}
          searchQuery={searchQuery}
          selectedPostId={selectedPostId}
          lastSelectionSource={lastSelectionSource}
          likedPostIds={likedPostIds}
          upvotedCommentIds={upvotedCommentIds}
          communities={communities}
          selectedCommunity={selectedCommunity}
          communityPosts={communityPosts}
          events={events}
          activeEvent={activeEvent}
          liveLocations={liveLocations}
          isLiveTracking={isLiveTracking}
          eventDrawMode={eventDrawMode}
          draftEventWaypoints={draftEventWaypoints}
          isLoadingCommunities={isLoadingCommunities}
          isLoadingEvents={isLoadingEvents}
          onFeedTabChange={handleFeedTabChange}
          onDiaryFilterChange={setDiaryFilter}
          onDistrictChange={setActiveDistrict}
          onSearchChange={setSearchQuery}
          onSelectPost={handleSelectFromFeed}
          onToggleLike={handleToggleLike}
          onAddComment={handleAddComment}
          onUpvoteComment={handleUpvoteComment}
          onRouteToPost={handleRouteToPost}
          onLoadSharedRoute={handleLoadSharedRoute}
          onMessageUser={handleMessageUser}
          onSelectCommunity={handleSelectCommunity}
          onCreateCommunity={handleCreateCommunity}
          onToggleJoinCommunity={handleToggleJoinCommunity}
          onOpenNewPostForCommunity={handleOpenNewPostForCommunity}
          onStartEventRouteDraw={handleStartEventRouteDraw}
          onCancelEventRouteDraw={handleCancelEventRouteDraw}
          onRemoveDraftWaypoint={(id) =>
            setDraftEventWaypoints((prev) => prev.filter((wp) => wp.id !== id))
          }
          onClearDraftWaypoints={() => setDraftEventWaypoints([])}
          onSaveNewEvent={handleSaveNewEvent}
          onSaveUpdatedEventRoute={handleSaveUpdatedEventRoute}
          onSelectEvent={handleSelectEvent}
          onToggleLiveTracking={handleToggleLiveTracking}
          savedPlaces={savedPlaces}
          userStats={userStats}
          leaderboard={leaderboard}
          onAddSavedPlace={handleAddSavedPlace}
          onRemoveSavedPlace={handleRemoveSavedPlace}
          onQuickRouteBetween={handleQuickRouteBetween}
          onQuickRouteFromHere={handleQuickRouteFromHere}
          onSelectCollection={handleSelectCollection}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onSignOut={handleSignOut}
        />
        )}
      </div>

      {/* 6px Dikey Sürüklenebilir Split Tutamacı (Masaüstü lg+) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Sol panel genişliğini ayarla"
        title="Sürükleyerek genişliği ayarla · Çift tık: varsayılan (380px)"
        onPointerDown={handleSplitPointerDown}
        onPointerMove={handleSplitPointerMove}
        onPointerUp={handleSplitPointerUp}
        onPointerCancel={handleSplitPointerUp}
        onDoubleClick={handleSplitDoubleClick}
        className={`group hidden h-full w-[6px] shrink-0 cursor-col-resize items-center justify-center bg-[#E6ECF2] transition-colors hover:bg-[#0F2942]/30 active:bg-[#D97706]/60 lg:flex dark:bg-slate-900 dark:hover:bg-[#D97706]/50 ${
          isDraggingSplit ? "bg-[#D97706]/60" : ""
        }`}
      >
        <span className="h-12 w-[2px] rounded-full bg-[#0F2942]/35 transition-colors group-hover:bg-[#0F2942] dark:bg-slate-600 dark:group-hover:bg-[#D97706]" />
      </div>

      {/* Sağ Panel (Masaüstünde Dinamik Genişlik, Mobilde Tam Ekran) - TomTom İnteraktif Harita */}
      <main className="relative h-full min-w-0 flex-1">
        {/* Masaüstü Sol Panel Daralt / Genişlet (< / >) Butonu */}
        <button
          type="button"
          onClick={() => {
            setIsSidebarOpen((prev) => !prev);
            setMapResizeTick((prev) => prev + 1);
          }}
          title={isSidebarOpen ? "Paneli Gizle" : "Paneli Genişlet"}
          aria-label={isSidebarOpen ? "Paneli gizle" : "Paneli genişlet"}
          className="hidden h-12 w-6 items-center justify-center rounded-r-xl border border-l-0 border-slate-200 bg-white/95 text-[#0F2942] shadow-md backdrop-blur-md transition-colors hover:bg-[#0F2942] hover:text-white lg:flex lg:absolute lg:left-0 lg:top-1/2 lg:z-[1040] lg:-translate-y-1/2 dark:border-slate-700/80 dark:bg-[#0B1220]/90 dark:text-slate-200 dark:hover:bg-[#D97706] dark:hover:text-white"
        >
          {isSidebarOpen ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>

        <DynamicIstanbulMap
          posts={filteredPosts}
          selectedPostId={selectedPostId}
          selectionTick={selectionTick}
          railNetwork={railNetwork}
          showRailNetwork={showRailNetwork}
          showConstructionLines={showConstructionLines}
          showTraffic={showTraffic}
          basemapId={basemapId}
          showTrafficIncidents={showTrafficIncidents}
          trafficIncidents={trafficIncidents}
          userLocation={userLocation}
          isTrackingUser={isTrackingUser}
          isLocatingUser={isLocatingUser}
          userFollowTick={userFollowTick}
          theme={theme}
          focusedLine={focusedLine}
          focusLineTick={focusLineTick}
          iettRoutes={filteredIettRoutes}
          showIettRoutes={showIettRoutes}
          routeMode={routeMode}
          plannerMode={plannerMode}
          waypoints={waypoints}
          transitItinerary={transitItinerary}
          customRouteSteps={customSteps}
          routeData={routeData}
          activeEvent={activeEvent}
          eventDrawMode={eventDrawMode}
          draftEventWaypoints={draftEventWaypoints}
          liveLocations={liveLocations}
          searchedPlace={searchedPlace}
          searchTick={searchTick}
          onSelectPost={handleSelectFromMap}
          onMapClickForRoute={handleAddWaypointFromMap}
          onMapClickForEventRoute={handleMapClickForEventRoute}
          onAddPostAtLocation={handleAddPostAtLocation}
          onAddWaypointFromPlace={handleAddWaypointFromPlace}
          onConstructionNotice={(name) =>
            notify("info", `${name}: Yapımı Devam Ediyor (Henüz Açılmadı).`)
          }
          onViewportCenterChange={handleViewportCenterChange}
          onResetViewRef={handleRegisterResetView}
          onLocateMe={handleToggleUserLocationTracking}
          mapResizeTick={mapResizeTick}
          onAddPostAtIncident={(inc) => {
            if (!currentUser) {
              notify("info", "Anı veya yorum eklemek için lütfen giriş yapın.");
              setIsAuthModalOpen(true);
              return;
            }
            setNewPostPrefill({
              lat: inc.lat,
              lng: inc.lng,
              title: inc.title,
            });
            setIsNewPostModalOpen(true);
          }}
          onRouteFromUserLocation={() => {
            if (!userLocation) return;
            setRouteMode(true);
            setPlannerMode("transit");
            setWaypoints([
              {
                id: `wp-live-${Date.now()}`,
                label: "Canlı Konumum",
                lat: userLocation.lat,
                lng: userLocation.lng,
              },
            ]);
            notify(
              "info",
              "Canlı konumunuz başlangıç (A) seçildi. Varış noktasını seçin."
            );
          }}
          onTrafficError={() => {
            setShowTraffic(false);
            notify(
              "info",
              "Canlı trafik katmanı şu an kullanılamıyor; harita trafik olmadan gösteriliyor."
            );
          }}
          onTopoFallback={(reason) => {
            setBasemapId("voyager");
            setTheme("light");
            if (typeof document !== "undefined") {
              document.documentElement.classList.remove("dark");
            }
            try {
              localStorage.setItem(BASEMAP_STORAGE_KEY, "voyager");
              localStorage.setItem("istanbul-rotam-theme", "light");
            } catch {
              // yoksay
            }
            notify("info", reason);
          }}
          layersFab={
            <LayerControl
              compactFab
              basemapId={basemapId}
              onBasemapChange={handleBasemapChange}
              hasTomTomKey={hasTomTomKey}
              showTraffic={showTraffic}
              showTrafficIncidents={showTrafficIncidents}
              incidentCount={trafficIncidents.length}
              showRailNetwork={showRailNetwork}
              showConstructionLines={showConstructionLines}
              showIettRoutes={showIettRoutes}
              isLoadingRail={isLoadingRail}
              isLoadingIett={isLoadingIett}
              railStationCount={railNetwork?.stations.length ?? 0}
              activeLineCount={activeLineCount}
              constructionLineCount={constructionLineCount}
              iettCount={iettRoutes.length}
              iettFilterCode={iettFilterCode}
              onToggleTraffic={() => {
                if (!hasTomTomKey) {
                  notify(
                    "info",
                    "Canlı trafik katmanı için NEXT_PUBLIC_TOMTOM_API_KEY tanımlanmalıdır."
                  );
                  return;
                }
                setShowTraffic((prev) => !prev);
              }}
              onToggleTrafficIncidents={() => {
                void handleToggleTrafficIncidents();
              }}
              onToggleRail={handleToggleRail}
              onToggleConstruction={() =>
                setShowConstructionLines((prev) => !prev)
              }
              onToggleIett={handleToggleIett}
              onIettFilterChange={setIettFilterCode}
            />
          }
        />

        {/* Sade Üst Araç Çubuğu: Arama + Rota Oluştur + Paylaş + Kompakt İkon Menüsü */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col gap-2 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            {/* Sol: TomTom Akıllı Arama Çubuğu */}
            <div className="pointer-events-auto min-w-0 flex-1 max-w-sm">
              <LocationSearch
                railStations={railNetwork?.stations}
                savedPlaces={savedPlaces}
                onSelectPlace={handleSelectNominatimPlace}
                onError={(msg) => notify("error", msg)}
              />
            </div>

            {/* Orta/Sağ: Rota Oluştur, + Paylaş, Bildirim, Araçlar, Profil */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setRouteMode((prev) => !prev);
                  if (!routeMode) {
                    setMobileMode("map");
                    notify(
                      "info",
                      "Rota modu açık: Haritadan nokta seçin veya Kendim Oluştur sekmesini kullanın."
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-md transition-all active:scale-[0.98] sm:px-3.5 ${
                  routeMode
                    ? "bg-[#E11D48] text-white ring-1 ring-rose-400/50"
                    : "bg-[#0F2942] text-white ring-1 ring-white/20 hover:bg-[#173a5c] dark:bg-white/95 dark:text-[#0F2942] dark:hover:bg-white"
                }`}
              >
                <RouteIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Rota Oluştur</span>
              </button>

              <button
                type="button"
                onClick={handleOpenNewPost}
                className="inline-flex items-center gap-1 rounded-2xl bg-[#D97706] px-3 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-amber-700/20 backdrop-blur-md transition-all hover:bg-[#B45309] active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Paylaş</span>
              </button>

              {currentUser && (
                <NotificationCenter
                  notifications={notifications}
                  onMarkAllRead={() => {
                    void handleMarkAllNotificationsRead();
                  }}
                  onSelectNotification={(n) => {
                    void handleSelectNotification(n);
                  }}
                />
              )}

              {/* Her zaman görünür Katmanlar Butonu (6 Harita Modu + Overlay) */}
              <div className="relative z-[1200]">
                <LayerControl
                  basemapId={basemapId}
                  onBasemapChange={handleBasemapChange}
                  hasTomTomKey={hasTomTomKey}
                  showTraffic={showTraffic}
                  showTrafficIncidents={showTrafficIncidents}
                  incidentCount={trafficIncidents.length}
                  showRailNetwork={showRailNetwork}
                  showConstructionLines={showConstructionLines}
                  showIettRoutes={showIettRoutes}
                  isLoadingRail={isLoadingRail}
                  isLoadingIett={isLoadingIett}
                  railStationCount={railNetwork?.stations.length ?? 0}
                  activeLineCount={activeLineCount}
                  constructionLineCount={constructionLineCount}
                  iettCount={iettRoutes.length}
                  iettFilterCode={iettFilterCode}
                  onToggleTraffic={() => {
                    if (!hasTomTomKey) {
                      notify(
                        "info",
                        "Canlı trafik katmanı için NEXT_PUBLIC_TOMTOM_API_KEY tanımlanmalıdır."
                      );
                      return;
                    }
                    setShowTraffic((prev) => !prev);
                  }}
                  onToggleTrafficIncidents={() => {
                    void handleToggleTrafficIncidents();
                  }}
                  onToggleRail={handleToggleRail}
                  onToggleConstruction={() =>
                    setShowConstructionLines((prev) => !prev)
                  }
                  onToggleIett={handleToggleIett}
                  onIettFilterChange={setIettFilterCode}
                />
              </div>

              {/* Araçlar / Menü Açılır Butonu (DM, Tarife, Tema) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsToolsMenuOpen((prev) => !prev)}
                  title="Araçlar ve Menü"
                  aria-label="Araçlar menüsü"
                  aria-expanded={isToolsMenuOpen}
                  className="inline-flex h-9 items-center gap-1 rounded-2xl border border-white/40 bg-white/85 px-2.5 text-xs font-semibold text-[#0F2942] shadow-lg backdrop-blur-md transition-colors hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100"
                >
                  <MoreHorizontal className="h-4 w-4" />
                  <span className="hidden md:inline">Araçlar</span>
                </button>

                {isToolsMenuOpen && (
                  <div className="absolute right-0 top-11 z-[1150] w-52 overflow-hidden rounded-2xl border border-white/40 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-[#0B1220]/95">
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        if (!currentUser) {
                          notify("info", "Direkt mesajları açmak için giriş yapın.");
                          setIsAuthModalOpen(true);
                          return;
                        }
                        setDmRecipient(null);
                        setIsDmOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/80"
                    >
                      <MessageSquare className="h-4 w-4 text-[#0F2942] dark:text-sky-300" />
                      <span>Mesajlar (DM)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsFareModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/80"
                    >
                      <CreditCard className="h-4 w-4 text-[#D97706]" />
                      <span>Tarife &amp; Bütçe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        handleToggleTheme();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/80"
                    >
                      <Sun className="hidden h-4 w-4 text-amber-400 dark:inline" />
                      <Moon className="inline h-4 w-4 text-[#0F2942] dark:hidden" />
                      <span className="dark:hidden">Koyu Tema</span>
                      <span className="hidden dark:inline">Açık Tema</span>
                    </button>
                    {currentUser?.role === "admin" && (
                      <Link
                        href="/admin"
                        onClick={() => setIsToolsMenuOpen(false)}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2 pt-2.5 text-left text-xs font-semibold text-[#E11D48] transition-colors hover:bg-rose-500/10 dark:border-slate-800"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Yönetim Paneli</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    handleFeedTabChange("diary");
                    setIsSidebarOpen(true);
                    setMobileMode("peek");
                  }}
                  title={`Profilim (@${currentUser.username})`}
                  aria-label="Profil"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-white/40 bg-white/85 text-[#0F2942] shadow-lg backdrop-blur-md transition-colors hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-white"
                >
                  <UserCheck className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  title="Giriş Yap / Kayıt Ol"
                  aria-label="Giriş yap"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-white/40 bg-white/85 text-[#0F2942] shadow-lg backdrop-blur-md transition-colors hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-slate-100"
                >
                  <LogIn className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Harita Üstü 300m Yakınlık Keşfi Rozeti (Tek, Zarif Cam Hap) */}
          {nearbyCount > 0 && feedTab === "community" && (
            <div className="pointer-events-auto self-start rounded-full border border-white/40 bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 shadow-lg backdrop-blur-md dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5">
                <Radar className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  Bu bölgede (300m içinde) {nearbyCount} açık topluluk anısı bulundu
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Yüzen Rota Planlayıcı Paneli (Sol Alt) */}
        {routeMode && (
          <div className="pointer-events-none absolute bottom-20 left-3 z-[1040] sm:bottom-4 sm:left-4">
            <RoutePlanner
              isOpen={routeMode}
              plannerMode={plannerMode}
              waypoints={waypoints}
              transitItinerary={transitItinerary}
              transitAlternatives={transitAlternatives}
              selectedAltId={selectedAltId}
              routeData={routeData}
              isCalculating={isCalculatingRoute}
              cardType={cardType}
              metrobusTierId={metrobusTierId}
              vehicles={vehicles}
              railNetwork={railNetwork}
              iettRoutes={iettRoutes}
              isLoadingIett={isLoadingIett}
              showTraffic={showTraffic}
              username={currentUser?.username}
              customSteps={customSteps}
              savedAlternatives={savedAlternatives}
              onNotify={(type, text) => notify(type, text)}
              onModeChange={setPlannerMode}
              onClose={() => setRouteMode(false)}
              onCardTypeChange={setCardType}
              onMetrobusTierChange={setMetrobusTierId}
              onAddVehicle={(v) => setVehicles((prev) => [...prev, v])}
              onRemoveVehicleAt={(idx) =>
                setVehicles((prev) => prev.filter((_, i) => i !== idx))
              }
              onRemoveWaypoint={(id) =>
                setWaypoints((prev) => prev.filter((wp) => wp.id !== id))
              }
              onClearWaypoints={() => {
                setWaypoints([]);
                setRouteResult(null);
              }}
              onSwapWaypoints={() =>
                setWaypoints((prev) => [...prev].reverse())
              }
              onSetOriginPreset={handleSetOriginPreset}
              onUseCurrentLocation={handleUseCurrentLocation}
              onCustomStepsChange={setCustomSteps}
              onSavedAlternativesChange={setSavedAlternatives}
              onEnsureIettLoaded={() => {
                void handleEnsureIettLoaded();
              }}
              onSelectAlt={setSelectedAltId}
              onCopyRouteLink={() => {
                void handleCopyRouteLink();
              }}
              onUseAsEventRoute={handleUseCustomRouteAsEvent}
              onShareRoute={handleShareRoute}
            />
          </div>
        )}

        {/* Seçilen Arama Konumu Mini Bilgi Kartı */}
        {searchedPlace && !routeMode && (
          <div className="pointer-events-auto absolute bottom-20 left-3 right-16 z-[1040] mx-auto max-w-md rounded-2xl border border-white/40 bg-white/85 p-3.5 shadow-lg backdrop-blur-md sm:bottom-5 sm:left-4 sm:right-auto sm:mx-0 sm:w-[350px] dark:border-slate-700/70 dark:bg-slate-900/80">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#0F2942] dark:text-white">
                  {searchedPlace.name}
                </p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {searchedPlace.displayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchedPlace(null)}
                aria-label="Bilgi kartını kapat"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {nearestStopInfo && (
              <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-[#0F2942]/8 px-2.5 py-1.5 text-[11px] text-[#0F2942] dark:bg-white/10 dark:text-sky-200">
                <TrainFront className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                <span className="truncate">
                  En yakın durak: <strong>{nearestStopInfo.name}</strong>
                </span>
                <span className="ml-auto shrink-0 font-mono text-[10px] font-semibold">
                  {nearestStopInfo.distText} · ~{nearestStopInfo.walkMin} dk
                </span>
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleAddWaypointFromPlace(searchedPlace)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0F2942] px-2 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-[#173a5c]"
              >
                <RouteIcon className="h-3 w-3" />
                <span>Rota Çiz</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleAddSavedPlace({
                    label: searchedPlace.name,
                    icon: "star",
                    lat: searchedPlace.lat,
                    lng: searchedPlace.lng,
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#D97706]/40 bg-[#D97706]/10 px-2 py-1.5 text-[11px] font-semibold text-[#B45309] hover:bg-[#D97706]/20 dark:text-amber-300"
              >
                <Star className="h-3 w-3" />
                <span>Favorile</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddPostAtLocation(searchedPlace)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300/80 bg-white/80 px-2 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
              >
                <Plus className="h-3 w-3" />
                <span>Anı Paylaş</span>
              </button>
            </div>
          </div>
        )}

        {/* Sağ Alt: Raylı Sistemler Ağ Haritası Lejantı (FAB butonlarının solunda) */}
        <div className="pointer-events-none absolute bottom-20 right-16 z-[1030] sm:bottom-5 sm:right-[4.5rem]">
          <RailLegend
            lines={railNetwork?.lines ?? []}
            showRailNetwork={showRailNetwork}
            showConstructionLines={showConstructionLines}
            onFocusLine={(line) => {
              setFocusedLine(line);
              setFocusLineTick((prev) => prev + 1);
            }}
          />
        </div>
      </main>

      {/* Mobil Alt Çekmece / Sekme Yapısı */}
      <section
        aria-label="Mobil sosyal akış çekmecesi"
        className={`fixed inset-x-0 bottom-14 z-[1050] flex flex-col overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white/95 shadow-[0_-16px_40px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-all duration-300 md:bottom-0 lg:hidden dark:border-slate-800 dark:bg-slate-950/95 dark:shadow-[0_-16px_40px_rgba(0,0,0,0.65)] ${drawerHeightClass}`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() =>
              setMobileMode((prev) =>
                prev === "map" ? "peek" : prev === "peek" ? "full" : "map"
              )
            }
            className="flex items-center gap-2 text-left"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:text-teal-300">
              {mobileMode === "full" ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {feedTab === "diary"
                  ? `Günlüğüm (${filteredPosts.length})`
                  : feedTab === "communities"
                  ? `Topluluklar (${communities.length})`
                  : `Deneyim Akışı (${filteredPosts.length})`}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {mobileMode === "map"
                  ? "Akışı açmak için dokunun"
                  : mobileMode === "peek"
                  ? "Tam ekran akış için yükseltin"
                  : "Haritaya dönmek için küçültün"}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMobileMode("map")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mobileMode === "map"
                  ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <MapIcon className="h-3 w-3" />
              Harita
            </button>
            <button
              type="button"
              onClick={() =>
                setMobileMode((prev) => (prev === "full" ? "peek" : "full"))
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                mobileMode !== "map"
                  ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Layers className="h-3 w-3" />
              Akış
            </button>
          </div>
        </div>

        {mobileMode !== "map" && (
          <div className="min-h-0 flex-1 overflow-hidden">
            <FeedSidebar
              posts={filteredPosts}
              isLoading={isLoadingPosts}
              isLiveFeed={isLiveFeed}
              currentUser={currentUser}
              feedTab={feedTab}
              diaryFilter={diaryFilter}
              nearbyDistanceMap={nearbyDistanceMap}
              allDistricts={allDistricts}
              activeDistrict={activeDistrict}
              searchQuery={searchQuery}
              selectedPostId={selectedPostId}
              lastSelectionSource={lastSelectionSource}
              likedPostIds={likedPostIds}
              upvotedCommentIds={upvotedCommentIds}
              communities={communities}
              selectedCommunity={selectedCommunity}
              communityPosts={communityPosts}
              events={events}
              activeEvent={activeEvent}
              liveLocations={liveLocations}
              isLiveTracking={isLiveTracking}
              eventDrawMode={eventDrawMode}
              draftEventWaypoints={draftEventWaypoints}
              isLoadingCommunities={isLoadingCommunities}
              isLoadingEvents={isLoadingEvents}
              onFeedTabChange={handleFeedTabChange}
              onDiaryFilterChange={setDiaryFilter}
              onDistrictChange={setActiveDistrict}
              onSearchChange={setSearchQuery}
              onSelectPost={handleSelectFromFeed}
              onToggleLike={handleToggleLike}
              onAddComment={handleAddComment}
              onUpvoteComment={handleUpvoteComment}
              onRouteToPost={handleRouteToPost}
              onLoadSharedRoute={handleLoadSharedRoute}
              onMessageUser={handleMessageUser}
              onSelectCommunity={handleSelectCommunity}
              onCreateCommunity={handleCreateCommunity}
              onToggleJoinCommunity={handleToggleJoinCommunity}
              onOpenNewPostForCommunity={handleOpenNewPostForCommunity}
              onStartEventRouteDraw={handleStartEventRouteDraw}
              onCancelEventRouteDraw={handleCancelEventRouteDraw}
              onRemoveDraftWaypoint={(id) =>
                setDraftEventWaypoints((prev) =>
                  prev.filter((wp) => wp.id !== id)
                )
              }
              onClearDraftWaypoints={() => setDraftEventWaypoints([])}
              onSaveNewEvent={handleSaveNewEvent}
              onSaveUpdatedEventRoute={handleSaveUpdatedEventRoute}
              onSelectEvent={handleSelectEvent}
              onToggleLiveTracking={handleToggleLiveTracking}
              savedPlaces={savedPlaces}
              userStats={userStats}
              leaderboard={leaderboard}
              onAddSavedPlace={handleAddSavedPlace}
              onRemoveSavedPlace={handleRemoveSavedPlace}
              onQuickRouteBetween={handleQuickRouteBetween}
              onQuickRouteFromHere={handleQuickRouteFromHere}
              onSelectCollection={handleSelectCollection}
              onOpenAuth={() => setIsAuthModalOpen(true)}
              onSignOut={handleSignOut}
            />
          </div>
        )}
      </section>

      {/* Mobil Alt Sekme Çubuğu (md:hidden — tek elle rahat kullanım) */}
      <nav
        aria-label="Mobil alt navigasyon"
        className="fixed inset-x-0 bottom-0 z-[1070] grid h-14 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-xl md:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <button
          type="button"
          onClick={() => {
            setRouteMode(false);
            setMobileMode("map");
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            mobileMode === "map" && !routeMode
              ? "text-teal-600 dark:text-teal-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <MapIcon className="h-4 w-4" />
          <span>Harita</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRouteMode(false);
            handleFeedTabChange("communities");
            setMobileMode("peek");
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            mobileMode !== "map" && feedTab === "communities" && !routeMode
              ? "text-sky-600 dark:text-sky-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Topluluklar</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRouteMode((prev) => !prev);
            setMobileMode("map");
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            routeMode
              ? "text-amber-600 dark:text-amber-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <RouteIcon className="h-4 w-4" />
          <span>Rota</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRouteMode(false);
            handleFeedTabChange("diary");
            setMobileMode("peek");
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            mobileMode !== "map" && feedTab === "diary" && !routeMode
              ? "text-amber-600 dark:text-amber-400"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          <BookHeart className="h-4 w-4" />
          <span>Günlüğüm</span>
        </button>
      </nav>

      {/* Modallar */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(profile, message) => {
          setCurrentUser(profile);
          notify("success", message);
        }}
        onNotify={notify}
      />

      <NewPostModal
        key={`${newPostPrefill ? `${newPostPrefill.lat},${newPostPrefill.lng}` : "default"}-${newPostCommunityContext?.id ?? "all"}`}
        isOpen={isNewPostModalOpen}
        currentUser={currentUser}
        initialLocation={newPostPrefill}
        communityContext={newPostCommunityContext}
        onClose={() => {
          setIsNewPostModalOpen(false);
          setNewPostPrefill(null);
          setNewPostCommunityContext(null);
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onCreatePost={handleCreatePost}
      />

      <DirectMessageModal
        isOpen={isDmOpen}
        currentUser={currentUser}
        initialRecipient={dmRecipient}
        onClose={() => {
          setIsDmOpen(false);
          setDmRecipient(null);
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onNotify={notify}
      />

      <FareBudgetModal
        isOpen={isFareModalOpen}
        onClose={() => setIsFareModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
