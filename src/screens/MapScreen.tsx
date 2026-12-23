import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GeoJSONSource, Map as MLMap, MapMouseEvent, PointLike } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { getDetails, getUserData, getWaypoints, saveNote } from '../db';
import { distance, formatDistance, formatRating } from '../geo';
import { formatCoordsDot, formatDate } from '../format';
import { isDefault, loadFilters, matches, saveFilters, type Filters } from '../filters';
import { usePosition } from '../hooks/usePosition';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { Dialog } from '../components/Dialog';
import { Stars } from '../components/Stars';
import { TypeIcon } from '../components/TypeIcon';
import { FilterSheet } from '../components/FilterSheet';
import { MapHeading } from '../components/MapHeading';
import { useCacheData } from '../hooks/useCacheData';
import { requestCompass } from '../hooks/useHeading';
import { Icon } from '../icons/Icon';
import { TYPE_STYLE } from '../icons/shapes';
import { useLists } from '../hooks/useLists';
import { createIcon, createLabel, createMe, createRing, ICON_STATES, iconName, type IconState } from '../map/icons';
import { maplibregl, quietErrors } from '../map/maplibre';
import { hasRegions } from '../map/offline';
import { loadMapSource, MAP_SOURCE_LABELS, mapStyle, saveMapSource, showMapSource, type MapSource } from '../map/style';
import { getLastView, loadRotation, ROTATION_LABELS, saveRotation, setLastView, type MapRotation } from '../map/mapView';
import { clearPreview, getPreview } from '../map/preview';
import { markFor, statusText } from '../marks';
import type { FieldNote } from '../fieldnotes';
import { appleMapsUrl } from './CacheDetail';
import { ListTitle } from './CacheList';
import { CACHE_TYPE_LABELS, sizeName, typeDisplayName, type CacheSummary, type CacheType, type Waypoint } from '../types';

interface Props {
  /** Ziel: Karte darauf ausrichten und Linie vom eigenen Standort zeichnen */
  target?: { code: string; waypoint?: string };
  /** fehlt, wenn die Karte über die Leiste unten geöffnet wurde */
  onBack?: () => void;
  onDetails: (code: string) => void;
  onNavigate: (code: string, waypoint?: string) => void;
  onLog: (code: string) => void;
  onImport: () => void;
  /** Caches im Ausschnitt als Liste zeigen ("west,süd,ost,nord") */
  onList: (bounds: string) => void;
  onOffline: () => void;
}

interface TargetPoint {
  lat: number;
  lon: number;
  title: string;
}

/** Ab dieser Zoomstufe Symbole statt Punkte */
const SYMBOL_MIN_ZOOM = 12.5;

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

const stateOf = (c: CacheSummary, note?: FieldNote): IconState => {
  const m = markFor(c, note);
  return c.found ? 'found' : m === 'log' || m === 'dnf' ? m : 'open';
};

function cachesToGeoJSON(caches: CacheSummary[], notes: Map<string, FieldNote>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: caches.map((c) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
      properties: {
        code: c.code,
        icon: iconName(c.type, stateOf(c, notes.get(c.code))),
        color: TYPE_STYLE[c.type].color,
        found: c.found,
        dimmed: !c.available || c.archived,
        // Gefundene unten, offene oben zeichnen
        sort: c.found ? 0 : 1,
      },
    })),
  };
}

