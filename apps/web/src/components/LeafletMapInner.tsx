"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";

const pinIcon = L.divIcon({
  className: "",
  html: `<div style="width:18px;height:18px;background:#344e3c;border:3px solid #ffffff;border-radius:9999px;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export default function LeafletMapInner({
  lat,
  lng,
  hasPin,
  radiusKm,
  onPick,
  interactive = true,
}: {
  lat: number;
  lng: number;
  hasPin: boolean;
  radiusKm: number;
  onPick: (lat: number, lng: number) => void;
  interactive?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onPickRef = useRef(onPick);
  const interactiveRef = useRef(interactive);
  onPickRef.current = onPick;
  interactiveRef.current = interactive;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: hasPin ? 12 : 5,
      scrollWheelZoom: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (interactiveRef.current) {
        onPickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (hasPin) {
      if (!markerRef.current) {
        markerRef.current = L.marker([lat, lng], { icon: pinIcon }).addTo(map);
      } else {
        markerRef.current.setLatLng([lat, lng]);
      }

      if (radiusKm > 0) {
        if (!circleRef.current) {
          circleRef.current = L.circle([lat, lng], {
            radius: radiusKm * 1000,
            color: "#344e3c",
            weight: 1.5,
            fillColor: "#344e3c",
            fillOpacity: 0.12,
          }).addTo(map);
        } else {
          circleRef.current.setLatLng([lat, lng]);
          circleRef.current.setRadius(radiusKm * 1000);
        }
        map.fitBounds(circleRef.current.getBounds(), { padding: [20, 20], maxZoom: 14 });
      } else {
        if (circleRef.current) {
          circleRef.current.remove();
          circleRef.current = null;
        }
        map.setView([lat, lng], 13);
      }
    }
  }, [lat, lng, hasPin, radiusKm]);

  return <div ref={containerRef} className="h-full w-full" />;
}
