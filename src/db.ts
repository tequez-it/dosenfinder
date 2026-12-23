import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { attributeKeys, type CacheDetails, type CacheListInfo, type CacheSummary, type LatLonPair, type ParseResult, type UserData, type Waypoint } from './types';
import { countsAsFind, foundAfter, type FieldNote } from './fieldnotes';
import { keepFindCount } from './logTemplates';
import { mergeLogs } from './gpx/merge';
import { allWaypoints } from './waypoints';
import { recalcWaypoints } from './formula/calcCoords';

/*
 * Lokale Datenbank im Browser (IndexedDB). Alles bleibt auf dem Gerät.
 * - caches:  Kurzdaten für Liste/Karte (klein, wird komplett geladen)
 * - details: Beschreibung, Hint, Logs, Wegpunkte (nur bei Bedarf geladen)
 * - fieldnotes: eigene Logs, die noch auf geocaching.com hochgeladen werden (ab Version 2)
 * - userdata: Notiz, korrigierte Koordinaten, eigene Wegpunkte, Listen-Zugehörigkeit (ab Version 3)
 * - lists: eigene Cache-Listen (ab Version 4)
 */
interface DosenDB extends DBSchema {
  caches: { key: string; value: CacheSummary };
  details: { key: string; value: CacheDetails };
  fieldnotes: { key: string; value: FieldNote };
  userdata: { key: string; value: UserData };
  lists: { key: string; value: CacheListInfo };
}

let dbPromise: Promise<IDBPDatabase<DosenDB>> | null = null;

