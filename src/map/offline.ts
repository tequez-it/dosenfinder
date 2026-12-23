import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { MAX_BYTES, MAX_PARALLEL, MAX_TILES, tileKey, tilesFor, type Bounds, type TileId } from './region';

/*
 * Offline-Karten: Kacheln liegen in einer eigenen Datenbank, getrennt von den Caches.
 * So kann ein Fehler hier nie eigene Daten beschädigen, und die Datensicherung bleibt klein.
 */
const TILEJSON = 'https://tiles.openfreemap.org/planet';

export interface Region {
  id: string;
  name: string;
  bounds: Bounds;
  /** letzter Download */
  savedAt: number;
  /** Kacheln insgesamt und davon gespeichert (beim Aktualisieren: davon schon neu) */
  total: number;
  done: number;
  bytes: number;
  /** Beginn der letzten Aktualisierung: ältere Kacheln werden ersetzt, bleiben bis dahin aber nutzbar */
  since?: number;
}

interface Tile {
  k: string;
  d: ArrayBuffer;
  /** geladen am */
  t: number;
  /** Regionen, die diese Kachel brauchen */
  r: string[];
}

interface Schema extends DBSchema {
  tiles: { key: string; value: Tile };
  regions: { key: string; value: Region };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;
function db(): Promise<IDBPDatabase<Schema>> {
  dbPromise ??= openDB<Schema>('dosenfinder-karten', 1, {
    upgrade(d) {
      d.createObjectStore('tiles', { keyPath: 'k' });
      d.createObjectStore('regions', { keyPath: 'id' });
    },
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

export async function getRegions(): Promise<Region[]> {
  return (await (await db()).getAll('regions')).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export async function renameRegion(id: string, name: string): Promise<void> {
  const d = await db();
  const r = await d.get('regions', id);
  if (r) await d.put('regions', { ...r, name });
}

/** Region löschen; Kacheln, die eine andere Region auch braucht, bleiben */
export async function deleteRegion(id: string): Promise<void> {
  const d = await db();
  const region = await d.get('regions', id);
  if (!region) return;
  const keys = tilesFor(region.bounds).map(tileKey);
  for (let i = 0; i < keys.length; i += 200) {
    const tx = d.transaction('tiles', 'readwrite');
    await Promise.all(
      keys.slice(i, i + 200).map(async (k) => {
        const t = await tx.store.get(k);
        if (!t) return;
        const r = t.r.filter((x) => x !== id);
        await (r.length ? tx.store.put({ ...t, r }) : tx.store.delete(k));
      }),
    );
    await tx.done;
  }
  await d.delete('regions', id);
}

/* ---------- Adresse der Kacheln ---------- */

const TEMPLATE_KEY = 'dosenfinder.kachelquelle';
let template: Promise<string> | null = null;

/** Die Quelle wechselt wöchentlich ihre Version, deshalb steht die Adresse in einer kleinen Beschreibungsdatei */
function tileTemplate(): Promise<string> {
  template ??= (async () => {
    try {
      const r = await fetch(TILEJSON);
      const j = (await r.json()) as { tiles?: string[] };
      const t = j.tiles?.[0];
      if (!r.ok || !t?.startsWith('https://')) throw new Error('Kartenquelle antwortet nicht');
      localStorage.setItem(TEMPLATE_KEY, t);
      return t;
    } catch (e) {
      template = null;
      const last = localStorage.getItem(TEMPLATE_KEY);
      if (last) return last;
      throw e;
    }
  })();
  return template;
}

const urlFor = (t: string, id: TileId) => t.replace('{z}', String(id.z)).replace('{x}', String(id.x)).replace('{y}', String(id.y));

/**
 * Kachel für die Karte: zuerst die gespeicherte, sonst aus dem Netz.
 * Gespeicherte zuerst heißt: im Wald ohne Wartezeit und ohne Datenverbrauch.
 */
export async function loadTile(id: TileId, signal?: AbortSignal): Promise<ArrayBuffer> {
  const saved = await (await db()).get('tiles', tileKey(id)).catch(() => undefined);
  if (saved) return saved.d;
  const r = await fetch(urlFor(await tileTemplate(), id), { signal });
  if (r.status === 204 || r.status === 404) return new ArrayBuffer(0);
  if (!r.ok) throw new Error(`Kachel ${tileKey(id)}: ${r.status}`);
  return r.arrayBuffer();
}

/* ---------- Herunterladen ---------- */

/** Am Accept-Header erkennt der Service Worker Downloads und merkt sich diese Kacheln nicht ein zweites Mal */
const DOWNLOAD: RequestInit = { headers: { Accept: 'application/x-protobuf' }, cache: 'no-store' };

export interface Progress {
  done: number;
  total: number;
  bytes: number;
}

export type DownloadResult =
  | 'complete'
  /** Grenze von 50 MB je Download erreicht, der Rest braucht einen neuen Start durch den Nutzer */
  | 'limit'
  /** Verbindung abgerissen oder Speicher voll */
  | 'failed'
  | 'full'
  | 'cancelled';

export async function downloadRegion(
  region: Pick<Region, 'id' | 'name' | 'bounds' | 'since'>,
  options: { refresh?: boolean; signal: AbortSignal; onProgress: (p: Progress) => void },
): Promise<DownloadResult> {
  const { signal, onProgress, refresh } = options;
  const all = tilesFor(region.bounds);
  if (all.length > MAX_TILES) throw new Error('Region ist zu groß');
  const d = await db();
  const old = await d.get('regions', region.id);
  template = null;
  const t = await tileTemplate();
  const now = Date.now();
  const since = refresh ? now : (region.since ?? 0);
  const state: Region = { id: region.id, name: region.name, bounds: region.bounds, savedAt: now, total: all.length, done: 0, bytes: 0, ...(since ? { since } : {}) };

  // Was schon da ist (Fortsetzen oder von einer Nachbarregion), nicht noch einmal laden
  const sizes = new Map<string, number>();
  const fresh = new Set<string>();
  for (let i = 0; i < all.length; i += 200) {
    const tx = d.transaction('tiles', 'readwrite');
    await Promise.all(
      all.slice(i, i + 200).map(async (id) => {
        const k = tileKey(id);
        const have = await tx.store.get(k);
        if (!have) return;
        sizes.set(k, have.d.byteLength);
        if (have.t >= since) fresh.add(k);
        if (!have.r.includes(region.id)) await tx.store.put({ ...have, r: [...have.r, region.id] });
      }),
    );
    await tx.done;
  }
  const missing = all.filter((id) => !fresh.has(tileKey(id)));
  state.done = fresh.size;
  state.bytes = [...sizes.values()].reduce((a, b) => a + b, 0);
  // Eine neue Region gleich eintragen, damit angefangene Downloads nicht verwaisen
  if (!old) await d.put('regions', state);
  onProgress(state);

  let loaded = 0;
  let result: DownloadResult = 'complete';
  const stop = (r: DownloadResult) => {
    if (result === 'complete') result = r;
  };

  const fetchTile = async (id: TileId): Promise<ArrayBuffer> => {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(urlFor(t, id), { signal, ...DOWNLOAD });
        if (r.status === 204 || r.status === 404) return new ArrayBuffer(0);
        if (!r.ok) throw new Error(String(r.status));
        return await r.arrayBuffer();
      } catch (e) {
        if (signal.aborted || attempt >= 2) throw e;
        await new Promise((ok) => setTimeout(ok, 1000 * (attempt + 1)));
      }
    }
  };

  let count = 0;
  const worker = async () => {
    while (result === 'complete') {
      const id = missing.shift();
      if (!id) return;
      if (loaded >= MAX_BYTES) return stop('limit');
      const k = tileKey(id);
      let data: ArrayBuffer;
      try {
        data = await fetchTile(id);
      } catch {
        return stop(signal.aborted ? 'cancelled' : 'failed');
      }
      loaded += data.byteLength;
      try {
        const tx = d.transaction('tiles', 'readwrite');
        const have = await tx.store.get(k);
        await tx.store.put({ k, d: data, t: Date.now(), r: [...new Set([...(have?.r ?? []), region.id])] });
        await tx.done;
      } catch {
        return stop('full');
      }
      count++;
      state.done++;
      state.bytes += data.byteLength - (sizes.get(k) ?? 0);
      onProgress({ ...state });
    }
  };
  await Promise.all(Array.from({ length: MAX_PARALLEL }, worker));

  // Ohne eine einzige neue Kachel bleibt der alte Stand samt Datum stehen
  if (!old || count > 0 || result === 'complete') await d.put('regions', state);
  return result;
}

/** Ist überhaupt eine Offline-Karte da? Merker für den schnellen Start der Karte */
export async function hasRegions(): Promise<boolean> {
  try {
    return (await (await db()).count('regions')) > 0;
  } catch {
    return false;
  }
}
