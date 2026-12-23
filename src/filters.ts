import { attributeName } from './attributes';
import type { FieldNote } from './fieldnotes';
import { distance, type LatLon } from './geo';
import { normalize } from './sort';
import { CACHE_TYPE_LABELS, sizeName, type CacheSummary, type CacheType, type UserData } from './types';

/** Eigenschaften, nach denen mit Ja/Nein gefiltert wird (wie der Status-Filter in c:geo) */
export type StatusKey = 'found' | 'dnf' | 'log' | 'disabled' | 'archived' | 'corrected' | 'ownWaypoints';

export const STATUS_LABELS: Record<StatusKey, string> = {
  found: 'Gefunden',
  dnf: 'Nicht gefunden (DNF)',
  log: 'Gespeicherter Log',
  disabled: 'Deaktiviert',
  archived: 'Archiviert',
  corrected: 'Korrigierte Koordinaten',
  ownWaypoints: 'Eigene Wegpunkte',
};

export interface Filters {
  /** leer = alle Typen */
  types: CacheType[];
  dMin: number;
  dMax: number;
  tMin: number;
  tMax: number;
  /** Größen in Kleinbuchstaben, leer = alle */
  sizes: string[];
  /** true = muss zutreffen, false = darf nicht zutreffen, fehlt = egal */
  status: Partial<Record<StatusKey, boolean>>;
  /** Attribut (englisch, klein) → true = vorhanden, false = ausdrücklich "nicht" */
  attributes: Record<string, boolean>;
  /** Teil des Besitzernamens */
  owner: string;
  /** Entfernung in Kilometern, null = keine Grenze */
  distMin: number | null;
  distMax: number | null;
  /** persönliche Notiz vorhanden? */
  note: 'all' | 'with' | 'without';
  /** Text, der in der Notiz vorkommen muss */
  noteText: string;
  /** eigene Listen (IDs), leer = egal; der Cache muss in mindestens einer liegen */
  lists: string[];
}

export const DEFAULT_FILTERS: Filters = {
  types: [],
  dMin: 1,
  dMax: 5,
  tMin: 1,
  tMax: 5,
  sizes: [],
  status: {},
  attributes: {},
  owner: '',
  distMin: null,
  distMax: null,
  note: 'all',
  noteText: '',
  lists: [],
};

/** Daten neben den Kurzdaten, die einzelne Kriterien brauchen */
export interface FilterContext {
  pos: LatLon | null;
  notes: Map<string, FieldNote>;
  users: Map<string, UserData>;
}

export const EMPTY_CONTEXT: FilterContext = { pos: null, notes: new Map(), users: new Map() };

export type FilterSection = 'type' | 'rating' | 'size' | 'status' | 'attributes' | 'owner' | 'distance' | 'note' | 'lists';

const n = (v: number) => String(v).replace('.', ',');

function rangeText(name: string, min: number, max: number): string {
  if (min === 1 && max === 5) return '';
  return min === max ? `${name} ${n(min)}` : `${name} ${n(min)}–${n(max)}`;
}

/** Kurztext je Kriterium; leer = Kriterium nicht gesetzt */
export function sectionText(f: Filters, s: FilterSection, listName: (id: string) => string = () => 'Liste'): string {
  switch (s) {
    case 'type':
      return f.types.map((t) => CACHE_TYPE_LABELS[t]).join(', ');
    case 'rating':
      return [rangeText('D', f.dMin, f.dMax), rangeText('T', f.tMin, f.tMax)].filter(Boolean).join(' · ');
    case 'size':
      return f.sizes.map((x) => sizeName(x)).map((x) => x[0].toUpperCase() + x.slice(1)).join(', ');
    case 'status':
      return (Object.keys(STATUS_LABELS) as StatusKey[])
        .filter((k) => f.status[k] !== undefined)
        .map((k) => (f.status[k] ? STATUS_LABELS[k] : `Nicht: ${STATUS_LABELS[k]}`))
        .join(', ');
    case 'attributes':
      return Object.entries(f.attributes).map(([a, yes]) => (yes ? attributeName(a) : `Nicht: ${attributeName(a)}`)).join(', ');
    case 'owner':
      return f.owner.trim();
    case 'distance':
      if (f.distMin !== null && f.distMax !== null) return `${n(f.distMin)}–${n(f.distMax)} km`;
      return f.distMax !== null ? `bis ${n(f.distMax)} km` : f.distMin !== null ? `ab ${n(f.distMin)} km` : '';
    case 'note':
      if (f.note === 'without') return 'Ohne Notiz';
      return f.noteText.trim() ? `Notiz „${f.noteText.trim()}“` : f.note === 'with' ? 'Mit Notiz' : '';
    case 'lists':
      return f.lists.map(listName).join(', ');
  }
}

export const SECTIONS: FilterSection[] = ['type', 'rating', 'size', 'status', 'distance', 'attributes', 'owner', 'note', 'lists'];