function db(): Promise<IDBPDatabase<DosenDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DosenDB>('dosenfinder', 4, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          d.createObjectStore('caches', { keyPath: 'code' });
          d.createObjectStore('details', { keyPath: 'code' });
        }
        if (oldVersion < 2) {
          d.createObjectStore('fieldnotes', { keyPath: 'code' });
        }
        if (oldVersion < 3) {
          d.createObjectStore('userdata', { keyPath: 'code' });
        }
        if (oldVersion < 4) {
          d.createObjectStore('lists', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export interface ImportStats {
  newCaches: number;
  updatedCaches: number;
  waypointsAttached: number;
  /** Wegpunkte, deren Cache weder in der Datei noch in der App ist */
  waypointsOrphaned: number;
}

/** listId: importierte Caches zusätzlich in diese eigene Liste legen */
export async function saveImport(result: ParseResult, listId?: string): Promise<ImportStats> {
  const d = await db();
  const tx = d.transaction(['caches', 'details', 'userdata', 'fieldnotes'], 'readwrite');
  const caches = tx.objectStore('caches');
  const details = tx.objectStore('details');
  const userdata = tx.objectStore('userdata');
  const fieldnotes = tx.objectStore('fieldnotes');
  const stats: ImportStats = { newCaches: 0, updatedCaches: 0, waypointsAttached: 0, waypointsOrphaned: 0 };

  // Details dieses Imports im Speicher halten, um Wegpunkte anzuhängen
  const touched = new Map<string, CacheDetails>();

  for (const { summary, details: det, original } of result.caches) {
    const existing = await caches.get(summary.code);
    const oldDetails = await details.get(summary.code);
    if (summary.found) {
      // Der Fund steht jetzt in der Datei – Löschen der Field Note nimmt ihn nicht mehr zurück
      const note = await fieldnotes.get(summary.code);
      if (note && countsAsFind(note.type) && note.setFound !== false) await fieldnotes.put({ ...note, setFound: false });
    }
    if (existing) {
      stats.updatedCaches++;
      // "Gefunden" nie durch einen späteren Import ohne Fund-Markierung verlieren
      summary.found = summary.found || existing.found;
      if (existing.dnf && !summary.found) summary.dnf = true;
    } else {
      stats.newCaches++;
    }
    // Vorhandene Wegpunkte behalten, falls diese Datei keine mitliefert
    if (oldDetails && det.waypoints.length === 0) det.waypoints = oldDetails.waypoints;
    if (oldDetails) det.logs = mergeLogs(det.logs, oldDetails.logs);
    // Korrigierte Koordinaten des Nutzers bleiben erhalten
    let ud = await userdata.get(summary.code);
    if (original && !ud?.corrected) {
      // Die Datei enthält selbst korrigierte Koordinaten
      ud = { ...(ud ?? emptyUserData(summary.code)), corrected: { lat: summary.lat, lon: summary.lon }, original };
      await userdata.put(ud);
      summary.corrected = true;
    } else if (ud?.corrected) {
      ud = { ...ud, original: original ?? { lat: summary.lat, lon: summary.lon } };
      await userdata.put(ud);
      summary.lat = ud.corrected!.lat;
      summary.lon = ud.corrected!.lon;
      summary.corrected = true;
    }
    if (listId) {
      const base = ud ?? emptyUserData(summary.code);
      const lists = base.lists ?? [];
      if (!lists.includes(listId)) await userdata.put({ ...base, lists: [...lists, listId] });
    }
    await caches.put(summary);
    touched.set(summary.code, det);
  }

  for (const wp of result.waypoints) {
    let det = touched.get(wp.parentCode);
    if (!det) {
      det = await details.get(wp.parentCode);
      if (det) touched.set(wp.parentCode, det);
    }
    if (!det) {
      stats.waypointsOrphaned++;
      continue;
    }
    const { parentCode: _parent, ...waypoint } = wp;
    det.waypoints = det.waypoints.filter((w) => w.code !== waypoint.code);
    det.waypoints.push(waypoint);
    stats.waypointsAttached++;
  }

  for (const det of touched.values()) await details.put(det);
  await tx.done;
  return stats;
}

export async function getAllSummaries(): Promise<CacheSummary[]> {
  return (await db()).getAll('caches');
}

/** Codes aller gespeicherten Caches (ohne die Daten zu laden) */
export async function getCacheCodes(): Promise<Set<string>> {
  return new Set(await (await db()).getAllKeys('caches'));
}

export async function getSummary(code: string): Promise<CacheSummary | undefined> {
  return (await db()).get('caches', code);
}

export async function getDetails(code: string): Promise<CacheDetails | undefined> {
  return (await db()).get('details', code);
}

export async function clearAll(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['caches', 'details'], 'readwrite');
  await Promise.all([tx.objectStore('caches').clear(), tx.objectStore('details').clear(), tx.done]);
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/* ---------- Field Notes ---------- */

export async function getFieldNote(code: string): Promise<FieldNote | undefined> {
  return (await db()).get('fieldnotes', code);
}

export async function getAllFieldNotes(): Promise<FieldNote[]> {
  return (await db()).getAll('fieldnotes');
}

/** Speichert eine Field Note. Ein Fund markiert den Cache als gefunden, eine Änderung auf z. B. DNF nimmt das zurück. */
export async function saveFieldNote(note: FieldNote): Promise<void> {
  const d = await db();
  const tx = d.transaction(['fieldnotes', 'caches'], 'readwrite');
  const prev = await tx.objectStore('fieldnotes').get(note.code);
  const c = await tx.objectStore('caches').get(note.code);
  const r = foundAfter(c?.found ?? false, note.type, prev);
  await tx.objectStore('fieldnotes').put({ ...note, setFound: r.setFound, createdAt: prev ? (prev.createdAt ?? prev.updatedAt) : note.updatedAt });
  if (c && c.found !== r.found) await tx.objectStore('caches').put({ ...c, found: r.found });
  await tx.done;
}

/**
 * Löscht eine Field Note. War sie noch nicht exportiert, wird auch der Fund
 * zurückgenommen, den sie gesetzt hat. Exportierte sind schon auf dem Weg zu geocaching.com.
 */
export async function deleteFieldNote(code: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['fieldnotes', 'caches'], 'readwrite');
  const prev = await tx.objectStore('fieldnotes').get(code);
  await tx.objectStore('fieldnotes').delete(code);
  if (prev && !prev.exported) {
    const c = await tx.objectStore('caches').get(code);
    const r = foundAfter(c?.found ?? false, null, prev);
    if (c && c.found !== r.found) await tx.objectStore('caches').put({ ...c, found: r.found });
  }
  await tx.done;
}

export async function markFieldNotesExported(codes: string[]): Promise<void> {
  const d = await db();
  const tx = d.transaction('fieldnotes', 'readwrite');
  for (const code of codes) {
    const n = await tx.store.get(code);
    if (n) await tx.store.put({ ...n, exported: true });
  }
  await tx.done;
}

export async function deleteExportedFieldNotes(): Promise<number> {
  const d = await db();
  const tx = d.transaction('fieldnotes', 'readwrite');
  let count = 0;
  const deleted: FieldNote[] = [];
  for (const n of await tx.store.getAll()) {
    if (n.exported) {
      await tx.store.delete(n.code);
      deleted.push(n);
      count++;
    }
  }
  await tx.done;
  keepFindCount(deleted);
  return count;
}

/* ---------- Eigene Daten (Notiz, korrigierte Koordinaten, eigene Wegpunkte) ---------- */

function emptyUserData(code: string): UserData {
  return { code, note: '', corrected: null, original: null, ownWaypoints: [], lists: [] };
}

/** Notizen, Listen und Korrekturen aller Caches, z. B. für den Filter */
export async function getAllUserData(): Promise<UserData[]> {
  return (await db()).getAll('userdata');
}

export async function getUserData(code: string): Promise<UserData> {
  return (await (await db()).get('userdata', code)) ?? emptyUserData(code);
}

async function updateUserData(code: string, change: (u: UserData) => UserData): Promise<UserData> {
  const d = await db();
  const tx = d.transaction('userdata', 'readwrite');
  const next = change((await tx.store.get(code)) ?? emptyUserData(code));
  await tx.store.put(next);
  await tx.done;
  return next;
}

export async function saveNote(code: string, note: string): Promise<UserData> {
  return updateUserData(code, (u) => ({ ...u, note }));
}

/** Setzt korrigierte Koordinaten (oder null = Original wiederherstellen). */
export async function setCorrectedCoords(code: string, coords: LatLonPair | null): Promise<void> {
  const d = await db();
  const tx = d.transaction(['caches', 'userdata'], 'readwrite');
  const c = await tx.objectStore('caches').get(code);
  if (!c) {
    await tx.done;
    return;
  }
  const u = (await tx.objectStore('userdata').get(code)) ?? emptyUserData(code);
  const original = u.original ?? (c.corrected ? null : { lat: c.lat, lon: c.lon });
  if (coords) {
    await tx.objectStore('userdata').put({ ...u, corrected: coords, original });
    await tx.objectStore('caches').put({ ...c, lat: coords.lat, lon: coords.lon, corrected: true });
  } else {
    await tx.objectStore('userdata').put({ ...u, corrected: null });
    const back = original ?? { lat: c.lat, lon: c.lon };
    await tx.objectStore('caches').put({ ...c, lat: back.lat, lon: back.lon, corrected: false });
  }
  await tx.done;
}

export async function saveOwnWaypoint(code: string, wp: Waypoint): Promise<void> {
  await updateUserData(code, (u) => ({
    ...u,
    ownWaypoints: [...u.ownWaypoints.filter((w) => w.code !== wp.code), { ...wp, own: true }],
  }));
}

export async function deleteOwnWaypoint(code: string, wpCode: string): Promise<void> {
  await updateUserData(code, (u) => ({ ...u, ownWaypoints: u.ownWaypoints.filter((w) => w.code !== wpCode), visited: u.visited?.filter((x) => x !== wpCode) }));
}

/** Wegpunkt als besucht markieren oder die Markierung entfernen */
export async function setWaypointVisited(code: string, wpCode: string, visited: boolean): Promise<void> {
  await updateUserData(code, (u) => ({ ...u, visited: [...(u.visited ?? []).filter((x) => x !== wpCode), ...(visited ? [wpCode] : [])] }));
}

/** Eine Rätsel-Variable setzen, berechnete Wegpunkte rechnen sich dabei neu */
export async function setVariable(code: string, name: string, value: string): Promise<void> {
  await updateUserData(code, (u) => {
    const variables = { ...u.variables, [name]: value };
    return { ...u, variables, ownWaypoints: recalcWaypoints(u.ownWaypoints, u.calcCoords ?? [], variables) };
  });
}

/** Trägt Koordinaten für einen Listing-Wegpunkt ein (null = wieder entfernen). */
export async function setWaypointCoords(code: string, wpCode: string, coords: LatLonPair | null): Promise<void> {
  await updateUserData(code, (u) => {
    const waypointCoords = { ...u.waypointCoords };
    if (coords) waypointCoords[wpCode] = coords;
    else delete waypointCoords[wpCode];
    return { ...u, waypointCoords };
  });
}

/** Wegpunkte aus dem Listing plus eigene Wegpunkte */
export async function getWaypoints(code: string): Promise<Waypoint[]> {
  const [det, u] = await Promise.all([getDetails(code), getUserData(code)]);
  return allWaypoints(det, u);
}

/* ---------- Datensicherung ---------- */

export interface Backup {
  app: 'dosenfinder';
  version: 1;
  exportedAt: string;
  caches: CacheSummary[];
  details: CacheDetails[];
  fieldnotes: FieldNote[];
  userdata: UserData[];
  lists?: CacheListInfo[];
  /** Einstellungen, Vorlagen und gespeicherte Filter (seit 0.10) */
  settings?: Record<string, string>;
}

/** Einstellungen, die zur Sicherung gehören */
const SETTING_KEYS = ['dosenfinder.loggen', 'dosenfinder.filterliste'];

export async function createBackup(): Promise<Backup> {
  const d = await db();
  const [caches, details, fieldnotes, userdata, lists] = await Promise.all([
    d.getAll('caches'),
    d.getAll('details'),
    d.getAll('fieldnotes'),
    d.getAll('userdata'),
    d.getAll('lists'),
  ]);
  const settings: Record<string, string> = {};
  for (const k of SETTING_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) settings[k] = v;
  }
  return { app: 'dosenfinder', version: 1, exportedAt: new Date().toISOString(), caches, details, fieldnotes, userdata, lists, settings };
}

