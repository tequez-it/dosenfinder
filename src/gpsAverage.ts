import type { LatLon } from './geo';
import { distance } from './geo';

export interface Sample extends LatLon {
  accuracy: number;
}

/** Mittelt GPS-Messungen; genaue zählen mehr. spread: mittlerer Abstand der Messungen vom Ergebnis in Metern */
export function averagePosition(samples: Sample[]): (LatLon & { spread: number }) | null {
  if (!samples.length) return null;
  const base = samples[0];
  let sum = 0;
  let lat = 0;
  let lon = 0;
  for (const s of samples) {
    const w = 1 / Math.max(1, s.accuracy) ** 2;
    sum += w;
    lat += w * (s.lat - base.lat);
    // Über die Datumsgrenze hinweg richtig rechnen
    lon += w * (((s.lon - base.lon + 540) % 360) - 180);
  }
  const p = { lat: base.lat + lat / sum, lon: base.lon + lon / sum };
  const spread = samples.reduce((d, s) => d + distance(p, s), 0) / samples.length;
  return { ...p, spread };
}
