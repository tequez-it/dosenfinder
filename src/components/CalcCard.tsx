import { useEffect, useState } from 'preact/hooks';
import type { CalcCoordDef, CalcCoordResult, CalcPoint, Projection } from '../formula/calcCoords';
import { cellInput, cellText, fromCells, toCells } from '../formula/guided';
import { formatCoords } from '../format';
import { distance, formatDistance, type LatLon } from '../geo';
import { IconButton } from './Header';

interface Props {
  def: CalcCoordDef;
  result: CalcCoordResult;
  pos: LatLon | null;
  /** Nummern der Kombinationen, die es schon als Wegpunkt gibt → Code des Wegpunkts */
  waypoints: Map<number, string>;
  onChange: (change: Partial<CalcCoordDef>) => void;
  onRemove: () => void;
  onSave: (points: CalcPoint[]) => void;
  onSetCache: (p: LatLon) => void;
  onNavigate: (waypoint: string) => void;
  onShowMap: (points: CalcPoint[]) => void;
}

/** So viele Ergebnisse stehen sofort da, der Rest erst auf Wunsch */
const SHOWN = 8;

/** Eine berechnete Koordinate: Formel (frei oder Stelle für Stelle), Projektion und Ergebnisse. */
export function CalcCard({ def: d, result: r, pos, waypoints, onChange, onRemove, onSave, onSetCache, onNavigate, onShowMap }: Props) {
  const [guided, setGuided] = useState(false);
  const [all, setAll] = useState(false);
  const canGuide = toCells(d.lat, 2) !== null && toCells(d.lon, 3) !== null;
  const points = all ? r.points : r.points.slice(0, SHOWN);
  const hemi = (kind: 'lat' | 'lon') =>
    kind === 'lat' ? (
      <button class="hemi" onClick={() => onChange({ latHemi: d.latHemi === 'N' ? 'S' : 'N' })} aria-label="Nord/Süd wechseln">{d.latHemi}</button>
    ) : (
      <button class="hemi" onClick={() => onChange({ lonHemi: d.lonHemi === 'E' ? 'W' : 'E' })} aria-label="Ost/West wechseln">{d.lonHemi}</button>
    );
  const free = (kind: 'lat' | 'lon') => (
    <input
      class="field coords-input"
      value={d[kind]}
      onInput={(e) => onChange({ [kind]: (e.target as HTMLInputElement).value })}
      autocapitalize="characters"
      autocomplete="off"
      autocorrect="off"
      spellcheck={false}
      aria-label={kind === 'lat' ? 'Breite (Formel)' : 'Länge (Formel)'}
    />
  );

  return (
    <div class="calc-card">
      <div class="calc-head">
        <input class="field calc-name" value={d.name} onInput={(e) => onChange({ name: (e.target as HTMLInputElement).value })} aria-label="Name" />
        <IconButton icon="trash" label="Berechnete Koordinate löschen" onClick={onRemove} />
      </div>

      <div class="segmented calc-mode">
        <button class={guided ? '' : 'seg-on'} onClick={() => setGuided(false)}>Frei</button>
        <button class={guided ? 'seg-on' : ''} onClick={() => setGuided(true)}>Geführt</button>
      </div>
      {guided && !canGuide && <p class="muted coords-msg">Diese Formel passt nicht in einzelne Stellen, z. B. weil eine Klammer mehrere Stellen ergibt. Bitte frei bearbeiten.</p>}
      {guided && canGuide ? (
        <>
          <p class="muted coords-msg">Auf eine Stelle tippen und Ziffer, Variable oder Formel eingeben.</p>
          <GuidedRow hemi={hemi('lat')} degDigits={2} text={d.lat} onChange={(lat) => onChange({ lat })} label="Breite" />
          <GuidedRow hemi={hemi('lon')} degDigits={3} text={d.lon} onChange={(lon) => onChange({ lon })} label="Länge" />
        </>
      ) : (
        <>
          <div class="calc-line">{hemi('lat')}{free('lat')}</div>
          <div class="calc-line">{hemi('lon')}{free('lon')}</div>
        </>
      )}

      <ProjectionRow value={d.projection} onChange={(projection) => onChange({ projection })} />

      {r.error && <p class="status-error coords-msg">{r.error}</p>}
      {r.missing.length > 0 && <p class="muted coords-msg">Es fehlen noch: {r.missing.join(', ')}</p>}
      {r.points.some((p) => p.padded) && <p class="muted coords-msg">Dezimalen hatten weniger als drei Stellen – vorne wurden Nullen ergänzt.</p>}
      {r.skipped > 0 && <p class="muted coords-msg">{r.skipped === 1 ? '1 Kombination ergibt' : `${r.skipped} Kombinationen ergeben`} keine gültige Koordinate.</p>}

      {r.points.length > 1 && (
        <div class="calc-all">
          <b>{r.points.length} mögliche Punkte</b>
          <button class="text-btn" onClick={() => onShowMap(r.points)}>Auf Karte anzeigen</button>
          <button class="text-btn" onClick={() => onSave(r.points)}>Wegpunkte erzeugen</button>
        </div>
      )}
      {points.map((p) => {
        const wp = waypoints.get(p.index);
        return (
          <div class="calc-result" key={p.index}>
            <div>
              {p.label && <span class="muted">{p.label}: </span>}
              <b>{formatCoords(p.lat, p.lon)}</b>
              {pos && <span class="muted"> · {formatDistance(distance(pos, p))}</span>}
            </div>
            <div class="calc-actions">
              <button class="text-btn" onClick={() => onSave([p])}>Als Wegpunkt</button>
              {r.points.length === 1 && <button class="text-btn" onClick={() => onSetCache(p)}>Als Cache-Koordinaten</button>}
              {r.points.length === 1 && <button class="text-btn" onClick={() => onShowMap([p])}>Karte</button>}
              {wp && <button class="text-btn" onClick={() => onNavigate(wp)}>Kompass</button>}
            </div>
          </div>
        );
      })}
      {r.points.length > points.length && <button class="text-btn" onClick={() => setAll(true)}>Alle {r.points.length} zeigen</button>}
    </div>
  );
}

