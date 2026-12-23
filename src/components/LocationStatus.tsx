import { formatCoordsDot } from '../format';
import type { PositionState } from '../hooks/usePosition';

const TEXT: Record<string, string> = {
  pending: 'Lokalisierung …',
  denied: 'Kein Standortzugriff. Freigabe am iPhone: Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Safari-Websites.',
  unsupported: 'Dieses Gerät liefert keinen Standort.',
  error: 'GPS-Position nicht verfügbar.',
};

/** Standortzeile am unteren Rand (wie auf Startseite und Kompass in c:geo). */
export function LocationStatus({ position }: { position: PositionState }) {
  return (
    <div class="location-status">
      {position.status === 'ok' ? (
        <>
          <div>{formatCoordsDot(position.pos.lat, position.pos.lon)}</div>
          <div class="location-row">
            <span>GPS</span>
            <span>± {Math.round(position.accuracy)} m</span>
          </div>
        </>
      ) : (
        <div>{TEXT[position.status]}</div>
      )}
    </div>
  );
}
