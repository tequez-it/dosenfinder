import type { LatLon } from '../geo';

/*
 * Rechnen mit Kartenkacheln für Offline-Karten.
 *
 * Kartenquelle ist OpenFreeMap. Deren Bedingungen (openfreemap.org/tos, Stand 12/2026)
 * erlauben Offline-Downloads in Apps, wenn jeder einzelne höchstens 3.000 Kacheln und
 * 50 MB umfasst, höchstens 4 Anfragen gleichzeitig stellt und vom Nutzer gestartet wird.
 * Größere Gebiete dürfen in mehrere solche Downloads aufgeteilt werden. Die Kacheln von
 * tile.openstreetmap.org dürfen dagegen nicht für Offline-Karten geladen werden.
 */
export const MAX_TILES = 3000;
/** knapp unter 50 MB, weil beim Erreichen der Grenze noch bis zu vier Kacheln unterwegs sind */
export const MAX_BYTES = 48 * 1000 * 1000;
export const MAX_PARALLEL = 4;
/** Genaueste Stufe der Kartenquelle; darüber vergrößert die App die Vektordaten selbst */
export const MAX_ZOOM = 14;

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface TileId {
  z: number;
  x: number;
  y: number;
}

export const tileKey = (t: TileId) => `${t.z}/${t.x}/${t.y}`;

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));

/** Kachel, in der ein Punkt liegt, mit Nachkommastellen */
function tileAt(p: LatLon, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const lat = Math.max(-85.0511, Math.min(85.0511, p.lat));
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((p.lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}

function range(b: Bounds, z: number) {
  const max = 2 ** z - 1;
  const a = tileAt({ lat: b.north, lon: b.west }, z);
  const c = tileAt({ lat: b.south, lon: b.east }, z);
  return { x0: clamp(Math.floor(a.x), max), y0: clamp(Math.floor(a.y), max), x1: clamp(Math.floor(c.x), max), y1: clamp(Math.floor(c.y), max) };
}

/** Anzahl der Kacheln über alle Zoomstufen, ohne sie aufzuzählen */
export function countTiles(b: Bounds): number {
  let n = 0;
  for (let z = 0; z <= MAX_ZOOM; z++) {
    const r = range(b, z);
    n += (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
  }
  return n;
}

/**
 * Alle Kacheln eines Gebiets: erst die groben, bei jeder Stufe von der Mitte nach außen.
 * Bricht der Download ab, fehlt so nur der Rand.
 */
export function tilesFor(b: Bounds): TileId[] {
  const out: TileId[] = [];
  for (let z = 0; z <= MAX_ZOOM; z++) {
    const r = range(b, z);
    const mx = (r.x0 + r.x1) / 2;
    const my = (r.y0 + r.y1) / 2;
    const level: TileId[] = [];
    for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) level.push({ z, x, y });
    level.sort((p, q) => (p.x - mx) ** 2 + (p.y - my) ** 2 - ((q.x - mx) ** 2 + (q.y - my) ** 2));
    out.push(...level);
  }
  return out;
}

export function inBounds(p: LatLon, b: Bounds): boolean {
  return p.lat >= b.south && p.lat <= b.north && p.lon >= b.west && p.lon <= b.east;
}
