import { requestPersistentStorage } from '../db';
import { downloadRegion, type DownloadResult, type Progress, type Region } from './offline';

/*
 * Laufender Karten-Download. Er gehört nicht zu einer Seite, sondern läuft weiter,
 * wenn man in der App woanders hingeht. Immer nur einer zur Zeit, das verlangen auch
 * die Bedingungen der Kartenquelle (höchstens vier Anfragen gleichzeitig).
 */
export interface Running {
  region: Pick<Region, 'id' | 'name' | 'bounds' | 'since'>;
  progress: Progress | null;
}

export interface DownloadState {
  running: Running | null;
  /** Ergebnis des letzten Downloads, bis die Seite es gezeigt hat */
  last: { name: string; result: DownloadResult; refresh: boolean } | null;
}

let state: DownloadState = { running: null, last: null };
let abort: AbortController | null = null;
const listeners = new Set<(s: DownloadState) => void>();

const set = (s: DownloadState) => {
  state = s;
  listeners.forEach((l) => l(s));
};

export const downloadState = () => state;

export function subscribe(l: (s: DownloadState) => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function startDownload(region: Running['region'], refresh = false): void {
  if (state.running) return;
  abort = new AbortController();
  set({ running: { region, progress: null }, last: null });
  let shown = 0;
  const finish = (result: DownloadResult) => set({ running: null, last: { name: region.name, result, refresh } });
  void requestPersistentStorage();
  downloadRegion(region, {
    refresh,
    signal: abort.signal,
    onProgress: (progress) => {
      // Höchstens zehnmal je Sekunde neu zeichnen
      if (progress.done < progress.total && Date.now() - shown < 100) return;
      shown = Date.now();
      set({ running: { region, progress }, last: null });
    },
  })
    .then(finish)
    .catch(() => finish('failed'));
}

export function cancelDownload(): void {
  abort?.abort();
}

export function clearResult(): void {
  if (state.last) set({ ...state, last: null });
}
