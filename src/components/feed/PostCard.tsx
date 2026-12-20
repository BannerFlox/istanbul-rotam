"use client";

import { useEffect, useState } from "react";
import {
  Clock,
  Heart,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  Radar,
  Route,
  Star,
  TrainFront,
  X,
} from "lucide-react";
import { AuthUserProfile, PlacePost, SharedRouteData } from "@/types";
import { formatTry } from "@/components/transit/TransitFarePanel";
import { CommentThread } from "./CommentThread";

interface PostCardProps {
  post: PlacePost;
  isSelected: boolean;
  isLiked: boolean;
  nearbyDistanceMeters?: number | null;
  currentUser: AuthUserProfile | null;
  upvotedCommentIds: Set<string>;
  onSelect: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentId?: string | null,
    routeRating?: number | null
  ) => Promise<boolean>;
  onUpvoteComment: (postId: string, commentId: string) => void;
  onRouteToPost: (post: PlacePost) => void;
  onLoadSharedRoute?: (routeData: SharedRouteData, title: string) => void;
  onMessageUser?: (userId: string | undefined, username: string) => void;
  cardRef?: (el: HTMLElement | null) => void;
}

export function PostCard({
  post,
  isSelected,
  isLiked,
  nearbyDistanceMeters,
  currentUser,
  upvotedCommentIds,
  onSelect,
  onToggleLike,
  onAddComment,
  onUpvoteComment,
  onRouteToPost,
  onLoadSharedRoute,
  onMessageUser,
  cardRef,
}: PostCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [showDmPrompt, setShowDmPrompt] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxUrl) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [lightboxUrl]);

  const isEmptyOrDefaultImage =
    !post.imageUrl ||
    post.imageUrl === "/images/places/default.svg" ||
    failedUrl === post.imageUrl;
  const imgSrc = isEmptyOrDefaultImage
    ? "/images/places/default.svg"
    : post.imageUrl;

  const comments = post.comments ?? [];
  const mediaUrls = post.mediaUrls ?? [];
  const mediaTypes = post.mediaTypes ?? [];
  const hasVideo = mediaTypes.includes("video");

  // Paylaşılan rota yorumlarından ortalama yıldız puanı hesapla
  const routeRatings = comments
    .map((c) => c.routeRating)
    .filter((r): r is number => typeof r === "number" && r >= 1 && r <= 5);
  const avgRouteRating =
    routeRatings.length > 0
      ? (
          routeRatings.reduce((sum, r) => sum + r, 0) / routeRatings.length
        ).toFixed(1)
      : null;

  return (
    <article
      ref={cardRef}
      onClick={() => onSelect(post.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(post.id);
        }
      }}
      aria-pressed={isSelected}
      className={`group relative cursor-pointer overflow-hidden rounded-2xl transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2942] dark:focus-visible:ring-amber-400 ${
        isSelected
          ? "bg-white ring-2 ring-[#0F2942] shadow-[0_10px_30px_-10px_rgba(15,41,66,0.28)] dark:bg-[#0F172A] dark:ring-[#D97706]"
          : "bg-white ring-1 ring-slate-900/5 shadow-sm hover:shadow-md hover:ring-[#0F2942]/20 dark:bg-[#0F172A]/85 dark:ring-white/10 dark:shadow-none dark:hover:bg-[#131E33]"
      }`}
    >
      {/* Medya / Kapak Alanı (Tam Sığdır - Kırpma Yok) */}
      {(post.postType !== "route" || mediaUrls.length > 0) && (
        <div className="px-3 pt-3">
          <div className="relative overflow-hidden rounded-xl bg-slate-900/5 dark:bg-slate-900/60">
            {hasVideo ? (
              <video
                src={mediaUrls[mediaTypes.indexOf("video")]}
                controls
                playsInline
                onClick={(e) => e.stopPropagation()}
                className="max-h-[380px] w-full rounded-xl object-contain"
              />
            ) : isEmptyOrDefaultImage ? (
              <div className="flex h-36 w-full flex-col items-start justify-between rounded-xl bg-gradient-to-br from-[#0F2942] via-[#163B5C] to-[#1E3A5F] p-4 text-white">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                  <span className="h-2 w-2 rounded-full bg-[#f29cb5]" />
                  <span className="h-2 w-2 rounded-full bg-[#16a34a]" />
                  <span className="ml-1 text-[10px] font-semibold uppercase tracking-wider text-sky-200/90">
                    {post.district}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <p className="line-clamp-1 text-sm font-bold tracking-tight text-white">
                    {post.title}
                  </p>
                  <p className="text-[11px] text-sky-200/80">
                    İstanbul Rotam · Keşif Notu
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxUrl(imgSrc);
                }}
                aria-label="Fotoğrafı tam ekran görüntüle"
                className="group/img relative block w-full cursor-zoom-in focus:outline-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgSrc}
                  alt={post.title}
                  onError={() => setFailedUrl(post.imageUrl)}
                  className="max-h-[380px] w-full rounded-xl object-contain"
                />
                <span className="pointer-events-none absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#0F2942]/80 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover/img:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5" />
                </span>
              </button>
            )}

            {/* Fotoğraf üzerinde en fazla 1 küçük köşe rozeti */}
            {isSelected ? (
              <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-teal-500/95 px-2 py-0.5 text-[10px] font-semibold text-slate-950 shadow-sm">
                <Navigation className="h-2.5 w-2.5" />
                Odaklandı
              </span>
            ) : typeof nearbyDistanceMeters === "number" ? (
              <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-sm">
                <Radar className="h-2.5 w-2.5" />
                {Math.round(nearbyDistanceMeters)} m
              </span>
            ) : post.visibility === "private" ? (
              <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-sm">
                <Lock className="h-2.5 w-2.5" />
                Özel
              </span>
            ) : null}
          </div>

          {/* Fotoğraf Altı Meta Satırı (@kullanıcı, tarih, ilçe/rozet) */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDmPrompt((prev) => !prev);
                }}
                className="font-semibold text-slate-900 hover:text-teal-600 hover:underline dark:text-slate-100 dark:hover:text-teal-300"
              >
                @{post.username}
              </button>
              {showDmPrompt && onMessageUser && post.userId !== currentUser?.id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDmPrompt(false);
                    onMessageUser(post.userId, post.username);
                  }}
                  className="rounded-full bg-teal-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-sm hover:bg-teal-400"
                >
                  Mesaj Gönder
                </button>
              )}
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0F2942]/8 px-2 py-0.5 text-[10px] font-semibold text-[#0F2942] dark:bg-white/10 dark:text-sky-200">
                <MapPin className="h-2.5 w-2.5 text-[#D97706]" />
                {post.district}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {post.createdAt}
            </span>
          </div>
        </div>
      )}

      {/* Çoklu ek medya küçük şeridi */}
      {mediaUrls.length > 1 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-800 dark:bg-slate-950"
        >
          {mediaUrls.map((url, idx) =>
            mediaTypes[idx] === "video" ? (
              <video
                key={`${url}-${idx}`}
                src={url}
                controls
                playsInline
                className="h-14 w-20 shrink-0 rounded-lg object-cover"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={`${url}-${idx}`}
                src={url}
                alt={`${post.title} medya ${idx + 1}`}
                onClick={() => setLightboxUrl(url)}
                className="h-14 w-20 shrink-0 cursor-zoom-in rounded-lg bg-slate-900/10 object-contain"
              />
            )
          )}
        </div>
      )}

      {/* İçerik alanı */}
      <div className="space-y-2.5 p-4">
        {/* Rota gönderisi üst bilgisi */}
        {post.postType === "route" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <Route className="h-3 w-3" />
                Paylaşılan Rota
              </span>
              {post.visibility === "private" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-3 w-3" />
                  Özel
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              {avgRouteRating && (
                <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {avgRouteRating} ({routeRatings.length})
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDmPrompt((prev) => !prev);
                }}
                className="font-medium hover:text-teal-600 hover:underline dark:hover:text-teal-300"
              >
                @{post.username}
              </button>
              {showDmPrompt && onMessageUser && post.userId !== currentUser?.id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDmPrompt(false);
                    onMessageUser(post.userId, post.username);
                  }}
                  className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-teal-500 dark:text-slate-950"
                >
                  Mesaj Gönder
                </button>
              )}
            </div>
          </div>
        )}

        {/* Başlık & Mekan Değerlendirme Yıldızları */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-bold leading-snug text-[#0F2942] transition-colors group-hover:text-[#D97706] dark:text-slate-50 dark:group-hover:text-amber-300">
            {post.title}
          </h3>
          {post.postType === "review" &&
            typeof post.rating === "number" &&
            post.rating > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {post.rating}/5
              </span>
            )}
        </div>

        <p className="line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300/90">
          {post.description}
        </p>

        {/* Pozitif (+) ve Negatif (-) Maddeler */}
        {((post.pros && post.pros.length > 0) ||
          (post.cons && post.cons.length > 0)) && (
          <div className="flex flex-wrap gap-1.5">
            {post.pros?.map((p, idx) => (
              <span
                key={`pro-${idx}`}
                className="inline-flex items-center rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
              >
                + {p}
              </span>
            ))}
            {post.cons?.map((c, idx) => (
              <span
                key={`con-${idx}`}
                className="inline-flex items-center rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-800 dark:text-rose-300"
              >
                - {c}
              </span>
            ))}
          </div>
        )}

        {/* Paylaşılan Rota Özeti & Açma Butonu */}
        {post.postType === "route" && post.routeData && (
          <div className="space-y-2 rounded-xl border border-teal-500/30 bg-slate-50 p-3 dark:border-teal-500/25 dark:bg-slate-950/70">
            <div className="flex flex-wrap items-center gap-1">
              {post.routeData.usedLineCodes.map((code, idx) => (
                <span
                  key={`${code}-${idx}`}
                  className="rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-teal-500 dark:text-slate-950"
                >
                  {code}
                </span>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                {post.routeData.totalDurationMin} dk ·{" "}
                {post.routeData.totalDistanceKm} km ·{" "}
                {post.routeData.transferCount} aktarma
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
                {formatTry(post.routeData.totalFareTry)}
              </span>
            </div>
            {onLoadSharedRoute && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLoadSharedRoute(post.routeData!, post.title);
                }}
                className="w-full rounded-xl bg-teal-600 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                Haritada Rotayı Aç
              </button>
            )}
          </div>
        )}

        {post.transitTip && (
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800/80 dark:bg-slate-950/60 dark:text-slate-300">
            <TrainFront className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
            <span className="leading-snug">{post.transitTip}</span>
          </div>
        )}

        {/* Etkileşim Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(post.id);
              }}
              aria-label={isLiked ? "Beğeniyi kaldır" : "Beğen"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                isLiked
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300"
                  : "border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 transition-transform ${
                  isLiked
                    ? "scale-110 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400"
                    : ""
                }`}
              />
              <span>{post.likes}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowComments((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                showComments
                  ? "border-teal-500/40 bg-teal-500/15 text-teal-700 dark:text-teal-200"
                  : "border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{comments.length}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRouteToPost(post);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-800 transition-colors hover:border-amber-500/60 hover:bg-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:border-amber-400/60 dark:hover:bg-amber-500/20"
          >
            <Route className="h-3.5 w-3.5" />
            <span>Buraya Rota Çiz</span>
          </button>
        </div>

        {/* Reddit Tarzı İç İçe Yorum Ağacı */}
        {showComments && (
          <CommentThread
            postId={post.id}
            postType={post.postType}
            comments={comments}
            currentUser={currentUser}
            upvotedCommentIds={upvotedCommentIds}
            onAddComment={onAddComment}
            onUpvoteComment={onUpvoteComment}
            onMessageUser={onMessageUser}
          />
        )}
      </div>

      {/* Tam Ekran Lightbox Modalı */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={post.title}
          onClick={(e) => {
            e.stopPropagation();
            setLightboxUrl(null);
          }}
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxUrl(null);
            }}
            aria-label="Görseli kapat"
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-900/80 text-white hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt={post.title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </article>
  );
}
