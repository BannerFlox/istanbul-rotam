"use client";

import { useState } from "react";
import {
  Bus,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Ticket,
} from "lucide-react";
import faresData from "@/data/fares.json";
import { CardType, TransitFaresConfig } from "@/types";

const fares = faresData as TransitFaresConfig;

const CARD_OPTIONS: Array<{ id: CardType; shortLabel: string }> = [
  { id: "tam", shortLabel: "Tam" },
  { id: "ogrenci", shortLabel: "Öğrenci" },
  { id: "ogrenci_30_ustu", shortLabel: "30+ Öğr." },
  { id: "sosyal", shortLabel: "Sosyal" },
];

export function formatTry(amount: number): string {
  return `${new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} ₺`;
}

export function TransitFarePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCard, setSelectedCard] = useState<CardType>("tam");

  const activeTier = fares.cards[selectedCard];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white/90 p-3.5 shadow-sm dark:border-slate-800/90 dark:bg-slate-900/50 dark:shadow-none">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <CreditCard className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                İstanbulkart Tarife Tablosu
              </h2>
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                {fares.effectiveDate}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tam, Öğrenci, 30 Yaş Üstü, Sosyal, Metrobüs &amp; Mavi Kart
            </p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800/80">
          {/* Kart Tipi Seçimi */}
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950/70">
            {CARD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedCard(opt.id)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                  selectedCard === opt.id
                    ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>

          {/* Seçili Kart Standart Geçiş & Aktarma + Mavi Kart */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-300">
                {activeTier.label} — Standart Geçiş
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                İETT, ÖHO, Raylı, Tünel, Nostaljik
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">İlk Basım</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatTry(activeTier.ilk_basim)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">1. Aktarma</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatTry(activeTier.aktarma_1)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">2. Aktarma</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatTry(activeTier.aktarma_2)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">3–5. Akt.</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatTry(activeTier.aktarma_3_5)}
                </dd>
              </div>
            </dl>

            <div className="mt-2.5 flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] dark:border-slate-800">
              <span className="font-medium text-sky-700 dark:text-sky-300">
                Mavi Kart (Aylık Abonman)
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {formatTry(activeTier.mavi_kart_aylik)}
              </span>
            </div>
          </div>

          {/* Metrobüs Durak Kademeleri (Seçili Kart Tipine Göre) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
              <Bus className="h-3.5 w-3.5" />
              <span>Metrobüs Durak Kademeleri ({activeTier.label})</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              {fares.metrobusTiers.map((tier) => (
                <div
                  key={tier.id}
                  className="flex flex-col rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <span className="text-slate-500 dark:text-slate-400">
                    {tier.label}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatTry(tier[selectedCard])}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Sınırlı Kullanımlı Biletler */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
              <Ticket className="h-3.5 w-3.5" />
              <span>Sınırlı Kullanımlı Biletler</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              {fares.limitedUseTickets.map((ticket) => (
                <div
                  key={ticket.rides}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <span className="text-slate-600 dark:text-slate-400">
                    {ticket.rides} Geçiş
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatTry(ticket.price)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
