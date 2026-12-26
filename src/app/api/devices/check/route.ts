import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: NextRequest) {
  let body: { device_hash?: string } = {};
  try {
    body = (await request.json()) as { device_hash?: string };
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

  const { client: adminClient, keyKind, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    console.warn("[POST /api/devices/check] supabaseAdmin hazır değil:", {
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

  const { data, error } = await adminClient
    .from("banned_devices")
    .select("device_hash, reason, created_at")
    .eq("device_hash", deviceHash)
    .maybeSingle();

  if (error) {
    console.warn("[POST /api/devices/check] banned_devices sorgusu başarısız:", {
      code: error.code ?? null,
      error: error.message,
    });
    return NextResponse.json(
      {
        error: `Cihaz kontrolü başarısız: ${error.message}`,
        code: error.code ?? null,
      },
      { status: 500 }
    );
  }

  if (data) {
    return NextResponse.json(
      {
        banned: true,
        error: "Bu cihazdan giriş yapılamaz veya yeni hesap açılamaz",
        reason: data.reason ?? null,
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ banned: false });
}
