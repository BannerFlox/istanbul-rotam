"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  LocateFixed,
  LogIn,
  LogOut,
  Map as MapIcon,
  Moon,
  Plus,
  Route as RouteIcon,
  Sun,
} from "lucide-react";
import { mockPosts } from "@/data/mockPosts";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  fetchLivePosts,
  formatRelativeDate,
  uploadPostImage,
} from "@/lib/supabasePosts";
import { findStepByStepTransitRoute } from "@/lib/transitRouter";
import {
  AuthUserProfile,
  CardType,
  IettRoute,
  MetrobusTierId,
  NewPostPayload,
  PlacePost,
  RailLine,
  RailNetworkData,
  RouteWaypoint,
  ToastMessage,
  TransitVehicle,
} from "@/types";
import { AuthModal } from "@/components/auth/AuthModal";
import { FeedSidebar } from "@/components/feed/FeedSidebar";
import { DynamicIstanbulMap } from "@/components/map/DynamicIstanbulMap";
import { LayerControl } from "@/components/map/LayerControl";
import {
  LocationSearch,
  NominatimPlace,
} from "@/components/map/LocationSearch";
import { NewPostModal } from "@/components/map/NewPostModal";
import { RailLegend } from "@/components/map/RailLegend";
import {
  CalculatedRouteData,
  RoutePlanner,
  fetchOsrmRoute,
} from "@/components/transit/RoutePlanner";
import { ToastContainer } from "@/components/ui/ToastContainer";

type MobileViewMode = "peek" | "full" | "map";

