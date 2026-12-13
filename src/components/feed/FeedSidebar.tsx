"use client";

import { useEffect, useRef } from "react";
import {
  Compass,
  LogIn,
  LogOut,
  MapPin,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { AuthUserProfile, PlacePost } from "@/types";
import { PostCard } from "./PostCard";
import { TransitFarePanel } from "@/components/transit/TransitFarePanel";

interface FeedSidebarProps {
  posts: PlacePost[];
  isLoading: boolean;
  isLiveFeed: boolean;
  currentUser: AuthUserProfile | null;
  allDistricts: string[];
  activeDistrict: string;
  searchQuery: string;
  selectedPostId: string | null;
  lastSelectionSource: "feed" | "map" | null;
  likedPostIds: Set<string>;
  onDistrictChange: (district: string) => void;
  onSearchChange: (query: string) => void;
  onSelectPost: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, content: string) => Promise<boolean>;
  onRouteToPost: (post: PlacePost) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function FeedSidebar({
  posts,
  isLoading,
  isLiveFeed,
  currentUser,
  allDistricts,
  activeDistrict,
  searchQuery,
  selectedPostId,
  lastSelectionSource,
  likedPostIds,
  onDistrictChange,
  onSearchChange,
  onSelectPost,
  onToggleLike,
  onAddComment,
  onRouteToPost,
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
                Sosyal keşif &amp; İBB ulaşım ağı
              </p>
            </div>
          </div>

          {/* Kullanıcı Giriş / Çıkış Kontrolü */}
          {currentUser ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-xl border border-teal-500/30 bg-teal-500/10 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-200">
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[96px] truncate">
                  @{currentUser.username}
                </span>
              </span>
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

        {/* Arama kutusu */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Mekan, ilçe veya deneyim ara..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500/40 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
          />
        </div>

        {/* İlçe filtre çipleri + mekan sayısı */}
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
      </div>

      {/* Kaydırılabilir Sosyal Akış */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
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
              Eşleşen deneyim bulunamadı
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Farklı bir ilçe seçin veya yeni bir mekan deneyimi paylaşın.
            </p>
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              isSelected={selectedPostId === post.id}
              isLiked={Boolean(post.likedByMe || likedPostIds.has(post.id))}
              currentUser={currentUser}
              onSelect={onSelectPost}
              onToggleLike={onToggleLike}
              onAddComment={onAddComment}
              onRouteToPost={onRouteToPost}
              cardRef={(el) => {
                cardRefs.current[post.id] = el;
              }}
            />
          ))
        )}

        {/* İstanbulkart Tarife Özeti */}
        <div className="pt-2">
          <TransitFarePanel />
        </div>
      </div>
    </aside>
  );
}
