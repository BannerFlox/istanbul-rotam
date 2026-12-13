"use client";

import { useEffect, useState } from "react";
import { Lock, LogIn, Mail, User, UserPlus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { AuthUserProfile } from "@/types";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (profile: AuthUserProfile, message: string) => void;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-posta adresi veya şifre hatalı.";
  }
  if (lower.includes("email not confirmed")) {
    return "E-posta adresiniz henüz onaylanmamış. Lütfen gelen kutunuzu kontrol edin.";
  }
  if (lower.includes("already registered") || lower.includes("user already")) {
    return "Bu e-posta adresi ile zaten kayıtlı bir hesap var.";
  }
  if (lower.includes("password") && lower.includes("6")) {
    return "Şifreniz en az 6 karakter olmalıdır.";
  }
  return message;
}

export function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  onNotify,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim().replace(/^@/, "");

    if (!trimmedEmail || !password) {
      setError("Lütfen e-posta ve şifre alanlarını doldurun.");
      return;
    }

    if (mode === "signup" && trimmedUsername.length < 3) {
      setError("Kullanıcı adı en az 3 karakter olmalıdır.");
      return;
    }

    if (password.length < 6) {
      setError("Şifre en az 6 karakter olmalıdır.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { username: trimmedUsername },
          },
        });

        if (signUpError) {
          setError(translateAuthError(signUpError.message));
          return;
        }

        if (data.user) {
          await supabase.from("profiles").upsert(
            {
              id: data.user.id,
              username: trimmedUsername,
            },
            { onConflict: "id" }
          );

          if (!data.session) {
            onNotify(
              "info",
              "Kayıt oluşturuldu! E-posta onay bağlantısına tıkladıktan sonra giriş yapabilirsiniz."
            );
            setMode("login");
            return;
          }

          onAuthSuccess(
            {
              id: data.user.id,
              email: data.user.email ?? trimmedEmail,
              username: trimmedUsername,
            },
            `Hoş geldin @${trimmedUsername}! Hesabın oluşturuldu.`
          );
          onClose();
        }
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });

        if (signInError) {
          setError(translateAuthError(signInError.message));
          return;
        }

        if (data.user) {
          let resolvedUsername =
            (data.user.user_metadata?.username as string | undefined) ||
            trimmedEmail.split("@")[0];

          const { data: profileRow } = await supabase
            .from("profiles")
            .select("username")
            .eq("id", data.user.id)
            .maybeSingle();

          if (profileRow?.username) {
            resolvedUsername = profileRow.username;
          } else {
            await supabase.from("profiles").upsert(
              { id: data.user.id, username: resolvedUsername },
              { onConflict: "id" }
            );
          }

          onAuthSuccess(
            {
              id: data.user.id,
              email: data.user.email ?? trimmedEmail,
              username: resolvedUsername,
            },
            `Tekrar hoş geldin @${resolvedUsername}!`
          );
          onClose();
        }
      }
    } catch {
      setError("Kimlik doğrulama sırasında beklenmeyen bir hata oluştu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2200] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Başlık */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-600 dark:text-teal-300">
              {mode === "login" ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2
                id="auth-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {mode === "login" ? "Giriş Yap" : "Hesap Oluştur"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deneyim paylaşmak, beğenmek ve yorum yazmak için oturum açın.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-xl border border-slate-200 bg-slate-100 p-2 text-slate-500 hover:text-slate-900 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sekmeler */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-100 p-2 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
              mode === "login"
                ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
              mode === "signup"
                ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Kayıt Ol
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-username"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Kullanıcı Adı
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id="auth-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="istanbul_kasifi"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              E-posta Adresi
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Şifre
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="En az 6 karakter"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-500/20 transition-all hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            {isSubmitting ? (
              <span>İşleniyor...</span>
            ) : mode === "login" ? (
              <>
                <LogIn className="h-4 w-4" />
                <span>Giriş Yap</span>
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                <span>Kayıt Ol</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
