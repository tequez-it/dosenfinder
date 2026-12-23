import type { LatLon } from './geo';

/*
 * UTM-Koordinaten (WGS84), Reihenentwicklung nach Krüger. Genauigkeit weit unter
 * einem Millimeter innerhalb der Zonen.
 */
const A = 6378137;
const F = 1 / 298.257223563;
const N = F / (2 - F);
const K0 = 0.9996;
const E = Math.sqrt(F * (2 - F));
const RADIUS = (A / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64);
const ALPHA = [N / 2 - (2 / 3) * N ** 2 + (5 / 16) * N ** 3, (13 / 48) * N ** 2 - (3 / 5) * N ** 3, (61 / 240) * N ** 3];
const BETA = [N / 2 - (2 / 3) * N ** 2 + (37 / 96) * N ** 3, N ** 2 / 48 + N ** 3 / 15, (17 / 480) * N ** 3];
const DELTA = [2 * N - (2 / 3) * N ** 2 - 2 * N ** 3, (7 / 3) * N ** 2 - (8 / 5) * N ** 3, (56 / 15) * N ** 3];

const BANDS = 'CDEFGHJKLMNPQRSTUVWX';
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export interface Utm {
  zone: number;
  band: string;
  east: number;
  north: number;
}

function zoneOf(lat: number, lon: number): number {
  // Sonderfälle Südnorwegen und Spitzbergen
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) return 32;
  if (lat >= 72 && lat < 84 && lon >= 0 && lon < 42) return lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  return Math.min(60, Math.floor((lon + 180) / 6) + 1);
}

/** null in Polnähe, dort gilt UTM nicht */
export function toUtm({ lat, lon }: LatLon): Utm | null {
  if (lat < -80 || lat > 84) return null;
  const zone = zoneOf(lat, lon);
  const phi = rad(lat);
  const lam = rad(lon - (zone * 6 - 183));
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - E * Math.atanh(E * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(lam));
  const eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let x = eta;
  let y = xi;
  ALPHA.forEach((a, i) => {
    const j = 2 * (i + 1);
    x += a * Math.cos(j * xi) * Math.sinh(j * eta);
    y += a * Math.sin(j * xi) * Math.cosh(j * eta);
  });
  return {
    zone,
    band: BANDS[Math.min(19, Math.floor((lat + 80) / 8))],
    east: 500000 + K0 * RADIUS * x,
    north: (lat < 0 ? 10000000 : 0) + K0 * RADIUS * y,
  };
}

export function fromUtm({ zone, band, east, north }: Utm): LatLon | null {
  if (zone < 1 || zone > 60 || !BANDS.includes(band) || east < 100000 || east > 900000 || north < 0 || north > 10000000) return null;
  const y = (north - (band < 'N' ? 10000000 : 0)) / (K0 * RADIUS);
  const x = (east - 500000) / (K0 * RADIUS);
  let xi = y;
  let eta = x;
  BETA.forEach((b, i) => {
    const j = 2 * (i + 1);
    xi -= b * Math.sin(j * y) * Math.cosh(j * x);
    eta -= b * Math.cos(j * y) * Math.sinh(j * x);
  });
  const chi = Math.asin(Math.sin(xi) / Math.cosh(eta));
  let phi = chi;
  DELTA.forEach((d, i) => (phi += d * Math.sin(2 * (i + 1) * chi)));
  const lon = zone * 6 - 183 + deg(Math.atan2(Math.sinh(eta), Math.cos(xi)));
  const lat = deg(phi);
  return Math.abs(lat) <= 84 ? { lat, lon: ((lon + 540) % 360) - 180 } : null;
}

export function formatUtm(p: LatLon): string {
  const u = toUtm(p);
  return u ? `${u.zone}${u.band} E ${Math.round(u.east)} N ${Math.round(u.north)}` : '';
}
