import type { CacheLog } from '../types';

const keyOf = (l: CacheLog) => l.id || `${l.date}|${l.finder}|${l.type}`;

/**
 * Logs aus einem neuen Import mit den schon gespeicherten zusammenführen (wie c:geo).
 * Pocket Queries enthalten nur die letzten Logs, "Meine Funde" nur die eigenen –
 * ältere sollen dadurch nicht verschwinden. Neueste zuerst.
 */
export function mergeLogs(fresh: CacheLog[], stored: CacheLog[]): CacheLog[] {
  const seen = new Set(fresh.map(keyOf));
  const all = [...fresh, ...stored.filter((l) => !seen.has(keyOf(l)))];
  const time = (l: CacheLog) => Date.parse(l.date) || 0;
  return all.sort((a, b) => time(b) - time(a));
}
