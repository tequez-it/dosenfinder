import { countsAsFind, type FieldNote } from './fieldnotes';
import { formatRating } from './geo';
import { sizeName, typeDisplayName, type CacheSummary } from './types';

/*
 * Log-Vorlagen und Signatur mit Platzhaltern. Die Platzhalter heißen wie in
 * c:geo, damit vorhandene Vorlagen übernommen werden können.
 */
export interface LogTemplate {
  id: string;
  title: string;
  text: string;
}

export interface LogSettings {
  templates: LogTemplate[];
  signature: string;
  /** Signatur automatisch an neue Logs anhängen */
  autoSignature: boolean;
  /** Anzahl der Funde laut geocaching.com, vom Nutzer eingetragen (null = Funde in der App zählen) */
  findBase: number | null;
  /** Zeitpunkt der Eingabe (ISO): später gespeicherte Funde zählen dazu */
  findBaseAt: string;
}

export const DEFAULT_LOG_SETTINGS: LogSettings = { templates: [], signature: '', autoSignature: false, findBase: null, findBaseAt: '' };

export const PLACEHOLDERS: { token: string; label: string }[] = [
  { token: 'DATE', label: 'Datum' },
  { token: 'TIME', label: 'Zeit' },
  { token: 'DATETIME', label: 'Datum & Zeit' },
  { token: 'DAYOFWEEK', label: 'Wochentag' },
  { token: 'NUMBER', label: 'Nummer' },
  { token: 'OWNER', label: 'Besitzer' },
  { token: 'NAME', label: 'Name' },
  { token: 'GEOCODE', label: 'Geocode' },
  { token: 'DIFFICULTY', label: 'Schwierigkeit' },
  { token: 'TERRAIN', label: 'Gelände' },
  { token: 'SIZE', label: 'Größe' },
  { token: 'TYPE', label: 'Typ' },
];

export interface TemplateContext {
  code: string;
  cache: CacheSummary | undefined;
  date: Date;
  /** laufende Nummer dieses Fundes */
  number: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function fillTemplate(text: string, ctx: TemplateContext): string {
  const { cache: c, date: d } = ctx;
  const date = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const values: Record<string, string> = {
    DATE: date,
    TIME: time,
    DATETIME: `${date} ${time}`,
    DAYOFWEEK: d.toLocaleDateString('de-DE', { weekday: 'long' }),
    NUMBER: String(ctx.number),
    OWNER: c?.owner ?? '',
    NAME: c?.name ?? ctx.code,
    GEOCODE: ctx.code,
    DIFFICULTY: c ? formatRating(c.difficulty) : '',
    TERRAIN: c ? formatRating(c.terrain) : '',
    SIZE: c ? sizeName(c.container) : '',
    TYPE: c ? typeDisplayName(c.typeLabel, c.type) : '',
  };
  // Unbekannte Platzhalter bleiben stehen, damit man sie bemerkt
  return text.replace(/\[([A-Z]+)\]/g, (all, key: string) => values[key] ?? all);
}

/**
 * Nummer des Fundes, der gerade geloggt wird. Mit eingetragener Fundzahl: diese
 * plus alle später gespeicherten Funde bis zu diesem Log. Sonst: gefundene Caches in der App.
 */
export function findNumber(settings: LogSettings, code: string, date: Date, notes: FieldNote[], caches: CacheSummary[]): number {
  if (settings.findBase !== null) {
    const since = Date.parse(settings.findBaseAt) || 0;
    const earlier = notes.filter((n) => {
      const t = Date.parse(n.date);
      return n.code !== code && countsAsFind(n.type) && (n.createdAt ?? n.updatedAt) > since && t <= date.getTime();
    });
    return settings.findBase + earlier.length + 1;
  }
  return caches.filter((c) => c.found && c.code !== code).length + 1;
}

const KEY = 'dosenfinder.loggen';

export function loadLogSettings(): LogSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<LogSettings> | null;
    if (v && typeof v === 'object') return { ...DEFAULT_LOG_SETTINGS, ...v, templates: Array.isArray(v.templates) ? v.templates : [] };
  } catch {
    /* ignorieren */
  }
  return DEFAULT_LOG_SETTINGS;
}

export function saveLogSettings(s: LogSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignorieren */
  }
}

/** Werden gezählte Funde aus der App gelöscht, wandern sie in die Fundzahl, damit die Nummer weiter stimmt */
export function keepFindCount(deleted: FieldNote[]): void {
  const s = loadLogSettings();
  if (s.findBase === null) return;
  const since = Date.parse(s.findBaseAt) || 0;
  const count = deleted.filter((n) => countsAsFind(n.type) && (n.createdAt ?? n.updatedAt) > since).length;
  if (count) saveLogSettings({ ...s, findBase: s.findBase + count });
}
