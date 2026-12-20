"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Edit3,
  Footprints,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  AuthUserProfile,
  Community,
  EventLiveLocation,
  GroupEvent,
  PlacePost,
  RouteWaypoint,
  SharedRouteData,
} from "@/types";
import { PostCard } from "@/components/feed/PostCard";

interface CommunitiesPanelProps {
  currentUser: AuthUserProfile | null;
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
  selectedPostId: string | null;
  likedPostIds: Set<string>;
  upvotedCommentIds: Set<string>;
  onSelectCommunity: (community: Community | null) => void;
  onCreateCommunity: (name: string, description: string) => Promise<boolean>;
  onToggleJoin: (community: Community) => Promise<void>;
  onOpenNewPostForCommunity: (community: Community) => void;
  onStartEventRouteDraw: (mode: "create" | "edit", event?: GroupEvent) => void;
  onCancelEventRouteDraw: () => void;
  onRemoveDraftWaypoint: (id: string) => void;
  onClearDraftWaypoints: () => void;
  onSaveNewEvent: (title: string, description: string) => Promise<boolean>;
  onSaveUpdatedEventRoute: () => Promise<boolean>;
  onSelectEvent: (event: GroupEvent | null) => void;
  onToggleLiveTracking: (event: GroupEvent) => void;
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
  onOpenAuth: () => void;
}

