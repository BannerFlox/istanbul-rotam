"use client";

import { useEffect, useRef } from "react";
import {
  BookHeart,
  Compass,
  Globe,
  LogIn,
  LogOut,
  MapPin,
  Radar,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import {
  AuthUserProfile,
  Community,
  EventLiveLocation,
  GroupEvent,
  PlacePost,
  RouteWaypoint,
  SavedPlace,
  SharedRouteData,
} from "@/types";
import { ExplorerStats } from "@/lib/supabaseFeatures";
import { PostCard } from "./PostCard";
import {
  ExploreLeaderboard,
  ThematicCollectionsCard,
  TransportReportCard,
  UserBadgesCard,
} from "@/components/social/BadgesAndLeaderboard";
import { ThematicRouteCollection } from "@/data/thematicCollections";
import { CommunitiesPanel } from "@/components/social/CommunitiesPanel";
import { SavedPlacesPanel } from "@/components/social/SavedPlacesBar";

export type FeedTab = "community" | "communities" | "diary";
export type DiaryFilter = "all" | "public" | "private" | "review" | "route";

interface FeedSidebarProps {
  posts: PlacePost[];
  isLoading: boolean;
  isLiveFeed: boolean;
  currentUser: AuthUserProfile | null;
  feedTab: FeedTab;
  diaryFilter: DiaryFilter;
  nearbyDistanceMap: Map<string, number>;
  allDistricts: string[];
  activeDistrict: string;
  searchQuery: string;
  selectedPostId: string | null;
  lastSelectionSource: "feed" | "map" | null;
  likedPostIds: Set<string>;
  upvotedCommentIds: Set<string>;
  // Topluluk & Grup Etkinliği Props
  communities: Community[];
  selectedCommunity: Community | null;
  communityPosts: PlacePost[];
  events: GroupEvent[];
  activeEvent: GroupEvent | null;
  liveLocations: EventLiveLocation[];
  isLiveTracking: boolean;
  eventDrawMode: "none" | "create" | "edit";
  draftEventWaypoints: RouteWaypoint[];
  isLoadingCommunities: boolean;
  isLoadingEvents: boolean;
  // Kayıtlı Yerler & Rozetler
  savedPlaces: SavedPlace[];
  userStats: ExplorerStats | null;
  leaderboard: ExplorerStats[];
  onAddSavedPlace: (
    place: Omit<SavedPlace, "id" | "userId" | "createdAt">
  ) => Promise<void>;
  onRemoveSavedPlace: (id: string) => Promise<void>;
  onQuickRouteBetween: (from: SavedPlace, to: SavedPlace) => void;
  onQuickRouteFromHere: (to: SavedPlace) => void;
  onSelectCollection: (col: ThematicRouteCollection) => void;
  onFeedTabChange: (tab: FeedTab) => void;
  onDiaryFilterChange: (filter: DiaryFilter) => void;
  onDistrictChange: (district: string) => void;
  onSearchChange: (query: string) => void;
  onSelectPost: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentId?: string | null,
    routeRating?: number | null
  ) => Promise<boolean>;
  onUpvoteComment: (postId: string, commentId: string) => void;
  onRouteToPost: (post: PlacePost) => void;
  onLoadSharedRoute: (routeData: SharedRouteData, title: string) => void;
  onMessageUser: (userId: string | undefined, username: string) => void;
  onSelectCommunity: (community: Community | null) => void;
  onCreateCommunity: (name: string, description: string) => Promise<boolean>;
  onToggleJoinCommunity: (community: Community) => Promise<void>;
  onOpenNewPostForCommunity: (community: Community) => void;
  onStartEventRouteDraw: (mode: "create" | "edit", event?: GroupEvent) => void;
  onCancelEventRouteDraw: () => void;
  onRemoveDraftWaypoint: (id: string) => void;
  onClearDraftWaypoints: () => void;
  onSaveNewEvent: (title: string, description: string) => Promise<boolean>;
  onSaveUpdatedEventRoute: () => Promise<boolean>;
  onSelectEvent: (event: GroupEvent | null) => void;
  onToggleLiveTracking: (event: GroupEvent) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function FeedSidebar({
  posts,
  isLoading,
  isLiveFeed,
  currentUser,
  feedTab,
  diaryFilter,
  nearbyDistanceMap,
  allDistricts,
  activeDistrict,
  searchQuery,
  selectedPostId,
  lastSelectionSource,
  likedPostIds,
  upvotedCommentIds,
  communities,
  selectedCommunity,
  communityPosts,
  events,
  activeEvent,
  liveLocations,
  isLiveTracking,
  eventDrawMode,
  draftEventWaypoints,
  isLoadingCommunities,
  isLoadingEvents,
  savedPlaces,
  userStats,
  leaderboard,
  onAddSavedPlace,
  onRemoveSavedPlace,
  onQuickRouteBetween,
  onQuickRouteFromHere,
  onSelectCollection,
  onFeedTabChange,
  onDiaryFilterChange,
  onDistrictChange,
  onSearchChange,
  onSelectPost,
  onToggleLike,
  onAddComment,
  onUpvoteComment,
  onRouteToPost,
  onLoadSharedRoute,
  onMessageUser,
  onSelectCommunity,
  onCreateCommunity,
  onToggleJoinCommunity,
  onOpenNewPostForCommunity,
  onStartEventRouteDraw,
  onCancelEventRouteDraw,
  onRemoveDraftWaypoint,
  onClearDraftWaypoints,
  onSaveNewEvent,
  onSaveUpdatedEventRoute,
  onSelectEvent,
  onToggleLiveTracking,
  onOpenAuth,
  onSignOut,
}: FeedSidebarProps) {
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (selectedPostId && lastSelectionSource === "map") {
      const target = cardRefs.current[selectedPostId];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [selectedPostId, lastSelectionSource]);

  const nearbyPosts = posts.filter((p) => nearbyDistanceMap.has(p.id));

  return (
    <aside className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Üst Başlık ve Üyelik Alanı */}
      <div className="shrink-0 border-b border-slate-200 bg-white/95 px-4 pb-3 pt-4 sm:px-5 dark:border-slate-800/90 dark:bg-slate-950/95">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-600 dark:text-teal-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  İstanbul Rotam
                </h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    isLiveFeed
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {isLiveFeed ? "Canlı" : "Örnek"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sosyal keşif, topluluklar &amp; ulaşım
              </p>
            </div>
          </div>

          {currentUser ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onFeedTabChange("diary")}
                title="Günlüğüm & Paylaşımlarım"
                className="inline-flex items-center gap-1 rounded-xl border border-teal-500/30 bg-teal-500/10 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-500/20 dark:text-teal-200"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[84px] truncate">
                  @{currentUser.username}
                </span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title="Çıkış Yap"
                aria-label="Çıkış Yap"
                className="rounded-xl border border-slate-200 bg-slate-100 p-1.5 text-slate-600 transition-colors hover:border-rose-500/40 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-teal-500/60 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:text-teal-200"
            >
              <LogIn className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>Giriş Yap / Kayıt Ol</span>
            </button>
          )}
        </div>

        {/* 3'lü Ana Sekme: Keşif Akışı | Topluluklar | Günlüğüm */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={() => onFeedTabChange("community")}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
              feedTab === "community"
                ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Akış</span>
          </button>
          <button
            type="button"
            onClick={() => onFeedTabChange("communities")}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
              feedTab === "communities"
                ? "bg-sky-600 text-white shadow-sm dark:bg-sky-500 dark:text-slate-950"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Topluluklar</span>
          </button>
          <button
            type="button"
            onClick={() => onFeedTabChange("diary")}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
              feedTab === "diary"
                ? "bg-amber-500 text-slate-950 shadow-sm"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <BookHeart className="h-3.5 w-3.5" />
            <span>Günlüğüm</span>
          </button>
        </div>

        {feedTab !== "communities" && (
          <>
            {/* Arama kutusu */}
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Mekan, ilçe, rota veya deneyim ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
            </div>

            {/* Günlüğüm Alt Filtreleri veya İlçe Çipleri */}
            {feedTab === "diary" ? (
              <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {(
                  [
                    { id: "all", label: "Tümü" },
                    { id: "public", label: "Herkese Açık" },
                    { id: "private", label: "Özel Günlük" },
                    { id: "review", label: "Değerlendirmeler" },
                    { id: "route", label: "Rotalar" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onDiaryFilterChange(f.id)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      diaryFilter === f.id
                        ? "border-amber-500 bg-amber-500 text-slate-950"
                        : "border-slate-200 bg-slate-100 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex flex-1 gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {allDistricts.map((district) => {
                    const isActive = activeDistrict === district;
                    return (
                      <button
                        key={district}
                        type="button"
                        onClick={() => onDistrictChange(district)}
                        className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          isActive
                            ? "border-teal-500 bg-teal-600 text-white dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-200"
                            : "border-slate-200 bg-slate-100 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                        }`}
                      >
                        {district}
                      </button>
                    );
                  })}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <MapPin className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                  {posts.length}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Kaydırılabilir İçerik */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
        {/* Ev / Okul / İş Kayıtlı Yer Kısayolları */}
        <SavedPlacesPanel
          places={savedPlaces}
          onAddPlace={onAddSavedPlace}
          onRemovePlace={onRemoveSavedPlace}
          onQuickRouteBetween={onQuickRouteBetween}
          onQuickRouteFromHere={onQuickRouteFromHere}
        />

        {feedTab === "diary" && userStats && (
          <>
            <UserBadgesCard stats={userStats} />
            <TransportReportCard posts={posts} userId={currentUser?.id} />
          </>
        )}

        {feedTab === "communities" ? (
          <>
            {!selectedCommunity && (
              <>
                <ThematicCollectionsCard onSelectCollection={onSelectCollection} />
                <ExploreLeaderboard
                  posts={posts}
                  leaderboard={leaderboard}
                  onLoadSharedRoute={onLoadSharedRoute}
                  onSelectPost={onSelectPost}
                />
              </>
            )}
            <CommunitiesPanel
            currentUser={currentUser}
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
            selectedPostId={selectedPostId}
            likedPostIds={likedPostIds}
            upvotedCommentIds={upvotedCommentIds}
            onSelectCommunity={onSelectCommunity}
            onCreateCommunity={onCreateCommunity}
            onToggleJoin={onToggleJoinCommunity}
            onOpenNewPostForCommunity={onOpenNewPostForCommunity}
            onStartEventRouteDraw={onStartEventRouteDraw}
            onCancelEventRouteDraw={onCancelEventRouteDraw}
            onRemoveDraftWaypoint={onRemoveDraftWaypoint}
            onClearDraftWaypoints={onClearDraftWaypoints}
            onSaveNewEvent={onSaveNewEvent}
            onSaveUpdatedEventRoute={onSaveUpdatedEventRoute}
            onSelectEvent={onSelectEvent}
            onToggleLiveTracking={onToggleLiveTracking}
            onSelectPost={onSelectPost}
            onToggleLike={onToggleLike}
            onAddComment={onAddComment}
            onUpvoteComment={onUpvoteComment}
            onRouteToPost={onRouteToPost}
            onLoadSharedRoute={onLoadSharedRoute}
            onMessageUser={onMessageUser}
            onOpenAuth={onOpenAuth}
          />
          </>
        ) : (
          <>
            {/* 300m Yakınlık Keşfi Kartı */}
            {nearbyPosts.length > 0 && feedTab === "community" && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                <div className="mb-1.5 flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                  <Radar className="h-4 w-4" />
                  <span>
                    Yakınında (300m içinde) {nearbyPosts.length} açık anı var!
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {nearbyPosts.slice(0, 4).map((np) => (
                    <button
                      key={`near-${np.id}`}
                      type="button"
                      onClick={() => onSelectPost(np.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"
                    >
                      <span>{np.title}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        ({Math.round(nearbyDistanceMap.get(np.id) ?? 0)}m)
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-3.5" aria-label="Gönderiler yükleniyor">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-slate-900/50"
                  >
                    <div className="h-36 w-full animate-pulse bg-slate-200 dark:bg-slate-800/70" />
                    <div className="space-y-2.5 p-4">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3 w-full animate-pulse rounded bg-slate-200/80 dark:bg-slate-800/80" />
                      <div className="h-3 w-4/5 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800/70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : posts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900/30">
                <Sparkles className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {feedTab === "diary"
                    ? "Günlüğünüzde henüz eşleşen paylaşım yok"
                    : "Eşleşen deneyim bulunamadı"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {feedTab === "diary"
                    ? "Yeni anı, değerlendirme veya rota paylaşarak kendi harita günlüğünüzü oluşturun."
                    : "Farklı bir ilçe seçin veya yeni bir mekan deneyimi paylaşın."}
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  isSelected={selectedPostId === post.id}
                  isLiked={Boolean(post.likedByMe || likedPostIds.has(post.id))}
                  nearbyDistanceMeters={nearbyDistanceMap.get(post.id) ?? null}
                  currentUser={currentUser}
                  upvotedCommentIds={upvotedCommentIds}
                  onSelect={onSelectPost}
                  onToggleLike={onToggleLike}
                  onAddComment={onAddComment}
                  onUpvoteComment={onUpvoteComment}
                  onRouteToPost={onRouteToPost}
                  onLoadSharedRoute={onLoadSharedRoute}
                  onMessageUser={onMessageUser}
                  cardRef={(el) => {
                    cardRefs.current[post.id] = el;
                  }}
                />
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
}