/** Eine Hälfte der Koordinate als Reihe von Stellen; die gewählte Stelle wird darunter bearbeitet */
function GuidedRow(props: { hemi: preact.ComponentChildren; degDigits: 2 | 3; text: string; label: string; onChange: (text: string) => void }) {
  const { hemi, degDigits, text, label, onChange } = props;
  // Eigene Kopie, damit halb getippte Formeln ("(A+") die Reihe nicht zerlegen
  const [cells, setCells] = useState(() => toCells(text, degDigits)!);
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    if (fromCells(cells, degDigits) === text) return;
    const next = toCells(text, degDigits);
    if (next) setCells(next);
  }, [text]);

  const select = (i: number) => {
    setOpen(i);
    setDraft(cellInput(cells[i]));
  };
  const edit = (v: string) => {
    setDraft(v);
    const cell = cellText(v);
    const next = cells.map((c, i) => (i === open ? cell : c));
    // Nur vollständige Eingaben übernehmen, bei offenen Klammern noch warten
    const t = fromCells(next, degDigits);
    if (!toCells(t, degDigits)) return;
    setCells(next);
    onChange(t);
    // Eine Ziffer ist fertig: gleich weiter zur nächsten Stelle
    if (/^\d$/.test(v.trim()) && open !== null && open < cells.length - 1) {
      setOpen(open + 1);
      setDraft(cellInput(cells[open + 1]));
    }
  };

  return (
    <div class="guided">
      <div class="guided-row">
        {hemi}
        {cells.map((c, i) => (
          <>
            {i === degDigits && <span class="guided-sep">°</span>}
            {i === degDigits + 2 && <span class="guided-sep">.</span>}
            <button class={`guided-cell ${/^\d$/.test(c) ? '' : 'guided-formula'} ${open === i ? 'on' : ''}`} aria-label={`${label}, Stelle ${i + 1}: ${c}`} onClick={() => select(i)}>
              {cellInput(c)}
            </button>
          </>
        ))}
      </div>
      {open !== null && (
        <div class="calc-line">
          <span class="muted guided-label">{label}, Stelle {open + 1}</span>
          <input
            key={open}
            class="field coords-input"
            value={draft}
            autofocus
            ref={(el) => {
              if (el && document.activeElement !== el) {
                el.focus({ preventScroll: true });
                el.select();
              }
            }}
            autocapitalize="characters"
            autocomplete="off"
            autocorrect="off"
            spellcheck={false}
            aria-label="Wert der Stelle"
            onInput={(e) => edit((e.target as HTMLInputElement).value)}
          />
          <IconButton icon="check" label="Fertig" onClick={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}

const PROJECTIONS = { none: 'Keine Projektion', bearing: 'Peilung', offset: 'Verschiebung' } as const;

function ProjectionRow({ value, onChange }: { value?: Projection; onChange: (p: Projection | undefined) => void }) {
  const kind = value?.kind ?? 'none';
  const field = (key: 'a' | 'b', placeholder: string, label: string, unit: string) => (
    <div class="calc-line">
      <span class="muted guided-label">{label}</span>
      <input class="field coords-input" value={value![key]} placeholder={placeholder} aria-label={label} autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck={false} onInput={(e) => onChange({ ...value!, [key]: (e.target as HTMLInputElement).value })} />
      <span class="coords-unit">{unit}</span>
    </div>
  );
  return (
    <>
      <select
        class="calc-projection"
        value={kind}
        aria-label="Projektion"
        onChange={(e) => {
          const k = (e.target as HTMLSelectElement).value as keyof typeof PROJECTIONS;
          onChange(k === 'none' ? undefined : { kind: k, a: '', b: '' });
        }}
      >
        {Object.entries(PROJECTIONS).map(([k, l]) => <option value={k}>{l}</option>)}
      </select>
      {kind === 'bearing' && (
        <>
          {field('a', 'z. B. A*10', 'Richtung', '°')}
          {field('b', 'z. B. B+C', 'Entfernung', 'm')}
        </>
      )}
      {kind === 'offset' && (
        <>
          {field('a', 'z. B. A+23', 'Breite', '′/1000')}
          {field('b', 'z. B. -B', 'Länge', '′/1000')}
        </>
      )}
    </>
  );
}
