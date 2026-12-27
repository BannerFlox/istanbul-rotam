"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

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

export default function CoordinatePickerMap({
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
