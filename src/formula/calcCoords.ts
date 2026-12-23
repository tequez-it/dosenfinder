import {
  compile,
  FormulaError,
  MissingVariablesError,
  asNumber,
  asString,
  rangeVariables,
  resolveVariables,
  stripComments,
  type CompiledFormula,
  type VarLookup,
} from './formula';
import { offset, project } from '../geo';
import type { Waypoint } from '../types';

/**
 * Berechnete Koordinate (wie "berechnete Koordinaten" in c:geo):
 * Breite und Länge werden getrennt eingegeben, jeweils "Grad° Minuten.Dezimalen",
 * wobei jeder Teil eine Formel sein darf, z. B.  N  50° 5A.B(C*2)7
 * Mehrere Teile direkt hintereinander werden aneinandergehängt.
 *
 * Die Dezimalen sind immer drei Stellen. Kommt weniger heraus, werden wie in
 * c:geo vorne Nullen ergänzt: 59.(A*B) mit A=2, B=4 ist 59.008, nicht 59.800.
 */
export interface CalcCoordDef {
  id: string;
  name: string;
  latHemi: 'N' | 'S';
  lat: string;
  lonHemi: 'E' | 'W';
  lon: string;
  /** Danach von diesem Punkt aus peilen oder verschieben (seit 0.11) */
  projection?: Projection;
}

/**
 * bearing: Richtung in Grad (a) und Entfernung in Metern (b)
 * offset:  Breite (a) und Länge (b) in Tausendstel-Minuten, wie in c:geo
 * Beide Felder sind Formeln.
 */
export interface Projection {
  kind: 'bearing' | 'offset';
  a: string;
  b: string;
}

export interface CalcPoint {
  lat: number;
  lon: number;
  /** Nummer der Kombination – bleibt gleich, auch wenn andere Kombinationen ungültig sind */
  index: number;
  /** Werte der Variablen mit Bereich, z. B. "C=3" */
  label: string;
  /** Dezimalen hatten weniger als drei Stellen, vorne wurden Nullen ergänzt */
  padded: boolean;
}

export interface CalcCoordResult {
  /** alle Ergebnisse (mehrere bei Bereichen wie [:1-3]) */
  points: CalcPoint[];
  neededVars: string[];
  missing: string[];
  /** Kombinationen ohne gültige Koordinate (z. B. 63 Minuten) */
  skipped: number;
  error?: string;
}

interface PartFormulas {
  deg: CompiledFormula;
  min: CompiledFormula;
  frac: CompiledFormula | null;
}

