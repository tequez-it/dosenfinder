import type { ExpressionSpecification, LayerSpecification, Map as MLMap, StyleSpecification } from 'maplibre-gl';

/*
 * Eigener Kartenstil. Beide Kartenquellen stecken in einem Stil, umgeschaltet wird nur die
 * Sichtbarkeit – so bleiben Caches, Linien und Standort beim Wechsel stehen.
 *
 *   osm      fertige Bilder von OpenStreetMap, nur online
 *   vektor   Vektordaten von OpenFreeMap (Schema OpenMapTiles), auch offline
 *
 * Wege, Pfade und Wald sind betont, weil man damit zu Fuß unterwegs ist. Schriften kommen
 * vom Gerät (kein "glyphs"), deshalb braucht die Offline-Karte keine weiteren Dateien.
 */
export type MapSource = 'osm' | 'vektor';
export const MAP_SOURCE_LABELS: Record<MapSource, string> = { osm: 'OpenStreetMap (online)', vektor: 'Wanderkarte (auch offline)' };

const KEY = 'dosenfinder.kartenquelle';

export function loadMapSource(): MapSource {
  try {
    return localStorage.getItem(KEY) === 'vektor' ? 'vektor' : 'osm';
  } catch {
    return 'osm';
  }
}

export function saveMapSource(s: MapSource): void {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* ignorieren */
  }
}

const SRC = 'vektor';
const FONT = ['system-ui'];
const BOLD = ['Karte Bold', 'system-ui'];

type Exp = ExpressionSpecification;
const cls = (...names: string[]): Exp => ['match', ['get', 'class'], names, true, false];
const zoom = (...stops: number[]): Exp => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops] as unknown as Exp;
const NAME: Exp = ['coalesce', ['get', 'name:de'], ['get', 'name_de'], ['get', 'name']];
const LINE: Exp = ['==', ['geometry-type'], 'LineString'];
const and = (...e: Exp[]): Exp => ['all', ...e] as unknown as Exp;
const not = (e: Exp): Exp => ['!', e];
const tunnel: Exp = ['==', ['get', 'brunnel'], 'tunnel'];

const LINE_OR_POLYGON: Exp = ['!=', ['geometry-type'], 'Point'];
/** Ziele draußen schon von weitem zeigen, Läden und Lokale erst aus der Nähe */
const POI: Exp = ['any', ['>=', ['zoom'], 16], ['match', ['get', 'class'], ['attraction', 'information', 'campsite', 'picnic_site', 'castle', 'drinking_water', 'railway', 'monument'], true, false]];
/** Kleinkram wie Papierkörbe, Poller und Tore weglassen */
const POI_ALL: Exp = ['match', ['get', 'class'], ['parking', 'waste_basket', 'bollard', 'gate', 'lift_gate', 'bicycle_parking', 'atm', 'post', 'recycling'], false, true];

interface Road {
  id: string;
  filter: Exp;
  color: string;
  casing: string;
  width: Exp;
  /** Rand: so viel breiter als die Füllung */
  edge: number;
  minzoom: number;
}

const ROADS: Road[] = [
  { id: 'service', filter: cls('service'), color: '#ffffff', casing: '#c9c3ba', width: zoom(13, 0.8, 16, 3.5, 20, 16), edge: 1.4, minzoom: 13 },
  { id: 'minor', filter: cls('minor', 'busway', 'bus_guideway'), color: '#ffffff', casing: '#bdb6ab', width: zoom(12, 0.8, 14, 2.4, 16, 6, 20, 26), edge: 1.6, minzoom: 12 },
  { id: 'tertiary', filter: cls('tertiary'), color: '#fffbd6', casing: '#b9b08f', width: zoom(9, 0.6, 14, 3.6, 16, 8, 20, 32), edge: 1.8, minzoom: 9 },
  { id: 'secondary', filter: cls('secondary'), color: '#fbeea0', casing: '#b7a566', width: zoom(8, 0.6, 14, 4.4, 16, 9, 20, 34), edge: 1.8, minzoom: 8 },
  { id: 'primary', filter: cls('primary'), color: '#f8d48a', casing: '#bd9150', width: zoom(7, 0.6, 14, 5, 16, 10, 20, 36), edge: 2, minzoom: 7 },
  { id: 'trunk', filter: cls('trunk'), color: '#f4b183', casing: '#b9713f', width: zoom(5, 0.6, 14, 5.6, 16, 11, 20, 38), edge: 2, minzoom: 5 },
  { id: 'motorway', filter: cls('motorway'), color: '#ea9999', casing: '#b05c5c', width: zoom(4, 0.6, 14, 6, 16, 12, 20, 40), edge: 2, minzoom: 4 },
];

