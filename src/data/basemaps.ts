export type BasemapId =
  | "voyager"
  | "dark"
  | "satellite"
  | "hybrid"
  | "topo"
  | "transit";

export interface BasemapDefinition {
  id: BasemapId;
  label: string;
  shortDesc: string;
  url: string;
  fallbackUrl?: string;
  fallbackDarkFilter?: boolean;
  overlayUrl?: string;
  attribution: string;
  maxZoom: number;
  previewBg: string;
  previewAccent: string;
  isDarkLike: boolean;
}

export const BASEMAP_STORAGE_KEY = "istanbul-rotam-basemap";

export const BASEMAP_OPTIONS: BasemapDefinition[] = [
  {
    id: "voyager",
    label: "Normal",
    shortDesc: "OpenStreetMap Standart",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    fallbackUrl: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
    previewBg: "linear-gradient(135deg, #f1efe9 0%, #c8e3f5 55%, #d6ead7 100%)",
    previewAccent: "#0F2942",
    isDarkLike: false,
  },
  {
    id: "dark",
    label: "Koyu",
    shortDesc: "CartoDB Dark Matter (OSM Fallback)",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    fallbackUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    fallbackDarkFilter: true,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
    maxZoom: 19,
    previewBg: "linear-gradient(135deg, #0b1220 0%, #16243a 60%, #1e293b 100%)",
    previewAccent: "#D97706",
    isDarkLike: true,
  },
  {
    id: "satellite",
    label: "Uydu",
    shortDesc: "ArcGIS Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
    previewBg: "linear-gradient(135deg, #1b3b2f 0%, #1e3a5f 55%, #2f4f4f 100%)",
    previewAccent: "#38bdf8",
    isDarkLike: true,
  },
  {
    id: "hybrid",
    label: "Hibrit",
    shortDesc: "Uydu + İsimler",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Imagery &amp; Boundaries/Places",
    maxZoom: 19,
    previewBg: "linear-gradient(135deg, #1f3b32 0%, #0F2942 60%, #475569 100%)",
    previewAccent: "#fbbf24",
    isDarkLike: true,
  },
  {
    id: "topo",
    label: "Topo",
    shortDesc: "Yükseklik / Arazi (Fallback)",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
    maxZoom: 17,
    previewBg: "linear-gradient(135deg, #e7e2c9 0%, #b7d5a8 50%, #c9b29b 100%)",
    previewAccent: "#15803d",
    isDarkLike: false,
  },
  {
    id: "transit",
    label: "Toplu Ulaşım",
    shortDesc: "MEMOMaps ÖPNV (OSM Fallback)",
    url: "https://tileserver.memomaps.de/tilegen/{z}/{x}/{y}.png",
    fallbackUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      'Map &copy; <a href="https://memomaps.de/">MEMOMaps</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18,
    previewBg: "linear-gradient(135deg, #f8fafc 0%, #dbeafe 50%, #fee2e2 100%)",
    previewAccent: "#E11D48",
    isDarkLike: false,
  },
];

export function getBasemapById(id: string | null | undefined): BasemapDefinition {
  return (
    BASEMAP_OPTIONS.find((b) => b.id === id) ?? BASEMAP_OPTIONS[0]
  );
}
