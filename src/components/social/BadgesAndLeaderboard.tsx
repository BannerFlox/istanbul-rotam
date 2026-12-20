"use client";

import {
  Award,
  BarChart3,
  Compass,
  Flame,
  Route as RouteIcon,
  Star,
  Trophy,
} from "lucide-react";
import { ExplorerStats } from "@/lib/supabaseFeatures";
import {
  THEMATIC_COLLECTIONS,
  ThematicRouteCollection,
} from "@/data/thematicCollections";
import { PlacePost, SharedRouteData } from "@/types";
import { formatTry } from "@/components/transit/TransitFarePanel";

interface TransportReportCardProps {
  posts: PlacePost[];
  userId?: string;
}

export function TransportReportCard({ posts, userId }: TransportReportCardProps) {
  const userRoutes = posts.filter(
    (p) =>
      p.postType === "route" && (!userId || p.userId === userId)
  );
  const totalKm = Number(
    userRoutes
      .reduce((acc, p) => acc + (p.routeData?.totalDistanceKm ?? 4.5), 0)
      .toFixed(1)
  );
  const totalBoardings = userRoutes.reduce(
    (acc, p) => acc + Math.max(1, (p.routeData?.transferCount ?? 0) + 1),
    0
  );
  const payPerRide = userRoutes.reduce(
    (acc, p) => acc + (p.routeData?.totalFareTry ?? 46.2),
    0
  );
  const estSavings = Math.max(0, Number((payPerRide * 0.32).toFixed(2)));

  return (
    <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-50/80 to-white p-3 dark:from-sky-950/20 dark:to-slate-900/70">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
          <BarChart3 className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">
            Ulaşım Karnesi
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Kayıtlı {userRoutes.length} rotanızın tahmini özeti
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
        <div className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
          <span className="block text-slate-500">Toplam Km</span>
          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
            {totalKm} km
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
          <span className="block text-slate-500">Biniş</span>
          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
            {totalBoardings}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
          <span className="block text-slate-500">Abonman Avantajı</span>
          <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-300">
            {formatTry(estSavings)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface ThematicCollectionsCardProps {
  onSelectCollection: (col: ThematicRouteCollection) => void;
}

export function ThematicCollectionsCard({
  onSelectCollection,
}: ThematicCollectionsCardProps) {
  return (
    <div className="rounded-2xl border border-indigo-500/30 bg-white p-3 shadow-sm dark:border-indigo-500/20 dark:bg-slate-900/70">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
        <Compass className="h-3.5 w-3.5" />
        <span>Tematik Rota Koleksiyonları</span>
      </div>
      <div className="space-y-1.5">
        {THEMATIC_COLLECTIONS.map((col) => (
          <button
            key={col.id}
            type="button"
            onClick={() => onSelectCollection(col)}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-left transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/5 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                {col.title}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {col.subtitle}
              </p>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold text-white"
              style={{ backgroundColor: col.color }}
            >
              {col.badge}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface UserBadgesCardProps {
  stats: ExplorerStats;
}

export function UserBadgesCard({ stats }: UserBadgesCardProps) {
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-50/80 to-white p-3 dark:from-amber-950/20 dark:to-slate-900/70">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Katkı Puanı &amp; Rozetlerim
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {stats.routeCount} rota · {stats.reviewCount} değerlendirme ·{" "}
              {stats.postCount} paylaşım
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-amber-500 px-2.5 py-1 text-center text-slate-950">
          <p className="font-mono text-xs font-extrabold leading-none">
            {stats.points}
          </p>
          <p className="text-[9px] font-bold uppercase">Puan</p>
        </div>
      </div>

      {stats.badges.length === 0 ? (
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          İlk rotanızı veya değerlendirmenizi paylaşarak ilk rozetinizi kazanın!
        </p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {stats.badges.map((badge) => (
            <span
              key={badge.code}
              title={badge.description}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-white shadow-sm"
              style={{ backgroundColor: badge.color }}
            >
              <Trophy className="h-2.5 w-2.5" />
              {badge.title}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface ExploreLeaderboardProps {
  posts: PlacePost[];
  leaderboard: ExplorerStats[];
  onLoadSharedRoute: (routeData: SharedRouteData, title: string) => void;
  onSelectPost: (postId: string) => void;
}

export function ExploreLeaderboard({
  posts,
  leaderboard,
  onLoadSharedRoute,
  onSelectPost,
}: ExploreLeaderboardProps) {
  const topRoutes = posts
    .filter((p) => p.postType === "route" && p.visibility !== "private")
    .sort((a, b) => (b.likes || 0) - (a.likes || 0))
    .slice(0, 3);

  return (
    <div className="space-y-2.5">
      {/* En Faydalı Rotalar */}
      {topRoutes.length > 0 && (
        <div className="rounded-2xl border border-teal-500/30 bg-white p-3 shadow-sm dark:border-teal-500/20 dark:bg-slate-900/70">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300">
            <RouteIcon className="h-3.5 w-3.5" />
            <span>En Faydalı Rotalar</span>
          </div>
          <ul className="space-y-1.5">
            {topRoutes.map((route, idx) => (
              <li
                key={route.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-950/60"
              >
                <button
                  type="button"
                  onClick={() => onSelectPost(route.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="mr-1 font-mono font-bold text-teal-600 dark:text-teal-400">
                    #{idx + 1}
                  </span>
                  <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                    {route.title}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-300">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    {route.likes}
                  </span>
                  {route.routeData && (
                    <button
                      type="button"
                      onClick={() =>
                        onLoadSharedRoute(route.routeData!, route.title)
                      }
                      className="rounded-lg bg-teal-600 px-1.5 py-0.5 text-[9px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
                    >
                      Aç
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* En Aktif Kaşifler */}
      {leaderboard.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-white p-3 shadow-sm dark:border-amber-500/20 dark:bg-slate-900/70">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            <span>En Aktif Kaşifler</span>
          </div>
          <ul className="space-y-1.5">
            {leaderboard.slice(0, 4).map((entry, idx) => (
              <li
                key={`${entry.username}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="min-w-0">
                  <span className="mr-1.5 font-mono font-bold text-amber-600 dark:text-amber-400">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    @{entry.username}
                  </span>
                  {entry.badges[0] && (
                    <span
                      className="ml-1.5 rounded-full px-1.5 py-0.5 text-[8px] font-bold text-white"
                      style={{ backgroundColor: entry.badges[0].color }}
                    >
                      {entry.badges[0].title}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[10px] font-bold text-teal-700 dark:text-teal-300">
                  {entry.points} p
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
