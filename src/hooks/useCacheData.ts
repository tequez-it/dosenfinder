import { useCallback, useEffect, useState } from 'preact/hooks';
import { getAllFieldNotes, getAllSummaries, getAllUserData } from '../db';
import type { FieldNote } from '../fieldnotes';
import type { CacheSummary, UserData } from '../types';

export interface CacheData {
  /** null = wird noch geladen */
  caches: CacheSummary[] | null;
  notes: Map<string, FieldNote>;
  users: Map<string, UserData>;
  reload: () => Promise<void>;
}

/** Kurzdaten aller Caches samt Logs und eigenen Daten – für Listen, Karte und Filter. */
export function useCacheData(): CacheData {
  const [data, setData] = useState<Omit<CacheData, 'reload'>>({ caches: null, notes: new Map(), users: new Map() });
  const reload = useCallback(async () => {
    const [c, n, u] = await Promise.all([getAllSummaries(), getAllFieldNotes(), getAllUserData()]);
    setData({ caches: c, notes: new Map(n.map((x) => [x.code, x])), users: new Map(u.map((x) => [x.code, x])) });
  }, []);
  useEffect(() => {
    reload().catch(() => setData((d) => ({ ...d, caches: [] })));
  }, [reload]);
  return { ...data, reload };
}
