import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { loadTile } from './offline';

/* MapLibre einmalig einrichten: eigener Arbeits-Thread und Kacheln über den Offline-Speicher */
maplibregl.setWorkerUrl(workerUrl);
maplibregl.addProtocol('karte', async (params, abort) => {
  const m = params.url.match(/^karte:\/\/(\d+)\/(\d+)\/(\d+)$/);
  if (!m) throw new Error(`Unbekannte Kachel: ${params.url}`);
  return { data: await loadTile({ z: Number(m[1]), x: Number(m[2]), y: Number(m[3]) }, abort.signal) };
});

/** Fehlende Kacheln ohne Netz sind normal und sollen die Konsole nicht füllen */
export function quietErrors(map: maplibregl.Map): void {
  map.on('error', (e) => {
    if (navigator.onLine) console.warn('Karte:', e.error?.message ?? e);
  });
}

export { maplibregl };
