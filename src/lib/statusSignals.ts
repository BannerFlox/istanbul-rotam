export type SignalType = "crowded" | "delay" | "elevator_out";

export interface TransitStatusSignal {
  id: string;
  target: string;
  type: SignalType;
  note?: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

const STORAGE_KEY = "istanbul-rotam-status-signals";
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export const SIGNAL_META: Record<
  SignalType,
  { label: string; color: string; bgClass: string }
> = {
  crowded: {
    label: "Yoğunluk",
    color: "#f59e0b",
    bgClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
  },
  delay: {
    label: "Gecikme",
    color: "#ef4444",
    bgClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35",
  },
  elevator_out: {
    label: "Asansör Arızalı",
    color: "#8b5cf6",
    bgClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35",
  },
};

export function readActiveSignals(): TransitStatusSignal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TransitStatusSignal[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const alive = parsed.filter((s) => s.expiresAt > now);
    if (alive.length !== parsed.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(alive));
    }
    return alive.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function addStatusSignal(params: {
  target: string;
  type: SignalType;
  note?: string;
  username: string;
}): TransitStatusSignal[] {
  const now = Date.now();
  const nextItem: TransitStatusSignal = {
    id: `sig-${now}-${Math.random().toString(36).slice(2, 6)}`,
    target: params.target.trim(),
    type: params.type,
    note: params.note?.trim() || undefined,
    username: params.username,
    createdAt: now,
    expiresAt: now + TWO_HOURS_MS,
  };
  const current = readActiveSignals();
  const next = [nextItem, ...current].slice(0, 30);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // sessizce geç
  }
  return next;
}

export function formatRemainingTtl(expiresAt: number): string {
  const mins = Math.max(0, Math.round((expiresAt - Date.now()) / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}s ${m}dk kaldı` : `${h}s kaldı`;
  }
  return `${mins} dk kaldı`;
}
