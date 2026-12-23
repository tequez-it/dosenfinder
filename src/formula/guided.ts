import { splitCoordPart } from './calcCoords';

/*
 * Geführter Modus wie in c:geo: Die Koordinate steht als feste Reihe von Stellen da
 * (N 5 0 ° 5 9 . 1 2 3), jede Stelle ist eine Ziffer oder eine kleine Formel.
 */

/** Zerlegt "5A(B+1)" in einzelne Stellen; null, wenn etwas anderes als Stellen vorkommt */
export function splitDigits(expr: string): string[] | null {
  const out: string[] = [];
  const s = expr.trim();
  let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) {
      i++;
      continue;
    }
    if (/\d/.test(s[i])) {
      out.push(s[i++]);
      continue;
    }
    // Einzelner Buchstabe, Funktion oder Klammer
    const word = s.slice(i).match(/^[A-Za-z]+(?=\()/)?.[0] ?? '';
    // "AB(…)" sind Variablen vor einer Klammer, "cs(…)" ist eine Funktion
    const fn = word.length > 1 && word === word.toLowerCase() ? word : '';
    const open = s[i + fn.length];
    if (open === '(' || open === '[') {
      let depth = 0;
      let quote = '';
      let j = i + fn.length;
      for (; j < s.length; j++) {
        const c = s[j];
        if (quote) {
          if (c === quote) quote = '';
        } else if (c === "'" || c === '"') quote = c;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth !== 0) return null;
      out.push(s.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    if (/[A-Za-z]/.test(s[i])) {
      out.push(s[i++]);
      continue;
    }
    return null;
  }
  return out;
}

/** Stellen einer Hälfte: Grad (2 oder 3), Minuten (2), Dezimalen (3); null = passt nicht ins Raster */
export function toCells(text: string, degDigits: 2 | 3): string[] | null {
  try {
    const p = splitCoordPart(text);
    const part = (expr: string, len: number) => {
      const cells = splitDigits(expr);
      if (!cells || cells.length > len) return null;
      // Nur reine Ziffern dürfen kürzer sein, sonst wäre unklar, wo die Lücke ist
      if (cells.length < len && !cells.every((c) => /^\d$/.test(c))) return null;
      return [...Array<string>(len - cells.length).fill('0'), ...cells];
    };
    const deg = part(p.deg, degDigits);
    const min = part(p.min, 2);
    const frac = part(p.frac ?? '000', 3);
    return deg && min && frac ? [...deg, ...min, ...frac] : null;
  } catch {
    return null;
  }
}

/** Eine eingegebene Stelle so schreiben, dass sie eine Stelle bleibt: A+1 → (A+1) */
export function cellText(value: string): string {
  const v = value.trim();
  if (!v) return '0';
  return splitDigits(v)?.length === 1 ? v : `(${v})`;
}

/** Klammer um eine Stelle zum Bearbeiten weglassen */
export function cellInput(cell: string): string {
  return cell.startsWith('(') && cell.endsWith(')') && splitDigits(cell)?.length === 1 ? cell.slice(1, -1) : cell;
}

export function fromCells(cells: string[], degDigits: 2 | 3): string {
  const j = (a: number, b?: number) => cells.slice(a, b).join('');
  return `${j(0, degDigits)}° ${j(degDigits, degDigits + 2)}.${j(degDigits + 2)}`;
}
