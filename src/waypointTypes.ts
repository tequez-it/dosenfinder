/** Wegpunkt-Typen wie auf geocaching.com. Gespeichert wird der englische Name aus der GPX-Datei. */
export interface WaypointType {
  gpx: string;
  label: string;
  /** Farbe und Zeichen des kleinen Symbols */
  color: string;
  sign: string;
}

export const WAYPOINT_TYPES: WaypointType[] = [
  { gpx: 'Final Location', label: 'Final', color: '#c8202a', sign: 'flag' },
  { gpx: 'Physical Stage', label: 'Station eines Multi-Caches', color: '#d97400', sign: 'stage' },
  { gpx: 'Virtual Stage', label: 'Station mit Frage', color: '#2566c8', sign: 'question' },
  { gpx: 'Parking Area', label: 'Parkplatz', color: '#1f5fbf', sign: 'parking' },
  { gpx: 'Trailhead', label: 'Ausgangspunkt', color: '#1e8a4c', sign: 'trail' },
  { gpx: 'Reference Point', label: 'Referenzpunkt', color: '#6a5acd', sign: 'dot' },
];

const REFERENCE = WAYPOINT_TYPES[5];
/** Andere Namen für dieselben Typen, auch die aus älteren Versionen der App */
const ALIASES: Record<string, string> = {
  'stages of a multicache': 'Physical Stage',
  'question to answer': 'Virtual Stage',
  'original coordinates': 'Reference Point',
  'eigener wegpunkt': 'Reference Point',
  'berechnete koordinate': 'Reference Point',
};

/** null = unbekannter Typ aus einer Datei */
export function waypointType(type: string): WaypointType | null {
  const t = type.trim().toLowerCase();
  const gpx = ALIASES[t]?.toLowerCase() ?? t;
  return WAYPOINT_TYPES.find((x) => x.gpx.toLowerCase() === gpx) ?? null;
}

export const waypointTypeOr = (type: string): WaypointType => waypointType(type) ?? REFERENCE;
