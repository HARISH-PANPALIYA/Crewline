"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";

function makeBadgeIcon(letter: string, bg: string) {
  return L.divIcon({
    className: "",
    html: `<div style="width:28px;height:28px;background:${bg};color:#fff;font-size:12px;font-weight:700;border:3px solid #fff;border-radius:9999px;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">${letter}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

const workerIcon = makeBadgeIcon("W", "#2f6b47");
const customerIcon = makeBadgeIcon("C", "#9a3b2e");

export default function LiveRouteMapInner({
  customerLat,
  customerLng,
  customerLabel,
  workerLat,
  workerLng,
  workerLabel,
  routeCoords,
  isRoadRoute,
}: {
  customerLat: number;
  customerLng: number;
  customerLabel: string;
  workerLat: number | null;
  workerLng: number | null;
  workerLabel: string;
  routeCoords: [number, number][] | null;
  isRoadRoute: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [customerLat, customerLng],
      zoom: 13,
      scrollWheelZoom: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // Customer / job pin
    const cMarker = L.marker([customerLat, customerLng], { icon: customerIcon }).bindPopup(
      customerLabel
    );
    cMarker.addTo(group);
    boundsPoints.push([customerLat, customerLng]);

    // Worker pin + highlighted route path
    if (workerLat !== null && workerLng !== null) {
      const wMarker = L.marker([workerLat, workerLng], { icon: workerIcon }).bindPopup(workerLabel);
      wMarker.addTo(group);
      boundsPoints.push([workerLat, workerLng]);

      const linePoints: L.LatLngExpression[] =
        routeCoords && routeCoords.length >= 2
          ? routeCoords
          : [
              [workerLat, workerLng],
              [customerLat, customerLng],
            ];

      if (isRoadRoute && routeCoords && routeCoords.length >= 2) {
        // White outer casing + bold highlighted route path (Google Maps style)
        L.polyline(linePoints, {
          color: "#ffffff",
          weight: 9,
          opacity: 0.9,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(group);
        L.polyline(linePoints, {
          color: "#1a73e8",
          weight: 5,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(group);
      } else {
        // Honest dashed direct line when road routing is unavailable or points coincide
        L.polyline(linePoints, {
          color: "#2f6b47",
          weight: 4,
          dashArray: "7, 7",
          opacity: 0.85,
        }).addTo(group);
      }
      for (const pt of linePoints) boundsPoints.push(pt);
    }

    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    } else {
      map.setView([customerLat, customerLng], 14);
    }
  }, [
    customerLat,
    customerLng,
    customerLabel,
    workerLat,
    workerLng,
    workerLabel,
    routeCoords,
    isRoadRoute,
  ]);

  return <div ref={containerRef} className="h-full w-full" />;
}
