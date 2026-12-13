import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { formatRelativeDate } from "@/lib/supabasePosts";
import {
  AuthUserProfile,
  Community,
  DirectMessage,
  EventLiveLocation,
  EventRouteData,
  GroupEvent,
} from "@/types";

export interface ProfileSummary {
  id: string;
  username: string;
}

export async function fetchAllProfiles(): Promise<ProfileSummary[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username")
    .order("username", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return data
    .filter((p) => Boolean(p.id && p.username))
    .map((p) => ({ id: String(p.id), username: String(p.username) }));
}

// =====================================================
// 1. DİREKT MESAJLAŞMA (direct_messages)
// =====================================================

interface RawDmRow {
  id: string;
  sender_id: string;
  receiver_id?: string;
  recipient_id?: string;
  content?: string;
  message?: string;
  created_at?: string;
}

export function mapDirectMessage(row: RawDmRow): DirectMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    receiverId: row.receiver_id ?? row.recipient_id ?? "",
    content: row.content ?? row.message ?? "",
    createdAt: formatRelativeDate(row.created_at),
    rawCreatedAt: row.created_at,
  };
}

export async function fetchDirectMessages(
  currentUserId: string
): Promise<DirectMessage[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from("direct_messages")
    .select("*")
    .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
    .order("created_at", { ascending: true });

  if (error || !Array.isArray(data)) return [];
  return (data as RawDmRow[]).map(mapDirectMessage);
}

export async function sendDirectMessage(
  senderId: string,
  receiverId: string,
  content: string
): Promise<{ message: DirectMessage | null; error?: string }> {
  const { data, error } = await supabase
    .from("direct_messages")
    .insert({
      sender_id: senderId,
      receiver_id: receiverId,
      content,
    })
    .select("*")
    .single();

  if (error) {
    return { message: null, error: error.message };
  }
  return { message: mapDirectMessage(data as RawDmRow) };
}

// =====================================================
// 2. TOPLULUKLAR (communities & community_members)
// =====================================================

interface RawCommunityRow {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  created_by?: string;
  creator_id?: string;
  user_id?: string;
  created_at?: string;
}