const wider = (w: Exp, by: number): Exp => {
  // Rand mitwachsen lassen: jede Stützstelle um denselben Betrag breiter
  const e = [...(w as unknown as unknown[])];
  for (let i = 4; i < e.length; i += 2) e[i] = (e[i] as number) + by;
  return e as unknown as Exp;
};

const fill = (id: string, layer: string, filter: Exp | undefined, color: string, minzoom = 0, opacity = 1): LayerSpecification => ({
  id, type: 'fill', source: SRC, 'source-layer': layer, minzoom, ...(filter ? { filter } : {}), paint: { 'fill-color': color, 'fill-opacity': opacity },
});

const line = (id: string, layer: string, filter: Exp, minzoom: number, paint: Record<string, unknown>, cap: 'butt' | 'round' = 'round'): LayerSpecification =>
  ({ id, type: 'line', source: SRC, 'source-layer': layer, minzoom, filter, layout: { 'line-cap': cap, 'line-join': 'round' }, paint }) as LayerSpecification;

const label = (id: string, layer: string, o: { filter?: Exp; minzoom: number; maxzoom?: number; size: Exp | number; color: string; halo?: string; bold?: boolean; along?: boolean; text?: Exp | string; offset?: [number, number]; anchor?: string; sort?: Exp }): LayerSpecification =>
  ({
    id,
    type: 'symbol',
    source: SRC,
    'source-layer': layer,
    minzoom: o.minzoom,
    ...(o.maxzoom ? { maxzoom: o.maxzoom } : {}),
    ...(o.filter ? { filter: o.filter } : {}),
    layout: {
      'text-field': o.text ?? NAME,
      'text-font': o.bold ? BOLD : FONT,
      'text-size': o.size,
      'text-max-width': 8,
      ...(o.along ? { 'symbol-placement': 'line', 'symbol-spacing': 350 } : {}),
      ...(o.offset ? { 'text-offset': o.offset, 'text-anchor': o.anchor ?? 'top' } : {}),
      ...(o.sort ? { 'symbol-sort-key': o.sort } : {}),
    },
    paint: { 'text-color': o.color, 'text-halo-color': o.halo ?? 'rgba(255,255,255,0.9)', 'text-halo-width': 1.4 },
  }) as LayerSpecification;

