"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2 } from "lucide-react";
import { checkDeviceBanned, trackDevice } from "@/lib/device";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export default function AuthFinishPage() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeOAuthSession() {
      if (!isSupabaseConfigured) {
        if (active) {
          setErrorMessage("Supabase yapılandırması eksik.");
        }
        return;
      }

      try {
        const hashParams = new URLSearchParams(
          window.location.hash.startsWith("#")
            ? window.location.hash.slice(1)
            : window.location.hash
        );
        const searchParams = new URLSearchParams(window.location.search);

        const oauthError =
          hashParams.get("error_description") ||
          hashParams.get("error") ||
          searchParams.get("error_description") ||
          searchParams.get("error");

        if (oauthError) {
          window.location.replace(
            `/?error=${encodeURIComponent(oauthError)}`
          );
          return;
        }

        const hashAccessToken = hashParams.get("access_token");
        const hashRefreshToken = hashParams.get("refresh_token");

        let session = null;

        if (hashAccessToken && hashRefreshToken) {
          const { data: setData, error: setError } =
            await supabase.auth.setSession({
              access_token: hashAccessToken,
              refresh_token: hashRefreshToken,
            });
          if (setError) {
            throw setError;
          }
          session = setData.session;
        } else {
          // detectSessionInUrl: true ile SDK hash veya query oturumunu yakalar
          const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();
          if (sessionError) {
            throw sessionError;
          }
          session = sessionData.session;
        }

        if (!session?.user) {
          if (active) {
            setErrorMessage(
              "Oturum bilgisi bulunamadı. Lütfen Google ile tekrar giriş yapmayı deneyin."
            );
          }
          return;
        }

        const user = session.user;
        const email = user.email ?? "";
        const fallbackUsername =
          (user.user_metadata?.username as string | undefined) ||
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          email.split("@")[0] ||
          "istanbul_gezgin";

        const { data: profileRow } = await supabase
          .from("profiles")
          .select("id, username, role, is_banned")
          .eq("id", user.id)
          .maybeSingle();

        if (profileRow?.is_banned === true) {
          await supabase.auth.signOut();
          window.location.replace("/?error=banned");
          return;
        }

        if (!profileRow) {
          await supabase.from("profiles").insert({
            id: user.id,
            username: fallbackUsername
              .toLocaleLowerCase("tr-TR")
              .replace(/\s+/g, "_")
              .replace(/[^a-z0-9_ğüşıöç]/gi, "")
              .slice(0, 28),
            role: "user",
          });
        }

        const deviceCheck = await checkDeviceBanned();
        if (deviceCheck.banned) {
          await supabase.auth.signOut();
          window.location.replace("/?error=device_banned");
          return;
        }

        const trackRes = await trackDevice(
          session.access_token,
          deviceCheck.deviceHash
        );
        if (trackRes.banned) {
          await supabase.auth.signOut();
          window.location.replace("/?error=device_banned");
          return;
        }

        window.location.replace("/?oauth=success");
      } catch (err) {
        console.warn("[/auth/finish] OAuth oturum tamamlama hatası:", err);
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Google ile giriş tamamlanırken beklenmeyen bir hata oluştu."
          );
        }
      }
    }

    void completeOAuthSession();
    return () => {
      active = false;
    };
  }, []);

  if (errorMessage) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#F5F7FA] p-4 dark:bg-[#0B1220]">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-900/10 dark:bg-slate-900/95 dark:ring-white/10">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E11D48]/15 text-[#E11D48]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0F2942] dark:text-white">
                Giriş Tamamlanamadı
              </h1>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                {errorMessage}
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173a5c] dark:bg-white dark:text-[#0F2942]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ana Sayfaya Dön
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-screen items-center justify-center bg-[#F5F7FA] dark:bg-[#0B1220]">
      <div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#0F2942] shadow-lg ring-1 ring-slate-900/5 dark:bg-slate-900 dark:text-slate-100 dark:ring-white/10">
        <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
        <span>Google oturumu tamamlanıyor...</span>
      </div>
    </div>
  );
}
