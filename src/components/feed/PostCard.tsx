"use client";

import { useState } from "react";
import {
  Heart,
  MapPin,
  MessageCircle,
  Navigation,
  Route,
  Send,
  TrainFront,
} from "lucide-react";
import { AuthUserProfile, PlacePost } from "@/types";

interface PostCardProps {
  post: PlacePost;
  isSelected: boolean;
  isLiked: boolean;
  currentUser: AuthUserProfile | null;
  onSelect: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<boolean>;
  onRouteToPost: (post: PlacePost) => void;
  cardRef?: (el: HTMLElement | null) => void;
}

export function PostCard({
  post,
  isSelected,
  isLiked,
  currentUser,
  onSelect,
  onToggleLike,
  onAddComment,
  onRouteToPost,
  cardRef,
}: PostCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [isSendingComment, setIsSendingComment] = useState(false);

  const imgSrc =
    !post.imageUrl || failedUrl === post.imageUrl
      ? "/images/places/default.svg"
      : post.imageUrl;

  const comments = post.comments ?? [];

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setIsSendingComment(true);
    try {
      const ok = await onAddComment(post.id, trimmed);
      if (ok) setCommentText("");
    } finally {
      setIsSendingComment(false);
    }
  };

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
      className={`group relative cursor-pointer overflow-hidden rounded-2xl border transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
        isSelected
          ? "border-teal-500 bg-white shadow-[0_0_0_1px_rgba(20,184,166,0.35),0_12px_30px_-10px_rgba(20,184,166,0.28)] dark:border-teal-400/80 dark:bg-slate-900/95 dark:shadow-[0_0_0_1px_rgba(45,212,191,0.35),0_12px_30px_-10px_rgba(20,184,166,0.35)]"
          : "border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow-md dark:border-slate-800/90 dark:bg-slate-900/55 dark:shadow-none dark:hover:border-slate-700 dark:hover:bg-slate-900/85"
      }`}
    >
      {/* Görsel alanı */}
      <div className="relative h-40 w-full overflow-hidden bg-slate-200 dark:bg-slate-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imgSrc}
          alt={post.title}
          onError={() => setFailedUrl(post.imageUrl)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

        {/* İlçe rozeti */}
        <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-1 text-xs font-medium text-teal-300 backdrop-blur-md">
          <MapPin className="h-3.5 w-3.5 text-teal-400" />
          <span>{post.district}</span>
        </div>

        {/* Seçili durum göstergesi */}
        {isSelected && (
          <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-teal-500/95 px-2.5 py-1 text-[11px] font-semibold text-slate-950 shadow-sm">
            <Navigation className="h-3 w-3" />
            <span>Odaklandı</span>
          </div>
        )}

        {/* Kullanıcı ve zaman */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-slate-200">
          <span className="font-medium text-white">@{post.username}</span>
          <span className="text-slate-300">{post.createdAt}</span>
        </div>
      </div>

      {/* İçerik alanı */}
      <div className="space-y-2.5 p-4">
        <h3 className="text-[15px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-teal-700 dark:text-slate-50 dark:group-hover:text-teal-200">
          {post.title}
        </h3>

        <p className="line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300/90">
          {post.description}
        </p>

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
                  isLiked ? "scale-110 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" : ""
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

        {/* Gerçek Zamanlı Yorum Alanı */}
        {showComments && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-2 space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800/80"
          >
            {comments.length === 0 ? (
              <p className="text-xs text-slate-500">
                Henüz yorum yok. İlk deneyimi sen paylaş!
              </p>
            ) : (
              <ul className="max-h-40 space-y-2 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800/80 dark:bg-slate-950/70"
                  >
                    <div className="mb-0.5 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-teal-700 dark:text-teal-300">
                        @{c.username}
                      </span>
                      <span className="text-slate-500">{c.createdAt}</span>
                    </div>
                    <p className="leading-relaxed text-slate-700 dark:text-slate-200">
                      {c.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleCommentSubmit} className="flex gap-1.5">
              <input
                type="text"
                disabled={isSendingComment}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  currentUser
                    ? "Yorumunuzu yazın..."
                    : "Yorum için giriş yapın..."
                }
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
              <button
                type="submit"
                disabled={isSendingComment || !commentText.trim()}
                aria-label="Yorumu gönder"
                className="inline-flex items-center justify-center rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
