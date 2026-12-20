import { RouteWaypoint } from "@/types";

export interface ThematicRouteCollection {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  lines: string[];
  waypoints: RouteWaypoint[];
}

export const THEMATIC_COLLECTIONS: ThematicRouteCollection[] = [
  {
    id: "bosphorus-sunset",
    title: "Boğaz'da Gün Batımı",
    subtitle: "Karaköy → Beşiktaş → Ortaköy sahil hattı",
    badge: "Manzara",
    color: "#0ea5e9",
    lines: ["T1", "30D"],
    waypoints: [
      { id: "tc-b1", label: "Karaköy", lat: 41.0226, lng: 28.9766 },
      { id: "tc-b2", label: "Ortaköy", lat: 41.0478, lng: 29.0266 },
    ],
  },
  {
    id: "besiktas-matchday",
    title: "Beşiktaş Maç Günü Buluşma Hattı",
    subtitle: "Yeşilpınar / Alibeyköy → M7 + 50L → Tüpraş Stadyumu",
    badge: "Maç Günü",
    color: "#111827",
    lines: ["M7", "50L"],
    waypoints: [
      { id: "tc-m1", label: "Yeşilpınar", lat: 41.0837, lng: 28.9261 },
      { id: "tc-m2", label: "Tüpraş Stadyumu", lat: 41.0394, lng: 28.9942 },
    ],
  },
  {
    id: "kadikoy-moda-loop",
    title: "Tarihi Yarımada & Kadıköy Keşfi",
    subtitle: "Eminönü → Vapur → Kadıköy Rıhtım",
    badge: "Klasik",
    color: "#0d9488",
    lines: ["VAPUR-KE", "T3"],
    waypoints: [
      { id: "tc-k1", label: "Eminönü", lat: 41.0176, lng: 28.9708 },
      { id: "tc-k2", label: "Kadıköy Rıhtım", lat: 40.9906, lng: 29.0235 },
    ],
  },
];