function vectorLayers(): LayerSpecification[] {
  const T = 'transportation';
  return [
    { id: 'v-boden', type: 'background', paint: { 'background-color': '#f4f1e8' } },
    // Flächen
    fill('v-ort', 'landuse', cls('residential', 'suburb', 'quarter', 'neighbourhood'), '#e9e3db', 9),
    fill('v-gewerbe', 'landuse', cls('industrial', 'commercial', 'retail', 'garages', 'railway'), '#e4dee4', 10),
    fill('v-oeffentlich', 'landuse', cls('school', 'university', 'college', 'kindergarten', 'hospital', 'library'), '#efe5d2', 12),
    fill('v-acker', 'landcover', cls('farmland'), '#f3ead0'),
    fill('v-gras', 'landcover', cls('grass'), '#deedc4'),
    fill('v-gebuesch', 'landcover', ['match', ['get', 'subclass'], ['scrub', 'heath'], true, false], '#cfe0ae'),
    fill('v-wald', 'landcover', cls('wood'), '#bcd9a4'),
    fill('v-feucht', 'landcover', cls('wetland'), '#cfe3da'),
    fill('v-fels', 'landcover', cls('rock', 'sand'), '#e6dcc4'),
    fill('v-eis', 'landcover', cls('ice'), '#f2fafc'),
    fill('v-friedhof', 'landuse', cls('cemetery'), '#c8d9bf', 11),
    fill('v-sport', 'landuse', cls('pitch', 'playground', 'stadium', 'track', 'theme_park', 'zoo'), '#c3e2b4', 12),
    fill('v-steinbruch', 'landuse', cls('quarry'), '#d9d2c7', 11),
    fill('v-militaer', 'landuse', cls('military'), '#ecc9c0', 9, 0.5),
    // Wasser
    fill('v-wasser', 'water', undefined, '#9fcbe9'),
    line('v-bach', 'waterway', and(cls('stream', 'ditch', 'drain'), not(tunnel)), 12, { 'line-color': '#7fb6de', 'line-width': zoom(12, 0.6, 15, 1.4, 20, 7) }),
    line('v-fluss', 'waterway', and(cls('river', 'canal'), not(tunnel)), 8, { 'line-color': '#7fb6de', 'line-width': zoom(8, 0.6, 14, 2.6, 20, 14) }),
    // Schutzgebiete
    line('v-schutz', 'park', LINE_OR_POLYGON, 10, { 'line-color': '#5e9c55', 'line-width': 1.6, 'line-opacity': 0.6, 'line-dasharray': [5, 2.5] }, 'butt'),
    // Gebäude
    { id: 'v-haus', type: 'fill', source: SRC, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#d5c9bb', 'fill-outline-color': '#ab9f90', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1] } },
    // Flugplatz
    line('v-piste', 'aeroway', and(LINE, cls('runway', 'taxiway')), 11, { 'line-color': '#cfcad6', 'line-width': zoom(11, 2, 16, 24) }, 'butt'),
    // Tunnel
    line('v-tunnel', T, and(tunnel, LINE, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor')), 11, { 'line-color': '#c4beb4', 'line-width': zoom(11, 1, 16, 7, 20, 26), 'line-dasharray': [1.5, 1] }, 'butt'),
    // Wege zu Fuß: vor den Straßen, damit sie an Kreuzungen darunter liegen
    line('v-weg-rand', T, and(cls('track'), not(tunnel)), 13, { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': zoom(13, 2, 16, 5, 20, 12) }),
    line('v-weg', T, and(cls('track'), not(tunnel)), 12, { 'line-color': '#94632a', 'line-width': zoom(12, 0.8, 14, 1.5, 16, 2.6, 20, 7), 'line-dasharray': [5, 1.6] }, 'butt'),
    line('v-pfad-rand', T, and(cls('path'), not(tunnel)), 14, { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': zoom(14, 2, 16, 4, 20, 10) }),
    line('v-pfad', T, and(cls('path'), ['match', ['get', 'subclass'], ['steps', 'cycleway', 'pedestrian', 'platform'], false, true], not(tunnel)), 12, { 'line-color': '#b8371f', 'line-width': zoom(12, 0.6, 14, 1.2, 16, 2, 20, 6), 'line-dasharray': [2.4, 1.4] }, 'butt'),
    line('v-radweg', T, and(cls('path'), ['==', ['get', 'subclass'], 'cycleway'], not(tunnel)), 13, { 'line-color': '#3b62c4', 'line-width': zoom(13, 0.8, 16, 2, 20, 6), 'line-dasharray': [2.4, 1.4] }, 'butt'),
    line('v-fussgaenger', T, and(cls('path'), ['==', ['get', 'subclass'], 'pedestrian'], LINE), 14, { 'line-color': '#ddd6e3', 'line-width': zoom(14, 2, 16, 6, 20, 22) }),
    line('v-treppe', T, and(cls('path'), ['==', ['get', 'subclass'], 'steps']), 14, { 'line-color': '#b8371f', 'line-width': zoom(14, 2, 16, 4.5, 20, 14), 'line-dasharray': [0.35, 0.35] }, 'butt'),
    // Straßen: erst alle Ränder, dann alle Füllungen
    ...ROADS.map((r) => line(`v-${r.id}-rand`, T, and(LINE, r.filter, not(tunnel)), Math.max(r.minzoom, 11), { 'line-color': r.casing, 'line-width': wider(r.width, r.edge) })),
    ...ROADS.map((r) => line(`v-${r.id}`, T, and(LINE, r.filter, not(tunnel)), r.minzoom, { 'line-color': r.color, 'line-width': r.width })),
    // Bahn
    line('v-bahn', T, and(cls('rail', 'transit'), not(tunnel)), 10, { 'line-color': '#7d7d7d', 'line-width': zoom(10, 0.7, 15, 2, 20, 6) }, 'butt'),
    line('v-schwelle', T, and(cls('rail'), not(tunnel)), 14, { 'line-color': '#ffffff', 'line-width': zoom(14, 1, 20, 4), 'line-dasharray': [3, 3] }, 'butt'),
    line('v-seilbahn', T, cls('cable_car', 'gondola', 'chair_lift'), 12, { 'line-color': '#555555', 'line-width': 1.4, 'line-dasharray': [6, 2] }, 'butt'),
    line('v-faehre', T, cls('ferry'), 8, { 'line-color': '#5a8fc0', 'line-width': 1.2, 'line-dasharray': [4, 3] }, 'butt'),
    // Grenzen
    line('v-grenze', 'boundary', and(['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]), 3, { 'line-color': '#9a7bab', 'line-width': ['match', ['get', 'admin_level'], 2, 1.8, 1], 'line-dasharray': [4, 2, 1, 2] }, 'butt'),
    // Beschriftung
    label('v-hausnummer', 'housenumber', { minzoom: 17, size: 10, color: '#7a6e60', text: ['get', 'housenumber'] }),
    label('v-gewaesser-linie', 'waterway', { minzoom: 13, size: 12, color: '#33719e', along: true }),
    label('v-gewaesser', 'water_name', { minzoom: 10, size: 12, color: '#33719e' }),
    label('v-strassenname', 'transportation_name', { minzoom: 14, size: zoom(14, 10.5, 18, 14), color: '#4a4136', along: true, filter: not(cls('path', 'track')) }),
    label('v-wegname', 'transportation_name', { minzoom: 14, size: zoom(14, 10, 18, 13), color: '#8a3b20', along: true, filter: cls('path', 'track') }),
    // Orte zum Orientieren: Parkplätze mit P, alles andere als Punkt mit Name
    { id: 'v-poi-punkt', type: 'circle', source: SRC, 'source-layer': 'poi', minzoom: 14, filter: and(POI, POI_ALL, ['has', 'name']), paint: { 'circle-radius': 3, 'circle-color': '#8d5a97', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
    label('v-poi', 'poi', { minzoom: 14.5, size: 11.5, color: '#6d3f78', offset: [0, 0.5], filter: and(POI, POI_ALL, ['has', 'name']), sort: ['get', 'rank'] }),
    { id: 'v-parken-punkt', type: 'circle', source: SRC, 'source-layer': 'poi', minzoom: 14, filter: cls('parking'), paint: { 'circle-radius': zoom(14, 4.5, 17, 9), 'circle-color': '#1f5fbf', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
    label('v-parken', 'poi', { minzoom: 14.5, size: zoom(14, 8, 17, 13), color: '#ffffff', halo: 'rgba(0,0,0,0)', bold: true, text: 'P', filter: cls('parking') }),
    label('v-gipfel', 'mountain_peak', { minzoom: 11, size: 12, color: '#6b4a1f', text: ['concat', '▲ ', ['coalesce', NAME, ''], ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']] }),
    label('v-ortsteil', 'place', { minzoom: 11, maxzoom: 17, size: zoom(11, 11, 15, 14), color: '#4d4d4d', filter: cls('village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'isolated_dwelling', 'locality'), sort: ['get', 'rank'] }),
    label('v-dorf', 'place', { minzoom: 9, maxzoom: 11, size: 11, color: '#4d4d4d', filter: cls('village'), sort: ['get', 'rank'] }),
    label('v-stadt', 'place', { minzoom: 4, maxzoom: 16, size: zoom(4, 11, 10, 15, 14, 20), color: '#222222', bold: true, filter: cls('city', 'town'), sort: ['get', 'rank'] }),
    label('v-land', 'place', { minzoom: 2, maxzoom: 7, size: 14, color: '#5d4a6b', bold: true, filter: cls('country') }),
  ];
}

export function mapStyle(source: MapSource): StyleSpecification {
  const layers = vectorLayers().map((l) => ({ ...l, layout: { ...l.layout, visibility: source === 'vektor' ? 'visible' : 'none' } }) as LayerSpecification);
  return {
    version: 8,
    sources: {
      // Standard-Kacheln von OpenStreetMap: nur online, keine Vorab-Downloads
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
      },
      [SRC]: {
        type: 'vector',
        tiles: ['karte://{z}/{x}/{y}'],
        minzoom: 0,
        maxzoom: 14,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: [{ id: 'osm', type: 'raster', source: 'osm', layout: { visibility: source === 'osm' ? 'visible' : 'none' } }, ...layers],
  };
}

/** Kartenquelle wechseln, ohne etwas anderes auf der Karte zu berühren */
export function showMapSource(map: MLMap, source: MapSource): void {
  for (const l of map.getStyle().layers) {
    const own = l.id === 'osm' ? 'osm' : l.id.startsWith('v-') ? 'vektor' : null;
    if (own) map.setLayoutProperty(l.id, 'visibility', own === source ? 'visible' : 'none');
  }
}
