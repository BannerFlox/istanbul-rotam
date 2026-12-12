import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { PlacePost, PostComment } from "@/types";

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

interface RawPostRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  district: string;
  image_url: string | null;
  latitude: number;
  longitude: number;
  created_at?: string;
  profiles?: { username?: string | null } | Array<{ username?: string | null }> | null;
  likes?: Array<{ id: string; user_id: string }> | null;
  comments?: Array<{
    id: string;
    post_id?: string;
    user_id: string;
    content: string;
    created_at?: string;
    profiles?: { username?: string | null } | Array<{ username?: string | null }> | null;
  }> | null;
}

function extractUsername(
  profiles: { username?: string | null } | Array<{ username?: string | null }> | null | undefined
): string {
  if (!profiles) return "istanbul_gezgin";
  if (Array.isArray(profiles)) {
    return profiles[0]?.username?.trim() || "istanbul_gezgin";
  }
  return profiles.username?.trim() || "istanbul_gezgin";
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
        latitude,
        longitude,
        created_at,
        profiles ( username ),
        likes ( id, user_id ),
        comments ( id, user_id, content, created_at, profiles ( username ) )
      `
      )
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const mapped = (data as unknown as RawPostRow[]).map((row) => {
        const likesList = row.likes ?? [];
        const commentsList = (row.comments ?? []).map(
          (c): PostComment => ({
            id: c.id,
            postId: row.id,
            userId: c.user_id,
            username: extractUsername(c.profiles),
            content: c.content,
            createdAt: formatRelativeDate(c.created_at),
          })
        );

        return {
          id: row.id,
          userId: row.user_id,
          title: row.title,
          description: row.description,
          district: row.district || "İstanbul",
          imageUrl: row.image_url || "/images/places/default.svg",
          lat: Number(row.latitude),
          lng: Number(row.longitude),
          username: extractUsername(row.profiles),
          likes: likesList.length,
          likedByMe: Boolean(
            currentUserId && likesList.some((l) => l.user_id === currentUserId)
          ),
          comments: commentsList,
          createdAt: formatRelativeDate(row.created_at),
          isMock: false,
        } satisfies PlacePost;
      });

      return { posts: mapped, isLive: true };
    }

    // İlişkisel join hata verirse ayrı sorgularla güvenli yedek akış
    const fallbackPostsRes = await supabase
      .from("posts")
      .select("id, user_id, title, description, district, image_url, latitude, longitude, created_at")
      .order("created_at", { ascending: false });

    if (fallbackPostsRes.error || !Array.isArray(fallbackPostsRes.data)) {
      return {
        posts: [],
        isLive: false,
        error: fallbackPostsRes.error?.message || error?.message,
      };
    }

    const [profilesRes, likesRes, commentsRes] = await Promise.all([
      supabase.from("profiles").select("id, username"),
      supabase.from("likes").select("id, post_id, user_id"),
      supabase
        .from("comments")
        .select("id, post_id, user_id, content, created_at")
        .order("created_at", { ascending: true }),
    ]);

    const profileMap = new Map<string, string>();
    (profilesRes.data ?? []).forEach((p: { id: string; username?: string }) => {
      if (p.username) profileMap.set(p.id, p.username);
    });

    const mapped = fallbackPostsRes.data.map((row) => {
      const postLikes = (likesRes.data ?? []).filter(
        (l: { post_id: string }) => l.post_id === row.id
      );
      const postComments: PostComment[] = (commentsRes.data ?? [])
        .filter((c: { post_id: string }) => c.post_id === row.id)
        .map((c: { id: string; user_id: string; content: string; created_at?: string }) => ({
          id: c.id,
          postId: row.id,
          userId: c.user_id,
          username: profileMap.get(c.user_id) || "istanbul_gezgin",
          content: c.content,
          createdAt: formatRelativeDate(c.created_at),
        }));

      return {
        id: row.id,
        userId: row.user_id,
        title: row.title,
        description: row.description,
        district: row.district || "İstanbul",
        imageUrl: row.image_url || "/images/places/default.svg",
        lat: Number(row.latitude),
        lng: Number(row.longitude),
        username: profileMap.get(row.user_id) || "istanbul_gezgin",
        likes: postLikes.length,
        likedByMe: Boolean(
          currentUserId &&
            postLikes.some((l: { user_id: string }) => l.user_id === currentUserId)
        ),
        comments: postComments,
        createdAt: formatRelativeDate(row.created_at),
        isMock: false,
      } satisfies PlacePost;
    });

    return { posts: mapped, isLive: true };
  } catch (err) {
    return {
      posts: [],
      isLive: false,
      error: err instanceof Error ? err.message : "Veritabanı bağlantı hatası",
    };
  }
}

export async function uploadPostImage(
  file: File,
  userId: string
): Promise<{ publicUrl: string | null; error?: string }> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const cleanExt = ext.replace(/[^a-z0-9]/g, "") || "jpg";
  const filePath = `${userId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${cleanExt}`;

  const { error: uploadError } = await supabase.storage
    .from("post-images")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return { publicUrl: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from("post-images").getPublicUrl(filePath);
  return { publicUrl: data.publicUrl };
}
