"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "istanbul-rotam-pwa-dismissed";

export function PwaSupport() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIosHint, setIsIosHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Service Worker kaydı
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/service-worker.js")
        .catch(() => undefined);
    }

    // Zaten standalone moddaysa veya kullanıcı daha önce kapattıysa banner gösterme
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (isStandalone || dismissed) return;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isMobile = isIos || /android/.test(ua);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
      setIsIosHint(false);
      setShowBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    let timer: number | undefined;
    if (isIos && isMobile) {
      timer = window.setTimeout(() => {
        setIsIosHint(true);
        setShowBanner(true);
      }, 1500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const handleDismiss = () => {
    setShowBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // sessizce geç
    }
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        handleDismiss();
      }
    } catch {
      handleDismiss();
    }
  };

  if (!showBanner) return null;

  return (
    <div className="fixed inset-x-3 bottom-20 z-[1090] mx-auto max-w-sm rounded-2xl border border-teal-500/40 bg-white/95 p-3 shadow-2xl backdrop-blur-xl md:bottom-4 md:left-auto md:right-4 md:mx-0 dark:bg-slate-950/95">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
            {isIosHint ? (
              <Share className="h-4 w-4" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </div>
          <div className="text-xs">
            <p className="font-bold text-slate-900 dark:text-white">
              Ana Ekrana Ekle
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
              {isIosHint
                ? "Safari'de Paylaş simgesine dokunup “Ana Ekrana Ekle” seçerek uygulama gibi kullanın."
                : "İstanbul Rotam'ı telefonunuza yükleyip tek dokunuşla açın."}
            </p>
            {installPrompt && !isIosHint && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                <Download className="h-3 w-3" />
                Yükle
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Kapat"
          className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