export function CommunitiesPanel({
  currentUser,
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
  selectedPostId,
  likedPostIds,
  upvotedCommentIds,
  onSelectCommunity,
  onCreateCommunity,
  onToggleJoin,
  onOpenNewPostForCommunity,
  onStartEventRouteDraw,
  onCancelEventRouteDraw,
  onRemoveDraftWaypoint,
  onClearDraftWaypoints,
  onSaveNewEvent,
  onSaveUpdatedEventRoute,
  onSelectEvent,
  onToggleLiveTracking,
  onSelectPost,
  onToggleLike,
  onAddComment,
  onUpvoteComment,
  onRouteToPost,
  onLoadSharedRoute,
  onMessageUser,
  onOpenAuth,
}: CommunitiesPanelProps) {
  const [showCreateComm, setShowCreateComm] = useState(false);
  const [commName, setCommName] = useState("");
  const [commDesc, setCommDesc] = useState("");
  const [isCreatingComm, setIsCreatingComm] = useState(false);

  const [eventTitle, setEventTitle] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [isSavingEvent, setIsSavingEvent] = useState(false);

  const handleCreateCommSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commName.trim()) return;
    setIsCreatingComm(true);
    try {
      const ok = await onCreateCommunity(commName.trim(), commDesc.trim());
      if (ok) {
        setCommName("");
        setCommDesc("");
        setShowCreateComm(false);
      }
    } finally {
      setIsCreatingComm(false);
    }
  };

  const handleSaveNewEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || draftEventWaypoints.length < 2) return;
    setIsSavingEvent(true);
    try {
      const ok = await onSaveNewEvent(eventTitle.trim(), eventDesc.trim());
      if (ok) {
        setEventTitle("");
        setEventDesc("");
      }
    } finally {
      setIsSavingEvent(false);
    }
  };

  // Giriş yapılmadıysa bilgilendirme
  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
        <Users className="h-8 w-8 text-teal-600 dark:text-teal-400" />
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            İstanbul Topluluklarına Katılın
          </h3>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            r/BesiktasYuruyus veya r/KadikoyKesif gibi topluluklara katılmak,
            etkinlik planlamak ve canlı konum paylaşmak için giriş yapın.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
        >
          Giriş Yap / Kayıt Ol
        </button>
      </div>
    );
  }

  // Seçili Topluluk Görünümü
  if (selectedCommunity) {
    return (
      <div className="space-y-3.5">
        {/* Geri + Topluluk Başlık Kartı */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectEvent(null);
                onCancelEventRouteDraw();
                onSelectCommunity(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Tüm Topluluklar
            </button>

            <button
              type="button"
              onClick={() => onToggleJoin(selectedCommunity)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                selectedCommunity.isMember
                  ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              }`}
            >
              {selectedCommunity.isMember ? (
                <>
                  <Check className="h-3 w-3" />
                  Üyesin
                </>
              ) : (
                <>
                  <UserPlus className="h-3 w-3" />
                  Katıl
                </>
              )}
            </button>
          </div>

          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {selectedCommunity.name}
          </h2>
          {selectedCommunity.description && (
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {selectedCommunity.description}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Users className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              {selectedCommunity.memberCount} üye
            </span>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onOpenNewPostForCommunity(selectedCommunity)}
                className="inline-flex items-center gap-1 rounded-xl border border-teal-500/40 bg-teal-500/15 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-500/25 dark:text-teal-200"
              >
                <Sparkles className="h-3 w-3" />
                Topluluğa Paylaş
              </button>
              <button
                type="button"
                onClick={() => onStartEventRouteDraw("create")}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
              >
                <CalendarPlus className="h-3 w-3" />
                Yürüyüş Etkinliği Planla
              </button>
            </div>
          </div>
        </div>

        {/* Etkinlik Rotası Çizme / Lider Düzenleme Modu */}
        {eventDrawMode !== "none" && (
          <div className="space-y-2.5 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                <Navigation className="h-4 w-4" />
                {eventDrawMode === "create"
                  ? "Etkinlik Rotasını Haritada Çizin"
                  : "Etkinlik Rotasını Güncelle (Lider)"}
              </span>
              <button
                type="button"
                onClick={onCancelEventRouteDraw}
                className="rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-[11px] text-amber-900/80 dark:text-amber-100/80">
              Harita üzerinde tıklayarak Başlangıç (A), Ara Duraklar ve Bitiş (B)
              noktalarını belirleyin ({draftEventWaypoints.length} nokta seçildi).
            </p>

            {draftEventWaypoints.length > 0 && (
              <div className="space-y-1">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClearDraftWaypoints}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Noktaları Temizle
                  </button>
                </div>
                <ul className="max-h-28 space-y-1 overflow-y-auto">
                  {draftEventWaypoints.map((wp, idx) => (
                    <li
                      key={wp.id}
                      className="flex items-center justify-between rounded-lg bg-white/80 px-2 py-1 text-[11px] dark:bg-slate-950/70"
                    >
                      <span className="truncate font-medium">
                        {idx === 0
                          ? "A"
                          : idx === draftEventWaypoints.length - 1
                          ? "B"
                          : idx}
                        . {wp.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveDraftWaypoint(wp.id)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {eventDrawMode === "create" ? (
              <form onSubmit={handleSaveNewEventSubmit} className="space-y-2">
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Etkinlik adı (ör. Beşiktaş – Bebek Sahil Yürüyüşü)"
                  className="w-full rounded-xl border border-amber-500/35 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="text"
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  placeholder="Buluşma saati / not (opsiyonel)"
                  className="w-full rounded-xl border border-amber-500/35 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={
                    isSavingEvent ||
                    !eventTitle.trim() ||
                    draftEventWaypoints.length < 2
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {isSavingEvent ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Etkinliği Yayınla</span>
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={isSavingEvent || draftEventWaypoints.length < 2}
                onClick={async () => {
                  setIsSavingEvent(true);
                  try {
                    await onSaveUpdatedEventRoute();
                  } finally {
                    setIsSavingEvent(false);
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2 text-xs font-bold text-white hover:bg-teal-500 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950"
              >
                {isSavingEvent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Güncel Rotayı Tüm Üyelere Yayınla</span>
              </button>
            )}
          </div>
        )}

        {/* Grup Etkinlikleri & Canlı Takip */}
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Footprints className="h-3.5 w-3.5 text-amber-500" />
            Grup Yürüyüş / Yolculuk Etkinlikleri ({events.length})
          </h3>

          {isLoadingEvents ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              Etkinlikler yükleniyor...
            </div>
          ) : events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
              Henüz planlanmış etkinlik yok. Yukarıdan bir yürüyüş rotası
              planlayabilirsiniz.
            </p>
          ) : (
            <div className="space-y-2">
              {events.map((ev) => {
                const isActive = activeEvent?.id === ev.id;
                const amLeader = ev.creatorId === currentUser.id;
                return (
                  <div
                    key={ev.id}
                    className={`rounded-2xl border p-3 text-xs transition-colors ${
                      isActive
                        ? "border-teal-500 bg-teal-500/10 dark:border-teal-400"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {ev.title}
                        </p>
                        {ev.description && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {ev.description}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] text-slate-500">
                          Lider: @{ev.creatorUsername || "lider"} ·{" "}
                          {ev.routeData.distanceKm} km ·{" "}
                          {ev.routeData.durationMin} dk
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectEvent(isActive ? null : ev)}
                        className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-semibold ${
                          isActive
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                            : "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                        }`}
                      >
                        {isActive ? "Seçili" : "Haritada Aç"}
                      </button>
                    </div>

                    {isActive && (
                      <div className="mt-2.5 space-y-2 border-t border-teal-500/25 pt-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleLiveTracking(ev)}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                              isLiveTracking
                                ? "bg-emerald-600 text-white"
                                : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/25 dark:text-emerald-200"
                            }`}
                          >
                            <Radio
                              className={`h-3.5 w-3.5 ${
                                isLiveTracking ? "animate-pulse" : ""
                              }`}
                            />
                            <span>
                              {isLiveTracking
                                ? "Canlı Konum Paylaşılıyor (Durdur)"
                                : "Katıl & Canlı Konum Paylaş"}
                            </span>
                          </button>

                          {amLeader && (
                            <button
                              type="button"
                              onClick={() => onStartEventRouteDraw("edit", ev)}
                              className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/25 dark:text-amber-200"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Rotayı Düzenle
                            </button>
                          )}
                        </div>

                        {/* Canlı Katılımcılar & Konvoy ETA Özeti */}
                        <div className="space-y-1 text-[10px]">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Canlı Konumlar &amp; Bitişe ETA ({liveLocations.length}):
                          </span>
                          {liveLocations.length === 0 ? (
                            <p className="text-slate-500">
                              Henüz konum paylaşan yok
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {liveLocations.map((loc) => {
                                const finish =
                                  ev.routeData.waypoints[
                                    ev.routeData.waypoints.length - 1
                                  ];
                                let etaText = "";
                                if (finish) {
                                  const dLat = ((finish.lat - loc.lat) * Math.PI) / 180;
                                  const dLng = ((finish.lng - loc.lng) * Math.PI) / 180;
                                  const a =
                                    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                    Math.cos((loc.lat * Math.PI) / 180) *
                                      Math.cos((finish.lat * Math.PI) / 180) *
                                      Math.sin(dLng / 2) *
                                      Math.sin(dLng / 2);
                                  const km =
                                    6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                                  const mins = Math.max(1, Math.round((km / 4.8) * 60));
                                  etaText = ` · ~${mins} dk (${km.toFixed(1)} km)`;
                                }
                                return (
                                  <span
                                    key={loc.userId}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-300"
                                  >
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    @{loc.username}
                                    <span className="font-mono opacity-80">{etaText}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Topluluk Gönderileri */}
        <div className="space-y-2.5 pt-1">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-teal-500" />
            Topluluk Paylaşımları ({communityPosts.length})
          </h3>

          {communityPosts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
              Bu toplulukta henüz gönderi yok. İlk anı veya rotayı paylaş!
            </p>
          ) : (
            communityPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                isSelected={selectedPostId === post.id}
                isLiked={Boolean(post.likedByMe || likedPostIds.has(post.id))}
                currentUser={currentUser}
                upvotedCommentIds={upvotedCommentIds}
                onSelect={onSelectPost}
                onToggleLike={onToggleLike}
                onAddComment={onAddComment}
                onUpvoteComment={onUpvoteComment}
                onRouteToPost={onRouteToPost}
                onLoadSharedRoute={onLoadSharedRoute}
                onMessageUser={onMessageUser}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  // Tüm Topluluklar Listesi
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Topluluklar ({communities.length})
        </span>
        <button
          type="button"
          onClick={() => setShowCreateComm((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
        >
          <Plus className="h-3.5 w-3.5" />
          Yeni Topluluk
        </button>
      </div>

      {showCreateComm && (
        <form
          onSubmit={handleCreateCommSubmit}
          className="space-y-2 rounded-2xl border border-teal-500/35 bg-white p-3.5 shadow-sm dark:bg-slate-900"
        >
          <input
            type="text"
            required
            value={commName}
            onChange={(e) => setCommName(e.target.value)}
            placeholder="Topluluk adı (ör. BesiktasYuruyus)"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
          />
          <input
            type="text"
            value={commDesc}
            onChange={(e) => setCommDesc(e.target.value)}
            placeholder="Kısa açıklama (ör. Beşiktaş sahil yürüyüşleri ve keşifler)"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateComm(false)}
              className="rounded-xl px-3 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isCreatingComm || !commName.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950"
            >
              {isCreatingComm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Oluştur
            </button>
          </div>
        </form>
      )}

      {isLoadingCommunities ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
          Topluluklar yükleniyor...
        </div>
      ) : communities.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
          Henüz topluluk oluşturulmamış. İlk topluluğu (ör. r/KadikoyKesif)
          siz oluşturun!
        </div>
      ) : (
        <div className="space-y-2.5">
          {communities.map((comm) => (
            <div
              key={comm.id}
              onClick={() => onSelectCommunity(comm)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectCommunity(comm);
                }
              }}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-colors hover:border-teal-500/50 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-teal-500/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {comm.name}
                  </h3>
                  {comm.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {comm.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleJoin(comm);
                  }}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    comm.isMember
                      ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
                  }`}
                >
                  {comm.isMember ? "Üyesin" : "Katıl"}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {comm.memberCount} üye
                </span>
                <span>{comm.createdAt}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
