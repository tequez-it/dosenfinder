import { useState } from 'preact/hooks';
import { coordsFromText, pasteText } from '../clipboard';
import { formatCoords, parseCoords } from '../format';
import { offset, project, type LatLon } from '../geo';
import { Icon, type IconName } from '../icons/Icon';
import { GpsAverage } from './GpsAverage';
import { LazyMapPicker } from './LazyMapPicker';

export interface BasePoint extends LatLon {
  label: string;
}

interface Props {
  /** Startwert im Eingabefeld */
  initial: LatLon | null;
  /** Bezugspunkte für Projektion und Karte, z. B. Listing-Koordinaten und Wegpunkte */
  bases: BasePoint[];
  /** eigener Standort, falls bekannt */
  pos: LatLon | null;
  saveLabel?: string;
  onSave: (c: LatLon) => void;
  onCancel: () => void;
}

type Mode = 'input' | 'bearing' | 'offset';
const UNITS = { m: 1, km: 1000, ft: 0.3048 };

/**
 * Koordinaten festlegen wie in c:geo: eintippen (alle üblichen Schreibweisen), einfügen,
 * auf der Karte wählen, GPS mitteln oder von einem Punkt aus peilen bzw. verschieben.
 */
export function CoordsEditor({ initial, bases, pos, saveLabel = 'Speichern', onSave, onCancel }: Props) {
  const [mode, setMode] = useState<Mode>('input');
  const [text, setText] = useState(initial ? formatCoords(initial.lat, initial.lon) : '');
  const [message, setMessage] = useState('');
  const [overlay, setOverlay] = useState<'map' | 'gps' | null>(null);
  // Der eigene Standort steht als letzter Bezugspunkt zur Wahl
  const points: BasePoint[] = pos ? [...bases, { ...pos, label: 'Mein Standort' }] : bases;
  const [from, setFrom] = useState(0);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [unit, setUnit] = useState<keyof typeof UNITS>('m');

  const base = points[from] ?? points[0];
  const num = (s: string) => (/^\s*[-+]?\d+(?:[.,]\d+)?\s*$/.test(s) ? Number(s.replace(',', '.')) : NaN);
  const parsed = parseCoords(text);
  const calculate = (): LatLon | null => {
    if (mode === 'input') return parsed;
    if (!base) return null;
    if (mode === 'offset') {
      const [x, y] = [a.trim() ? num(a) : 0, b.trim() ? num(b) : 0];
      return (a.trim() || b.trim()) && Number.isFinite(x) && Number.isFinite(y) ? offset(base, x, y) : null;
    }
    const [brg, dist] = [num(a), num(b) * UNITS[unit]];
    return brg >= 0 && brg <= 360 && dist >= 0 && dist < 1e6 ? project(base, brg, dist) : null;
  };
  const result = calculate();

  const take = (p: LatLon) => {
    setMode('input');
    setText(formatCoords(p.lat, p.lon));
    setMessage('');
    setOverlay(null);
  };
  const paste = async () => {
    const t = await pasteText();
    const c = t && coordsFromText(t);
    if (c) take(c);
    else setMessage(t ? 'In der Zwischenablage ist keine Koordinate.' : 'Zwischenablage nicht lesbar. Lange ins Feld tippen und „Einsetzen“ wählen.');
  };
  const quick = (icon: IconName, label: string, onClick: () => void) => (
    <button class="quick-btn" onClick={onClick}><Icon name={icon} size={20} />{label}</button>
  );
  const start = parsed ?? base ?? pos;

  return (
    <div class="coords-editor" data-editing>
      <div class="segmented">
        {([['input', 'Eingeben'], ['bearing', 'Peilung'], ['offset', 'Verschiebung']] as const).map(([m, label]) => (
          <button
            class={mode === m ? 'seg-on' : ''}
            onClick={() => {
              setMode(m);
              setA('');
              setB('');
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'input' ? (
        <>
          <input
            class="field coords-input"
            value={text}
            placeholder="N 50° 59.123 E 010° 01.456"
            autocapitalize="characters"
            autocomplete="off"
            spellcheck={false}
            onInput={(e) => {
              setText((e.target as HTMLInputElement).value);
              setMessage('');
            }}
            aria-label="Koordinaten"
          />
          <div class="quick-grid">
            {quick('copy', 'Einfügen', () => void paste())}
            {start && quick('map', 'Karte', () => setOverlay('map'))}
            {pos && quick('locate', 'Mein Standort', () => take(pos))}
            {quick('target', 'GPS mitteln', () => setOverlay('gps'))}
            {bases.slice(0, 1).map((p) => quick('reset', p.label, () => take(p)))}
          </div>
          {message && <p class="status-error coords-msg">{message}</p>}
          {text.trim() && !parsed && <p class="status-error coords-msg">Koordinaten nicht erkannt. Möglich sind z. B. N 50° 59.123 E 010° 01.456, 50.98538, 10.02427 oder 32U 571894 5648698.</p>}
        </>
      ) : !base ? (
        <p class="muted coords-msg">Dafür wird dein Standort gebraucht. Suche GPS-Position …</p>
      ) : (
        <>
          <div class="coords-row">
            <span class="filter-label-wide">Von</span>
            <select value={points.indexOf(base)} onChange={(e) => setFrom(Number((e.target as HTMLSelectElement).value))} aria-label="Ausgangspunkt">
              {points.map((p, i) => <option value={i}>{p.label}</option>)}
            </select>
          </div>
          <div class="coords-row">
            <span class="filter-label-wide">{mode === 'bearing' ? 'Richtung' : 'Breite'}</span>
            <input
              class="field"
              inputMode={mode === 'bearing' ? 'decimal' : 'text'}
              value={a}
              placeholder={mode === 'bearing' ? 'z. B. 245' : 'z. B. 123 oder -45'}
              onInput={(e) => setA((e.target as HTMLInputElement).value)}
              aria-label={mode === 'bearing' ? 'Richtung in Grad' : 'Verschiebung Breite'}
            />
            <span class="coords-unit">{mode === 'bearing' ? '°' : "′/1000"}</span>
          </div>
          <div class="coords-row">
            <span class="filter-label-wide">{mode === 'bearing' ? 'Entfernung' : 'Länge'}</span>
            <input
              class="field"
              inputMode={mode === 'bearing' ? 'decimal' : 'text'}
              value={b}
              placeholder={mode === 'bearing' ? 'z. B. 120' : 'z. B. -30'}
              onInput={(e) => setB((e.target as HTMLInputElement).value)}
              aria-label={mode === 'bearing' ? 'Entfernung' : 'Verschiebung Länge'}
            />
            {mode === 'bearing' ? (
              <select class="coords-unit" value={unit} onChange={(e) => setUnit((e.target as HTMLSelectElement).value as keyof typeof UNITS)} aria-label="Einheit">
                <option value="m">m</option>
                <option value="km">km</option>
                <option value="ft">Fuß</option>
              </select>
            ) : (
              <span class="coords-unit">′/1000</span>
            )}
          </div>
          {mode === 'offset' && <p class="muted coords-msg">In Tausendstel-Minuten: 123 macht aus 59.100 die 59.223. Minus heißt Süden oder Westen.</p>}
        </>
      )}

      {result && <p class="coords-msg">Ergebnis: <b>{formatCoords(result.lat, result.lon)}</b></p>}

      <div class="detail-actions coords-actions">
        <button class="secondary-btn" onClick={onCancel}>Abbrechen</button>
        <button class="primary-btn" disabled={!result} onClick={() => result && onSave(result)}>{saveLabel}</button>
      </div>

      {overlay === 'map' && start && <LazyMapPicker start={start} marker={bases[0]} pos={pos} onPick={take} onClose={() => setOverlay(null)} />}
      {overlay === 'gps' && <GpsAverage onUse={take} onClose={() => setOverlay(null)} />}
    </div>
  );
}
