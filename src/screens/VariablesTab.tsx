import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { resolveVariables, FUNCTION_HELP, asString } from '../formula/formula';
import { evaluateCalcCoord, recalcWaypoints, type CalcCoordDef, type CalcPoint } from '../formula/calcCoords';
import { findCoordFormulas, findVariableFormulas } from '../formula/scan';
import { savePuzzleData, setCorrectedCoords } from '../db';
import { CalcCard } from '../components/CalcCard';
import { Dialog } from '../components/Dialog';
import { formatCoords } from '../format';
import type { LatLon } from '../geo';
import { Icon } from '../icons/Icon';
import { listingText } from '../listing';
import { setPreview } from '../map/preview';
import { hashFor } from '../routes';
import type { CacheDetails, CacheSummary, UserData, Waypoint } from '../types';

interface Props {
  c: CacheSummary;
  d: CacheDetails | undefined;
  user: UserData;
  pos: LatLon | null;
  onChanged: () => void;
  onNavigate: (wp?: string) => void;
  onShowMap: () => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** "50° 59.123" aus einer Dezimal-Koordinate, als Startwert für eine berechnete Koordinate */
function partFromCoord(value: number, isLat: boolean): string {
  const f = formatCoords(isLat ? Math.abs(value) : 0, isLat ? 0 : Math.abs(value)); // "N 50° 59.123' E 010° 01.456'"
  const m = f.match(/^N (.+?)' E (.+?)'$/);
  return m ? (isLat ? m[1] : m[2]) : '';
}

/**
 * Reiter "Variablen" wie in c:geo: Rätsel-Variablen (Werte oder Formeln) und
 * berechnete Koordinaten, die sich aus den Variablen automatisch ergeben.
 */
export function VariablesTab({ c, d, user, pos, onChanged, onNavigate, onShowMap }: Props) {
  const [vars, setVars] = useState<Record<string, string>>(() => ({ ...(user.variables ?? {}) }));
  const [defs, setDefs] = useState<CalcCoordDef[]>(() => user.calcCoords ?? []);
  const [dialog, setDialog] = useState<'scan' | 'function' | null>(null);
  const section = useRef<HTMLElement>(null);
  /** Feld, in das „Funktion einfügen“ schreibt */
  const lastField = useRef<HTMLInputElement | null>(null);
  const [saved, setSaved] = useState('');

  const { results } = useMemo(() => resolveVariables(vars), [vars]);
  const calcResults = useMemo(() => defs.map((d) => evaluateCalcCoord(d, vars)), [defs, vars]);

  // Variablen, die in Koordinaten gebraucht werden, aber noch keine Zeile haben
  const neededMissing = useMemo(() => {
    const all = new Set(calcResults.flatMap((r) => r.neededVars));
    return [...all].filter((n) => !(n in vars)).sort();
  }, [calcResults, vars]);

  const persist = async (nextVars: Record<string, string>, nextDefs: CalcCoordDef[]) => {
    await savePuzzleData(c.code, { variables: nextVars, calcCoords: nextDefs }, (stored) => recalcWaypoints(stored, nextDefs, nextVars));
    onChanged();
  };

  // Automatisch speichern, kurz nachdem nichts mehr getippt wird
  const first = useRef(true);
  const pending = useRef<{ vars: Record<string, string>; defs: CalcCoordDef[] } | null>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { vars, defs };
    const t = setTimeout(() => {
      pending.current = null;
      void persist(vars, defs);
    }, 500);
    return () => clearTimeout(t);
  }, [vars, defs]);
  // Beim Verlassen des Reiters Ungespeichertes sofort sichern
  useEffect(
    () => () => {
      if (pending.current) void persist(pending.current.vars, pending.current.defs);
    },
    [],
  );

  const setVar = (name: string, value: string) => setVars((v) => ({ ...v, [name]: value }));
  const removeVar = (name: string) => {
    const next = { ...vars };
    delete next[name];
    setVars(next);
  };
  const addVar = () => {
    const free = ALPHABET.find((l) => !(l in vars));
    if (free) setVars((v) => ({ ...v, [free]: '' }));
  };

  const updateDef = (id: string, change: Partial<CalcCoordDef>) =>
    setDefs((ds) => ds.map((d) => (d.id === id ? { ...d, ...change } : d)));
  const addDef = () => {
    const next = [
      ...defs,
      {
        id: `C${Date.now().toString(36)}`,
        name: `Final${defs.length ? ` ${defs.length + 1}` : ''}`,
        latHemi: (c.lat < 0 ? 'S' : 'N') as 'N' | 'S',
        lat: partFromCoord(c.lat, true),
        lonHemi: (c.lon < 0 ? 'W' : 'E') as 'E' | 'W',
        lon: partFromCoord(c.lon, false),
      },
    ];
    setDefs(next);
  };
  const removeDef = (id: string) => {
    setDefs(defs.filter((d) => d.id !== id));
  };

  /**
   * Ergebnisse als Wegpunkte speichern. Ein eindeutiges Ergebnis rechnet sich später mit neu.
   * Mögliche Punkte aus einem Bereich ([:0-9]) bleiben fest, wie in c:geo: Steht die Variable
   * irgendwann fest, gibt es die anderen Kombinationen nicht mehr.
   */
  const saveAsWaypoints = async (def: CalcCoordDef, points: CalcPoint[], count: number) => {
    const p = def.projection;
    const comment = `${def.latHemi} ${def.lat} ${def.lonHemi} ${def.lon}${p ? `, ${p.kind === 'bearing' ? `Peilung ${p.a}°, ${p.b} m` : `Verschiebung ${p.a || 0} / ${p.b || 0}`}` : ''}`;
    await savePuzzleData(c.code, { variables: vars, calcCoords: defs }, (stored) => {
      const next = [...stored];
      for (const pt of points) {
        const fixed = count > 1;
        const code = fixed ? `EIGEN${def.id.toUpperCase()}P${pt.index}` : `EIGEN${Date.now().toString(36).toUpperCase()}`;
        const at = next.findIndex((w) => w.code === code || (w.calc?.defId === def.id && w.calc.index === pt.index));
        const wp: Waypoint = {
          code: at >= 0 ? next[at].code : code,
          name: count > 1 ? `${def.name} (${pt.label || pt.index + 1})` : def.name,
          type: at >= 0 ? next[at].type : /final/i.test(def.name) ? 'Final Location' : 'Reference Point',
          lat: pt.lat,
          lon: pt.lon,
          comment,
          own: true,
          ...(fixed ? {} : { calc: { defId: def.id, index: pt.index } }),
        };
        if (at >= 0) next[at] = wp;
        else next.push(wp);
      }
      return next;
    });
    setSaved(
      count === 1
        ? 'Wegpunkt gespeichert. Er rechnet sich bei geänderten Variablen neu.'
        : `${points.length === 1 ? 'Wegpunkt' : `${points.length} Wegpunkte`} gespeichert. Mögliche Punkte bleiben fest, auch wenn sich Variablen ändern.`,
    );
    onChanged();
  };

  const saveAsCacheCoords = async (p: LatLon) => {
    await setCorrectedCoords(c.code, p);
    setSaved('Cache-Koordinaten korrigiert.');
    onChanged();
  };

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const onFocus = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.matches('.var-input, .coords-input')) lastField.current = e.target;
    };
    el.addEventListener('focusin', onFocus);
    return () => el.removeEventListener('focusin', onFocus);
  }, []);

  const insertFunction = (f: { text: string; caret: number }) => {
    setDialog(null);
    const el = lastField.current;
    if (!el?.isConnected) {
      setSaved('Erst in das Feld tippen, in das die Funktion soll.');
      return;
    }
    const at = el.selectionStart ?? el.value.length;
    el.focus();
    el.setRangeText(f.text, at, el.selectionEnd ?? at, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    requestAnimationFrame(() => el.setSelectionRange(at + f.caret, at + f.caret));
  };

  const varNames = [...Object.keys(vars), ...neededMissing].sort();

  return (
    <section class="section section-first vars" ref={section}>
      <div class="quick-grid vars-tools">
        <button class="quick-btn" onClick={() => setDialog('scan')}><Icon name="scan" size={20} />Scanne Listing</button>
        <button class="quick-btn" onClick={() => setDialog('function')}><Icon name="func" size={20} />Funktion</button>
        <a class="quick-btn" href={hashFor({ name: 'tools', code: c.code })}><Icon name="puzzle" size={20} />Rätsel-Werkzeuge</a>
      </div>
      <h2>Variablen</h2>
      {varNames.length === 0 && <p class="muted">Noch keine Variablen. Werte, die du unterwegs ermittelst (z. B. „Anzahl Bänke“), hier eintragen.</p>}
      <ul class="var-list">
        {varNames.map((name) => {
          const r = results[name];
          const isNeeded = !(name in vars);
          return (
            <li class="var-row">
              <span class="var-name">{name}</span>
              <input
                class="field var-input"
                value={vars[name] ?? ''}
                placeholder={isNeeded ? 'wird gebraucht' : 'Wert oder Formel'}
                autocapitalize="characters"
                autocomplete="off"
                spellcheck={false}
                onInput={(e) => setVar(name, (e.target as HTMLInputElement).value)}
               
                aria-label={`Variable ${name}`}
              />
              <span class={`var-result ${r?.error ? 'status-error' : ''}`}>
                {r?.error ? '⚠' : r?.combinations ? `${r.combinations} Werte` : r?.value !== undefined && asString(r.value) !== (vars[name] ?? '').trim() ? `= ${asString(r.value)}` : ''}
              </span>
              {!isNeeded && (
                <button class="icon-btn var-del" onClick={() => removeVar(name)} aria-label={`Variable ${name} löschen`}>
                  ×
                </button>
              )}
              {r?.error && <div class="var-error status-error">{r.error}</div>}
            </li>
          );
        })}
      </ul>
      <button class="text-btn" onClick={addVar}>+ Variable</button>

      <h2>Berechnete Koordinaten</h2>
      {defs.length === 0 && (
        <p class="muted">
          Formel für das Final eingeben, z. B. N 50° 5A.B(C*2)7. Teile direkt hintereinander werden aneinandergehängt.
        </p>
      )}
      {defs.map((def, i) => {
        const r = calcResults[i];
        return (
          <CalcCard
            key={def.id}
            def={def}
            result={r}
            pos={pos}
            waypoints={
              new Map(
                user.ownWaypoints.flatMap((w) => {
                  const fixed = w.code.startsWith(`EIGEN${def.id.toUpperCase()}P`) && Number(w.code.split('P').pop());
                  return w.calc?.defId === def.id ? [[w.calc.index, w.code] as const] : typeof fixed === 'number' ? [[fixed, w.code] as const] : [];
                }),
              )
            }
            onChange={(change) => updateDef(def.id, change)}
            onRemove={() => removeDef(def.id)}
            onSave={(points) => void saveAsWaypoints(def, points, r.points.length)}
            onSetCache={(p) => void saveAsCacheCoords(p)}
            onNavigate={onNavigate}
            onShowMap={(points) => {
              setPreview(c.code, points.map((p) => ({ lat: p.lat, lon: p.lon, label: p.label || def.name })));
              onShowMap();
            }}
          />
        );
      })}
      <button class="text-btn" onClick={addDef}>+ Berechnete Koordinate</button>

      {saved && <p class="status status-ok">{saved}</p>}

      {dialog === 'function' && <FunctionDialog onSelect={insertFunction} onClose={() => setDialog(null)} />}
      {dialog === 'scan' && (
        <ScanDialog
          d={d}
          vars={vars}
          defs={defs}
          onAddVariable={(name, value) => setVar(name, value)}
          onAddDef={(f) => setDefs((ds) => [...ds, { ...f, id: `C${Date.now().toString(36)}${ds.length}`, name: ds.length ? `Koordinate ${ds.length + 1}` : 'Final' }])}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}

/** Auswahl aller Funktionen mit Beispiel; fügt sie ins zuletzt benutzte Feld ein */
function FunctionDialog({ onSelect, onClose }: { onSelect: (f: { text: string; caret: number }) => void; onClose: () => void }) {
  const insertOf = (name: string) => {
    if (name === '#') return { text: '##', caret: 1 };
    return /^\w+$/.test(name) && name !== '_' ? { text: `${name}()`, caret: name.length + 1 } : { text: name, caret: name.length };
  };
  return (
    <Dialog title="Funktion auswählen" onClose={onClose} actions={<button class="text-btn" onClick={onClose}>Schließen</button>}>
      <p class="muted">
        Rechnen mit + − * / % ^ und Klammern. Direkt hintereinander heißt aneinanderhängen: mit A=1, B=2 ist <code>AB</code> = 12. Dezimalen
        haben immer drei Stellen: ergibt <code>59.(A*B)</code> nur 8, wird daraus 59.008.
      </p>
      <div class="choices">
        {FUNCTION_HELP.flatMap((f) =>
          f.name.split(/ \/ |, /).map((name) => (
            <button class="choice" onClick={() => onSelect(insertOf(name))}>
              <code class="func-name">{name}</code>
              <span class="choice-main">
                {f.text}
                <span class="muted choice-small">{f.example}</span>
              </span>
            </button>
          )),
        )}
      </div>
    </Dialog>
  );
}

/** Formeln und Werte aus der Beschreibung übernehmen */
function ScanDialog(props: {
  d: CacheDetails | undefined;
  vars: Record<string, string>;
  defs: CalcCoordDef[];
  onAddVariable: (name: string, value: string) => void;
  onAddDef: (f: Omit<CalcCoordDef, 'id' | 'name'>) => void;
  onClose: () => void;
}) {
  const { d, vars, defs, onAddVariable, onAddDef, onClose } = props;
  const text = useMemo(() => listingText(d), [d]);
  const coords = useMemo(() => findCoordFormulas(text), [text]);
  const values = useMemo(() => findVariableFormulas(text), [text]);
  return (
    <Dialog title="Scanne Listing" onClose={onClose} actions={<button class="text-btn" onClick={onClose}>Fertig</button>}>
      {coords.length === 0 && values.length === 0 && <p>Kein Muster gefunden. Formeln, die nur als Bild in der Beschreibung stehen, kann die App nicht lesen.</p>}
      {coords.length > 0 && <h3 class="scan-title">Koordinaten-Formeln</h3>}
      {coords.map((f) => {
        const known = defs.some((x) => x.lat === f.lat && x.lon === f.lon);
        return (
          <button class="scan-item" disabled={known} onClick={() => onAddDef({ latHemi: f.latHemi, lat: f.lat, lonHemi: f.lonHemi, lon: f.lon })}>
            <span>{f.latHemi} {f.lat}<br />{f.lonHemi} {f.lon}</span>
            <Icon name={known ? 'check' : 'plus'} size={22} />
          </button>
        );
      })}
      {values.length > 0 && <h3 class="scan-title">Variablen</h3>}
      {values.map(({ name, value }) => {
        const known = vars[name] === value;
        return (
          <button class="scan-item" disabled={known} onClick={() => onAddVariable(name, value)}>
            <span>{name} = {value}{!known && vars[name] ? <span class="muted"> (jetzt {vars[name]})</span> : null}</span>
            <Icon name={known ? 'check' : 'plus'} size={22} />
          </button>
        );
      })}
    </Dialog>
  );
}
