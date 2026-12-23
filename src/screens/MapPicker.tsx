import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, IconButton } from '../components/Header';
import { formatCoordsDot } from '../format';
import type { LatLon } from '../geo';
import { Icon } from '../icons/Icon';
import { maplibregl, quietErrors } from '../map/maplibre';
import { hasRegions } from '../map/offline';
import { loadMapSource, mapStyle, showMapSource } from '../map/style';

export interface MapPickerProps {
  start: LatLon;
  /** Bezugspunkt, z. B. die Koordinaten des Caches */
  marker?: LatLon;
  pos: LatLon | null;
  onPick: (p: LatLon) => void;
  onClose: () => void;
}

/** Punkt auf der Karte wählen: Karte unter das Fadenkreuz schieben. */
export function MapPicker({ start, marker, pos, onPick, onClose }: MapPickerProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [center, setCenter] = useState(start);

  useEffect(() => {
    const m = new maplibregl.Map({
      container: container.current!,
      style: mapStyle(loadMapSource()),
      center: [start.lon, start.lat],
      zoom: 16,
      attributionControl: { compact: true },
      dragRotate: false,
      touchPitch: false,
    });
    m.touchZoomRotate.disableRotation();
    m.on('move', () => {
      const c = m.getCenter();
      setCenter({ lat: c.lat, lon: ((c.lng + 540) % 360) - 180 });
    });
    quietErrors(m);
    // Ohne Netz die Offline-Karte nehmen, wenn es eine gibt
    if (!navigator.onLine) void hasRegions().then((yes) => yes && m.once('load', () => showMapSource(m, 'vektor')));
    if (marker) new maplibregl.Marker({ color: '#f39200' }).setLngLat([marker.lon, marker.lat]).addTo(m);
    map.current = m;
    return () => m.remove();
  }, []);

  return (
    <div class="map-picker" role="dialog" aria-modal="true" aria-label="Auf der Karte wählen">
      <Header
        title="Auf der Karte wählen"
        subtitle={formatCoordsDot(center.lat, center.lon)}
        onBack={onClose}
        actions={<IconButton icon="check" label="Diesen Punkt übernehmen" onClick={() => onPick(center)} />}
      />
      <div class="map-wrap">
        <div ref={container} class="map" />
        <svg class="crosshair" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M32 4v22M32 38v22M4 32h22M38 32h22" stroke="#fff" stroke-width="5" stroke-linecap="round" />
          <path d="M32 4v22M32 38v22M4 32h22M38 32h22" stroke="#c8202a" stroke-width="2.500" stroke-linecap="round" />
          <circle cx="32" cy="32" r="1.800" fill="#c8202a" />
        </svg>
        <div class="map-bottom">
          <div class="map-controls">
            {pos && (
              <button class="map-btn" onClick={() => map.current?.easeTo({ center: [pos.lon, pos.lat] })} aria-label="Zentriere meine Position"><Icon name="locate" /></button>
            )}
            <div class="map-btn-group">
              <button class="map-btn" onClick={() => map.current?.zoomIn()} aria-label="Vergrößern"><Icon name="plus" /></button>
              <button class="map-btn" onClick={() => map.current?.zoomOut()} aria-label="Verkleinern"><Icon name="minus" /></button>
            </div>
          </div>
        </div>
      </div>
      <button class="primary-btn map-picker-ok" onClick={() => onPick(center)}>Diesen Punkt übernehmen</button>
    </div>
  );
}
