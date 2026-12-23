import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { useEffect, useRef } from 'preact/hooks';
import { angleDelta } from '../compass';
import type { LatLon } from '../geo';
import { useHeading } from '../hooks/useHeading';

interface Props {
  map: MLMap | null;
  ready: boolean;
  pos: LatLon | null;
  /** Bewegungsrichtung laut GPS, falls der Kompass nichts liefert */
  course: number | null;
  /** Karte nach der Blickrichtung drehen */
  rotate: boolean;
  /** Liegt gerade ein Finger auf der Karte? Dann nicht dazwischendrehen */
  touching: { current: boolean };
}

/** Eigener Standort mit Blickrichtung auf der Karte. Eigene Komponente, damit nicht die ganze Seite mitzeichnet. */
export function MapHeading({ map, ready, pos, course, rotate, touching }: Props) {
  const { state } = useHeading();
  const raw = state.status === 'ok' ? state.heading : course;
  const shown = useRef<number | null>(null);
  // Kleinste Änderungen weglassen, sonst zeichnet die Karte pausenlos neu
  if (raw === null) shown.current = null;
  else if (shown.current === null || Math.abs(angleDelta(shown.current, raw)) >= 2) shown.current = raw;
  const heading = shown.current;

  useEffect(() => {
    if (!map || !ready) return;
    (map.getSource('me') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: pos
        ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [pos.lon, pos.lat] }, properties: { icon: heading === null ? 'me' : 'me-arrow', heading: heading ?? 0 } }]
        : [],
    });
  }, [map, ready, pos?.lat, pos?.lon, heading]);

  useEffect(() => {
    if (!map || !ready || !rotate || heading === null || touching.current) return;
    map.setBearing(heading);
  }, [map, ready, rotate, heading]);

  return null;
}
