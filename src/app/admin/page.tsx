"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  FileText,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type AdminTab = "posts" | "users" | "reports";

interface AdminPostItem {
  id: string;
  userId: string;
  username: string;
  title: string;
  district: string;
  imageUrl: string | null;
  postType: string;
  visibility: string;
  createdAt: string;
}

interface AdminUserItem {
  id: string;
  email: string;
  username: string;
  role: string;
  createdAt: string;
  postCount: number;
}

interface AdminReportItem {
  id: string;
  target: string;
  reportType: string;
  note: string;
  userId: string;
  username: string;
  createdAt: string;
  expiresAt: string | null;
}

function formatDateTr(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface AdminAuthError {
  status: number;
  message: string;
  userId?: string | null;
  role?: string | null;
  keyKind?: string | null;
  code?: string | null;
  source?: string;
}

export default function AdminPage() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState<AdminAuthError | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("posts");
  const [posts, setPosts] = useState<AdminPostItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [reportsTableAvailable, setReportsTableAvailable] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const buildAuthHeaders = useCallback((token: string | null): HeadersInit => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const loadOverview = useCallback(
    async (
      token: string | null,
      fallbackUser?: { id?: string | null; role?: string | null }
    ): Promise<boolean> => {
      setIsLoadingData(true);
      setFeedback(null);
      try {
        const res = await fetch("/api/admin/overview", {
          headers: buildAuthHeaders(token),
          credentials: "include",
          cache: "no-store",
        });

        let data: {
          error?: string;
          userId?: string | null;
          role?: string | null;
          keyKind?: string | null;
          code?: string | null;
          posts?: AdminPostItem[];
          users?: AdminUserItem[];
          reports?: AdminReportItem[];
          reportsTableAvailable?: boolean;
        } = {};

        try {
          data = await res.json();
        } catch {
          data = {};
        }

        if (!res.ok) {
          const message =
            data.error ||
            res.statusText ||
            "Yönetim verileri yüklenemedi.";
          const userId = data.userId ?? fallbackUser?.id ?? null;
          const role =
            data.role !== undefined ? data.role : (fallbackUser?.role ?? null);

          console.warn("[/admin] /api/admin/overview başarısız:", {
            status: res.status,
            userId,
            role,
            keyKind: data.keyKind ?? null,
            code: data.code ?? null,
            error: message,
          });

          setAuthError({
            status: res.status,
            message,
            userId,
            role,
            keyKind: data.keyKind ?? null,
            code: data.code ?? null,
            source: "/api/admin/overview",
          });
          setFeedback({
            type: "error",
            text: `HTTP ${res.status}: ${message}`,
          });
          return false;
        }

        setAuthError(null);
        setPosts(data.posts ?? []);
        setUsers(data.users ?? []);
        setReports(data.reports ?? []);
        setReportsTableAvailable(data.reportsTableAvailable !== false);
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? `Sunucuyla iletişim kurulamadı: ${err.message}`
            : "Sunucuyla iletişim kurulamadı.";
        console.warn("[/admin] /api/admin/overview ağ hatası:", {
          userId: fallbackUser?.id ?? null,
          role: fallbackUser?.role ?? null,
          error: message,
        });
        setAuthError({
          status: 500,
          message,
          userId: fallbackUser?.id ?? null,
          role: fallbackUser?.role ?? null,
          source: "/api/admin/overview",
        });
        setFeedback({
          type: "error",
          text: `HTTP 500: ${message}`,
        });
        return false;
      } finally {
        setIsLoadingData(false);
      }
    },
    [buildAuthHeaders]
  );

  const checkAdmin = useCallback(async () => {
    setIsCheckingAuth(true);
    setAuthError(null);

    if (!isSupabaseConfigured) {
      const message =
        "Supabase ortam değişkenleri yapılandırılmamış (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).";
      console.warn("[/admin] Supabase yapılandırılmamış:", {
        userId: null,
        role: null,
      });
      setAuthError({
        status: 500,
        message,
        userId: null,
        role: null,
        source: "client-config",
      });
      setIsCheckingAuth(false);
      return;
    }

    const { data, error: sessionError } = await supabase.auth.getSession();
    const session = data.session;

    if (sessionError || !session?.user) {
      console.warn("[/admin] Oturum doğrulanamadı, cookie oturumu API ile denenecek:", {
        userId: session?.user?.id ?? null,
        role: null,
        error: sessionError?.message ?? null,
      });
      setCurrentUserId(null);
      setAccessToken(null);
      await loadOverview(null, { id: null, role: null });
      setIsCheckingAuth(false);
      return;
    }

    // Rol kontrolü anon istemciyle değil, yalnızca sunucu tarafı supabaseAdmin üzerinden yapılır.
    setCurrentUserId(session.user.id);
    setAccessToken(session.access_token);
    await loadOverview(session.access_token, {
      id: session.user.id,
      role: null,
    });
    setIsCheckingAuth(false);
  }, [loadOverview]);

  useEffect(() => {
    void checkAdmin();
  }, [checkAdmin]);

  const handleDeletePost = async (post: AdminPostItem) => {
    if (!accessToken) return;
    const confirmed = window.confirm(
      `"${post.title}" gönderisini (ve varsa görsellerini) kalıcı olarak silmek istediğinize emin misiniz?`
    );
    if (!confirmed) return;

    setBusyId(post.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
        headers: buildAuthHeaders(accessToken),
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn("[/admin] Gönderi silinemedi:", {
          status: res.status,
          userId: currentUserId,
          error: json.error,
        });
        setFeedback({
          type: "error",
          text: `HTTP ${res.status}: ${json.error || "Gönderi silinemedi."}`,
        });
        return;
      }
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setFeedback({ type: "success", text: `"${post.title}" silindi.` });
    } catch {
      setFeedback({ type: "error", text: "Silme işlemi sırasında hata oluştu." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (user: AdminUserItem) => {
    if (!accessToken || user.id === currentUserId) return;
    const confirmed = window.confirm(
      `@${user.username} (${user.email}) hesabını tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
    );
    if (!confirmed) return;

    setBusyId(user.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: "DELETE",
        headers: buildAuthHeaders(accessToken),
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn("[/admin] Kullanıcı silinemedi:", {
          status: res.status,
          userId: currentUserId,
          error: json.error,
        });
        setFeedback({
          type: "error",
          text: `HTTP ${res.status}: ${json.error || "Kullanıcı silinemedi."}`,
        });
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setPosts((prev) => prev.filter((p) => p.userId !== user.id));
      setFeedback({ type: "success", text: `@${user.username} hesabı silindi.` });
    } catch {
      setFeedback({ type: "error", text: "Hesap silinirken hata oluştu." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReport = async (report: AdminReportItem) => {
    if (!accessToken) return;
    setBusyId(report.id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/reports/${encodeURIComponent(report.id)}`,
        {
          method: "DELETE",
          headers: buildAuthHeaders(accessToken),
          credentials: "include",
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.warn("[/admin] Rapor silinemedi:", {
          status: res.status,
          userId: currentUserId,
          error: json.error,
        });
        setFeedback({
          type: "error",
          text: `HTTP ${res.status}: ${json.error || "Rapor silinemedi."}`,
        });
        return;
      }
      setReports((prev) => prev.filter((r) => r.id !== report.id));
      setFeedback({ type: "success", text: "Canlı rapor silindi." });
    } catch {
      setFeedback({ type: "error", text: "Rapor silinirken hata oluştu." });
    } finally {
      setBusyId(null);
    }
  };

  const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
  const filteredPosts = useMemo(
    () =>
      !q
        ? posts
        : posts.filter(
            (p) =>
              p.title.toLocaleLowerCase("tr-TR").includes(q) ||
              p.username.toLocaleLowerCase("tr-TR").includes(q) ||
              p.district.toLocaleLowerCase("tr-TR").includes(q)
          ),
    [posts, q]
  );

  const filteredUsers = useMemo(
    () =>
      !q
        ? users
        : users.filter(
            (u) =>
              u.username.toLocaleLowerCase("tr-TR").includes(q) ||
              u.email.toLocaleLowerCase("tr-TR").includes(q) ||
              u.role.toLocaleLowerCase("tr-TR").includes(q)
          ),
    [users, q]
  );

  if (isCheckingAuth) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#F5F7FA] dark:bg-[#0B1220]">
        <div className="flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#0F2942] shadow-lg ring-1 ring-slate-900/5 dark:bg-slate-900 dark:text-slate-100 dark:ring-white/10">
          <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
          <span>Yetki kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#F5F7FA] p-4 dark:bg-[#0B1220]">
        <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-900/10 dark:bg-slate-900/95 dark:ring-white/10">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E11D48]/15 text-[#E11D48]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-[#0F2942] dark:text-white">
                  Yönetim Paneli Erişim Hatası
                </h1>
                <span className="rounded-full bg-[#E11D48]/15 px-2.5 py-0.5 font-mono text-xs font-bold text-[#E11D48]">
                  HTTP {authError.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                {authError.message}
              </p>
              <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 font-mono text-[11px] text-slate-600 ring-1 ring-slate-900/5 dark:bg-slate-950/70 dark:text-slate-300 dark:ring-white/10">
                {authError.source && (
                  <p>
                    <span className="font-semibold">Kaynak:</span> {authError.source}
                  </p>
                )}
                <p>
                  <span className="font-semibold">user.id:</span>{" "}
                  {authError.userId ?? "null"}
                </p>
                <p>
                  <span className="font-semibold">role:</span>{" "}
                  {authError.role ?? "null"}
                </p>
                {authError.keyKind && (
                  <p>
                    <span className="font-semibold">keyKind:</span>{" "}
                    {authError.keyKind}
                  </p>
                )}
                {authError.code && (
                  <p>
                    <span className="font-semibold">code:</span>{" "}
                    {authError.code}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void checkAdmin()}
              disabled={isLoadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] shadow-sm hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tekrar Dene
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#173a5c] dark:bg-white dark:text-[#0F2942]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Haritaya Dön
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh w-screen overflow-y-auto bg-[#F5F7FA] text-slate-900 dark:bg-[#0B1220] dark:text-slate-100">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {/* Üst Başlık */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2942] text-white dark:bg-[#D97706]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#0F2942] dark:text-white">
                Yönetim Paneli
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                İstanbul Rotam · Gönderiler, Kullanıcılar &amp; Canlı Raporlar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview(accessToken, { id: currentUserId })}
              disabled={isLoadingData}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F2942] shadow-sm hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {isLoadingData ? "Yenileniyor..." : "Yenile"}
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#173a5c] dark:bg-white dark:text-[#0F2942]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Haritaya Dön
            </Link>
          </div>
        </header>

        {/* Özet Kartları */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Gönderiler
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2942] dark:text-white">
              {posts.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Kullanıcılar
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2942] dark:text-white">
              {users.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Canlı Rapor
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#E11D48] dark:text-rose-400">
              {reports.length}
            </p>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              feedback.type === "success"
                ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                : "bg-rose-500/15 text-rose-800 dark:text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 3 Sekme + Arama */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
            <button
              type="button"
              onClick={() => setActiveTab("posts")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "posts"
                  ? "bg-[#0F2942] text-white dark:bg-white dark:text-[#0F2942]"
                  : "text-slate-600 hover:text-[#0F2942] dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Gönderiler
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "users"
                  ? "bg-[#0F2942] text-white dark:bg-white dark:text-[#0F2942]"
                  : "text-slate-600 hover:text-[#0F2942] dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Kullanıcılar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("reports")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "reports"
                  ? "bg-[#E11D48] text-white"
                  : "text-slate-600 hover:text-[#0F2942] dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Canlı Raporlar
            </button>
          </div>

          {activeTab !== "reports" && (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ara..."
                className="w-full rounded-xl bg-white py-2 pl-9 pr-3 text-xs text-slate-900 shadow-sm ring-1 ring-slate-900/10 focus:outline-none focus:ring-2 focus:ring-[#0F2942]/40 dark:bg-slate-900 dark:text-white dark:ring-white/10"
              />
            </div>
          )}
        </div>

        {/* Sekme İçeriği */}
        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5 dark:bg-slate-900/80 dark:ring-white/10">
          {isLoadingData ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
              <span>Veriler yükleniyor...</span>
            </div>
          ) : activeTab === "posts" ? (
            filteredPosts.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Kayıtlı gönderi bulunamadı.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <tr>
                      <th className="px-4 py-3">Gönderi</th>
                      <th className="px-4 py-3">Yazar</th>
                      <th className="px-4 py-3">İlçe</th>
                      <th className="px-4 py-3">Tarih</th>
                      <th className="px-4 py-3 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredPosts.map((post) => (
                      <tr key={post.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {post.imageUrl && post.imageUrl !== "/images/places/default.svg" ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={post.imageUrl}
                                alt={post.title}
                                className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 object-contain dark:bg-slate-800"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F2942]/10 text-[10px] font-bold text-[#0F2942] dark:bg-white/10 dark:text-sky-200">
                                Metin
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="max-w-[260px] truncate font-semibold text-slate-900 dark:text-white">
                                {post.title}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {post.postType} · {post.visibility}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium">@{post.username}</td>
                        <td className="px-4 py-3">{post.district}</td>
                        <td className="px-4 py-3 text-slate-500">
                          {formatDateTr(post.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={busyId === post.id}
                            onClick={() => void handleDeletePost(post)}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Sil
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeTab === "users" ? (
            filteredUsers.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Kayıtlı kullanıcı bulunamadı.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <tr>
                      <th className="px-4 py-3">Kullanıcı</th>
                      <th className="px-4 py-3">E-posta</th>
                      <th className="px-4 py-3">Rol</th>
                      <th className="px-4 py-3">Gönderi</th>
                      <th className="px-4 py-3">Kayıt Tarihi</th>
                      <th className="px-4 py-3 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredUsers.map((user) => {
                      const isSelf = user.id === currentUserId;
                      return (
                        <tr key={user.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            @{user.username}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {user.email}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                user.role === "admin"
                                  ? "bg-[#D97706]/15 text-[#B45309] dark:text-amber-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {user.role}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono">{user.postCount}</td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatDateTr(user.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={isSelf || busyId === user.id}
                              onClick={() => void handleDeleteUser(user)}
                              title={
                                isSelf
                                  ? "Kendi yönetici hesabınızı silemezsiniz"
                                  : "Hesabı sil"
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {isSelf ? "Siz" : "Hesabı Sil"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : !reportsTableAvailable ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              `live_status_reports` tablosu veritabanında henüz oluşturulmamış.
            </div>
          ) : reports.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              Aktif canlı durum raporu bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#E11D48]/15 px-2 py-0.5 text-[10px] font-bold text-[#E11D48]">
                        {report.reportType}
                      </span>
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {report.target}
                      </p>
                    </div>
                    {report.note && (
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {report.note}
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      @{report.username} · {formatDateTr(report.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === report.id}
                    onClick={() => void handleDeleteReport(report)}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Sil
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
