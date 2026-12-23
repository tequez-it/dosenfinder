import type { FieldNote } from './fieldnotes';
import type { CacheSummary } from './types';

/** Farbstreifen links in der Liste, Bedeutung und Farben wie in c:geo */
export type Mark = 'found' | 'found-log' | 'log' | 'dnf' | '';

export function markFor(c: CacheSummary, note?: FieldNote): Mark {
  const pending = !!note && !note.exported;
  if (c.found) return pending ? 'found-log' : 'found';
  if (pending) return 'log';
  if (c.dnf || note?.type === 'dnf') return 'dnf';
  return '';
}

/** Statuszeile in den Details, z. B. "Gespeicherter Log (23.12.2026), Gefunden" */
export function statusText(c: CacheSummary, note: FieldNote | undefined, date: (iso: string) => string): string {
  const parts: string[] = [];
  if (note && !note.exported) parts.push(`Gespeicherter Log (${date(note.date)})`);
  if (c.found) parts.push(c.type === 'event' ? 'Teilgenommen' : 'Gefunden');
  else if (markFor(c, note) === 'dnf') parts.push('Nicht gefunden');
  if (c.archived) parts.push('Archiviert');
  else if (!c.available) parts.push('Deaktiviert');
  return parts.join(', ');
}
