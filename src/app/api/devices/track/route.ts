import { NextRequest, NextResponse } from "next/server";
import {
  getSupabaseAdmin,
  readAccessTokenFromRequest,
} from "@/lib/supabaseAdmin";

export async function POST(request: NextRequest) {
  const token = readAccessTokenFromRequest(request);
  if (!token) {
    return NextResponse.json(
      { error: "Yetkisiz erişim (401): oturum anahtarı eksik." },
      { status: 401 }
    );
  }

  let body: { device_hash?: string; user_agent?: string } = {};
  try {
    body = (await request.json()) as {
      device_hash?: string;
      user_agent?: string;
    };
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }

  const deviceHash =
    typeof body.device_hash === "string" ? body.device_hash.trim() : "";
  if (!deviceHash || deviceHash.length < 8) {
    return NextResponse.json(
      { error: "Geçerli bir device_hash değeri gereklidir." },
      { status: 400 }
    );
  }

  const userAgent =
    (typeof body.user_agent === "string" && body.user_agent.trim()) ||
    request.headers.get("user-agent") ||
    "";

  const { client: adminClient, keyKind, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    console.warn("[POST /api/devices/track] supabaseAdmin hazır değil:", {
      keyKind,
      error: adminErr,
    });
    return NextResponse.json(
      {
        error: adminErr || "Sunucu Supabase admin istemcisi hazır değil.",
        keyKind,
      },
      { status: 500 }
    );
  }

  const {
    data: { user },
    error: userError,
  } = await adminClient.auth.getUser(token);

  if (userError || !user) {
    return NextResponse.json(
      { error: "Geçersiz veya süresi dolmuş oturum." },
      { status: 401 }
    );
  }

  const { client: writeClient } = getSupabaseAdmin();
  if (!writeClient) {
    return NextResponse.json(
      { error: "Sunucu Supabase admin istemcisi hazır değil." },
      { status: 500 }
    );
  }

  // Cihaz banlıysa kaydetme, 403 döndür
  const { data: bannedHit } = await writeClient
    .from("banned_devices")
    .select("device_hash")
    .eq("device_hash", deviceHash)
    .maybeSingle();

  if (bannedHit) {
    return NextResponse.json(
      {
        banned: true,
        error: "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz",
      },
      { status: 403 }
    );
  }

  const { error: upsertErr } = await writeClient.from("user_devices").upsert(
    {
      user_id: user.id,
      device_hash: deviceHash,
      user_agent: userAgent.slice(0, 500),
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "user_id,device_hash" }
  );

  if (upsertErr) {
    console.warn("[POST /api/devices/track] user_devices upsert başarısız:", {
      userId: user.id,
      code: upsertErr.code ?? null,
      error: upsertErr.message,
    });
    return NextResponse.json(
      {
        error: `Cihaz kaydı yapılamadı: ${upsertErr.message}`,
        code: upsertErr.code ?? null,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