export async function fetchCommunities(
  currentUserId?: string | null
): Promise<Community[]> {
  if (!isSupabaseConfigured) return [];
  const [commRes, membersRes] = await Promise.all([
    supabase
      .from("communities")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("community_members").select("*"),
  ]);

  if (commRes.error || !Array.isArray(commRes.data)) {
    return [];
  }

  const members = Array.isArray(membersRes.data)
    ? (membersRes.data as Array<{ community_id: string; user_id: string }>)
    : [];

  return (commRes.data as RawCommunityRow[]).map((c) => {
    const commMembers = members.filter((m) => m.community_id === c.id);
    const cleanName = c.name.startsWith("r/") ? c.name : `r/${c.name}`;
    return {
      id: c.id,
      name: cleanName,
      slug:
        c.slug ||
        cleanName
          .replace(/^r\//, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-"),
      description: c.description ?? "",
      createdBy: c.created_by ?? c.creator_id ?? c.user_id ?? "",
      createdAt: formatRelativeDate(c.created_at),
      memberCount: commMembers.length,
      isMember: Boolean(
        currentUserId && commMembers.some((m) => m.user_id === currentUserId)
      ),
    };
  });
}

export async function createCommunity(
  user: AuthUserProfile,
  rawName: string,
  description: string
): Promise<{ community: Community | null; error?: string }> {
  const cleanCore = rawName.trim().replace(/^r\//i, "").replace(/\s+/g, "");
  const displayName = `r/${cleanCore}`;
  const slug = cleanCore
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  // created_by veya creator_id şemasına uyumlu ekleme
  let insertRes = await supabase
    .from("communities")
    .insert({
      name: displayName,
      slug,
      description: description.trim(),
      created_by: user.id,
    })
    .select("*")
    .single();

  if (
    insertRes.error &&
    insertRes.error.message.includes("created_by")
  ) {
    insertRes = await supabase
      .from("communities")
      .insert({
        name: displayName,
        slug,
        description: description.trim(),
        creator_id: user.id,
      })
      .select("*")
      .single();
  }

  if (insertRes.error || !insertRes.data) {
    return {
      community: null,
      error: insertRes.error?.message || "Topluluk oluşturulamadı.",
    };
  }

  const row = insertRes.data as RawCommunityRow;

  // Kurucuyu otomatik üye yap
  await supabase.from("community_members").insert({
    community_id: row.id,
    user_id: user.id,
    role: "admin",
  });

  return {
    community: {
      id: row.id,
      name: row.name,
      slug: row.slug ?? slug,
      description: row.description ?? description.trim(),
      createdBy: user.id,
      createdAt: "Az önce",
      memberCount: 1,
      isMember: true,
    },
  };
}

export async function toggleCommunityMembership(
  communityId: string,
  userId: string,
  currentlyMember: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (currentlyMember) {
    const { error } = await supabase
      .from("community_members")
      .delete()
      .eq("community_id", communityId)
      .eq("user_id", userId);
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  const { error } = await supabase.from("community_members").insert({
    community_id: communityId,
    user_id: userId,
    role: "member",
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

// =====================================================
// 3. GRUP ETKİNLİKLERİ & CANLI KONUM (group_events, event_live_locations)
// =====================================================

interface RawGroupEventRow {
  id: string;
  community_id: string;
  creator_id?: string;
  created_by?: string;
  user_id?: string;
  title: string;
  description?: string | null;
  status?: string | null;
  route_data?: EventRouteData | null;
  created_at?: string;
  updated_at?: string;
}

export function mapGroupEvent(
  row: RawGroupEventRow,
  profileMap?: Map<string, string>
): GroupEvent {
  const creatorId = row.creator_id ?? row.created_by ?? row.user_id ?? "";
  return {
    id: row.id,
    communityId: row.community_id,
    creatorId,
    creatorUsername: profileMap?.get(creatorId),
    title: row.title,
    description: row.description ?? "",
    status:
      row.status === "completed"
        ? "completed"
        : row.status === "planned"
        ? "planned"
        : "active",
    routeData: row.route_data ?? {
      waypoints: [],
      coordinates: [],
      distanceKm: 0,
      durationMin: 0,
    },
    createdAt: formatRelativeDate(row.created_at),
    updatedAt: row.updated_at,
  };
}

export async function fetchGroupEvents(
  communityId: string
): Promise<GroupEvent[]> {
  if (!isSupabaseConfigured) return [];
  const [eventsRes, profilesRes] = await Promise.all([
    supabase
      .from("group_events")
      .select("*")
      .eq("community_id", communityId)
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, username"),
  ]);

  if (eventsRes.error || !Array.isArray(eventsRes.data)) return [];

  const profileMap = new Map<string, string>();
  (profilesRes.data ?? []).forEach((p: { id: string; username?: string }) => {
    if (p.username) profileMap.set(p.id, p.username);
  });

  return (eventsRes.data as RawGroupEventRow[]).map((r) =>
    mapGroupEvent(r, profileMap)
  );
}

export async function createGroupEvent(params: {
  communityId: string;
  creatorId: string;
  creatorUsername: string;
  title: string;
  description: string;
  routeData: EventRouteData;
}): Promise<{ event: GroupEvent | null; error?: string }> {
  let res = await supabase
    .from("group_events")
    .insert({
      community_id: params.communityId,
      creator_id: params.creatorId,
      title: params.title,
      description: params.description,
      status: "active",
      route_data: params.routeData,
    })
    .select("*")
    .single();

  if (res.error && res.error.message.includes("creator_id")) {
    res = await supabase
      .from("group_events")
      .insert({
        community_id: params.communityId,
        created_by: params.creatorId,
        title: params.title,
        description: params.description,
        status: "active",
        route_data: params.routeData,
      })
      .select("*")
      .single();
  }

  if (res.error || !res.data) {
    return { event: null, error: res.error?.message || "Etkinlik oluşturulamadı." };
  }

  const mapped = mapGroupEvent(res.data as RawGroupEventRow);
  mapped.creatorUsername = params.creatorUsername;
  return { event: mapped };
}

export async function updateGroupEventRoute(
  eventId: string,
  routeData: EventRouteData
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase
    .from("group_events")
    .update({
      route_data: routeData,
      updated_at: new Date().toISOString(),
    })
    .eq("id", eventId);

  return error ? { ok: false, error: error.message } : { ok: true };
}

interface RawLiveLocationRow {
  id?: string;
  event_id: string;
  user_id: string;
  latitude: number;
  longitude: number;
  updated_at?: string;
}

export async function fetchEventLiveLocations(
  eventId: string
): Promise<EventLiveLocation[]> {
  if (!isSupabaseConfigured) return [];
  const [locRes, profilesRes] = await Promise.all([
    supabase
      .from("event_live_locations")
      .select("*")
      .eq("event_id", eventId),
    supabase.from("profiles").select("id, username"),
  ]);

  if (locRes.error || !Array.isArray(locRes.data)) return [];

  const profileMap = new Map<string, string>();
  (profilesRes.data ?? []).forEach((p: { id: string; username?: string }) => {
    if (p.username) profileMap.set(p.id, p.username);
  });

  return (locRes.data as RawLiveLocationRow[]).map((r) => ({
    id: r.id,
    eventId: r.event_id,
    userId: r.user_id,
    username: profileMap.get(r.user_id) || "katilimci",
    lat: Number(r.latitude),
    lng: Number(r.longitude),
    updatedAt: r.updated_at ?? new Date().toISOString(),
  }));
}

export async function upsertEventLiveLocation(
  eventId: string,
  userId: string,
  lat: number,
  lng: number
): Promise<{ ok: boolean; error?: string }> {
  const payload = {
    event_id: eventId,
    user_id: userId,
    latitude: lat,
    longitude: lng,
    updated_at: new Date().toISOString(),
  };

  const upsertRes = await supabase
    .from("event_live_locations")
    .upsert(payload, { onConflict: "event_id,user_id" });

  if (!upsertRes.error) return { ok: true };

  // Eğer tabloda composite unique constraint yoksa select + update/insert uygula
  const existing = await supabase
    .from("event_live_locations")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing.data?.id) {
    const upd = await supabase
      .from("event_live_locations")
      .update({
        latitude: lat,
        longitude: lng,
        updated_at: payload.updated_at,
      })
      .eq("id", existing.data.id);
    return upd.error ? { ok: false, error: upd.error.message } : { ok: true };
  }

  const ins = await supabase.from("event_live_locations").insert(payload);
  return ins.error ? { ok: false, error: ins.error.message } : { ok: true };
}
