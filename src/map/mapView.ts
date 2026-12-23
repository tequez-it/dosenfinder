/** Letzter Kartenausschnitt – damit die Karte nach "Details → Zurück" dort bleibt, wo sie war. */
export interface MapView {
  lng: number;
  lat: number;
  zoom: number;
  bearing: number;
}

let lastView: MapView | null = null;

export function getLastView(): MapView | null {
  return lastView;
}

export function setLastView(v: MapView): void {
  lastView = v;
}

/** Kartendrehung wie in c:geo: aus, mit zwei Fingern, oder nach der Blickrichtung */
export type MapRotation = 'off' | 'manual' | 'auto';
export const ROTATION_LABELS: Record<MapRotation, string> = { off: 'Aus', manual: 'Manuell', auto: 'Automatisch' };

const ROTATION_KEY = 'dosenfinder.kartendrehung';

export function loadRotation(): MapRotation {
  try {
    const v = localStorage.getItem(ROTATION_KEY);
    if (v && v in ROTATION_LABELS) return v as MapRotation;
  } catch {
    /* ignorieren */
  }
  return 'manual';
}

export function saveRotation(r: MapRotation): void {
  try {
    localStorage.setItem(ROTATION_KEY, r);
  } catch {
    /* ignorieren */
  }
}
