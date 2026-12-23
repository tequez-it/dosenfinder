import type { CalcCoordDef } from './calcCoords';
import { compile } from './formula';

/*
 * Sucht Formeln in der Beschreibung (wie "Scanne Listing" in c:geo):
 *   N 50° 5A.B(C+1)7  E 010° 0D.EFG   → berechnete Koordinate
 *   A = (B+C)*2                        → Variable
 */
export type FoundFormula = Pick<CalcCoordDef, 'latHemi' | 'lat' | 'lonHemi' | 'lon'> & { text: string };

// Klammer mit höchstens einer weiteren Ebene darin
const GROUP = String.raw`\((?:[^()\n]|\([^()\n]*\)){1,60}\)|\[[^\[\]\n]{1,60}\]|\{[^{}\n]{1,60}\}`;
// Ziffer, einzelner Buchstabe (kein Wort) oder Klammer
const LETTER = String.raw`[A-Z](?![a-zäöüß]|[A-ZÄÖÜ]{5})`;
const ITEM = String.raw`(?:${GROUP}|\d|${LETTER}|(?<=[\dA-Z)\]}])[a-z](?![A-Za-zäöüß]))`;
const OP = String.raw`\s*[-+*/×·:÷–−]\s*(?=[\dA-Z(\[{])`;
const EXPR = String.raw`(?:${ITEM}(?:(?:${OP}|[ \u00a0]?)${ITEM})*)`;
// Kleingeschriebene Variablen nur ohne Leerzeichen dazwischen, sonst zählen Wörter wie „m“ mit
const ITEM_LOW = String.raw`(?:${GROUP}|\d|[a-z](?![a-zäöüß]{3}))`;
const EXPR_LOW = String.raw`(?:${ITEM_LOW}(?:(?:\s*[-+*/×·:÷–−]\s*)?${ITEM_LOW})*)`;
const half = (hemi: string, expr: string, sep: string) => String.raw`(${hemi})\s*(${expr})\s*${sep}\s*(${expr})\s*[.,]\s*(${expr})\s*['′’´]?`;
// Zwischen Breite und Länge darf etwas Text oder ein Zeilenumbruch stehen
const pair = (expr: string, sep: string) => new RegExp(`(?<![A-Za-zÄÖÜäöüß])${half('[NS]', expr, sep)}[\\s\\S]{0,40}?(?<![A-Za-zÄÖÜäöüß])${half('[EWO]', expr, sep)}`, 'g');
const PATTERNS = () => [pair(EXPR, '(?:[°º˚]|\\s)'), pair(EXPR_LOW, '[°º˚]')];

/** Schreibweisen aus Beschreibungen in die der Formeln übersetzen */
export function tidyFormula(s: string): string {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[{[](?!:)/g, '(')
    .replace(/[}\]]/g, (c, i: number, all: string) => (c === ']' && all.slice(0, i).lastIndexOf('[:') > all.slice(0, i).lastIndexOf('(') ? c : ')'))
    .replace(/[×·]/g, '*')
    .replace(/[÷:](?!\s*[\d,-]+\])/g, '/')
    .replace(/[–−]/g, '-')
    // 3x4 oder (A x B) meint malnehmen
    .replace(/(?<=[\dA-Z)]\s*)x(?=\s*[\dA-Z(])/g, '*')
    .replace(/\s+/g, '')
    .trim();
}

const compiles = (f: string) => {
  try {
    return compile(f);
  } catch {
    return null;
  }
};

export function findCoordFormulas(text: string): FoundFormula[] {
  const out: FoundFormula[] = [];
  for (const m of PATTERNS().flatMap((re) => [...text.matchAll(re)])) {
    const [d1, m1, f1, d2, m2, f2] = [m[2], m[3], m[4], m[6], m[7], m[8]].map(tidyFormula);
    const parts = [d1, m1, f1, d2, m2, f2].map(compiles);
    if (parts.some((p) => p === null)) continue;
    // Ohne Variable ist es eine gewöhnliche Koordinate – die findet schon der Reiter „Wegpunkte“
    if (!parts.some((p) => p!.neededVars.length > 0) && !/[()+*/-]/.test([d1, m1, f1, d2, m2, f2].join(''))) continue;
    const f: FoundFormula = {
      latHemi: m[1] as 'N' | 'S',
      lat: `${d1}° ${m1}.${f1}`,
      lonHemi: m[5] === 'W' ? 'W' : 'E',
      lon: `${d2}° ${m2}.${f2}`,
      text: m[0].replace(/\s+/g, ' ').trim(),
    };
    if (!out.some((o) => o.lat === f.lat && o.lon === f.lon)) out.push(f);
  }
  return out;
}

/** Zuweisungen wie "A = 12" oder "X = (A+B)*2"; Fragen wie "A = Anzahl der Fenster" zählen nicht */
export function findVariableFormulas(text: string): { name: string; value: string }[] {
  const re = new RegExp(String.raw`(?<![A-Za-zÄÖÜäöüß\d])([A-Z])\s*=\s*(${EXPR})(?![\dA-Za-zÄÖÜäöüß%])(?!\s*=)`, 'g');
  const out = new Map<string, string>();
  for (const m of text.matchAll(re)) {
    const value = tidyFormula(m[2]);
    const f = compiles(value);
    if (!f || f.neededVars.includes(m[1])) continue;
    // Nur eine andere Variable ("A = B") ist meist ein Wortanfang oder eine Aufzählung
    if (/^[A-Za-z]$/.test(value) || out.has(m[1])) continue;
    out.set(m[1], value);
  }
  return [...out].map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
}
