import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error("supabaseAdmin can only be used on the server.");
}

export type ServiceKeyKind =
  | "sb_secret"
  | "jwt_service_role"
  | "sb_publishable"
  | "jwt_anon"
  | "jwt_other"
  | "missing"
  | "unknown";

function inspectServiceKey(serviceKey: string): {
  kind: ServiceKeyKind;
  valid: boolean;
  error?: string;
} {
  if (!serviceKey) {
    return {
      kind: "missing",
      valid: false,
      error:
        "SUPABASE_SERVICE_ROLE_KEY sunucu ortam değişkeni eksik. Supabase Dashboard > Project Settings > API Keys üzerinden service_role (JWT) veya sb_secret_ anahtarını tanımlayın.",
    };
  }

  const publicKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();

  if (publicKey && serviceKey === publicKey) {
    return {
      kind: serviceKey.startsWith("sb_publishable_") ? "sb_publishable" : "jwt_anon",
      valid: false,
      error:
        "SUPABASE_SERVICE_ROLE_KEY değeri public/anon anahtarıyla aynı. Lütfen anon/publishable anahtar yerine service_role veya sb_secret_ anahtarını tanımlayın.",
    };
  }

  if (serviceKey.startsWith("sb_publishable_")) {
    return {
      kind: "sb_publishable",
      valid: false,
      error:
        "SUPABASE_SERVICE_ROLE_KEY bir publishable (sb_publishable_) anahtarı içeriyor. Sunucu admin işlemleri için sb_secret_ veya service_role JWT anahtarı gereklidir.",
    };
  }

  if (serviceKey.startsWith("sb_secret_")) {
    return { kind: "sb_secret", valid: true };
  }

  const parts = serviceKey.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], "base64url").toString("utf8")
      ) as Record<string, unknown>;
      const jwtRole = typeof payload.role === "string" ? payload.role : "";
      if (jwtRole === "service_role") {
        return { kind: "jwt_service_role", valid: true };
      }
      if (jwtRole === "anon") {
        return {
          kind: "jwt_anon",
          valid: false,
          error:
            "SUPABASE_SERVICE_ROLE_KEY JWT rolü 'anon'. Sunucu tarafında 'service_role' veya 'sb_secret_' anahtarı kullanılmalıdır.",
        };
      }
      return {
        kind: "jwt_other",
        valid: false,
        error: `SUPABASE_SERVICE_ROLE_KEY JWT rolü '${jwtRole || "bilinmiyor"}'. Beklenen rol: 'service_role'.`,
      };
    } catch {
      return { kind: "unknown", valid: true };
    }
  }

  return { kind: "unknown", valid: true };
}

export function getSupabaseAdmin(): {
  client: SupabaseClient | null;
  keyKind: ServiceKeyKind;
  error?: string;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  if (!url || !url.startsWith("https://")) {
    return {
      client: null,
      keyKind: serviceKey ? inspectServiceKey(serviceKey).kind : "missing",
      error:
        "NEXT_PUBLIC_SUPABASE_URL tanımlı değil veya geçerli bir https:// URL değil.",
    };
  }

  const keyInfo = inspectServiceKey(serviceKey);
  if (!keyInfo.valid) {
    return {
      client: null,
      keyKind: keyInfo.kind,
      error: keyInfo.error,
    };
  }

  const client = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  return { client, keyKind: keyInfo.kind };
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

export function readAccessTokenFromRequest(request: NextRequest): string {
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

  const { client: adminClient, keyKind, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    console.warn("[verifyAdminRequest] Supabase admin istemcisi başlatılamadı:", {
      keyKind,
      error: adminErr,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: adminErr || "Sunucu Supabase admin istemcisi hazır değil.",
          keyKind,
        },
        { status: 500 }
      ),
    };
  }

  // 1) Kullanıcı oturumunu doğrula
  const {
    data: { user },
    error: userError,
  } = await adminClient.auth.getUser(token);

  if (userError || !user) {
    console.warn("[verifyAdminRequest] Geçersiz veya süresi dolmuş oturum:", {
      userId: null,
      role: null,
      keyKind,
      error: userError?.message ?? null,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: userError?.message
            ? `Geçersiz veya süresi dolmuş oturum: ${userError.message}`
            : "Geçersiz veya süresi dolmuş oturum.",
          keyKind,
        },
        { status: 401 }
      ),
    };
  }

  // 2) profiles.role kontrolü için ayrı, temiz supabaseAdmin (service_role / sb_secret_) istemcisi
  const { client: roleClient, error: roleClientErr } = getSupabaseAdmin();
  if (!roleClient) {
    console.warn("[verifyAdminRequest] Rol kontrol istemcisi başlatılamadı:", {
      userId: user.id,
      keyKind,
      error: roleClientErr,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            roleClientErr ||
            "Rol doğrulaması için SUPABASE_SERVICE_ROLE_KEY istemcisi başlatılamadı.",
          userId: user.id,
          role: null,
          keyKind,
        },
        { status: 500 }
      ),
    };
  }

  const { data: profile, error: profileError } = await roleClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const resolvedRole = profile?.role ?? null;

  if (profileError) {
    const isPermissionDenied =
      profileError.code === "42501" ||
      profileError.message.toLowerCase().includes("permission denied");
    const detailHint = isPermissionDenied
      ? ` (keyKind=${keyKind}, code=${profileError.code ?? "42501"}). SUPABASE_SERVICE_ROLE_KEY değerinin service_role/sb_secret_ olduğundan ve 'grant select on table public.profiles to service_role;' izninin tanımlı olduğundan emin olun.`
      : ` (keyKind=${keyKind}${profileError.code ? `, code=${profileError.code}` : ""}).`;

    console.warn("[verifyAdminRequest] profiles.role sorgusu başarısız:", {
      userId: user.id,
      role: resolvedRole,
      keyKind,
      code: profileError.code ?? null,
      error: profileError.message,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Profil rolü doğrulanamadı: ${profileError.message}${detailHint}`,
          userId: user.id,
          role: resolvedRole,
          keyKind,
          code: profileError.code ?? null,
        },
        { status: 500 }
      ),
    };
  }

  if (resolvedRole !== "admin") {
    console.warn("[verifyAdminRequest] Yetkisiz admin erişim denemesi:", {
      userId: user.id,
      role: resolvedRole,
      keyKind,
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Erişim reddedildi: yalnızca yöneticiler işlem yapabilir (role=${String(resolvedRole)}).`,
          userId: user.id,
          role: resolvedRole,
          keyKind,
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: user.email ?? "",
    adminClient: roleClient,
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
