export type ResultKind = 'stichwort' | 'besitzer' | 'umkreis' | 'koordinate' | 'karte';
const RESULT_KINDS: string[] = ['stichwort', 'besitzer', 'umkreis', 'koordinate', 'karte'];

export type Route =
  | { name: 'home' }
  | { name: 'list' }
  /** code/waypoint: Karte auf dieses Ziel ausrichten, mit Linie vom Standort */
  | { name: 'map'; code?: string; waypoint?: string }
  | { name: 'fieldnotes' }
  | { name: 'search' }
  /** alle gespeicherten Caches nach Entfernung, unabhängig von der gewählten Liste */
  | { name: 'near' }
  /** Suchergebnis: Stichwort, Besitzer, Umkreis um einen Cache oder um eine Koordinate ("lat,lon"), Kartenausschnitt ("west,süd,ost,nord") */
  | { name: 'results'; kind: ResultKind; q: string }
  | { name: 'backup' }
  | { name: 'settings' }
  | { name: 'offline' }
  | { name: 'tools'; code?: string }
  | { name: 'lists' }
  /** "Gehe zu": beliebige Koordinate eingeben */
  | { name: 'goto' }
  /** Navigation zu einer freien Koordinate */
  | { name: 'point'; lat: number; lon: number }
  | { name: 'log'; code: string }
  | { name: 'import' }
  | { name: 'cache'; code: string }
  | { name: 'nav'; code: string; waypoint?: string };

/**
 * Einfaches Hash-Routing:
 *   #/liste, #/naehe, #/suche, #/treffer/stichwort/wald, #/sichern, #/listen, #/karte, #/karte/GC123[/PK123], #/import, #/fieldnotes, #/log/GC123, #/cache/GC123, #/nav/GC123, #/nav/GC123/PK123 – leer = Startseite
 */
export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'liste':
      return { name: 'list' };
    case 'karte':
      return parts[1] ? { name: 'map', code: parts[1], waypoint: parts[2] } : { name: 'map' };
    case 'fieldnotes':
      return { name: 'fieldnotes' };
    case 'suche':
      return { name: 'search' };
    case 'naehe':
      return { name: 'near' };
    case 'sichern':
      return { name: 'backup' };
    case 'offlinekarten':
      return { name: 'offline' };
    case 'werkzeuge':
      return { name: 'tools', code: parts[1] };
    case 'einstellungen':
      return { name: 'settings' };
    case 'treffer':
      return RESULT_KINDS.includes(parts[1]) && parts[2]
        ? { name: 'results', kind: parts[1] as ResultKind, q: parts[2] }
        : { name: 'search' };
    case 'listen':
      return { name: 'lists' };
    case 'gehezu':
      return { name: 'goto' };
    case 'punkt': {
      const lat = Number(parts[1]);
      const lon = Number(parts[2]);
      return Number.isFinite(lat) && Number.isFinite(lon) && parts[1] && parts[2] ? { name: 'point', lat, lon } : { name: 'goto' };
    }
    case 'log':
      return parts[1] ? { name: 'log', code: parts[1] } : { name: 'fieldnotes' };
    case 'import':
      return { name: 'import' };
    case 'cache':
      return parts[1] ? { name: 'cache', code: parts[1] } : { name: 'list' };
    case 'nav':
      return parts[1] ? { name: 'nav', code: parts[1], waypoint: parts[2] } : { name: 'list' };
    default:
      return { name: 'home' };
  }
}

export function hashFor(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/';
    case 'list':
      return '#/liste';
    case 'map':
      return r.code
        ? `#/karte/${encodeURIComponent(r.code)}${r.waypoint ? `/${encodeURIComponent(r.waypoint)}` : ''}`
        : '#/karte';
    case 'fieldnotes':
      return '#/fieldnotes';
    case 'search':
      return '#/suche';
    case 'near':
      return '#/naehe';
    case 'backup':
      return '#/sichern';
    case 'settings':
      return '#/einstellungen';
    case 'offline':
      return '#/offlinekarten';
    case 'tools':
      return `#/werkzeuge${r.code ? `/${encodeURIComponent(r.code)}` : ''}`;
    case 'results':
      return `#/treffer/${r.kind}/${encodeURIComponent(r.q)}`;
    case 'lists':
      return '#/listen';
    case 'goto':
      return '#/gehezu';
    case 'point':
      return `#/punkt/${r.lat.toFixed(6)}/${r.lon.toFixed(6)}`;
    case 'log':
      return `#/log/${encodeURIComponent(r.code)}`;
    case 'import':
      return '#/import';
    case 'cache':
      return `#/cache/${encodeURIComponent(r.code)}`;
    case 'nav':
      return `#/nav/${encodeURIComponent(r.code)}${r.waypoint ? `/${encodeURIComponent(r.waypoint)}` : ''}`;
  }
}
