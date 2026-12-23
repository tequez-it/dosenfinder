import { useEffect, useRef, useState } from 'preact/hooks';
import { getDetails, getSummary, getWaypoints } from '../db';
import { bearing, cardinal, distance, formatDistance, formatRating, type LatLon } from '../geo';
import { formatCoordsDot } from '../format';
import { nextRotation } from '../compass';
import { usePosition } from '../hooks/usePosition';
import { useHeading } from '../hooks/useHeading';
import { useWakeLock } from '../hooks/useWakeLock';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { ChoiceDialog } from '../components/Dialog';
import { CompassRose } from '../components/CompassRose';
import { LocationStatus } from '../components/LocationStatus';
import { TypeIcon } from '../components/TypeIcon';
import { sizeName, type CacheSummary, type Waypoint } from '../types';

interface Props {
  /** Cache-Code; leer bei freier Koordinate ("Gehe zu") */
  code?: string;
  waypoint?: string;
  /** freie Koordinate statt Cache */
  point?: LatLon;
  onBack: () => void;
  /** Karte mit Linie zum Ziel öffnen (nur bei Caches) */
  onShowMap?: () => void;
  onLog?: () => void;
  /** anderes Ziel desselben Caches: Wegpunkt-Code oder leer für den Cache selbst */
  onSelectTarget?: (waypoint?: string) => void;
}

interface Target extends LatLon {
  title: string;
  info: string;
  cache?: CacheSummary;
  hint: string;
  waypoints: Waypoint[];
}

const SENSOR_KEY = 'dosenfinder.nurgps';

function loadGpsOnly(): boolean {
  try {
    return localStorage.getItem(SENSOR_KEY) === '1';
  } catch {
    return false;
  }
}