export function AppShell() {
  // Akış ve Kimlik Durumu
  const [posts, setPosts] = useState<PlacePost[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isLiveFeed, setIsLiveFeed] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Seçim, Filtre ve Modal Durumu
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectionTick, setSelectionTick] = useState(0);
  const [lastSelectionSource, setLastSelectionSource] = useState<
    "feed" | "map" | null
  >(null);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(() => new Set());
  const [activeDistrict, setActiveDistrict] = useState<string>("Tümü");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isNewPostModalOpen, setIsNewPostModalOpen] = useState(false);
  const [newPostPrefill, setNewPostPrefill] = useState<{
    lat: number;
    lng: number;
    title?: string;
  } | null>(null);
  const [mobileMode, setMobileMode] = useState<MobileViewMode>("peek");

  // İBB Raylı Sistemler & İETT Ulaşım Katmanları (Varsayılan olarak aktif & yapım hatları şeffaf açık)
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
  const [plannerMode, setPlannerMode] = useState<"transit" | "manual">("transit");
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>([]);
  const [routeResult, setRouteResult] = useState<{
    key: string;
    data: CalculatedRouteData;
  } | null>(null);
  const [cardType, setCardType] = useState<CardType>("tam");
  const [metrobusTierId, setMetrobusTierId] = useState<MetrobusTierId>("4-9");
  const [vehicles, setVehicles] = useState<TransitVehicle[]>(["metro", "bus"]);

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

  // Adım adım toplu taşıma rotası (Başlangıç A -> Varış B)
  const transitItinerary = useMemo(() => {
    if (plannerMode !== "transit" || !railNetwork || waypoints.length < 2) {
      return null;
    }
    const origin = waypoints[0];
    const destination = waypoints[waypoints.length - 1];
    return findStepByStepTransitRoute(
      railNetwork,
      origin,
      destination,
      cardType
    );
  }, [plannerMode, railNetwork, waypoints, cardType]);

  // Nominatim Konum Arama
  const [searchedPlace, setSearchedPlace] = useState<NominatimPlace | null>(null);
  const [searchTick, setSearchTick] = useState(0);

  // Toast Bildirimleri
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const resetMapViewRef = useRef<(() => void) | null>(null);

  const notify = useCallback(
    (type: ToastMessage["type"], text: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Koyu / Açık Tema Değiştirici (localStorage kalıcı)
  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    const isCurrentlyDark = root.classList.contains("dark");
    const nextTheme = isCurrentlyDark ? "light" : "dark";
    root.classList.remove("dark", "light");
    root.classList.add(nextTheme);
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

  // Raylı Sistemler Ağ Haritası verisini yükle (hem harita hem rota rehberi için)
  useEffect(() => {
    let active = true;
    fetch("/data/rail-network.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RailNetworkData | null) => {
        if (active && data) {
          setRailNetwork(data);
        }
      })
      .catch(() => {
        // sessizce geç
      });
    return () => {
      active = false;
    };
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
          .select("username")
          .eq("id", sessionUser.id)
          .maybeSingle();

        if (profileRow?.username) {
          resolvedUsername = profileRow.username;
        }

        setCurrentUser({
          id: sessionUser.id,
          email: sessionUser.email ?? "",
          username: resolvedUsername,
        });
        await loadFeed(sessionUser.id);
      } else if (mounted) {
        await loadFeed(null);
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
          await loadFeed(user.id);
        } else {
          setCurrentUser(null);
          await loadFeed(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadFeed]);

  // Gerçek zamanlı yorum dinleyicisi
  useEffect(() => {
    if (!isSupabaseConfigured || !isLiveFeed) return;

    const channel = supabase
      .channel("public:comments-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "comments" },
        async () => {
          await loadFeed(currentUser?.id ?? null);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isLiveFeed, currentUser?.id, loadFeed]);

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

  const allDistricts = useMemo(() => {
    const unique = Array.from(new Set(posts.map((p) => p.district)));
    return ["Tümü", ...unique];
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return posts.filter((post) => {
      const matchesDistrict =
        activeDistrict === "Tümü" || post.district === activeDistrict;
      if (!matchesDistrict) return false;
      if (!q) return true;
      return (
        post.title.toLocaleLowerCase("tr-TR").includes(q) ||
        post.description.toLocaleLowerCase("tr-TR").includes(q) ||
        post.district.toLocaleLowerCase("tr-TR").includes(q) ||
        post.username.toLocaleLowerCase("tr-TR").includes(q)
      );
    });
  }, [posts, activeDistrict, searchQuery]);

  const filteredIettRoutes = useMemo(() => {
    const q = iettFilterCode.trim().toLocaleUpperCase("tr-TR");
    if (!q) return iettRoutes;
    return iettRoutes.filter(
      (r) =>
        r.code.toLocaleUpperCase("tr-TR").includes(q) ||
        r.name.toLocaleUpperCase("tr-TR").includes(q)
    );
  }, [iettRoutes, iettFilterCode]);

  const handleToggleRail = useCallback(async () => {
    if (!showRailNetwork && !railNetwork) {
      setIsLoadingRail(true);
      try {
        const res = await fetch("/data/rail-network.json");
        if (!res.ok) throw new Error("Raylı sistem ağ verisi yüklenemedi.");
        const data = (await res.json()) as RailNetworkData;
        setRailNetwork(data);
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

  const handleAddComment = useCallback(
    async (postId: string, content: string): Promise<boolean> => {
      const targetPost = posts.find((p) => p.id === postId);
      if (!targetPost) return false;

      if (!currentUser) {
        notify("info", "Yorum yazmak için lütfen giriş yapın.");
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
                      createdAt: formatRelativeDate(data?.created_at),
                    },
                  ],
                }
              : p
          )
        );
        notify("success", "Yorumunuz eklendi.");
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
                    createdAt: "Az önce",
                  },
                ],
              }
            : p
        )
      );
      notify("success", "Yorumunuz eklendi.");
      return true;
    },
    [posts, currentUser, notify]
  );

  const handleCreatePost = useCallback(
    async (payload: NewPostPayload): Promise<boolean> => {
      if (!currentUser) {
        notify("error", "Gönderi paylaşmak için giriş yapmalısınız.");
        return false;
      }

      let finalImageUrl = payload.imageUrl;

      if (payload.imageFile) {
        const uploadRes = await uploadPostImage(
          payload.imageFile,
          currentUser.id
        );
        if (!uploadRes.publicUrl) {
          notify(
            "error",
            `Fotoğraf yüklenemedi: ${uploadRes.error || "Storage hatası"}`
          );
          return false;
        }
        finalImageUrl = uploadRes.publicUrl;
      }

      const { data: inserted, error } = await supabase
        .from("posts")
        .insert({
          user_id: currentUser.id,
          title: payload.title,
          description: payload.description,
          district: payload.district,
          image_url: finalImageUrl,
          latitude: payload.lat,
          longitude: payload.lng,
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
        lat: payload.lat,
        lng: payload.lng,
        username: currentUser.username,
        likes: 0,
        likedByMe: false,
        comments: [],
        createdAt: formatRelativeDate(inserted?.created_at),
        transitTip: payload.transitTip,
        isMock: false,
      };

      setPosts((prev) =>
        isLiveFeed ? [createdPost, ...prev] : [createdPost]
      );
      setIsLiveFeed(true);
      setActiveDistrict("Tümü");
      setSearchQuery("");
      setSelectedPostId(createdPost.id);
      setLastSelectionSource("feed");
      setSelectionTick((prev) => prev + 1);
      setNewPostPrefill(null);

      notify("success", "Deneyiminiz haritaya ve canlı akışa eklendi!");
      return true;
    },
    [currentUser, isLiveFeed, notify]
  );

  const handleOpenNewPost = useCallback(() => {
    if (!currentUser) {
      notify("info", "Deneyim paylaşmak için lütfen giriş yapın.");
      setIsAuthModalOpen(true);
      return;
    }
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
        notify("error", "Konum izni alınamadı. Haritadan veya semt listesinden seçebilirsiniz.");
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

  const handleResetView = useCallback(() => {
    setSelectedPostId(null);
    setLastSelectionSource(null);
    resetMapViewRef.current?.();
  }, []);

  const handleRegisterResetView = useCallback((fn: () => void) => {
    resetMapViewRef.current = fn;
  }, []);

  const activeLineCount =
    railNetwork?.lines.filter((l) => l.status === "active").length ?? 0;
  const constructionLineCount =
    railNetwork?.lines.filter((l) => l.status === "construction").length ?? 0;

  const drawerHeightClass =
    mobileMode === "full"
      ? "h-[82dvh]"
      : mobileMode === "peek"
      ? "h-[45dvh]"
      : "h-[64px]";

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-50 text-slate-900 lg:flex dark:bg-slate-950 dark:text-slate-100">
      {/* Sol Panel (%35 Masaüstü) - Kaydırılabilir Sosyal Akış */}
      <div className="hidden h-full border-r border-slate-200 lg:block lg:w-[35%] dark:border-slate-800/90">
        <FeedSidebar
          posts={filteredPosts}
          isLoading={isLoadingPosts}
          isLiveFeed={isLiveFeed}
          currentUser={currentUser}
          allDistricts={allDistricts}
          activeDistrict={activeDistrict}
          searchQuery={searchQuery}
          selectedPostId={selectedPostId}
          lastSelectionSource={lastSelectionSource}
          likedPostIds={likedPostIds}
          onDistrictChange={setActiveDistrict}
          onSearchChange={setSearchQuery}
          onSelectPost={handleSelectFromFeed}
          onToggleLike={handleToggleLike}
          onAddComment={handleAddComment}
          onRouteToPost={handleRouteToPost}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onSignOut={handleSignOut}
        />
      </div>

      {/* Sağ Panel (%65 Masaüstü, Tam Ekran Arka Plan Mobil) - İnteraktif Harita */}
      <main className="relative h-full w-full lg:w-[65%]">
        <DynamicIstanbulMap
          posts={filteredPosts}
          selectedPostId={selectedPostId}
          selectionTick={selectionTick}
          railNetwork={railNetwork}
          showRailNetwork={showRailNetwork}
          showConstructionLines={showConstructionLines}
          focusedLine={focusedLine}
          focusLineTick={focusLineTick}
          iettRoutes={filteredIettRoutes}
          showIettRoutes={showIettRoutes}
          routeMode={routeMode}
          plannerMode={plannerMode}
          waypoints={waypoints}
          transitItinerary={transitItinerary}
          routeData={routeData}
          searchedPlace={searchedPlace}
          searchTick={searchTick}
          onSelectPost={handleSelectFromMap}
          onMapClickForRoute={handleAddWaypointFromMap}
          onAddPostAtLocation={handleAddPostAtLocation}
          onAddWaypointFromPlace={handleAddWaypointFromPlace}
          onConstructionNotice={(name) =>
            notify("info", `${name}: Yapımı Devam Ediyor (Henüz Açılmadı).`)
          }
          onResetViewRef={handleRegisterResetView}
        />

        {/* Üst Harita Araç Çubuğu */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col gap-2 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Sol: Mobil Marka & Giriş + Nominatim Arama */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/90 px-2.5 py-2 shadow-lg backdrop-blur-md lg:hidden dark:border-slate-800/90 dark:bg-slate-950/85">
                <Compass className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  İstanbul Rotam
                </span>
              </div>

              {currentUser ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/90 px-2.5 py-2 text-[11px] font-medium text-teal-700 shadow-lg backdrop-blur-md lg:hidden dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-teal-200"
                >
                  <span>@{currentUser.username}</span>
                  <LogOut className="h-3.5 w-3.5 text-rose-500 dark:text-rose-300" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/90 px-2.5 py-2 text-[11px] font-semibold text-slate-800 shadow-lg backdrop-blur-md lg:hidden dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-slate-100"
                >
                  <LogIn className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Giriş</span>
                </button>
              )}

              <div className="hidden sm:block">
                <LocationSearch
                  onSelectPlace={handleSelectNominatimPlace}
                  onError={(msg) => notify("error", msg)}
                />
              </div>
            </div>

            {/* Sağ: Tema Değiştirici, Merkez, Katmanlar, Rota Oluştur, Yeni Deneyim Paylaş */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTheme}
                title="Koyu / Açık Tema Değiştir"
                aria-label="Tema değiştir"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/90 px-2.5 py-2 text-xs font-medium text-slate-700 shadow-lg backdrop-blur-md transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              >
                <Sun className="hidden h-3.5 w-3.5 text-amber-400 dark:inline" />
                <Moon className="inline h-3.5 w-3.5 text-slate-700 dark:hidden" />
                <span className="hidden xl:inline dark:hidden">Koyu</span>
                <span className="hidden xl:dark:inline">Açık</span>
              </button>

              <button
                type="button"
                onClick={handleResetView}
                title="İstanbul merkezine dön"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/90 px-2.5 py-2 text-xs font-medium text-slate-700 shadow-lg backdrop-blur-md transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              >
                <LocateFixed className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span className="hidden xl:inline">Merkez</span>
              </button>

              <LayerControl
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
                onToggleRail={handleToggleRail}
                onToggleConstruction={() =>
                  setShowConstructionLines((prev) => !prev)
                }
                onToggleIett={handleToggleIett}
                onIettFilterChange={setIettFilterCode}
              />

              <button
                type="button"
                onClick={() => {
                  setRouteMode((prev) => !prev);
                  if (!routeMode) {
                    setMobileMode("map");
                    notify(
                      "info",
                      "Rota modu açık: Haritaya tıklayarak Başlangıç (A) ve Varış (B) noktaları seçin."
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold shadow-lg backdrop-blur-md transition-colors ${
                  routeMode
                    ? "border-amber-500 bg-amber-500 text-slate-950"
                    : "border-slate-200 bg-white/90 text-amber-700 hover:border-amber-500/50 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-amber-200 dark:hover:bg-slate-900"
                }`}
              >
                <RouteIcon className="h-3.5 w-3.5" />
                <span>Rota Oluştur</span>
              </button>

              <button
                type="button"
                onClick={handleOpenNewPost}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-teal-500/40 bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_10px_25px_-5px_rgba(20,184,166,0.45)] transition-all hover:bg-teal-500 active:scale-[0.98] dark:border-teal-400/40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span className="hidden sm:inline">Yeni Deneyim Paylaş</span>
                <span className="sm:hidden">Paylaş</span>
              </button>
            </div>
          </div>

          {/* Mobil Nominatim Arama Satırı */}
          <div className="pointer-events-auto sm:hidden">
            <LocationSearch
              onSelectPlace={handleSelectNominatimPlace}
              onError={(msg) => notify("error", msg)}
            />
          </div>
        </div>

        {/* Yüzen Rota Planlayıcı Paneli (Sol Alt) */}
        {routeMode && (
          <div className="pointer-events-none absolute bottom-20 left-3 z-[1040] sm:bottom-4 sm:left-4">
            <RoutePlanner
              isOpen={routeMode}
              plannerMode={plannerMode}
              waypoints={waypoints}
              transitItinerary={transitItinerary}
              routeData={routeData}
              isCalculating={isCalculatingRoute}
              cardType={cardType}
              metrobusTierId={metrobusTierId}
              vehicles={vehicles}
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
            />
          </div>
        )}

        {/* Sağ Alt: Raylı Sistemler Ağ Haritası Lejantı */}
        <div className="pointer-events-none absolute bottom-20 right-3 z-[1030] sm:bottom-4 sm:right-4">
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
        className={`fixed inset-x-0 bottom-0 z-[1050] flex flex-col overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white/95 shadow-[0_-16px_40px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-all duration-300 lg:hidden dark:border-slate-800 dark:bg-slate-950/95 dark:shadow-[0_-16px_40px_rgba(0,0,0,0.65)] ${drawerHeightClass}`}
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
                Deneyim Akışı ({filteredPosts.length})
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
              allDistricts={allDistricts}
              activeDistrict={activeDistrict}
              searchQuery={searchQuery}
              selectedPostId={selectedPostId}
              lastSelectionSource={lastSelectionSource}
              likedPostIds={likedPostIds}
              onDistrictChange={setActiveDistrict}
              onSearchChange={setSearchQuery}
              onSelectPost={handleSelectFromFeed}
              onToggleLike={handleToggleLike}
              onAddComment={handleAddComment}
              onRouteToPost={handleRouteToPost}
              onOpenAuth={() => setIsAuthModalOpen(true)}
              onSignOut={handleSignOut}
            />
          </div>
        )}
      </section>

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
        key={
          newPostPrefill
            ? `${newPostPrefill.lat},${newPostPrefill.lng}`
            : "default"
        }
        isOpen={isNewPostModalOpen}
        currentUser={currentUser}
        initialLocation={newPostPrefill}
        onClose={() => {
          setIsNewPostModalOpen(false);
          setNewPostPrefill(null);
        }}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onCreatePost={handleCreatePost}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
