"use client";

import { useState } from "react";
import {
  Bell,
  Calendar,
  CheckCheck,
  MessageCircle,
  MessageSquare,
  Route as RouteIcon,
  X,
} from "lucide-react";
import { AppNotification } from "@/types";

interface NotificationCenterProps {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onSelectNotification: (notif: AppNotification) => void;
}

function NotifIcon({ type }: { type: AppNotification["type"] }) {
  switch (type) {
    case "dm":
      return <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />;
    case "event_created":
      return <Calendar className="h-3.5 w-3.5 text-emerald-500" />;
    case "event_updated":
      return <RouteIcon className="h-3.5 w-3.5 text-amber-500" />;
    default:
      return <MessageCircle className="h-3.5 w-3.5 text-teal-500" />;
  }
}

export function NotificationCenter({
  notifications,
  onMarkAllRead,
  onSelectNotification,
}: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title="Bildirim Merkezi"
        aria-label="Bildirimler"
        className="relative inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white/90 p-2 text-slate-700 shadow-lg backdrop-blur-md transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/85 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 z-[1150] w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/98">
          <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Bildirimler {unreadCount > 0 ? `(${unreadCount})` : ""}
            </span>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-500/10 px-2 py-1 text-[10px] font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                >
                  <CheckCheck className="h-3 w-3" />
                  Tümünü Okundu İşaretle
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Henüz bildiriminiz yok.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {notifications.map((notif) => (
                  <li key={notif.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNotification(notif);
                        setIsOpen(false);
                      }}
                      className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/70 ${
                        notif.isRead ? "opacity-70" : "bg-teal-50/40 dark:bg-teal-950/20"
                      }`}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-900">
                        <NotifIcon type={notif.type} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                            {notif.title}
                          </p>
                          <span className="shrink-0 text-[9px] text-slate-400">
                            {notif.createdAt}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-600 dark:text-slate-400">
                          {notif.body}
                        </p>
                      </div>
                      {!notif.isRead && (
                        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
