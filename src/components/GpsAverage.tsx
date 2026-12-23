import { useEffect, useState } from 'preact/hooks';
import { formatCoordsDot } from '../format';
import type { LatLon } from '../geo';
import { averagePosition, type Sample } from '../gpsAverage';
import { useWakeLock } from '../hooks/useWakeLock';
import { Dialog } from './Dialog';

/** GPS-Mittelung wie in c:geo: Handy liegen lassen, die Messungen werden gemittelt. */
export function GpsAverage({ onUse, onClose }: { onUse: (p: LatLon) => void; onClose: () => void }) {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  // Ohne Display hält iOS das GPS an
  useWakeLock();

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setError('Dieses Gerät liefert keinen Standort.');
      return;
    }
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        // Dieselbe Messung kommt manchmal doppelt
        if (p.timestamp === last) return;
        last = p.timestamp;
        setError('');
        setSamples((s) => [...s, { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }]);
      },
      (e) => setError(e.code === e.PERMISSION_DENIED ? 'Kein Standortzugriff.' : 'GPS-Position nicht verfügbar.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - start) / 1000)), 1000);
    return () => {
      navigator.geolocation.clearWatch(id);
      clearInterval(timer);
    };
  }, []);

  const avg = averagePosition(samples);
  const last = samples[samples.length - 1];
  return (
    <Dialog
      title="GPS-Mittelung"
      onClose={onClose}
      actions={
        <>
          <button class="text-btn" onClick={onClose}>Abbrechen</button>
          <button class="text-btn" disabled={!avg} onClick={() => avg && onUse({ lat: avg.lat, lon: avg.lon })}>Übernehmen</button>
        </>
      }
    >
      <p class="muted">Handy ruhig hinlegen, am besten ein bis zwei Minuten. Die App dabei offen lassen.</p>
      {error && <p class="status-error">{error}</p>}
      {!avg && !error && <p>Warte auf GPS …</p>}
      {avg && (
        <dl class="info info-dialog">
          <dt>Ergebnis</dt>
          <dd><b>{formatCoordsDot(avg.lat, avg.lon)}</b></dd>
          <dt>Messungen</dt>
          <dd>{samples.length} in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} min</dd>
          <dt>Streuung</dt>
          <dd>{avg.spread.toFixed(1).replace('.', ',')} m</dd>
          <dt>Genauigkeit</dt>
          <dd>zuletzt ± {Math.round(last.accuracy)} m</dd>
        </dl>
      )}
    </Dialog>
  );
}
