import type { GeoJSONSource } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Header } from '../components/Header';
import { distance, type LatLon } from '../geo';
import { Icon } from '../icons/Icon';
import { maplibregl, quietErrors } from '../map/maplibre';
import { getLastView } from '../map/mapView';
import type { Region } from '../map/offline';
import { countTiles, MAX_TILES, type Bounds } from '../map/region';
import { mapStyle } from '../map/style';

export interface RegionPickerProps {
  /** schon gespeicherte Regionen, werden eingezeichnet */
  regions: Region[];
  pos: LatLon | null;
  onPick: (bounds: Bounds, name: string) => void;
  onClose: () => void;
}

/** Abstand des Rahmens zum Rand der Karte */
const INSET = 18;

export const sizeText = (b: Bounds) => {
  const mid = (b.south + b.north) / 2;
  const km = (m: number) => (m / 1000).toLocaleString('de-DE', { maximumFractionDigits: m < 10000 ? 1 : 0 });
  return `${km(distance({ lat: mid, lon: b.west }, { lat: mid, lon: b.east }))} × ${km(distance({ lat: b.south, lon: b.west }, { lat: b.north, lon: b.west }))} km`;
};

/** Gebiet für die Offline-Karte wählen: Karte so schieben und zoomen, dass es im Rahmen liegt. */
export function RegionPicker({ regions, pos, onPick, onClose }: RegionPickerProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');

  useEffect(() => {
    const last = getLastView();
    const m = new maplibregl.Map({
      container: container.current!,
      style: mapStyle('vektor'),
      center: last ? [last.lng, last.lat] : pos ? [pos.lon, pos.lat] : [10.45, 51.16],
      zoom: last ? Math.min(Math.max(last.zoom, 8), 13) : pos ? 11 : 6,
      attributionControl: { compact: true },
      dragRotate: false,
      touchPitch: false,
    });
    m.touchZoomRotate.disableRotation();
    quietErrors(m);
    map.current = m;
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      const a = m.unproject([INSET, INSET]);
      const c = m.unproject([w - INSET, h - INSET]);
      setBounds({ west: a.lng, north: a.lat, east: c.lng, south: c.lat });
    };
    // Vorschlag für den Namen: der größte Ort, der im Rahmen steht
    const suggest = () => {
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      const rank = (f: { properties: Record<string, unknown> }) => ['city', 'town', 'village', 'suburb', 'hamlet'].indexOf(String(f.properties.class)) * 100 + Number(f.properties.rank ?? 50);
      const found = m
        .queryRenderedFeatures([[INSET, INSET], [w - INSET, h - INSET]], { layers: ['v-stadt', 'v-dorf', 'v-ortsteil'] })
        .filter((f) => ['city', 'town', 'village', 'suburb', 'hamlet'].includes(String(f.properties.class)))
        .sort((x, y) => rank(x) - rank(y))[0];
      const p = found?.properties;
      setPlace(String(p?.['name:de'] ?? p?.name ?? ''));
    };
    m.on('move', measure);
    m.on('idle', suggest);
    m.on('load', () => {
      m.addSource('regionen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'regionen', type: 'fill', source: 'regionen', paint: { 'fill-color': '#1565d8', 'fill-opacity': 0.12, 'fill-outline-color': '#1565d8' } });
      (m.getSource('regionen') as GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: regions.map(({ bounds: b }) => ({
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [[[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]] },
          properties: {},
        })),
      });
      measure();
    });
    return () => m.remove();
  }, []);

  const tiles = bounds ? countTiles(bounds) : 0;
  const tooBig = tiles > MAX_TILES;
  const zoom = (by: number) => map.current?.easeTo({ zoom: map.current.getZoom() + by, duration: 200 });

  return (
    <div class="map-picker" role="dialog" aria-modal="true" aria-label="Region auswählen">
      <Header title="Region auswählen" subtitle={bounds ? sizeText(bounds) : undefined} onBack={onClose} />
      <div class="map-wrap">
        <div ref={container} class="map" />
        <div class={`region-frame ${tooBig ? 'region-bad' : ''}`} style={{ inset: `${INSET}px` }} />
        <div class="map-bottom">
          <div class="map-controls">
            {pos && <button class="map-btn" onClick={() => map.current?.easeTo({ center: [pos.lon, pos.lat], zoom: Math.max(map.current.getZoom(), 11) })} aria-label="Zentriere meine Position"><Icon name="locate" /></button>}
            <div class="map-btn-group">
              <button class="map-btn" onClick={() => zoom(1)} aria-label="Vergrößern"><Icon name="plus" /></button>
              <button class="map-btn" onClick={() => zoom(-1)} aria-label="Verkleinern"><Icon name="minus" /></button>
            </div>
          </div>
        </div>
      </div>
      <div class="region-form">
        <p class={tooBig ? 'status-error' : 'muted'}>
          {tooBig ? 'Zu groß für einen Download. Bitte näher heranzoomen.' : `${tiles.toLocaleString('de-DE')} Kacheln, höchstens 50 MB. Am besten im WLAN laden.`}
        </p>
        <div class="list-add">
          <input class="field" value={name} placeholder={place || 'Name der Region'} aria-label="Name der Region" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <button class="primary-btn" disabled={!bounds || tooBig} onClick={() => bounds && onPick(bounds, name.trim() || place || 'Region')}>Laden</button>
        </div>
      </div>
    </div>
  );
}
