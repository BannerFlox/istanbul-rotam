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

function extractAccessTokenFromSessionValue(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;

  try {
    value = decodeURIComponent(value);
  } catch {
    // Ham değeri kullanmaya devam et
  }

  // @supabase/ssr bazı cookie değerlerini "base64-" önekiyle saklar
  if (value.startsWith("base64-")) {
    try {
      value = Buffer.from(value.slice(7), "base64").toString("utf8");
    } catch {
      return null;
    }
  }

  // JSON session nesnesi veya dizi ise access_token alanını çıkar
  if (value.startsWith("{") || value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (typeof record.access_token === "string" && record.access_token) {
          return record.access_token.trim();
        }
        if (
          record.currentSession &&
          typeof record.currentSession === "object" &&
          typeof (record.currentSession as Record<string, unknown>).access_token === "string"
        ) {
          return (
            (record.currentSession as Record<string, unknown>).access_token as string
          ).trim();
        }
      } else if (Array.isArray(parsed) && typeof parsed[0] === "string") {
        return parsed[0].trim();
      }
    } catch {
      return null;
    }
  }

  // Doğrudan JWT gibi görünüyorsa döndür (header.payload.signature)
  if (value.split(".").length === 3) {
    return value;
  }

  return null;
}

function readAccessTokenFromRequest(request: NextRequest): string {
  const authHeader =
    request.headers.get("authorization") ??
    request.headers.get("Authorization") ??
    "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const allCookies = request.cookies.getAll();
  if (allCookies.length === 0) return "";

  const directNames = ["sb-access-token", "supabase-auth-token"];
  for (const name of directNames) {
    const hit = allCookies.find((c) => c.name === name);
    if (hit?.value) {
      const token = extractAccessTokenFromSessionValue(hit.value);
      if (token) return token;
    }
  }

  // Tek parça sb-<project>-auth-token cookie'leri
  const singleAuthCookies = allCookies.filter((c) =>
    /^sb-.*-auth-token$/.test(c.name)
  );
  for (const c of singleAuthCookies) {
    const token = extractAccessTokenFromSessionValue(c.value);
    if (token) return token;
  }

  // Parçalı sb-<project>-auth-token.0, .1, ... cookie'leri
  const chunkGroups = new Map<string, Array<{ index: number; value: string }>>();
  for (const c of allCookies) {
    const match = c.name.match(/^(sb-.*-auth-token)\.(\d+)$/);
    if (!match) continue;
    const base = match[1];
    const index = Number(match[2]);
    const list = chunkGroups.get(base) ?? [];
    list.push({ index, value: c.value });
    chunkGroups.set(base, list);
  }
  for (const list of chunkGroups.values()) {
    list.sort((a, b) => a.index - b.index);
    const combined = list.map((part) => part.value).join("");
    const token = extractAccessTokenFromSessionValue(combined);
    if (token) return token;
  }

  return "";
}

export async function verifyAdminRequest(
  request: NextRequest
): Promise<AdminAuthResult> {
  const token = readAccessTokenFromRequest(request);

  if (!token) {
    console.warn("[verifyAdminRequest] Yetki kontrolü başarısız: oturum tokenı bulunamadı.", {
      userId: null,
      role: null,
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Yetkisiz erişim (401): oturum anahtarı (Bearer veya cookie) eksik." },
        { status: 401 }
      ),
    };
  }

  const { client: adminClient, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    console.warn("[verifyAdminRequest] Supabase admin istemcisi başlatılamadı:", {
      error: adminErr,
    });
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
    console.warn("[verifyAdminRequest] Geçersiz veya süresi dolmuş oturum:", {
      userId: null,
      role: null,
      error: userError?.message ?? null,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: userError?.message
            ? `Geçersiz veya süresi dolmuş oturum: ${userError.message}`
            : "Geçersiz veya süresi dolmuş oturum.",
        },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const resolvedRole = profile?.role ?? null;

  if (profileError) {
    console.warn("[verifyAdminRequest] profiles.role sorgusu başarısız:", {
      userId: user.id,
      role: resolvedRole,
      error: profileError.message,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Profil rolü doğrulanamadı: ${profileError.message}`,
          userId: user.id,
          role: resolvedRole,
        },
        { status: 500 }
      ),
    };
  }

  if (resolvedRole !== "admin") {
    console.warn("[verifyAdminRequest] Yetkisiz admin erişim denemesi:", {
      userId: user.id,
      role: resolvedRole,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Erişim reddedildi: yalnızca yöneticiler işlem yapabilir (role=${String(resolvedRole)}).`,
          userId: user.id,
          role: resolvedRole,
        },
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
