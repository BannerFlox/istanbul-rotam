import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { formatRelativeDate } from "@/lib/supabasePosts";
import {
  AppNotification,
  NotificationType,
  PlacePost,
  SavedPlace,
  SavedPlaceIcon,
  UserBadge,
} from "@/types";

const SAVED_PLACES_STORAGE_KEY = "istanbul-rotam-saved-places";
const NOTIFICATIONS_STORAGE_KEY = "istanbul-rotam-notifications";

export function readLocalSavedPlaces(): SavedPlace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_PLACES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPlace[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalSavedPlaces(places: SavedPlace[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SAVED_PLACES_STORAGE_KEY, JSON.stringify(places));
  } catch {
    // sessizce geç
  }
}

export async function fetchSavedPlaces(
  userId?: string | null
): Promise<SavedPlace[]> {
  if (!isSupabaseConfigured || !userId) {
    return readLocalSavedPlaces();
  }

  try {
    const { data, error } = await supabase
      .from("saved_places")
      .select("id, user_id, label, icon, latitude, longitude, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (error || !data) {
      return readLocalSavedPlaces();
    }

    const mapped: SavedPlace[] = data.map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      label: String(row.label),
      icon: (row.icon as SavedPlaceIcon) || "star",
      lat: Number(row.latitude),
      lng: Number(row.longitude),
      createdAt: formatRelativeDate(row.created_at),
    }));
    writeLocalSavedPlaces(mapped);
    return mapped;
  } catch {
    return readLocalSavedPlaces();
  }
}

export async function addSavedPlace(
  userId: string | null | undefined,
  place: Omit<SavedPlace, "id" | "userId" | "createdAt">
): Promise<{ place: SavedPlace; synced: boolean }> {
  const localItem: SavedPlace = {
    id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: userId ?? undefined,
    label: place.label,
    icon: place.icon,
    lat: place.lat,
    lng: place.lng,
    createdAt: "Az önce",
  };

  if (isSupabaseConfigured && userId) {
    try {
      const { data, error } = await supabase
        .from("saved_places")
        .insert({
          user_id: userId,
          label: place.label,
          icon: place.icon,
          latitude: place.lat,
          longitude: place.lng,
        })
        .select("id, user_id, label, icon, latitude, longitude, created_at")
        .single();

      if (!error && data) {
        const created: SavedPlace = {
          id: String(data.id),
          userId: String(data.user_id),
          label: String(data.label),
          icon: (data.icon as SavedPlaceIcon) || "star",
          lat: Number(data.latitude),
          lng: Number(data.longitude),
          createdAt: formatRelativeDate(data.created_at),
        };
        const current = readLocalSavedPlaces();
        writeLocalSavedPlaces([...current, created]);
        return { place: created, synced: true };
      }
    } catch {
      // localStorage fallback
    }
  }

  const current = readLocalSavedPlaces();
  writeLocalSavedPlaces([...current, localItem]);
  return { place: localItem, synced: false };
}

export async function removeSavedPlace(
  userId: string | null | undefined,
  placeId: string
): Promise<void> {
  const nextLocal = readLocalSavedPlaces().filter((p) => p.id !== placeId);
  writeLocalSavedPlaces(nextLocal);

  if (isSupabaseConfigured && userId && !placeId.startsWith("sp-")) {
    try {
      await supabase
        .from("saved_places")
        .delete()
        .eq("id", placeId)
        .eq("user_id", userId);
    } catch {
      // sessizce geç
    }
  }
}

// --- Bildirimler (notifications) ---
export function readLocalNotifications(userId?: string | null): AppNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AppNotification[];
    if (!Array.isArray(parsed)) return [];
    return userId ? parsed.filter((n) => n.userId === userId) : parsed;
  } catch {
    return [];
  }
}

export function writeLocalNotifications(list: AppNotification[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(list.slice(0, 60))
    );
  } catch {
    // sessizce geç
  }
}

export function mapNotificationRow(
  row: Record<string, unknown>
): AppNotification {
  return {
    id: String(row.id ?? `notif-${Date.now()}`),
    userId: String(row.user_id ?? ""),
    type: (row.type as NotificationType) || "comment",
    title: String(row.title ?? "Bildirim"),
    body: String(row.body ?? row.message ?? ""),
    targetType:
      (row.target_type as AppNotification["targetType"]) || "post",
    targetId: typeof row.target_id === "string" ? row.target_id : null,
    targetUsername:
      typeof row.target_username === "string" ? row.target_username : null,
    isRead: Boolean(row.is_read),
    createdAt: formatRelativeDate(
      typeof row.created_at === "string" ? row.created_at : undefined
    ),
  };
}

export async function fetchNotifications(
  userId: string
): Promise<AppNotification[]> {
  if (!isSupabaseConfigured || !userId) {
    return readLocalNotifications(userId);
  }
  try {
    const { data, error } = await supabase
      .from("notifications")
      .select(
        "id, user_id, type, title, body, target_type, target_id, target_username, is_read, created_at"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error || !data) {
      return readLocalNotifications(userId);
    }

    const mapped = data.map((r) =>
      mapNotificationRow(r as unknown as Record<string, unknown>)
    );
    writeLocalNotifications(mapped);
    return mapped;
  } catch {
    return readLocalNotifications(userId);
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const local = readLocalNotifications().map((n) =>
    n.userId === userId ? { ...n, isRead: true } : n
  );
  writeLocalNotifications(local);

  if (isSupabaseConfigured && userId) {
    try {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false);
    } catch {
      // sessizce geç
    }
  }
}

