import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/supabaseAdmin";

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const { adminClient } = auth;

  // 1) Gönderiler
  const { data: postsData, error: postsErr } = await adminClient
    .from("posts")
    .select(
      "id, user_id, title, description, district, image_url, media_urls, post_type, visibility, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (postsErr) {
    return NextResponse.json(
      { error: `Gönderiler alınamadı: ${postsErr.message}` },
      { status: 500 }
    );
  }

  // 2) Profiller + auth.users birleştirme
  const { data: profilesData } = await adminClient
    .from("profiles")
    .select("id, username, role, created_at")
    .order("created_at", { ascending: false });

  const profileMap = new Map<
    string,
    { username: string; role: string; created_at?: string }
  >();
  for (const p of profilesData ?? []) {
    profileMap.set(String(p.id), {
      username: String(p.username ?? "kullanici"),
      role: String(p.role ?? "user"),
      created_at: typeof p.created_at === "string" ? p.created_at : undefined,
    });
  }

  const postCounts = new Map<string, number>();
  for (const post of postsData ?? []) {
    const uid = String(post.user_id ?? "");
    if (uid) postCounts.set(uid, (postCounts.get(uid) ?? 0) + 1);
  }

  const { data: authUsersData } = await adminClient.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });

  const users = (authUsersData?.users ?? []).map((u) => {
    const prof = profileMap.get(u.id);
    return {
      id: u.id,
      email: u.email ?? "",
      username:
        prof?.username ||
        (u.user_metadata?.username as string | undefined) ||
        u.email?.split("@")[0] ||
        "kullanici",
      role: prof?.role ?? "user",
      createdAt: u.created_at,
      postCount: postCounts.get(u.id) ?? 0,
    };
  });

  const posts = (postsData ?? []).map((p) => {
    const prof = profileMap.get(String(p.user_id ?? ""));
    return {
      id: String(p.id),
      userId: String(p.user_id ?? ""),
      username: prof?.username ?? "kullanici",
      title: String(p.title ?? ""),
      district: String(p.district ?? ""),
      imageUrl: typeof p.image_url === "string" ? p.image_url : null,
      postType: String(p.post_type ?? "memory"),
      visibility: String(p.visibility ?? "public"),
      createdAt: String(p.created_at ?? ""),
    };
  });

  // 3) Canlı raporlar (live_status_reports tablosu varsa getir)
  let reports: Array<{
    id: string;
    target: string;
    reportType: string;
    note: string;
    userId: string;
    username: string;
    createdAt: string;
    expiresAt: string | null;
  }> = [];
  let reportsTableAvailable = true;

  const { data: reportsData, error: reportsErr } = await adminClient
    .from("live_status_reports")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (reportsErr) {
    reportsTableAvailable = false;
  } else if (Array.isArray(reportsData)) {
    reports = reportsData.map((r) => {
      const row = r as Record<string, unknown>;
      const uid = String(row.user_id ?? "");
      return {
        id: String(row.id ?? ""),
        target: String(row.target ?? row.line_code ?? row.station_name ?? "Durak/Hat"),
        reportType: String(row.report_type ?? row.type ?? row.status ?? "bilgi"),
        note: String(row.note ?? row.message ?? ""),
        userId: uid,
        username: profileMap.get(uid)?.username ?? "kullanici",
        createdAt: String(row.created_at ?? ""),
        expiresAt:
          typeof row.expires_at === "string" ? row.expires_at : null,
      };
    });
  }

  return NextResponse.json({
    posts,
    users,
    reports,
    reportsTableAvailable,
  });
}
