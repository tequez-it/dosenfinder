export interface LatLon {
  lat: number;
  lon: number;
}

const R = 6371000; // Erdradius in Metern
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Entfernung in Metern (Haversine). */
export function distance(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Richtung von a nach b in Grad (0 = Norden, im Uhrzeigersinn). */
export function bearing(a: LatLon, b: LatLon): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const CARDINALS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

export function cardinal(deg: number): string {
  return CARDINALS[Math.round(deg / 45) % 8];
}

const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

const km2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const km1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Genauigkeit wie c:geo: unter 10 km in 10-m-Schritten, unter 100 km in 100-m-Schritten */
export function formatDistance(m: number): string {
  if (m < 999.5) return `${m < 100 ? nf1.format(m) : nf0.format(m)} m`;
  const km = m / 1000;
  if (km < 9.995) return `${km2.format(km)} km`;
  if (km < 99.95) return `${km1.format(km)} km`;
  return `${nf0.format(km)} km`;
}

/** D/T-Wertung wie "2,5" */
export function formatRating(v: number | null): string {
  return v === null ? '?' : nf1.format(v);
}

/**
 * Wegpunkt-Projektion: Punkt in Richtung (Grad) und Entfernung (Meter) vom Start aus.
 * Wird bei Multis und Mysteries oft gebraucht ("Peile 245° und gehe 120 m").
 */
export function project(start: LatLon, bearingDeg: number, meters: number): LatLon {
  const d = meters / R;
  const b = rad(bearingDeg);
  const lat1 = rad(start.lat);
  const lon1 = rad(start.lon);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 = lon1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: deg(lat2), lon: ((deg(lon2) + 540) % 360) - 180 };
}