/** Kompass wie in c:geo: Rose dreht sich mit, Zeiger weist zum Ziel, unten Hinweis und Standort. */
export function Navigate({ code, waypoint, point, onBack, onShowMap, onLog, onSelectTarget }: Props) {
  const [target, setTarget] = useState<Target | null | 'missing'>(null);
  const [showHint, setShowHint] = useState(false);
  const [choose, setChoose] = useState(false);
  /** Richtung nur aus der Bewegung (GPS), ohne Magnetkompass */
  const [gpsOnly, setGpsOnly] = useState(loadGpsOnly);
  const position = usePosition();
  const { state: heading, requestPermission } = useHeading();
  useWakeLock();
  const rose = useRef(0);
  const arrow = useRef(0);
  const lastCourse = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      if (point) return setTarget({ ...point, title: 'Gehe zu', info: '', hint: '', waypoints: [] });
      if (!code) return setTarget('missing');
      const [cache, details, waypoints] = await Promise.all([getSummary(code), getDetails(code), getWaypoints(code)]);
      if (!cache) return setTarget('missing');
      const base = { cache, hint: details?.hint ?? '', waypoints };
      if (!waypoint) {
        const info = [`D ${formatRating(cache.difficulty)}`, `T ${formatRating(cache.terrain)}`, sizeName(cache.container)].filter(Boolean).join(' · ');
        return setTarget({ ...base, lat: cache.lat, lon: cache.lon, title: cache.name, info });
      }
      const wp = waypoints.find((w) => w.code === waypoint);
      if (!wp || wp.lat === null || wp.lon === null) return setTarget('missing');
      setTarget({ ...base, lat: wp.lat, lon: wp.lon, title: wp.name, info: `Wegpunkt · ${cache.name}` });
    })().catch(() => setTarget('missing'));
  }, [code, waypoint, point?.lat, point?.lon]);

  if (target === null) return <div class="screen"><Header title="Kompass" onBack={onBack} /></div>;
  if (target === 'missing') {
    return (
      <div class="screen">
        <Header title="Kompass" onBack={onBack} />
        <div class="empty">Ziel nicht gefunden oder ohne Koordinaten.</div>
      </div>
    );
  }

  const pos = position.status === 'ok' ? position.pos : null;
  const accuracy = position.status === 'ok' ? position.accuracy : null;
  if (position.status === 'ok' && position.course !== null) lastCourse.current = position.course;
  const dist = pos ? distance(pos, target) : null;
  const brg = pos ? bearing(pos, target) : null;
  // Blickrichtung: Kompass, im GPS-Modus die letzte Bewegungsrichtung, sonst Norden
  const device = gpsOnly ? lastCourse.current : heading.status === 'ok' ? heading.heading : null;
  const nearTarget = dist !== null && accuracy !== null && dist <= Math.max(accuracy, 5);
  const uncalibrated = !gpsOnly && heading.status === 'ok' && heading.accuracy !== null && (heading.accuracy < 0 || heading.accuracy > 25);

  rose.current = nextRotation(rose.current, -(device ?? 0));
  if (brg !== null) arrow.current = nextRotation(arrow.current, brg - (device ?? 0));

  const toggleSensor = () => {
    const next = !gpsOnly;
    setGpsOnly(next);
    try {
      localStorage.setItem(SENSOR_KEY, next ? '1' : '');
    } catch {
      /* ignorieren */
    }
  };

  const message = nearTarget
    ? 'Du bist am Ziel, im Rahmen der GPS-Genauigkeit. Der Zeiger kann jetzt springen – schau dich um.'
    : gpsOnly && device === null
      ? 'Geh ein paar Schritte, dann kennt das GPS deine Richtung.'
      : uncalibrated
        ? 'Kompass ungenau: Handy ein paar Mal in einer Acht bewegen und von Metall fernhalten.'
        : !gpsOnly && heading.status === 'denied'
          ? 'Kompass nicht freigegeben. Der Zeiger stimmt, wenn du nach Norden schaust. Zum Freigeben die App neu öffnen.'
          : !gpsOnly && heading.status === 'unsupported'
            ? 'Kein Kompass verfügbar. Der Zeiger stimmt, wenn du nach Norden schaust.'
            : '';

  const destinations = target.waypoints.filter((w) => w.lat !== null && w.lon !== null);

  return (
    <div class="screen nav-screen">
      <Header
        title={target.title}
        icon={target.cache && <TypeIcon type={target.cache.type} found={target.cache.found} size={28} />}
        onBack={onBack}
        actions={
          <>
            {target.hint && <IconButton icon="hint" label="Hinweis" active={showHint} onClick={() => setShowHint(!showHint)} />}
            {onShowMap && <IconButton icon="map" label="Zeige auf Karte" onClick={onShowMap} />}
            {code && (
              <MenuButton
                items={[
                  destinations.length > 0 && !!onSelectTarget && { icon: 'coords', label: 'Ziel auswählen', onClick: () => setChoose(true) },
                  !!onLog && { icon: 'pen', label: 'Besuch loggen', onClick: onLog },
                ]}
              />
            )}
          </>
        }
      />

      <main class="nav-main">
        <div class="nav-coords">{formatCoordsDot(target.lat, target.lon)}</div>
        {target.info && <div class="nav-coords">{target.info}</div>}
        {!gpsOnly && heading.status === 'needs-permission' ? (
          <button class="sensor-btn sensor-ask" onClick={requestPermission}>Kompass freigeben</button>
        ) : (
          <button class="sensor-btn" onClick={toggleSensor} aria-pressed={!gpsOnly}>{gpsOnly ? 'Nur GPS' : 'Alle Sensoren'}</button>
        )}
        <div class="nav-device">Gerät: {device !== null ? `${Math.round(device) % 360}°` : '–'}</div>
        <div class="nav-values">
          <span>{brg !== null ? `${Math.round(brg) % 360}°` : '–'}</span>
          <span>{dist !== null ? formatDistance(dist) : '–'}</span>
        </div>
        <div class="nav-rose">
          <CompassRose
            rose={rose.current}
            target={brg !== null ? arrow.current : null}
            smooth={gpsOnly || heading.status !== 'ok'}
            label={brg !== null ? `Ziel in Richtung ${Math.round(brg)} Grad, ${cardinal(brg)}` : 'Richtung zum Ziel unbekannt'}
          />
        </div>
        {message && <p class={nearTarget ? 'nav-near' : 'nav-hint'}>{message}</p>}
        {showHint && <p class="nav-cachehint">{target.hint}</p>}
        <LocationStatus position={position} />
      </main>

      {choose && target.cache && (
        <ChoiceDialog
          title="Ziel auswählen"
          value={waypoint ?? ''}
          options={[{ value: '', label: target.cache.name }, ...destinations.map((w) => ({ value: w.code, label: w.name }))]}
          onSelect={(w) => {
            setChoose(false);
            onSelectTarget!(w || undefined);
          }}
          onClose={() => setChoose(false)}
        />
      )}
    </div>
  );
}