/** "50° 5A.B(C*2)7" → Grad-, Minuten- und Dezimal-Formel */
export function splitCoordPart(text: string): { deg: string; min: string; frac: string | null } {
  const s = stripComments(text.replace(/[′'’]/g, '')).trim();
  let degPart: string;
  let rest: string;
  const degIdx = s.indexOf('°');
  if (degIdx >= 0) {
    degPart = s.slice(0, degIdx);
    rest = s.slice(degIdx + 1);
  } else {
    const m = s.match(/^(\S+)\s+(.+)$/);
    if (!m) throw new FormulaError('Grad und Minuten trennen (° oder Leerzeichen)');
    degPart = m[1];
    rest = m[2];
  }
  rest = rest.trim();
  // Dezimalpunkt der Minuten: der letzte Punkt außerhalb von Klammern/Text
  let depth = 0;
  let quote = '';
  let dot = -1;
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === "'" || c === '"') quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if ((c === '.' || c === ',') && depth === 0) dot = i;
  }
  if (!degPart.trim() || !rest) throw new FormulaError('Grad oder Minuten fehlen');
  return {
    deg: degPart.trim(),
    min: (dot >= 0 ? rest.slice(0, dot) : rest).trim(),
    frac: dot >= 0 ? rest.slice(dot + 1).trim() : null,
  };
}

function compilePart(text: string): PartFormulas {
  const p = splitCoordPart(text);
  return { deg: compile(p.deg), min: compile(p.min), frac: p.frac ? compile(p.frac) : null };
}

/** Ziffern aus einem Formelergebnis; erlaubt nur Ziffern (keine Kommastellen) */
function digits(v: string, what: string): string {
  const s = v.trim();
  if (!/^\d+$/.test(s)) throw new FormulaError(`${what} ergibt „${s}“ – erwartet werden nur Ziffern`);
  return s;
}

const MAX_POINTS = 100;

/** "12,5" als Zahl mit Komma lesen; Kommas in Funktionen und Bereichen bleiben */
const decimalComma = (s: string) => (/^\s*-?\d+,\d+\s*$/.test(s) ? s.replace(',', '.') : s);

/**
 * vars: Definitionen der Variablen (dann werden auch Bereiche in Variablen
 * durchgerechnet) oder eine fertige Nachschlage-Funktion.
 */
export function evaluateCalcCoord(
  def: Pick<CalcCoordDef, 'latHemi' | 'lat' | 'lonHemi' | 'lon' | 'projection'>,
  vars: VarLookup | Record<string, string>,
): CalcCoordResult {
  const fail = (error: string, neededVars: string[] = []): CalcCoordResult => ({ points: [], neededVars, missing: [], skipped: 0, error });
  let lat: PartFormulas;
  let lon: PartFormulas;
  const proj = def.projection;
  let projA: CompiledFormula | null = null;
  let projB: CompiledFormula | null = null;
  try {
    lat = compilePart(def.lat);
    lon = compilePart(def.lon);
    if (proj) {
      const names = proj.kind === 'bearing' ? ['Richtung', 'Entfernung'] : ['Verschiebung Breite', 'Verschiebung Länge'];
      // Leer heißt bei der Verschiebung „nicht verschieben“, bei der Peilung fehlt noch etwas
      const field = (text: string, name: string) => {
        if (!text.trim() && proj.kind === 'bearing') throw new FormulaError(`${name} fehlt`);
        try {
          return compile(text.trim() ? decimalComma(text) : '0');
        } catch (e) {
          throw new FormulaError(`${name}: ${(e as Error).message}`);
        }
      };
      projA = field(proj.a, names[0]);
      projB = field(proj.b, names[1]);
    }
  } catch (e) {
    return fail((e as Error).message);
  }
  const formulas = [lat.deg, lat.min, lat.frac, lon.deg, lon.min, lon.frac, projA, projB].filter((f): f is CompiledFormula => f !== null);
  const neededVars = [...new Set(formulas.flatMap((f) => f.neededVars))].sort();
  const defs = typeof vars === 'function' ? null : vars;
  const baseLookup = typeof vars === 'function' ? vars : resolveVariables(vars).lookup;
  const missing = neededVars.filter((n) => {
    try {
      return baseLookup(n) === undefined;
    } catch {
      return false;
    }
  });
  if (missing.length) return { points: [], neededVars, missing, skipped: 0 };

  const ranges = defs ? rangeVariables(defs, neededVars) : [];
  const direct = formulas.reduce((n, f) => n * f.combinations, 1);
  const total = ranges.reduce((n, r) => n * r.combinations, direct);
  if (total > MAX_POINTS) return fail(`Zu viele Kombinationen (${total}, höchstens ${MAX_POINTS})`, neededVars);

  const calc = (p: PartFormulas, idx: Map<CompiledFormula, number>, lookup: VarLookup, maxDeg: number, label: string) => {
    const deg = Number(digits(asString(p.deg.evaluate(lookup, idx.get(p.deg))), `${label} Grad`));
    const minValue = p.min.evaluate(lookup, idx.get(p.min));
    let min: number;
    let padded = false;
    if (p.frac) {
      const frac = digits(asString(p.frac.evaluate(lookup, idx.get(p.frac))), `${label} Minuten-Dezimalen`);
      padded = frac.length < 3;
      min = Number(`${digits(asString(minValue), `${label} Minuten`)}.${frac.padStart(3, '0')}`);
    } else {
      // Ohne Punkt in der Formel darf das Ergebnis selbst Kommastellen haben, z. B. A/100
      min = asNumber(minValue);
    }
    if (deg > maxDeg) throw new FormulaError(`${label}: ${deg}° ist zu groß`);
    if (min < 0) throw new FormulaError(`${label}: Minuten sind negativ`);
    if (min >= 60) throw new FormulaError(`${label}: ${min}' Minuten ist zu groß (unter 60)`);
    return { value: deg + min / 60, padded };
  };

  const points: CalcPoint[] = [];
  let skipped = 0;
  let firstError = '';
  for (let i = 0; i < total; i++) {
    // Kombinations-Nummer auf die einzelnen Formeln und Variablen verteilen
    const idx = new Map<CompiledFormula, number>();
    let div = 1;
    for (const f of formulas) {
      idx.set(f, Math.floor(i / div) % f.combinations);
      div *= f.combinations;
    }
    const rangeIdx: Record<string, number> = {};
    for (const r of ranges) {
      rangeIdx[r.name] = Math.floor(i / div) % r.combinations;
      div *= r.combinations;
    }
    try {
      const lookup = ranges.length ? resolveVariables(defs!, rangeIdx).lookup : baseLookup;
      const la = calc(lat, idx, lookup, 90, 'Breite');
      const lo = calc(lon, idx, lookup, 180, 'Länge');
      if (la.value > 90 || lo.value > 180) throw new FormulaError('Koordinate außerhalb des gültigen Bereichs');
      let at = { lat: la.value * (def.latHemi === 'S' ? -1 : 1), lon: lo.value * (def.lonHemi === 'W' ? -1 : 1) };
      if (projA && projB) {
        const a = asNumber(projA.evaluate(lookup, idx.get(projA)));
        const b = asNumber(projB.evaluate(lookup, idx.get(projB)));
        if (proj!.kind === 'bearing' && (b < 0 || b > 1e6)) throw new FormulaError(`Entfernung ${b} m ist nicht möglich`);
        at = proj!.kind === 'bearing' ? project(at, a, b) : offset(at, a, b);
      }
      points.push({
        ...at,
        index: i,
        label: ranges.map((r) => `${r.name}=${asString(lookup(r.name)!)}`).join(', '),
        padded: la.padded || lo.padded,
      });
    } catch (e) {
      if (e instanceof MissingVariablesError) return { points: [], neededVars, missing: e.names, skipped: 0 };
      skipped++;
      firstError ||= (e as Error).message;
    }
  }
  if (!points.length) return fail(total > 1 ? `Keine der ${total} Kombinationen ergibt eine gültige Koordinate. ${firstError}` : firstError, neededVars);
  return { points, neededVars, missing: [], skipped };
}

/**
 * Berechnete Wegpunkte an die aktuellen Variablen anpassen (wie c:geo).
 * keepOnError: Lässt sich die Formel gerade nicht ausrechnen, bleiben die alten Koordinaten stehen.
 */
export function recalcWaypoints(own: Waypoint[], defs: CalcCoordDef[], variables: Record<string, string>, keepOnError = false): Waypoint[] {
  return own.map((w) => {
    if (!w.calc) return w;
    const def = defs.find((d) => d.id === w.calc!.defId);
    if (!def) return w;
    const p = evaluateCalcCoord(def, variables).points.find((x) => x.index === w.calc!.index);
    if (p) return { ...w, lat: p.lat, lon: p.lon };
    return keepOnError ? w : { ...w, lat: null, lon: null };
  });
}
