export interface YMapsGeoObject {
  events: {
    add: (eventName: string, handler: (e: YMapsEvent) => void) => void;
  };
  balloon?: {
    open: () => void;
    close: () => void;
    isOpen: () => boolean;
  };
  geometry?: {
    getBounds: () => [[number, number], [number, number]] | null;
  };
}

export interface YMapsEvent {
  get: (key: string) => unknown;
}

export interface YMapsCollection {
  add: (obj: YMapsGeoObject) => void;
  removeAll: () => void;
  getLength: () => number;
}

export interface YMapsMap {
  geoObjects: {
    add: (obj: YMapsGeoObject | YMapsCollection) => void;
    remove: (obj: YMapsGeoObject | YMapsCollection) => void;
  };
  layers?: {
    add: (layer: unknown) => void;
    remove: (layer: unknown) => void;
  };
  events: {
    add: (eventName: string, handler: (e: YMapsEvent) => void) => void;
    remove: (eventName: string, handler: (e: YMapsEvent) => void) => void;
  };
  container: {
    fitToViewport: () => void;
  };
  balloon: {
    close: () => void;
  };
  setCenter: (
    center: [number, number],
    zoom?: number,
    options?: Record<string, unknown>
  ) => Promise<void>;
  panTo: (
    center: [number, number],
    options?: Record<string, unknown>
  ) => Promise<void>;
  setZoom: (zoom: number, options?: Record<string, unknown>) => Promise<void>;
  getZoom: () => number;
  setBounds: (
    bounds: [[number, number], [number, number]],
    options?: Record<string, unknown>
  ) => Promise<void>;
  setType?: (type: string) => void;
  destroy: () => void;
}

export interface YMapsNamespace {
  ready: (cb: () => void) => void;
  Map: new (
    container: HTMLElement,
    state: {
      center: [number, number];
      zoom: number;
      type?: string;
      controls?: string[];
    },
    options?: Record<string, unknown>
  ) => YMapsMap;
  Layer?: new (
    tileUrlTemplate: string | ((tileNumber: [number, number], zoom: number) => string),
    options?: Record<string, unknown>
  ) => {
    update?: () => void;
    [key: string]: unknown;
  };
  projection?: {
    sphericalMercator?: unknown;
    wgs84Mercator?: unknown;
  };
  Placemark: new (
    coordinates: [number, number],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>
  ) => YMapsGeoObject;
  Polyline: new (
    coordinates: [number, number][],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>
  ) => YMapsGeoObject;
  GeoObjectCollection: new (
    feature?: Record<string, unknown>,
    options?: Record<string, unknown>
  ) => YMapsCollection;
  templateLayoutFactory: {
    createClass: (html: string, overrides?: Record<string, unknown>) => unknown;
  };
}

declare global {
  interface Window {
    ymaps?: YMapsNamespace;
  }
}

let loadPromise: Promise<YMapsNamespace> | null = null;
let loadedKey: string | null = null;

export function getYandexMapsApiKey(): string {
  const raw = process.env.NEXT_PUBLIC_YANDEX_MAPS_API_KEY?.trim() ?? "";
  if (!raw || raw.includes("BURAYA_")) {
    return "";
  }
  return raw;
}

export function loadYandexMaps(apiKey: string): Promise<YMapsNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Yandex Haritalar yalnızca tarayıcıda yüklenebilir."));
  }

  if (!apiKey) {
    return Promise.reject(
      new Error("NEXT_PUBLIC_YANDEX_MAPS_API_KEY ortam değişkeni tanımlı değil.")
    );
  }

  if (window.ymaps && typeof window.ymaps.Map === "function") {
    return new Promise((resolve) => {
      window.ymaps!.ready(() => resolve(window.ymaps!));
    });
  }

  if (loadPromise && loadedKey === apiKey) {
    return loadPromise;
  }

  loadedKey = apiKey;
  loadPromise = new Promise<YMapsNamespace>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      loadPromise = null;
      reject(new Error("Yandex Haritalar zaman aşımına uğradı."));
    }, 9000);

    const finalizeReady = () => {
      if (!window.ymaps) {
        window.clearTimeout(timeoutId);
        loadPromise = null;
        reject(new Error("Yandex Haritalar nesnesi başlatılamadı."));
        return;
      }
      window.ymaps.ready(() => {
        window.clearTimeout(timeoutId);
        resolve(window.ymaps!);
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-yandex-maps="true"]'
    );

    if (existingScript) {
      if (window.ymaps) {
        finalizeReady();
      } else {
        existingScript.addEventListener("load", finalizeReady, { once: true });
        existingScript.addEventListener(
          "error",
          () => {
            window.clearTimeout(timeoutId);
            loadPromise = null;
            reject(new Error("Yandex Haritalar betiği yüklenemedi."));
          },
          { once: true }
        );
      }
      return;
    }

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = true;
    script.dataset.yandexMaps = "true";
    script.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(
      apiKey
    )}&lang=tr_TR&coordorder=latlong`;

    script.onload = finalizeReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      loadPromise = null;
      reject(new Error("Yandex Haritalar API betiği yüklenirken ağ hatası oluştu."));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}
