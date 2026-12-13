"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  MessageSquare,
  Search,
  Send,
  User,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  fetchAllProfiles,
  fetchDirectMessages,
  mapDirectMessage,
  ProfileSummary,
  sendDirectMessage,
} from "@/lib/supabaseSocial";
import { AuthUserProfile, DirectMessage } from "@/types";

interface DirectMessageModalProps {
  isOpen: boolean;
  currentUser: AuthUserProfile | null;
  initialRecipient: { id?: string; username: string } | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

export function DirectMessageModal({
  isOpen,
  currentUser,
  initialRecipient,
  onClose,
  onOpenAuth,
  onNotify,
}: DirectMessageModalProps) {
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [draftText, setDraftText] = useState("");
  const [loadedSignature, setLoadedSignature] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const fetchSignature =
    isOpen && currentUser && isSupabaseConfigured
      ? `${currentUser.id}:${initialRecipient?.id ?? initialRecipient?.username ?? "inbox"}`
      : null;
  const isLoading = Boolean(fetchSignature && loadedSignature !== fetchSignature);

  // İlk açılışta profilleri ve mesajları yükle
  useEffect(() => {
    if (!fetchSignature || !currentUser) return;

    let active = true;

    Promise.all([
      fetchAllProfiles(),
      fetchDirectMessages(currentUser.id),
    ])
      .then(([profList, msgList]) => {
        if (!active) return;
        const others = profList.filter((p) => p.id !== currentUser.id);
        setProfiles(others);
        setMessages(msgList);

        if (initialRecipient) {
          const matched =
            (initialRecipient.id &&
              others.find((p) => p.id === initialRecipient.id)) ||
            others.find(
              (p) =>
                p.username.toLowerCase() ===
                initialRecipient.username.toLowerCase()
            );
          if (matched) {
            setSelectedUserId(matched.id);
          }
        } else {
          setSelectedUserId((prev) => {
            if (prev) return prev;
            if (msgList.length > 0) {
              const last = msgList[msgList.length - 1];
              return last.senderId === currentUser.id
                ? last.receiverId
                : last.senderId;
            }
            return others[0]?.id ?? null;
          });
        }
      })
      .finally(() => {
        if (active) setLoadedSignature(fetchSignature);
      });

    return () => {
      active = false;
    };
  }, [fetchSignature, currentUser, initialRecipient]);

  // Realtime direct_messages aboneliği
  useEffect(() => {
    if (!isOpen || !currentUser || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`dm-realtime-${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            receiver_id?: string;
            recipient_id?: string;
            content?: string;
            message?: string;
            created_at?: string;
          };
          const mapped = mapDirectMessage(row);
          if (
            mapped.senderId !== currentUser.id &&
            mapped.receiverId !== currentUser.id
          ) {
            return;
          }
          setMessages((prev) =>
            prev.some((m) => m.id === mapped.id) ? prev : [...prev, mapped]
          );
          if (mapped.senderId !== currentUser.id) {
            const sender = profiles.find((p) => p.id === mapped.senderId);
            onNotify(
              "info",
              `@${sender?.username ?? "Kullanıcı"} size yeni mesaj gönderdi.`
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOpen, currentUser, profiles, onNotify]);

  // Konuşma sonuna kaydır
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, selectedUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  const filteredContacts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return profiles.filter((p) =>
      !q ? true : p.username.toLowerCase().includes(q)
    );
  }, [profiles, searchTerm]);

  const activeThread = useMemo(() => {
    if (!currentUser || !selectedUserId) return [];
    return messages.filter(
      (m) =>
        (m.senderId === currentUser.id && m.receiverId === selectedUserId) ||
        (m.senderId === selectedUserId && m.receiverId === currentUser.id)
    );
  }, [messages, currentUser, selectedUserId]);

  const selectedProfile = profiles.find((p) => p.id === selectedUserId) ?? null;

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedUserId) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;

    setIsSending(true);
    try {
      const res = await sendDirectMessage(
        currentUser.id,
        selectedUserId,
        trimmed
      );
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message!.id)
            ? prev
            : [...prev, res.message!]
        );
        setDraftText("");
      } else {
        onNotify("error", `Mesaj gönderilemedi: ${res.error || "Hata"}`);
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2150] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dm-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[82dvh] max-h-[680px] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Başlık */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/15 text-teal-600 dark:text-teal-300">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="dm-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Direkt Mesajlar (DM)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Supabase Realtime ile anlık sohbet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-xl border border-slate-200 bg-slate-100 p-2 text-slate-500 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!currentUser ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <MessageSquare className="h-10 w-10 text-teal-500" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Mesajlaşmak için giriş yapın
              </h3>
              <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Diğer gezginlerle doğrudan mesajlaşmak için hesabınıza giriş
                yapmanız gerekir.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
            >
              Giriş Yap / Kayıt Ol
            </button>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-3">
            {/* Sol: Kişi Listesi */}
            <div className="flex min-h-0 flex-col border-b border-slate-200 sm:border-b-0 sm:border-r dark:border-slate-800">
              <div className="border-b border-slate-200 p-2.5 dark:border-slate-800">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Kullanıcı ara..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="max-h-36 flex-1 space-y-1 overflow-y-auto p-2 sm:max-h-none">
                {isLoading ? (
                  <div className="flex items-center justify-center py-6 text-xs text-slate-400">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Yükleniyor...
                  </div>
                ) : filteredContacts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Başka kullanıcı bulunamadı.
                  </p>
                ) : (
                  filteredContacts.map((p) => {
                    const lastMsg = messages
                      .filter(
                        (m) =>
                          (m.senderId === p.id &&
                            m.receiverId === currentUser.id) ||
                          (m.senderId === currentUser.id &&
                            m.receiverId === p.id)
                      )
                      .pop();
                    const isSelected = selectedUserId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedUserId(p.id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? "bg-teal-600 text-white dark:bg-teal-500/20 dark:text-teal-200"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isSelected
                              ? "bg-white/20 text-white dark:bg-teal-500 dark:text-slate-950"
                              : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          }`}
                        >
                          <User className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">
                            @{p.username}
                          </p>
                          <p
                            className={`truncate text-[10px] ${
                              isSelected
                                ? "text-teal-100 dark:text-teal-300/80"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {lastMsg ? lastMsg.content : "Sohbet başlat"}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Sağ: Mesajlaşma Alanı */}
            <div className="flex min-h-0 flex-col sm:col-span-2">
              {selectedProfile ? (
                <>
                  <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 text-xs font-semibold dark:border-slate-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span>@{selectedProfile.username}</span>
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                    {activeThread.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
                        @{selectedProfile.username} ile henüz mesajınız yok. İlk
                        mesajı gönderin!
                      </div>
                    ) : (
                      activeThread.map((m) => {
                        const mine = m.senderId === currentUser.id;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${
                              mine ? "items-end" : "items-start"
                            }`}
                          >
                            <div
                              className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                                mine
                                  ? "rounded-br-sm bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                                  : "rounded-bl-sm border border-slate-200 bg-slate-100 text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                              }`}
                            >
                              {m.content}
                            </div>
                            <span className="mt-0.5 text-[10px] text-slate-400">
                              {m.createdAt}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={bottomRef} />
                  </div>

                  <form
                    onSubmit={handleSend}
                    className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      disabled={isSending}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder={`@${selectedProfile.username} kişisine mesaj yaz...`}
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={isSending || !draftText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950"
                    >
                      {isSending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Gönder</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-500">
                  Soldan mesajlaşmak istediğiniz kullanıcıyı seçin.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
