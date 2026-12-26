import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

function deriveUsername(email: string, metadata: Record<string, unknown>): string {
  const candidate =
    (typeof metadata.username === "string" && metadata.username) ||
    (typeof metadata.full_name === "string" && metadata.full_name) ||
    (typeof metadata.name === "string" && metadata.name) ||
    email.split("@")[0] ||
    "istanbul_gezgin";

  const cleaned = candidate
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_ğüşıöç]/gi, "")
    .slice(0, 28);

  return cleaned.length >= 3 ? cleaned : `gezgin_${Math.random().toString(36).slice(2, 7)}`;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = searchParams.get("next");
  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/";

  if (!code) {
    // URL hash fragment (#access_token=...) sunucuya gönderilmez.
    // Hash'i kaybetmeden istemci tarafındaki /auth/finish ekranına aktar.
    const bridgeHtml = `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Giriş Tamamlanıyor...</title>
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;background:#F5F7FA;color:#0F2942;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <p style="font-size:14px;font-weight:600;">Google oturumu doğrulanıyor...</p>
    <script>
      (function () {
        var target = "/auth/finish" + window.location.search + window.location.hash;
        window.location.replace(target);
      })();
    </script>
  </body>
</html>`;
    return new NextResponse(bridgeHtml, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const publishableKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();

  if (!supabaseUrl || !publishableKey) {
    return NextResponse.redirect(new URL("/?error=oauth_config", origin));
  }

  const supabaseClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  const { data: exchangeData, error: exchangeError } =
    await supabaseClient.auth.exchangeCodeForSession(code);

  if (exchangeError || !exchangeData.session || !exchangeData.user) {
    console.warn("[/auth/callback] exchangeCodeForSession başarısız:", {
      error: exchangeError?.message ?? null,
    });
    return NextResponse.redirect(new URL("/?error=oauth_exchange_failed", origin));
  }

  const session = exchangeData.session;
  const user = exchangeData.user;
  const email = user.email ?? "";

  const { client: adminClient, error: adminErr } = getSupabaseAdmin();
  if (!adminClient) {
    console.warn("[/auth/callback] supabaseAdmin başlatılamadı:", {
      error: adminErr,
    });
    return NextResponse.redirect(new URL("/?error=admin_client_unavailable", origin));
  }

  // Mevcut profili oku; varsa role alanına kesinlikle dokunma
  const { data: existingProfile, error: profileReadErr } = await adminClient
    .from("profiles")
    .select("id, username, role, is_banned")
    .eq("id", user.id)
    .maybeSingle();

  if (profileReadErr) {
    console.warn("[/auth/callback] profiles sorgusu başarısız:", {
      userId: user.id,
      error: profileReadErr.message,
    });
  }

  if (existingProfile?.is_banned === true) {
    await supabaseClient.auth.signOut();
    try {
      await adminClient.auth.admin.signOut(session.access_token);
    } catch {
      // Oturum zaten geçersiz olabilir
    }
    const bannedUrl = new URL("/?error=banned", origin);
    const res = NextResponse.redirect(bannedUrl);
    res.cookies.delete("sb-access-token");
    res.cookies.delete("sb-refresh-token");
    return res;
  }

  if (!existingProfile) {
    const username = deriveUsername(
      email,
      (user.user_metadata ?? {}) as Record<string, unknown>
    );

    const { error: insertErr } = await adminClient.from("profiles").insert({
      id: user.id,
      email,
      username,
      role: "user",
      is_banned: false,
    });

    if (insertErr) {
      // email sütunu henüz eklenmediyse fallback olarak email olmadan dene
      if (insertErr.message.toLowerCase().includes("email")) {
        await adminClient.from("profiles").insert({
          id: user.id,
          username,
          role: "user",
        });
      } else {
        console.warn("[/auth/callback] Yeni profil oluşturulamadı:", {
          userId: user.id,
          error: insertErr.message,
        });
      }
    }
  } else if (email) {
    // Mevcut kullanıcıda role alanını ezmeden yalnızca boşsa/güncel değilse email bilgisini tamamla
    await adminClient
      .from("profiles")
      .update({ email })
      .eq("id", user.id);
  }

  const targetUrl = new URL(safeNext, origin);
  targetUrl.searchParams.set("oauth", "success");
  const response = NextResponse.redirect(targetUrl);

  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set("sb-access-token", session.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: session.expires_in ?? 3600,
  });

  return response;
}