export async function markNotificationRead(
  userId: string,
  notifId: string
): Promise<void> {
  const local = readLocalNotifications().map((n) =>
    n.id === notifId ? { ...n, isRead: true } : n
  );
  writeLocalNotifications(local);

  if (isSupabaseConfigured && userId && !notifId.startsWith("local-n-")) {
    try {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notifId)
        .eq("user_id", userId);
    } catch {
      // sessizce geç
    }
  }
}

export async function createNotification(
  input: Omit<AppNotification, "id" | "isRead" | "createdAt">
): Promise<AppNotification | null> {
  if (!input.userId) return null;
  const fallback: AppNotification = {
    ...input,
    id: `local-n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    isRead: false,
    createdAt: "Az önce",
  };

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("notifications")
        .insert({
          user_id: input.userId,
          type: input.type,
          title: input.title,
          body: input.body,
          target_type: input.targetType,
          target_id: input.targetId ?? null,
          target_username: input.targetUsername ?? null,
          is_read: false,
        })
        .select(
          "id, user_id, type, title, body, target_type, target_id, target_username, is_read, created_at"
        )
        .single();

      if (!error && data) {
        return mapNotificationRow(data as unknown as Record<string, unknown>);
      }
    } catch {
      // sessizce geç
    }
  }

  const current = readLocalNotifications();
  writeLocalNotifications([fallback, ...current]);
  return fallback;
}

// --- Rozet & Katkı Puanı Hesaplama (user_badges) ---
export interface ExplorerStats {
  username: string;
  userId?: string;
  points: number;
  postCount: number;
  routeCount: number;
  reviewCount: number;
  totalLikes: number;
  badges: UserBadge[];
}

export function computeBadgesAndPoints(params: {
  userId: string;
  username: string;
  posts: PlacePost[];
  completedEventsCount?: number;
}): ExplorerStats {
  const { userId, username, posts, completedEventsCount = 0 } = params;
  const userPosts = posts.filter(
    (p) =>
      (p.userId && p.userId === userId) ||
      p.username.toLocaleLowerCase("tr-TR") ===
        username.toLocaleLowerCase("tr-TR")
  );

  const routePosts = userPosts.filter((p) => p.postType === "route");
  const reviewPosts = userPosts.filter(
    (p) =>
      p.postType === "review" ||
      (p.pros && p.pros.length > 0) ||
      (p.cons && p.cons.length > 0)
  );
  const totalLikes = userPosts.reduce((acc, p) => acc + (p.likes || 0), 0);
  const usesM7 = userPosts.some(
    (p) =>
      p.routeData?.usedLineCodes?.some((c) => c.toUpperCase() === "M7") ||
      (p.transitTip || "").toUpperCase().includes("M7") ||
      p.description.toUpperCase().includes("M7")
  );

  const points =
    userPosts.length * 10 +
    routePosts.length * 25 +
    reviewPosts.length * 20 +
    completedEventsCount * 35 +
    totalLikes * 2;

  const badges: UserBadge[] = [];

  if (routePosts.length >= 1) {
    badges.push({
      id: `${userId}-first-route`,
      userId,
      code: "istanbul_rehberi",
      title: "İstanbul Rehberi",
      description: "Toplulukla ilk ulaşım rotasını paylaştı.",
      color: "#0d9488",
      points: 25,
    });
  }

  if (usesM7 || reviewPosts.length >= 1) {
    badges.push({
      id: `${userId}-watcher`,
      userId,
      code: "hat_gozcusu",
      title: "Hat Gözcüsü",
      description: "Durak, hat veya durum değerlendirmeleriyle katkı sağladı.",
      color: "#ec4899",
      points: 20,
    });
  }

  if (completedEventsCount >= 1 || routePosts.length >= 2) {
    badges.push({
      id: `${userId}-leader`,
      userId,
      code: "bulusma_lideri",
      title: "Buluşma Lideri",
      description: "Grup yürüyüşü veya çoklu rota paylaşımıyla öncülük etti.",
      color: "#6366f1",
      points: 35,
    });
  }

  if (userPosts.length >= 2 || reviewPosts.length >= 1 || points >= 40) {
    badges.push({
      id: `${userId}-explorer`,
      userId,
      code: "aktif_kasif",
      title: "Aktif Kaşif",
      description: "Değerlendirme ve anı paylaşımlarıyla İstanbul'u keşfetti.",
      color: "#f59e0b",
      points: 15,
    });
  }

  return {
    username,
    userId,
    points,
    postCount: userPosts.length,
    routeCount: routePosts.length,
    reviewCount: reviewPosts.length,
    totalLikes,
    badges,
  };
}

export async function syncUserBadgesToSupabase(
  badges: UserBadge[]
): Promise<void> {
  if (!isSupabaseConfigured || badges.length === 0) return;
  try {
    for (const b of badges) {
      await supabase.from("user_badges").upsert(
        {
          user_id: b.userId,
          badge_code: b.code,
          badge_title: b.title,
          points: b.points,
        },
        { onConflict: "user_id,badge_code" }
      );
    }
  } catch {
    // sessizce geç
  }
}

export function buildExplorerLeaderboard(posts: PlacePost[]): ExplorerStats[] {
  const byUser = new Map<string, { userId: string; username: string }>();
  for (const p of posts) {
    if (p.visibility === "private") continue;
    const key = p.username.toLocaleLowerCase("tr-TR");
    if (!byUser.has(key)) {
      byUser.set(key, { userId: p.userId || key, username: p.username });
    }
  }
  return Array.from(byUser.values())
    .map((u) => computeBadgesAndPoints({ userId: u.userId, username: u.username, posts }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
}