export function MapScreen({ target, onBack, onDetails, onNavigate, onLog, onImport, onList, onOffline }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const sheet = useRef<HTMLElement>(null);
  const [mapReady, setMapReady] = useState(false);
  const { caches, notes, users, reload } = useCacheData();
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const [showFilters, setShowFilters] = useState(false);
  // Bei der Vorschau möglicher Punkte bleibt das Cache-Fenster zu, damit man sie sieht
  const [selected, setSelected] = useState<string | null>(target && (target.waypoint || !getPreview(target.code).length) ? target.code : null);
  const [selectedWp, setSelectedWp] = useState<string | null>(target?.waypoint ?? null);
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  /** Karte läuft mit dem eigenen Standort mit, bis man sie verschiebt */
  const [follow, setFollow] = useState(false);
  const [source, setSource] = useState<MapSource>(loadMapSource);
  const [regions, setRegions] = useState(false);
  useEffect(() => {
    void hasRegions().then(setRegions);
  }, []);
  // Ohne Netz nützt die Online-Karte nichts: dann von selbst die gespeicherte zeigen
  const shownSource: MapSource = source === 'osm' && !online && regions ? 'vektor' : source;
  const [rotation, setRotation] = useState<MapRotation>(loadRotation);
  /** Karte steht nicht genordet: Knopf zum Zurückdrehen zeigen */
  const [bearing, setBearing] = useState(getLastView()?.bearing ?? 0);
  const touching = useRef(false);
  /** Ausschnitt schon auf das Ziel eingestellt */
  const centered = useRef(false);
  /** mögliche Punkte einer Formel, nur zur Ansicht */
  const [preview, setPreviewState] = useState(() => (target?.waypoint ? [] : getPreview(target?.code)));
  const position = usePosition();
  const pos = position.status === 'ok' ? position.pos : null;
  const listsState = useLists();

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Nur auf ~10 m genau, damit die Karte nicht bei jedem GPS-Zucken neu filtert
  const posKey = pos ? `${pos.lat.toFixed(4)},${pos.lon.toFixed(4)}` : '';
  const ctx = useMemo(() => ({ pos, notes, users }), [posKey, notes, users]);
  const inList = useMemo(() => (caches ?? []).filter((c) => listsState.inActive(c.code)), [caches, listsState.active, listsState.memberships]);
  const visible = useMemo(() => inList.filter((c) => matches(c, filters, ctx)), [inList, filters, ctx]);

  // Karte einmalig anlegen
  useEffect(() => {
    if (!container.current) return;
    const last = target ? null : getLastView();
    const map = new maplibregl.Map({
      container: container.current,
      style: mapStyle(shownSource),
      center: last ? [last.lng, last.lat] : [10.45, 51.16],
      zoom: last ? last.zoom : 5,
      bearing: last && loadRotation() !== 'off' ? last.bearing : 0,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      touchPitch: false,
    });
    mapRef.current = map;
    quietErrors(map);
    map.on('touchstart', () => (touching.current = true));
    map.on('touchend', (e) => (touching.current = e.originalEvent.touches.length > 0));
    map.on('touchcancel', () => (touching.current = false));
    map.on('rotate', () => setBearing(map.getBearing()));

    map.on('load', () => {
      const ratio = window.devicePixelRatio || 1;
      for (const t of Object.keys(CACHE_TYPE_LABELS) as CacheType[]) {
        for (const s of ICON_STATES) map.addImage(iconName(t, s), createIcon(t, s, ratio), { pixelRatio: ratio });
      }
      map.addImage('ring', createRing(ratio), { pixelRatio: ratio });

      map.addSource('caches', { type: 'geojson', data: EMPTY });
      // Weit herausgezoomt: kleine farbige Punkte, sonst überdecken sich hunderte Symbole
      map.addLayer({
        id: 'caches-dots',
        type: 'circle',
        source: 'caches',
        maxzoom: SYMBOL_MIN_ZOOM,
        layout: { 'circle-sort-key': ['get', 'sort'] },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3, SYMBOL_MIN_ZOOM, 6],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': ['case', ['get', 'found'], '#ffffff', '#000000'],
          'circle-stroke-width': 1,
          'circle-opacity': ['case', ['get', 'dimmed'], 0.5, 1],
        },
      });
      map.addLayer({
        id: 'caches',
        type: 'symbol',
        source: 'caches',
        minzoom: SYMBOL_MIN_ZOOM,
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'sort'],
        },
        paint: { 'icon-opacity': ['case', ['get', 'dimmed'], 0.5, 1] },
      });

      // Linie vom eigenen Standort zum Ziel
      map.addSource('line', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'line',
        type: 'line',
        source: 'line',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#e5484d', 'line-width': 3, 'line-dasharray': [2, 1.5] },
      });

      // Wegpunkte des gewählten Caches
      map.addSource('waypoints', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'waypoints',
        type: 'circle',
        source: 'waypoints',
        paint: {
          'circle-radius': 7,
          'circle-color': ['case', ['get', 'selected'], '#f39200', '#6a5acd'],
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 2,
        },
      });

      // Mögliche Punkte einer Formel mit Beschriftung
      map.addSource('preview', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'preview',
        type: 'symbol',
        source: 'preview',
        layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });

      map.addSource('selected', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'selected',
        type: 'symbol',
        source: 'selected',
        layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });
      map.addLayer({
        id: 'selected-ring',
        type: 'symbol',
        source: 'selected',
        layout: { 'icon-image': 'ring', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });

      map.addSource('me', { type: 'geojson', data: EMPTY });
      map.addImage('me', createMe(false, ratio), { pixelRatio: ratio });
      map.addImage('me-arrow', createMe(true, ratio), { pixelRatio: ratio });
      map.addLayer({
        id: 'me',
        type: 'symbol',
        source: 'me',
        layout: {
          'icon-image': ['get', 'icon'],
          // Pfeil dreht sich mit der Karte, zeigt also immer in die echte Richtung
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      map.on('click', (e: MapMouseEvent) => {
        // Etwas Toleranz um den Fingertipp herum
        const box: [PointLike, PointLike] = [
          [e.point.x - 8, e.point.y - 8],
          [e.point.x + 8, e.point.y + 8],
        ];
        const wp = map.queryRenderedFeatures(box, { layers: ['waypoints'] })[0];
        if (wp) {
          setSelectedWp(wp.properties.code as string);
          return;
        }
        const hit = map.queryRenderedFeatures(box, { layers: ['caches', 'caches-dots'] })[0];
        setSelectedWp(null);
        setSelected(hit ? (hit.properties.code as string) : null);
      });

      setMapReady(true);
    });

    // Mit einem Finger verschoben: nicht mehr mitlaufen. Zoomen mit zwei Fingern ändert nichts.
    map.on('dragstart', (e) => {
      const ev = e.originalEvent as TouchEvent | MouseEvent | undefined;
      if (ev && !('touches' in ev && ev.touches.length > 1)) setFollow(false);
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      setLastView({ lng: c.lng, lat: c.lat, zoom: map.getZoom(), bearing: map.getBearing() });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Marker aktualisieren
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || caches === null) return;
    (map.getSource('caches') as GeoJSONSource).setData(cachesToGeoJSON(visible, notes));
  }, [mapReady, visible, caches, notes]);

  // Beim ersten Öffnen auf alle Caches zoomen (ohne Ziel)
  const fitted = useRef(!!target || getLastView() !== null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || fitted.current || visible.length === 0) return;
    fitted.current = true;
    const bounds = new maplibregl.LngLatBounds();
    for (const c of visible) bounds.extend([c.lon, c.lat]);
    map.fitBounds(bounds, { padding: 50, maxZoom: 15, duration: 0 });
  }, [mapReady, visible]);

  // Kartenquelle wechseln
  useEffect(() => {
    if (mapRef.current && mapReady) showMapSource(mapRef.current, shownSource);
  }, [mapReady, shownSource]);

  // Kartendrehung einstellen
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (rotation === 'manual') {
      map.touchZoomRotate.enableRotation();
      map.dragRotate.enable();
    } else {
      map.touchZoomRotate.disableRotation();
      map.dragRotate.disable();
    }
    if (rotation === 'off' && map.getBearing() !== 0) map.easeTo({ bearing: 0, duration: 200 });
  }, [rotation]);
  const chooseRotation = (r: MapRotation) => {
    // Im Tipp aufrufen, sonst gibt iOS den Kompass nicht frei
    if (r === 'auto') void requestCompass()?.catch(() => {});
    saveRotation(r);
    setRotation(r);
  };

  // Gewählter Cache auch dann, wenn ihn der Filter gerade ausblendet (z. B. Ziel aus der Navigation)
  const selectedCache = selected ? (caches ?? []).find((c) => c.code === selected) ?? null : null;
  const targetCache = target ? (caches ?? []).find((c) => c.code === target.code) ?? null : null;
  const targetWp = target?.waypoint ? waypoints.find((w) => w.code === target.waypoint) : undefined;
  const targetPoint: TargetPoint | null = targetWp && targetWp.lat !== null && targetWp.lon !== null
    ? { lat: targetWp.lat, lon: targetWp.lon, title: targetWp.name }
    : targetCache && !target?.waypoint
      ? { lat: targetCache.lat, lon: targetCache.lon, title: targetCache.name }
      : null;
  const activeWp = selectedWp ? waypoints.find((w) => w.code === selectedWp) ?? null : null;

  // Wegpunkte des gewählten Caches laden
  useEffect(() => {
    if (!selected) {
      setWaypoints([]);
      return;
    }
    getWaypoints(selected)
      .then(setWaypoints)
      .catch(() => setWaypoints([]));
  }, [selected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('waypoints') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: waypoints
        .filter((w) => w.lat !== null && w.lon !== null)
        .map((w) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [w.lon!, w.lat!] },
          properties: { code: w.code, selected: w.code === selectedWp },
        })),
    });
  }, [mapReady, waypoints, selectedWp]);

  // Mögliche Punkte einer Formel einzeichnen und ins Bild holen
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const ratio = window.devicePixelRatio || 1;
    preview.forEach((p, i) => {
      if (!map.hasImage(`preview-${i}`)) map.addImage(`preview-${i}`, createLabel(p.label, ratio), { pixelRatio: ratio });
    });
    (map.getSource('preview') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: preview.map((p, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { icon: `preview-${i}` } })),
    });
    if (!preview.length) return;
    centered.current = true;
    const b = new maplibregl.LngLatBounds();
    for (const p of preview) b.extend([p.lon, p.lat]);
    map.fitBounds(b, { padding: { top: 90, left: 50, right: 50, bottom: 80 }, maxZoom: 17, duration: 0 });
  }, [mapReady, preview]);

  // Beim Öffnen mit Ziel: Ziel und eigenen Standort ins Bild holen
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !targetPoint || centered.current) return;
    centered.current = true;
    // Der Teil unter dem Cache-Fenster zählt nicht als sichtbar
    const covered = sheet.current?.clientHeight ?? 0;
    if (pos && distance(pos, targetPoint) < 20000) {
      const b = new maplibregl.LngLatBounds([pos.lon, pos.lat], [pos.lon, pos.lat]);
      b.extend([targetPoint.lon, targetPoint.lat]);
      map.fitBounds(b, { padding: { top: 80, left: 50, right: 50, bottom: 50 + covered }, maxZoom: 17, duration: 0 });
    } else {
      map.jumpTo({ center: [targetPoint.lon, targetPoint.lat], zoom: 16 });
      map.panBy([0, covered / 2], { duration: 0 });
    }
  }, [mapReady, targetPoint?.lat, targetPoint?.lon, !!pos]);

  // Linie zum Ziel
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('line') as GeoJSONSource).setData(
      pos && targetPoint
        ? {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: { type: 'LineString', coordinates: [[pos.lon, pos.lat], [targetPoint.lon, targetPoint.lat]] }, properties: {} },
            ],
          }
        : EMPTY,
    );
  }, [mapReady, pos?.lat, pos?.lon, targetPoint?.lat, targetPoint?.lon]);

  // Auswahl-Ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    (map.getSource('selected') as GeoJSONSource).setData(
      selectedCache
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [selectedCache.lon, selectedCache.lat] },
                properties: { icon: iconName(selectedCache.type, stateOf(selectedCache, notes.get(selectedCache.code))) },
              },
            ],
          }
        : EMPTY,
    );
  }, [mapReady, selectedCache, notes]);

  // Dreht die Karte mit der Blickrichtung, würde jede Drehung eine laufende Animation abbrechen
  const move = (o: { center?: [number, number]; zoom?: number; bearing?: number; offset?: [number, number]; duration?: number }) => {
    const map = mapRef.current;
    if (map) map.easeTo(rotation === 'auto' ? { ...o, duration: 0 } : o);
  };

  // Verdeckt das Cache-Fenster den gewählten Cache, rückt die Karte nach
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedCache || !sheet.current) return;
    const p = map.project([selectedCache.lon, selectedCache.lat]);
    const free = map.getContainer().clientHeight - sheet.current.clientHeight;
    if (p.y > free - 10 || p.y < 60) move({ center: [selectedCache.lon, selectedCache.lat], offset: [0, (free - map.getContainer().clientHeight) / 2], duration: 300 });
  }, [mapReady, selectedCache?.code]);

  const centerOnMe = () => {
    const map = mapRef.current;
    if (!map || !pos) return;
    setFollow(true);
    move({ center: [pos.lon, pos.lat], zoom: Math.max(map.getZoom(), 15) });
  };

  // Beim Gehen mitlaufen (nicht mitten im Zoomen dazwischenfunken)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !follow || !pos || map.isZooming()) return;
    move({ center: [pos.lon, pos.lat], duration: 500 });
  }, [mapReady, follow, pos?.lat, pos?.lon]);

  const updateFilters = (f: Filters) => {
    setFilters(f);
    saveFilters(f);
  };

  const total = caches?.length ?? 0;
  const subtitle = caches === null ? 'Lade …' : visible.length === inList.length ? `${visible.length} Caches` : `${visible.length} von ${inList.length} Caches`;
  const showAsList = () => {
    const b = mapRef.current?.getBounds();
    if (b) onList([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((x) => x.toFixed(5)).join(','));
  };
  const zoom = (by: number) => mapRef.current && move({ zoom: mapRef.current.getZoom() + by, duration: 200 });

  return (
    <div class={`screen map-screen ${onBack ? '' : 'map-with-nav'}`}>
      <Header
        title={target ? (targetPoint?.title ?? 'Karte') : listsState.lists.length ? <ListTitle state={listsState} total={total} all="Karte" /> : 'Karte'}
        subtitle={target ? (targetPoint && pos ? formatDistance(distance(pos, targetPoint)) : undefined) : subtitle}
        icon={targetCache ? <TypeIcon type={targetCache.type} found={targetCache.found} size={28} /> : undefined}
        onBack={onBack}
        actions={
          <>
            {total > 0 && <IconButton icon="filter" label="Filter" active={!isDefault(filters)} onClick={() => setShowFilters(true)} />}
            <MenuButton
              items={[
                total > 0 && { icon: 'list', label: 'Als Liste anzeigen', onClick: showAsList },
                {
                  icon: 'layers',
                  label: 'Kartenquelle',
                  items: (Object.keys(MAP_SOURCE_LABELS) as MapSource[]).map((s) => ({
                    icon: s === source ? ('check' as const) : undefined,
                    label: MAP_SOURCE_LABELS[s],
                    onClick: () => {
                      saveMapSource(s);
                      setSource(s);
                    },
                  })),
                },
                { icon: 'download', label: 'Offline-Karten', onClick: onOffline },
                {
                  icon: 'rotate',
                  label: `Kartendrehung: ${ROTATION_LABELS[rotation]}`,
                  items: (Object.keys(ROTATION_LABELS) as MapRotation[]).map((r) => ({
                    icon: r === rotation ? ('check' as const) : undefined,
                    label: ROTATION_LABELS[r],
                    onClick: () => chooseRotation(r),
                  })),
                },
              ]}
            />
          </>
        }
      />
      <MapHeading map={mapRef.current} ready={mapReady} pos={pos} course={position.status === 'ok' ? position.course : null} rotate={rotation === 'auto'} touching={touching} />
      {showFilters && (
        <FilterSheet filters={filters} caches={inList} ctx={ctx} lists={listsState.lists} onChange={updateFilters} onClose={() => setShowFilters(false)} />
      )}

      <div class="map-wrap">
        <div ref={container} class="map" />

        {preview.length > 0 && (
          <div class="map-banner map-preview">
            <span>{preview.length === 1 ? 'Berechneter Punkt' : `${preview.length} mögliche Punkte`}</span>
            <button
              class="text-btn"
              onClick={() => {
                clearPreview();
                setPreviewState([]);
              }}
            >
              Ausblenden
            </button>
          </div>
        )}
        {!online && !preview.length && total > 0 && <div class="map-banner">{regions ? 'Offline – die gespeicherte Karte wird gezeigt.' : 'Offline – nur schon angesehene Kartenbereiche sind verfügbar. Karten für unterwegs: ⋮ → „Offline-Karten“.'}</div>}

        {caches !== null && total === 0 && (
          <div class="map-banner">
            Noch keine Caches gespeichert.{' '}
            <button class="text-btn" onClick={onImport}>Importieren</button>
          </div>
        )}

        {(rotation === 'auto' || Math.abs(bearing) > 0.5) && (
          <button
            class={`map-btn map-north ${rotation === 'auto' ? 'map-btn-on' : ''}`}
            onClick={() => {
              if (rotation === 'auto') chooseRotation('manual');
              mapRef.current?.easeTo({ bearing: 0, duration: 250 });
            }}
            aria-label="Karte nach Norden ausrichten"
          >
            <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" style={{ transform: `rotate(${-bearing}deg)` }}>
              <path d="M15 3l5 12H10z" fill="#c8202a" />
              <path d="M15 27l5-12H10z" fill="#8d959b" />
            </svg>
          </button>
        )}

        <div class="map-bottom">
          {!selectedCache && (
            <div class="map-controls">
              <button class={`map-btn ${follow ? 'map-btn-on' : ''}`} aria-pressed={follow} onClick={centerOnMe} disabled={!pos} aria-label="Zentriere meine Position">
                <Icon name="locate" />
              </button>
              <div class="map-btn-group">
                <button class="map-btn" onClick={() => zoom(1)} aria-label="Vergrößern"><Icon name="plus" /></button>
                <button class="map-btn" onClick={() => zoom(-1)} aria-label="Verkleinern"><Icon name="minus" /></button>
              </div>
            </div>
          )}
          {selectedCache && (
            <CacheSheet
              sheetRef={sheet}
              cache={selectedCache}
              note={notes.get(selectedCache.code)}
              waypoint={activeWp}
              pos={pos}
              onClose={() => {
                setSelected(null);
                setSelectedWp(null);
              }}
              onDetails={() => onDetails(selectedCache.code)}
              onNavigate={() => onNavigate(selectedCache.code, activeWp?.code)}
              onLog={() => onLog(selectedCache.code)}
              onNoteSaved={() => void reload()}
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface SheetProps {
  sheetRef: { current: HTMLElement | null };
  cache: CacheSummary;
  note?: FieldNote;
  waypoint: Waypoint | null;
  pos: { lat: number; lon: number } | null;
  onClose: () => void;
  onDetails: () => void;
  onNavigate: () => void;
  onLog: () => void;
  onNoteSaved: () => void;
}

/** Fenster zum angetippten Cache (oder Wegpunkt), aufgebaut wie in c:geo. */
function CacheSheet({ sheetRef, cache: c, note, waypoint: w, pos, onClose, onDetails, onNavigate, onLog, onNoteSaved }: SheetProps) {
  const [hint, setHint] = useState('');
  const [userNote, setUserNote] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [editNote, setEditNote] = useState<string | null>(null);
  const touchY = useRef<number | null>(null);
  useEffect(() => {
    setShowHint(false);
    Promise.all([getDetails(c.code), getUserData(c.code)])
      .then(([d, u]) => {
        setHint(d?.hint ?? '');
        setUserNote(u.note);
      })
      .catch(() => {});
  }, [c.code]);

  const at = w && w.lat !== null && w.lon !== null ? { lat: w.lat, lon: w.lon } : c;
  const status = statusText(c, note, formatDate);
  return (
    <section
      ref={sheetRef}
      class="map-sheet"
      aria-label="Cache-Fenster"
      onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        // Nach unten wischen schließt, nach oben öffnet die Details
        const dy = e.changedTouches[0].clientY - (touchY.current ?? e.changedTouches[0].clientY);
        if (dy > 60) onClose();
        else if (dy < -60) onDetails();
      }}
    >
      <div class="map-sheet-bar" style={{ background: c.archived || !c.available ? '#5a5a5a' : TYPE_STYLE[c.type].color }}>
        <button class="map-sheet-grip" onClick={onClose} aria-label="Fenster schließen"><span /></button>
        <div class="map-sheet-tools">
          <TypeIcon type={c.type} found={c.found} size={34} ring />
          <span class="map-sheet-code">{w ? w.code : c.code}</span>
          <IconButton icon="compass" label="Kompass" onClick={onNavigate} />
          <MenuButton
            icon="nav"
            label="Navigieren"
            items={[
              { icon: 'compass', label: 'Kompass', onClick: onNavigate },
              { icon: 'extern', label: 'Apple Karten', href: appleMapsUrl(at.lat, at.lon, w?.name ?? c.name) },
            ]}
          />
          <IconButton icon="pen" label="Besuch loggen" onClick={onLog} />
          <IconButton icon="close" label="Schließen" onClick={onClose} />
        </div>
      </div>
      <div class="map-sheet-body">
        <h2 class={c.archived || !c.available ? 'disabled' : ''}>{w ? w.name : c.name}</h2>
        <dl class="info">
          {w ? (
            <>
              <dt>Wegpunkt</dt>
              <dd>{w.own ? (w.calc ? 'Berechnet' : 'Eigener') : w.type}</dd>
              <dt>Cache</dt>
              <dd>{c.name}</dd>
            </>
          ) : (
            <>
              <dt>Typ</dt>
              <dd>{typeDisplayName(c.typeLabel, c.type)}{c.container && ` (${sizeName(c.container)})`}</dd>
              {status && <><dt>Status</dt><dd>{status}</dd></>}
              <dt>D / T</dt>
              <dd class="info-dt">
                {formatRating(c.difficulty)} <Stars value={c.difficulty} size={15} />
                <span class="gap" />
                {formatRating(c.terrain)} <Stars value={c.terrain} size={15} />
              </dd>
            </>
          )}
          {pos && <><dt>Entfernung</dt><dd>{formatDistance(distance(pos, at))}</dd></>}
          <dt>Koordinaten</dt>
          <dd>{formatCoordsDot(at.lat, at.lon)}</dd>
        </dl>
        {showHint && <p class="map-sheet-hint">{hint}</p>}
        <div class="map-sheet-actions">
          <button class="more-btn" onClick={onDetails}>Mehr Details</button>
          <button class="square-btn" onClick={() => setEditNote(userNote)} aria-label="Persönliche Notiz bearbeiten"><Icon name="note" /></button>
          {hint && <button class="square-btn" onClick={() => setShowHint(!showHint)} aria-pressed={showHint} aria-label="Hinweis"><Icon name="hint" /></button>}
        </div>
      </div>
      {editNote !== null && (
        <Dialog
          title="Persönliche Notiz"
          onClose={() => setEditNote(null)}
          actions={
            <>
              <button class="text-btn" onClick={() => setEditNote(null)}>Abbrechen</button>
              <button
                class="text-btn"
                onClick={async () => {
                  await saveNote(c.code, editNote);
                  setUserNote(editNote);
                  setEditNote(null);
                  onNoteSaved();
                }}
              >
                Speichern
              </button>
            </>
          }
        >
          <textarea class="field" rows={6} value={editNote} onInput={(e) => setEditNote((e.target as HTMLTextAreaElement).value)} aria-label="Persönliche Notiz" />
        </Dialog>
      )}
    </section>
  );
}
