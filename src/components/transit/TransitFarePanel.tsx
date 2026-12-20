"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bus,
  Calculator,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Sparkles,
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

export function TransitFarePanel({
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
} = {}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [selectedCard, setSelectedCard] = useState<CardType>("tam");
  const [tripsPerDay, setTripsPerDay] = useState(2);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [transfersPerTrip, setTransfersPerTrip] = useState(1);

  const [isPost2027, setIsPost2027] = useState(false);
  const [preview2027Student, setPreview2027Student] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsPost2027(new Date() >= new Date("2027-01-01T00:00:00+03:00"));
    };
    const id = window.setTimeout(check, 0);
    return () => window.clearTimeout(id);
  }, []);

  const activeTier = fares.cards[selectedCard];
  const effectiveMonthlyMaviKart = useMemo(() => {
    if (selectedCard === "ogrenci" && (isPost2027 || preview2027Student)) {
      return 200;
    }
    return activeTier.mavi_kart_aylik;
  }, [selectedCard, isPost2027, preview2027Student, activeTier.mavi_kart_aylik]);

  const budgetCalc = useMemo(() => {
    const transferCost = (n: number): number => {
      if (n <= 0) return 0;
      let total = 0;
      for (let i = 1; i <= Math.min(n, 5); i++) {
        if (i === 1) total += activeTier.aktarma_1;
        else if (i === 2) total += activeTier.aktarma_2;
        else total += activeTier.aktarma_3_5;
      }
      return total;
    };

    const singleTripTotal = activeTier.ilk_basim + transferCost(transfersPerTrip);
    const monthlyTrips = Math.max(0, tripsPerDay) * Math.max(0, daysPerWeek) * 4;
    const payPerRideMonthly = Number((singleTripTotal * monthlyTrips).toFixed(2));
    const diff = Number((payPerRideMonthly - effectiveMonthlyMaviKart).toFixed(2));

    return {
      singleTripTotal: Number(singleTripTotal.toFixed(2)),
      monthlyTrips,
      payPerRideMonthly,
      maviKartMonthly: effectiveMonthlyMaviKart,
      diff,
      maviKartWins: diff > 0,
    };
  }, [activeTier, tripsPerDay, daysPerWeek, transfersPerTrip, effectiveMonthlyMaviKart]);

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
                {selectedCard === "ogrenci" && (isPost2027 || preview2027Student) && (
                  <span className="ml-1 rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                    2027 Tarifesi
                  </span>
                )}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {formatTry(effectiveMonthlyMaviKart)}
              </span>
            </div>
          </div>

          {/* Bütçe & Aylık Abonman (Mavi Kart) Hesaplayıcısı */}
          <div className="rounded-xl border border-teal-500/35 bg-gradient-to-br from-teal-50/70 to-slate-50 p-3 dark:from-teal-950/30 dark:to-slate-950/80">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-teal-800 dark:text-teal-300">
                <Calculator className="h-3.5 w-3.5" />
                <span>Bütçe &amp; Abonman Hesaplayıcı</span>
              </span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {budgetCalc.monthlyTrips} gidiş/ay
              </span>
            </div>

            {selectedCard === "ogrenci" && !isPost2027 && (
              <label className="mb-2 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3" />
                  1 Ocak 2027 Tarifesiyle Önizle (200 TL)
                </span>
                <input
                  type="checkbox"
                  checked={preview2027Student}
                  onChange={(e) => setPreview2027Student(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
              </label>
            )}

            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <label className="space-y-1">
                <span className="block text-slate-600 dark:text-slate-400">
                  Günde (biniş)
                </span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={tripsPerDay}
                  onChange={(e) =>
                    setTripsPerDay(Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-slate-600 dark:text-slate-400">
                  Haftada (gün)
                </span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={daysPerWeek}
                  onChange={(e) =>
                    setDaysPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-slate-600 dark:text-slate-400">
                  Aktarma (ort.)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={transfersPerTrip}
                  onChange={(e) =>
                    setTransfersPerTrip(Math.max(0, Math.min(5, Number(e.target.value) || 0)))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-900/70">
                <span className="block text-slate-500">Kullandıkça Öde</span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {formatTry(budgetCalc.payPerRideMonthly)}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-900/70">
                <span className="block text-slate-500">Aylık Mavi Kart</span>
                <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
                  {formatTry(budgetCalc.maviKartMonthly)}
                </span>
              </div>
            </div>

            <p
              className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                budgetCalc.maviKartWins
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-200"
              }`}
            >
              {budgetCalc.maviKartWins
                ? `Mavi Kart daha kârlı: aylık ${formatTry(Math.abs(budgetCalc.diff))} tasarruf!`
                : budgetCalc.diff === 0
                ? "İki seçenek aylık olarak eşit tutarda."
                : `Kullandıkça öde daha kârlı: aylık ${formatTry(Math.abs(budgetCalc.diff))} daha ucuz.`}
            </p>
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
