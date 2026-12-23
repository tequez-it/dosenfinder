import type { CalcCoordDef } from './formula/calcCoords';
/** Cache-Typen, normalisiert aus den Bezeichnungen in GPX-Dateien. */
export type CacheType =
  | 'traditional'
  | 'multi'
  | 'mystery'
  | 'letterbox'
  | 'wherigo'
  | 'earth'
  | 'virtual'
  | 'webcam'
  | 'event'
  | 'other';

export const CACHE_TYPE_LABELS: Record<CacheType, string> = {
  traditional: 'Traditional',
  multi: 'Multi',
  mystery: 'Mystery',
  letterbox: 'Letterbox',
  wherigo: 'Wherigo',
  earth: 'Earthcache',
  virtual: 'Virtual',
  webcam: 'Webcam',
  event: 'Event',
  other: 'Sonstige',
};

/** Kurzdaten für Liste und (später) Karte. */
export interface CacheSummary {
  code: string;
  name: string;
  lat: number;
  lon: number;
  type: CacheType;
  /** Originale Typ-Bezeichnung aus der GPX-Datei */
  typeLabel: string;
  container: string;
  difficulty: number | null;
  terrain: number | null;
  owner: string;
  found: boolean;
  /** von Hand als „nicht gefunden“ markiert */
  dnf?: boolean;
  /** false = deaktiviert */
  available: boolean;
  archived: boolean;
  /** Zeitpunkt des Imports (ms) */
  importedAt: number;
  /** Attribute für den Filter: "+dogs" = vorhanden, "-dogs" = ausdrücklich nicht (seit 0.10) */
  attrs?: string[];
  /** lat/lon sind vom Nutzer korrigiert (z. B. gelöstes Mystery-Final) */
  corrected?: boolean;
}

export interface CacheLog {
  id: string;
  date: string;
  type: string;
  finder: string;
  text: string;
}

export interface CacheAttribute {
  id: number;
  inc: boolean;
  name: string;
}

export interface Waypoint {
  code: string;
  name: string;
  /** Typ, z. B. "Parking Area" */
  type: string;
  lat: number | null;
  lon: number | null;
  comment: string;
  /** vom Nutzer selbst angelegt */
  own?: boolean;
  /** Wegpunkt aus dem Listing, Koordinaten aber vom Nutzer eingetragen */
  userCoords?: boolean;
  /** aus einer berechneten Koordinate erzeugt – wird bei geänderten Variablen neu berechnet */
  calc?: { defId: string; index: number };
}

export interface LatLonPair {
  lat: number;
  lon: number;
}

/**
 * Eigene Daten zu einem Cache. Getrennt gespeichert, damit ein neuer Import
 * sie nie überschreibt.
 */
export interface UserData {
  code: string;
  note: string;
  /** korrigierte Koordinaten (null = keine) */
  corrected: LatLonPair | null;
  /** Koordinaten laut Listing, um sie wiederherzustellen */
  original: LatLonPair | null;
  ownWaypoints: Waypoint[];
  /** Eingetragene Koordinaten für Listing-Wegpunkte ohne Koordinaten: Wegpunkt-Code → Koordinate */
  waypointCoords?: Record<string, LatLonPair>;
  /** IDs der eigenen Listen, in denen der Cache liegt */
  lists?: string[];
  /** Rätsel-Variablen: Name → Wert oder Formel */
  variables?: Record<string, string>;
  /** Berechnete Koordinaten (Formeln mit Variablen) */
  calcCoords?: CalcCoordDef[];
  /** Codes der besuchten Wegpunkte (seit 0.11) */
  visited?: string[];
}

/** Eigene Cache-Liste (wie "Listen" in c:geo) */
export interface CacheListInfo {
  id: string;
  name: string;
  createdAt: number;
}

/** Alles, was nur in der Detailansicht gebraucht wird. */
export interface CacheDetails {
  code: string;
  placedAt: string;
  country: string;
  state: string;
  url: string;
  shortDescription: string;
  shortDescriptionHtml: boolean;
  longDescription: string;
  longDescriptionHtml: boolean;
  hint: string;
  attributes: CacheAttribute[];
  logs: CacheLog[];
  waypoints: Waypoint[];
}

export interface ParsedCache {
  summary: CacheSummary;
  details: CacheDetails;
  /** Koordinaten laut Listing, wenn die Datei korrigierte enthält (Export aus c:geo, GSAK oder Dosenfinder) */
  original?: LatLonPair;
}

/** Attribute in der Kurzform für den Filter */
export function attributeKeys(attributes: CacheAttribute[]): string[] {
  return attributes.map((a) => `${a.inc ? '+' : '-'}${a.name.trim().toLowerCase()}`);
}

export interface ParsedWaypoint extends Waypoint {
  /** Code des zugehörigen Caches (z. B. GCABC12) */
  parentCode: string;
}

export interface ParseResult {
  caches: ParsedCache[];
  waypoints: ParsedWaypoint[];
}

/**
 * Anzeigename für die Typ-Bezeichnung aus der GPX-Datei. geocaching.com
 * schreibt in GPX-Dateien noch alte Namen, z. B. "Unknown Cache" für Mysteries.
 */
const TYPE_DISPLAY: Record<string, string> = {
  'traditional cache': 'Traditional-Cache',
  'multi-cache': 'Multi-Cache',
  'unknown cache': 'Mystery-Cache',
  'mystery cache': 'Mystery-Cache',
  'letterbox hybrid': 'Letterbox Hybrid',
  'wherigo cache': 'Wherigo-Cache',
  'earthcache': 'Earth-Cache',
  'virtual cache': 'Virtual-Cache',
  'webcam cache': 'Webcam-Cache',
  'event cache': 'Event-Cache',
  'mega-event cache': 'Mega-Event',
  'giga-event cache': 'Giga-Event',
  'cache in trash out event': 'CITO-Event',
  'community celebration event': 'Community Celebration Event',
  'project ape cache': 'Project-APE-Cache',
  'gps adventures exhibit': 'GPS Adventures Exhibit',
  'geocaching hq': 'Geocaching HQ',
  'geocaching hq celebration': 'Geocaching HQ Celebration',
  'geocaching hq block party': 'Geocaching HQ Block Party',
};

export function typeDisplayName(typeLabel: string, type: CacheType): string {
  const key = typeLabel.trim().toLowerCase();
  if (!key) return CACHE_TYPE_LABELS[type];
  return TYPE_DISPLAY[key] ?? typeLabel;
}

/** Größen wie in c:geo; üblich sind die englischen Namen, nur diese werden übersetzt */
const SIZE_DISPLAY: Record<string, string> = {
  other: 'Sonstige',
  virtual: 'Virtuell',
  'not chosen': 'Nicht gewählt',
  unknown: 'Unbekannt',
  'very large': 'Extrem groß',
};

export function sizeName(container: string): string {
  return SIZE_DISPLAY[container.trim().toLowerCase()] ?? container;
}