export class BackupError extends Error {}

/** Spielt eine Sicherung ein. Vorhandene Einträge mit gleichem Code werden ersetzt, andere bleiben. */
export async function restoreBackup(b: unknown): Promise<{ caches: number; fieldnotes: number; userdata: number }> {
  const data = b as Partial<Backup>;
  if (!data || data.app !== 'dosenfinder' || !Array.isArray(data.caches)) {
    throw new BackupError('Das ist keine Dosenfinder-Sicherung.');
  }
  const d = await db();
  const tx = d.transaction(['caches', 'details', 'fieldnotes', 'userdata', 'lists'], 'readwrite');
  // Sicherungen vor 0.10 kennen die Kurzform der Attribute noch nicht
  const attrs = new Map((data.details ?? []).map((x) => [x.code, attributeKeys(x.attributes ?? [])]));
  for (const c of data.caches) await tx.objectStore('caches').put({ ...c, attrs: c.attrs ?? attrs.get(c.code) });
  for (const x of data.lists ?? []) await tx.objectStore('lists').put(x);
  for (const x of data.details ?? []) await tx.objectStore('details').put(x);
  for (const x of data.fieldnotes ?? []) await tx.objectStore('fieldnotes').put(x);
  for (const x of data.userdata ?? []) await tx.objectStore('userdata').put(x);
  await tx.done;
  for (const k of SETTING_KEYS) {
    const v = data.settings?.[k];
    if (typeof v === 'string') localStorage.setItem(k, v);
  }
  return { caches: data.caches.length, fieldnotes: data.fieldnotes?.length ?? 0, userdata: data.userdata?.length ?? 0 };
}

