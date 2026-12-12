"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  GraduationCap,
  HeartHandshake,
  Ticket,
} from "lucide-react";
import faresData from "@/data/fares.json";
import { TransitFaresConfig } from "@/types";

const fares = faresData as TransitFaresConfig;

export function TransitFarePanel() {
  const [isOpen, setIsOpen] = useState(false);

  const formatAmount = (amount: number) =>
    `${amount.toFixed(2).replace(".", ",")} ₺`;

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-3.5">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-300">
            <CreditCard className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-semibold text-slate-100">
              İstanbulkart Tarife Tablosu
            </h2>
            <p className="text-[11px] text-slate-400">
              Tam, Öğrenci ve Sosyal aktarma ücretleri
            </p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="mt-3 space-y-2.5 border-t border-slate-800/80 pt-3">
          <div className="grid grid-cols-3 gap-2">
            {/* Tam */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-teal-300">
                <Ticket className="h-3 w-3" />
                <span>Tam</span>
              </div>
              <dl className="space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <dt className="text-slate-400">İlk</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.tam.ilk_basim)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">1. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.tam.aktarma_1)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">2. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.tam.aktarma_2)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">3+ Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.tam.aktarma_3_plus)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Öğrenci */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                <GraduationCap className="h-3 w-3" />
                <span>Öğrenci</span>
              </div>
              <dl className="space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <dt className="text-slate-400">İlk</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.ogrenci.ilk_basim)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">1. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.ogrenci.aktarma_1)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">2. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.ogrenci.aktarma_2)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">3+ Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.ogrenci.aktarma_3_plus)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Sosyal */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-sky-300">
                <HeartHandshake className="h-3 w-3" />
                <span>Sosyal</span>
              </div>
              <dl className="space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <dt className="text-slate-400">İlk</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.sosyal.ilk_basim)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">1. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.sosyal.aktarma_1)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">2. Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.sosyal.aktarma_2)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">3+ Akt.</dt>
                  <dd className="font-mono text-slate-200">
                    {formatAmount(fares.sosyal.aktarma_3_plus)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-[10px] text-slate-400">
            <span>
              Metrobüs Tam/Öğr:{" "}
              <strong className="font-mono text-slate-200">
                {formatAmount(fares.specialLines.metrobus_tam)} /{" "}
                {formatAmount(fares.specialLines.metrobus_ogrenci)}
              </strong>
            </span>
            <span>
              Marmaray Tam/Öğr:{" "}
              <strong className="font-mono text-slate-200">
                {formatAmount(fares.specialLines.marmaray_tam)} /{" "}
                {formatAmount(fares.specialLines.marmaray_ogrenci)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