/** Kurzfassung des Filters für die Zeile unter der Kopfleiste */
export function filterText(f: Filters, listName?: (id: string) => string): string {
  return SECTIONS.map((s) => sectionText(f, s, listName)).filter(Boolean).join(' · ');
}

export function isDefault(f: Filters): boolean {
  return filterText(f) === '';
}

function inRange(v: number | null, min: number, max: number): boolean {
  // Caches ohne Wertung nur zeigen, wenn der Filter offen ist
  if (v === null) return min === 1 && max === 5;
  return v >= min && v <= max;
}

function hasStatus(c: CacheSummary, k: StatusKey, ctx: FilterContext): boolean {
  const note = ctx.notes.get(c.code);
  switch (k) {
    case 'found':
      return c.found;
    case 'dnf':
      return !c.found && (!!c.dnf || note?.type === 'dnf');
    case 'log':
      return !!note && !note.exported;
    case 'disabled':
      return !c.available && !c.archived;
    case 'archived':
      return c.archived;
    case 'corrected':
      return !!c.corrected;
    case 'ownWaypoints':
      return (ctx.users.get(c.code)?.ownWaypoints.length ?? 0) > 0;
  }
}

export function matches(c: CacheSummary, f: Filters, ctx: FilterContext = EMPTY_CONTEXT): boolean {
  if (f.types.length > 0 && !f.types.includes(c.type)) return false;
  if (!inRange(c.difficulty, f.dMin, f.dMax)) return false;
  if (!inRange(c.terrain, f.tMin, f.tMax)) return false;
  if (f.sizes.length > 0 && !f.sizes.includes(c.container.trim().toLowerCase())) return false;
  for (const k in f.status) {
    const want = f.status[k as StatusKey];
    if (want !== undefined && hasStatus(c, k as StatusKey, ctx) !== want) return false;
  }
  for (const a in f.attributes) {
    if (!c.attrs?.includes(`${f.attributes[a] ? '+' : '-'}${a}`)) return false;
  }
  if (f.owner.trim() && !normalize(c.owner).includes(normalize(f.owner.trim()))) return false;
  // Ohne Standort lässt sich die Entfernung nicht prüfen
  if (ctx.pos && (f.distMin !== null || f.distMax !== null)) {
    const km = distance(ctx.pos, c) / 1000;
    if ((f.distMin !== null && km < f.distMin) || (f.distMax !== null && km > f.distMax)) return false;
  }
  if (f.note !== 'all' || f.noteText.trim()) {
    const text = ctx.users.get(c.code)?.note.trim() ?? '';
    if (f.note === 'without') {
      if (text) return false;
    } else if (!text || !normalize(text).includes(normalize(f.noteText.trim()))) return false;
  }
  if (f.lists.length > 0 && !ctx.users.get(c.code)?.lists?.some((l) => f.lists.includes(l))) return false;
  return true;
}

/** Gespeicherten Filter lesen, auch aus älteren Versionen (dort stand "gefunden" in einem eigenen Feld) */
export function readFilters(raw: unknown): Filters {
  if (!raw || typeof raw !== 'object') return DEFAULT_FILTERS;
  const { found, ...rest } = raw as Partial<Filters> & { found?: string };
  const f: Filters = { ...DEFAULT_FILTERS, ...rest, status: { ...(rest.status ?? {}) }, attributes: { ...(rest.attributes ?? {}) } };
  if (found === 'found') f.status.found = true;
  if (found === 'open') f.status.found = false;
  return f;
}

const KEY = 'dosenfinder.filters';
const SAVED_KEY = 'dosenfinder.filterliste';

/** Filter merken (nur Komfort – darf fehlschlagen). */
export function loadFilters(): Filters {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return readFilters(JSON.parse(raw));
  } catch {
    /* ignorieren */
  }
  return DEFAULT_FILTERS;
}

export function saveFilters(f: Filters): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* ignorieren */
  }
}

/* ---------- Benannte Filter ---------- */

export interface NamedFilter {
  name: string;
  filters: Filters;
}

export function loadNamedFilters(): NamedFilter[] {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as { name?: unknown; filters?: unknown }[];
    if (Array.isArray(v)) return v.filter((x) => typeof x?.name === 'string').map((x) => ({ name: x.name as string, filters: readFilters(x.filters) }));
  } catch {
    /* ignorieren */
  }
  return [];
}

function storeNamed(list: NamedFilter[]): NamedFilter[] {
  const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(sorted));
  } catch {
    /* ignorieren */
  }
  return sorted;
}

/** Speichert unter diesem Namen; ein vorhandener Filter mit gleichem Namen wird ersetzt */
export function saveNamedFilter(name: string, filters: Filters): NamedFilter[] {
  const key = name.trim();
  return storeNamed([...loadNamedFilters().filter((x) => x.name !== key), { name: key, filters }]);
}

export function deleteNamedFilter(name: string): NamedFilter[] {
  return storeNamed(loadNamedFilters().filter((x) => x.name !== name));
}