/* ---------- Gefunden von Hand ---------- */

export type FoundState = 'found' | 'dnf' | 'none';

export async function setFoundState(code: string, state: FoundState): Promise<void> {
  const d = await db();
  const tx = d.transaction('caches', 'readwrite');
  const c = await tx.store.get(code);
  if (c) await tx.store.put({ ...c, found: state === 'found', dnf: state === 'dnf' });
  await tx.done;
}

/* ---------- Eigene Listen ---------- */

export async function getLists(): Promise<CacheListInfo[]> {
  const lists = await (await db()).getAll('lists');
  return lists.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export async function createList(name: string): Promise<CacheListInfo> {
  const list: CacheListInfo = { id: `L${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim() || 'Neue Liste', createdAt: Date.now() };
  await (await db()).put('lists', list);
  return list;
}

export async function renameList(id: string, name: string): Promise<void> {
  const d = await db();
  const l = await d.get('lists', id);
  if (l) await d.put('lists', { ...l, name: name.trim() || l.name });
}

/** Löscht die Liste. Die Caches selbst bleiben erhalten. */
export async function deleteList(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['lists', 'userdata'], 'readwrite');
  await tx.objectStore('lists').delete(id);
  for (const u of await tx.objectStore('userdata').getAll()) {
    if (u.lists?.includes(id)) await tx.objectStore('userdata').put({ ...u, lists: u.lists.filter((x) => x !== id) });
  }
  await tx.done;
}

/** Zuordnung Cache-Code → Listen-IDs */
export async function getMemberships(): Promise<Map<string, string[]>> {
  const all = await (await db()).getAll('userdata');
  return new Map(all.filter((u) => u.lists?.length).map((u) => [u.code, u.lists!]));
}

export async function addToList(codes: string[], listId: string): Promise<void> {
  const d = await db();
  const tx = d.transaction('userdata', 'readwrite');
  for (const code of codes) {
    const u = (await tx.store.get(code)) ?? emptyUserData(code);
    const lists = u.lists ?? [];
    if (!lists.includes(listId)) await tx.store.put({ ...u, lists: [...lists, listId] });
  }
  await tx.done;
}

export async function removeFromList(codes: string[], listId: string): Promise<void> {
  const d = await db();
  const tx = d.transaction('userdata', 'readwrite');
  for (const code of codes) {
    const u = await tx.store.get(code);
    if (u?.lists?.includes(listId)) await tx.store.put({ ...u, lists: u.lists.filter((x) => x !== listId) });
  }
  await tx.done;
}

export async function setCacheLists(code: string, listIds: string[]): Promise<void> {
  await updateUserData(code, (u) => ({ ...u, lists: listIds }));
}

/** Entfernt Caches aus der App. Field Notes und eigene Daten bleiben erhalten. */
export async function deleteCaches(codes: string[]): Promise<void> {
  const d = await db();
  const tx = d.transaction(['caches', 'details'], 'readwrite');
  for (const code of codes) {
    await tx.objectStore('caches').delete(code);
    await tx.objectStore('details').delete(code);
  }
  await tx.done;
}

/**
 * Variablen und berechnete Koordinaten speichern. Die eigenen Wegpunkte werden
 * aus dem gespeicherten Stand neu berechnet (nicht aus einer evtl. veralteten Kopie).
 */
export async function savePuzzleData(
  code: string,
  data: Pick<UserData, 'variables' | 'calcCoords'>,
  updateWaypoints: (stored: Waypoint[]) => Waypoint[],
): Promise<UserData> {
  return updateUserData(code, (u) => ({ ...u, ...data, ownWaypoints: updateWaypoints(u.ownWaypoints) }));
}

/**
 * Einmalig nach dem Update auf 0.8.2: Berechnete Wegpunkte neu ausrechnen, weil
 * fehlende Nullen in den Dezimalen vorher falsch ergänzt wurden (59.8 statt 59.008).
 * Lässt sich eine Formel gerade nicht ausrechnen, bleibt der Wegpunkt unverändert.
 */
export async function recalcStoredWaypoints(): Promise<number> {
  const d = await db();
  const tx = d.transaction('userdata', 'readwrite');
  let changed = 0;
  for (const u of await tx.store.getAll()) {
    if (!u.calcCoords?.length || !u.ownWaypoints.some((w) => w.calc)) continue;
    const next = recalcWaypoints(u.ownWaypoints, u.calcCoords, u.variables ?? {}, true);
    const diff = next.filter((w, i) => w.lat !== u.ownWaypoints[i].lat || w.lon !== u.ownWaypoints[i].lon).length;
    if (diff === 0) continue;
    changed += diff;
    await tx.store.put({ ...u, ownWaypoints: next });
  }
  await tx.done;
  return changed;
}

/**
 * Einmalig nach dem Update auf 0.10: Attribute in die Kurzdaten übernehmen, damit
 * der Filter sie kennt. In kleinen Schritten, damit auch tausende Caches gehen.
 */
export async function addAttributeKeys(): Promise<void> {
  const d = await db();
  const codes = (await d.getAll('caches')).filter((c) => !c.attrs).map((c) => c.code);
  for (let i = 0; i < codes.length; i += 200) {
    const tx = d.transaction(['caches', 'details'], 'readwrite');
    await Promise.all(
      codes.slice(i, i + 200).map(async (code) => {
        const [c, det] = await Promise.all([tx.objectStore('caches').get(code), tx.objectStore('details').get(code)]);
        if (c && !c.attrs) await tx.objectStore('caches').put({ ...c, attrs: attributeKeys(det?.attributes ?? []) });
      }),
    );
    await tx.done;
  }
}
