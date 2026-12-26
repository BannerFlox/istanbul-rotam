import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error("supabaseAdmin can only be used on the server.");
}

export function getSupabaseAdmin(): {
  client: SupabaseClient | null;
  error?: string;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  if (!url || !url.startsWith("https://")) {
    return { client: null, error: "NEXT_PUBLIC_SUPABASE_URL tanımlı değil." };
  }
  if (!serviceKey) {
    return {
      client: null,
      error: "SUPABASE_SERVICE_ROLE_KEY sunucu ortam değişkeni tanımlı değil.",
    };
  }

  const client = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return { client };
}

export type AdminAuthResult =
  | {
      ok: true;
      userId: string;
      email: string;
      adminClient: SupabaseClient;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function verifyAdminRequest(
  request: NextRequest
): Promise<AdminAuthResult> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Yetkisiz erişim: oturum anahtarı eksik." },
        { status: 401 }
      ),
    };
  }

  const { client: adminClient, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: adminErr || "Sunucu Supabase admin istemcisi hazır değil." },
        { status: 500 }
      ),
    };
  }

  const {
    data: { user },
    error: userError,
  } = await adminClient.auth.getUser(token);

  if (userError || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Geçersiz veya süresi dolmuş oturum." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Erişim reddedildi: yalnızca yöneticiler işlem yapabilir." },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: user.email ?? "",
    adminClient,
  };
}

export function extractStoragePathFromPublicUrl(
  url: string,
  bucket = "post-images"
): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const raw = url.slice(idx + marker.length).split("?")[0];
  return raw ? decodeURIComponent(raw) : null;
}
