import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  MediaKind,
  PlacePost,
  PostComment,
  PostType,
  PostVisibility,
  SharedRouteData,
} from "@/types";

export function formatRelativeDate(isoDate?: string | null): string {
  if (!isoDate) return "Az önce";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Az önce";

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Az önce";
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} saat önce`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Dün";
  if (diffDay < 7) return `${diffDay} gün önce`;

  return date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
  });
}

interface RawCommentRow {
  id: string;
  post_id?: string;
  user_id: string;
  content?: string | null;
  comment_text?: string | null;
  parent_id?: string | null;
  upvotes?: number | null;
  route_rating?: number | null;
  created_at?: string;
  profiles?:
    | { username?: string | null; is_banned?: boolean | null }
    | Array<{ username?: string | null; is_banned?: boolean | null }>
    | null;
}

interface RawPostRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  district: string;
  image_url: string | null;
  media_urls?: string[] | null;
  media_types?: string[] | null;
  latitude: number;
  longitude: number;
  created_at?: string;
  transit_hint?: string | null;
  visibility?: string | null;
  post_type?: string | null;
  pros?: string[] | null;
  cons?: string[] | null;
  rating?: number | null;
  route_data?: SharedRouteData | null;
  profiles?:
    | { username?: string | null; is_banned?: boolean | null }
    | Array<{ username?: string | null; is_banned?: boolean | null }>
    | null;
  likes?: Array<{ id: string; user_id: string }> | null;
  comments?: RawCommentRow[] | null;
}

function isAuthorBanned(
  profiles:
    | { username?: string | null; is_banned?: boolean | null }
    | Array<{ username?: string | null; is_banned?: boolean | null }>
    | null
    | undefined
): boolean {
  if (!profiles) return false;
  if (Array.isArray(profiles)) {
    return profiles[0]?.is_banned === true;
  }
  return profiles.is_banned === true;
}

function extractUsername(
  profiles:
    | { username?: string | null }
    | Array<{ username?: string | null }>
    | null
    | undefined
): string {
  if (!profiles) return "istanbul_gezgin";
  if (Array.isArray(profiles)) {
    return profiles[0]?.username?.trim() || "istanbul_gezgin";
  }
  return profiles.username?.trim() || "istanbul_gezgin";
}

function normalizeMediaTypes(
  urls: string[],
  rawTypes?: string[] | null
): MediaKind[] {
  return urls.map((url, idx) => {
    const t = rawTypes?.[idx]?.toLowerCase() ?? "";
    if (t.includes("video") || /\.(mp4|webm|mov)(\?|$)/i.test(url)) {
      return "video";
    }
    return "image";
  });
}

function mapRawPost(
  row: RawPostRow,
  currentUserId?: string | null,
  profileMap?: Map<string, string>,
  fallbackLikes?: Array<{ post_id: string; user_id: string }>,
  fallbackComments?: RawCommentRow[]
): PlacePost {
  const likesList =
    row.likes ??
    (fallbackLikes ?? []).filter((l) => l.post_id === row.id);
  const rawComments =
    row.comments ??
    (fallbackComments ?? []).filter((c) => c.post_id === row.id);

  const commentsList: PostComment[] = rawComments.map((c) => ({
    id: c.id,
    postId: row.id,
    userId: c.user_id,
    username:
      profileMap?.get(c.user_id) ?? extractUsername(c.profiles),
    content: (c.content || c.comment_text || "").trim(),
    parentId: c.parent_id ?? null,
    upvotes: typeof c.upvotes === "number" ? c.upvotes : 0,
    routeRating: typeof c.route_rating === "number" ? c.route_rating : null,
    createdAt: formatRelativeDate(c.created_at),
  }));

  const rawMediaUrls = Array.isArray(row.media_urls)
    ? row.media_urls.filter((u): u is string => typeof u === "string" && u.length > 0)
    : [];
  const primaryImage =
    row.image_url ||
    rawMediaUrls.find((_, idx) => !row.media_types?.[idx]?.includes("video")) ||
    "/images/places/default.svg";

  const combinedMediaUrls =
    rawMediaUrls.length > 0
      ? rawMediaUrls
      : row.image_url
      ? [row.image_url]
      : [];

  const visibility: PostVisibility =
    row.visibility === "private" ? "private" : "public";
  const postType: PostType =
    row.post_type === "review"
      ? "review"
      : row.post_type === "route"
      ? "route"
      : "memory";

  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    district: row.district || "İstanbul",
    imageUrl: primaryImage,
    mediaUrls: combinedMediaUrls,
    mediaTypes: normalizeMediaTypes(combinedMediaUrls, row.media_types),
    lat: Number(row.latitude),
    lng: Number(row.longitude),
    username: profileMap?.get(row.user_id) ?? extractUsername(row.profiles),
    likes: likesList.length,
    likedByMe: Boolean(
      currentUserId && likesList.some((l) => l.user_id === currentUserId)
    ),
    comments: commentsList,
    createdAt: formatRelativeDate(row.created_at),
    transitTip: row.transit_hint ?? undefined,
    visibility,
    postType,
    pros: Array.isArray(row.pros) ? row.pros : [],
    cons: Array.isArray(row.cons) ? row.cons : [],
    rating: typeof row.rating === "number" ? row.rating : null,
    routeData: row.route_data ?? null,
    isMock: false,
  };
}

export async function fetchLivePosts(currentUserId?: string | null): Promise<{
  posts: PlacePost[];
  isLive: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured) {
    return { posts: [], isLive: false };
  }

  try {
    const { data, error } = await supabase
      .from("posts")
      .select(
        `
        id,
        user_id,
        title,
        description,
        district,
        image_url,
        media_urls,
        media_types,
        latitude,
        longitude,
        created_at,
        transit_hint,
        visibility,
        post_type,
        pros,
        cons,
        rating,
        route_data,
        profiles ( username, is_banned ),
        likes ( id, user_id ),
        comments ( id, user_id, content, comment_text, parent_id, upvotes, route_rating, created_at, profiles ( username ) )
      `
      )
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const mapped = (data as unknown as RawPostRow[])
        .filter((row) => !isAuthorBanned(row.profiles))
        .map((row) => mapRawPost(row, currentUserId));
      return { posts: mapped, isLive: true };
    }

    // İlişkisel join hata verirse ayrı sorgularla güvenli yedek akış
    const fallbackPostsRes = await supabase
      .from("posts")
      .select(
        "id, user_id, title, description, district, image_url, media_urls, media_types, latitude, longitude, created_at, transit_hint, visibility, post_type, pros, cons, rating, route_data"
      )
      .order("created_at", { ascending: false });

    if (fallbackPostsRes.error || !Array.isArray(fallbackPostsRes.data)) {
      return {
        posts: [],
        isLive: false,
        error: fallbackPostsRes.error?.message || error?.message,
      };
    }

    const [profilesRes, likesRes, commentsRes] = await Promise.all([
      supabase.from("profiles").select("id, username, is_banned"),
      supabase.from("likes").select("id, post_id, user_id"),
      supabase
        .from("comments")
        .select(
          "id, post_id, user_id, content, comment_text, parent_id, upvotes, route_rating, created_at"
        )
        .order("created_at", { ascending: true }),
    ]);

    let safeProfiles =
      (profilesRes.data as Array<{
        id: string;
        username?: string;
        is_banned?: boolean;
      }> | null) ?? [];
    if (profilesRes.error) {
      const basicProfiles = await supabase
        .from("profiles")
        .select("id, username");
      safeProfiles =
        (basicProfiles.data as Array<{
          id: string;
          username?: string;
          is_banned?: boolean;
        }> | null) ?? [];
    }

    const profileMap = new Map<string, string>();
    const bannedUserIds = new Set<string>();
    safeProfiles.forEach((p) => {
      if (p.username) profileMap.set(p.id, p.username);
      if (p.is_banned === true) bannedUserIds.add(p.id);
    });

    const mapped = (fallbackPostsRes.data as unknown as RawPostRow[])
      .filter((row) => !bannedUserIds.has(row.user_id))
      .map((row) =>
        mapRawPost(
          row,
          currentUserId,
          profileMap,
          (likesRes.data ?? []) as Array<{ post_id: string; user_id: string }>,
          (commentsRes.data ?? []) as RawCommentRow[]
        )
      );

    return { posts: mapped, isLive: true };
  } catch (err) {
    return {
      posts: [],
      isLive: false,
      error: err instanceof Error ? err.message : "Veritabanı bağlantı hatası",
    };
  }
}

export async function uploadPostMedia(
  file: File,
  userId: string
): Promise<{ publicUrl: string | null; mediaType: MediaKind; error?: string }> {
  const isVideo = file.type.startsWith("video/");
  const mediaType: MediaKind = isVideo ? "video" : "image";
  const ext = file.name.split(".").pop()?.toLowerCase() || (isVideo ? "mp4" : "jpg");
  const cleanExt = ext.replace(/[^a-z0-9]/g, "") || (isVideo ? "mp4" : "jpg");
  const filePath = `${userId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${cleanExt}`;

  const { error: uploadError } = await supabase.storage
    .from("post-images")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || undefined,
    });

  if (uploadError) {
    return { publicUrl: null, mediaType, error: uploadError.message };
  }

  const { data } = supabase.storage.from("post-images").getPublicUrl(filePath);
  return { publicUrl: data.publicUrl, mediaType };
}
