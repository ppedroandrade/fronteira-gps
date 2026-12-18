"use client";
import { useEffect, useRef, useState } from "react";
import type { LngLat } from "@/lib/api-client";

export interface GeoPosition {
  lngLat: LngLat;
  accuracy: number;
  heading: number | null;
  /** m/s */
  speed: number | null;
  at: number;
}

export type GeoStatus = "idle" | "locating" | "ok" | "denied" | "unavailable";

/**
 * Acompanha a posição do usuário somente depois que ele pede (enabled=true).
 * A posição fica apenas no navegador; é enviada ao servidor só como origem da rota.
 */
export function useGeolocation(enabled: boolean) {
  const [pos, setPos] = useState<GeoPosition | null>(null);
  const [status, setStatus] = useState<GeoStatus>("idle");
  const watchId = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatus("unavailable");
      return;
    }
    setStatus((s) => (s === "ok" ? s : "locating"));
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const heading = p.coords.heading;
        setPos({
          lngLat: [p.coords.longitude, p.coords.latitude],
          accuracy: p.coords.accuracy,
          heading: heading !== null && Number.isFinite(heading) && heading >= 0 && heading < 360 ? heading : null,
          speed: p.coords.speed !== null && Number.isFinite(p.coords.speed) ? p.coords.speed : null,
          at: p.timestamp,
        });
        setStatus("ok");
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [enabled]);

  return { pos, status };
}

/** Distância aproximada em metros (haversine), para decidir recálculo de rota. */
export function metersBetween(a: LngLat, b: LngLat): number {
  const R = 6_371_000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLon = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
