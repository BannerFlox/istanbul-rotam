"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import {
  getYandexMapsApiKey,
  loadYandexMaps,
  YMapsGeoObject,
  YMapsMap,
  YMapsNamespace,
} from "@/lib/yandexMaps";

interface CoordinatePickerMapProps {
  lat: number | null;
  lng: number | null;
  focusCoords: [number, number] | null;
  onPick: (lat: number, lng: number) => void;
}

function LeafletPickerEvents({
  focusCoords,
  onPick,
}: {
  focusCoords: [number, number] | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const map = useMap();

  useMapEvents({
    click(e) {
      onPick(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    },
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (focusCoords) {
      map.flyTo(focusCoords, 14, { duration: 0.7 });
    }
  }, [map, focusCoords]);

  return null;
}

function LeafletCoordinatePicker({
  lat,
  lng,
  focusCoords,
  onPick,
}: CoordinatePickerMapProps) {
  const pickerIcon = useMemo(
    () =>
      L.divIcon({
        className: "istanbul-custom-pin",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div class="pin-wrapper pin-active">
                 <span class="pin-pulse"></span>
                 <span class="pin-core"></span>
               </div>`,
      }),
    []
  );

  return (
    <MapContainer
      center={lat !== null && lng !== null ? [lat, lng] : [41.0082, 28.9784]}
      zoom={12}
      scrollWheelZoom
      className="h-full w-full cursor-crosshair istanbul-map-container"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <LeafletPickerEvents focusCoords={focusCoords} onPick={onPick} />
      {lat !== null && lng !== null && (
        <Marker position={[lat, lng]} icon={pickerIcon} />
      )}
    </MapContainer>
  );
}

export default function CoordinatePickerMap(props: CoordinatePickerMapProps) {
  const { lat, lng, focusCoords, onPick } = props;
  const apiKey = getYandexMapsApiKey();
  const [useFallback, setUseFallback] = useState(!apiKey);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<YMapsMap | null>(null);
  const ymapsRef = useRef<YMapsNamespace | null>(null);
  const markerRef = useRef<YMapsGeoObject | null>(null);
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
  });

  useEffect(() => {
    if (!apiKey || useFallback) return;
    let cancelled = false;
    const containerEl = containerRef.current;
    if (!containerEl) return;

    let resizeObserver: ResizeObserver | null = null;

    loadYandexMaps(apiKey)
      .then((ymaps) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        containerRef.current.innerHTML = "";
        const map = new ymaps.Map(
          containerRef.current,
          {
            center:
              lat !== null && lng !== null ? [lat, lng] : [41.0082, 28.9784],
            zoom: 12,
            controls: [],
          },
          { suppressMapOpenBlock: true }
        );

        mapRef.current = map;
        ymapsRef.current = ymaps;

        map.events.add("click", (e) => {
          const coords = e.get("coords") as [number, number] | undefined;
          if (coords && coords.length >= 2) {
            onPickRef.current(
              Number(coords[0].toFixed(6)),
              Number(coords[1].toFixed(6))
            );
          }
        });

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => {
            map.container.fitToViewport();
          });
          resizeObserver.observe(containerRef.current);
        }

        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setUseFallback(true);
      });

    return () => {
      cancelled = true;
      setReady(false);
      if (resizeObserver) resizeObserver.disconnect();
      if (mapRef.current) {
        try {
          mapRef.current.destroy();
        } catch {
          // yoksay
        }
        mapRef.current = null;
      }
      ymapsRef.current = null;
      markerRef.current = null;
    };
    // İlk kurulumda bir kez başlat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, useFallback]);

  useEffect(() => {
    const map = mapRef.current;
    const ymaps = ymapsRef.current;
    if (!ready || !map || !ymaps) return;

    if (markerRef.current) {
      map.geoObjects.remove(markerRef.current);
      markerRef.current = null;
    }

    if (lat !== null && lng !== null) {
      const layout = ymaps.templateLayoutFactory.createClass(
        `<div class="pin-wrapper pin-active" style="width:34px;height:34px;">
           <span class="pin-pulse"></span>
           <span class="pin-core"></span>
         </div>`
      );
      const pm = new ymaps.Placemark(
        [lat, lng],
        {},
        {
          iconLayout: layout,
          iconOffset: [-17, -17],
        }
      );
      map.geoObjects.add(pm);
      markerRef.current = pm;
    }
  }, [ready, lat, lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !focusCoords) return;
    map.setCenter(focusCoords, 14, { checkZoomRange: true, duration: 600 });
  }, [ready, focusCoords]);

  if (useFallback) {
    return <LeafletCoordinatePicker {...props} />;
  }

  return (
    <div
      ref={containerRef}
      className="yandex-map-wrapper h-full w-full cursor-crosshair"
    />
  );
}
