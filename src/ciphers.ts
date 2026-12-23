/*
 * Entschlüsselung für Rätsel-Caches. Jede Funktion bekommt den Text so, wie man ihn
 * abtippt, und liefert Klartext. Reine Rechenlogik ohne Oberfläche.
 */

export interface Decoded {
  label: string;
  value: string;
  /** wahrscheinlich richtig (Buchstaben-Verteilung passt zu Deutsch/Englisch) */
  likely?: boolean;
}

const A = 65;
const upper = (s: string) => s.toUpperCase();

/** Buchstaben um n Stellen im Alphabet verschieben, alles andere bleibt */
export function shift(text: string, n: number): string {
  return text.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + (n % 26) + 26) % 26) + base);
  });
}

/* Häufigkeit der Buchstaben in Prozent, Mittel aus Deutsch und Englisch */
const FREQUENCY = [7.3, 1.7, 2.9, 4.7, 15, 1.9, 2.5, 5.4, 7.3, 0.2, 1.1, 3.7, 2.5, 8.2, 5, 1.3, 0.1, 6.5, 6.8, 7.6, 3.5, 0.8, 2.1, 0.1, 1, 0.6];

/** Wie sehr sieht der Text nach Sprache aus? Höher ist besser. */
function languageScore(text: string): number {
  const letters = upper(text).match(/[A-Z]/g) ?? [];
  if (!letters.length) return -99;
  return letters.reduce((sum, c) => sum + Math.log(FREQUENCY[c.charCodeAt(0) - A]), 0) / letters.length;
}

/** Alle 25 Verschiebungen; der wahrscheinlichste Klartext ist markiert (erst ab 6 Buchstaben sinnvoll) */
export function caesarAll(text: string): Decoded[] {
  const rows = Array.from({ length: 25 }, (_, i) => ({ label: `ROT${i + 1}`, value: shift(text, i + 1) }));
  const letters = (text.match(/[a-z]/gi) ?? []).length;
  if (!letters) return [];
  const scores = rows.map((r) => languageScore(r.value));
  const best = letters >= 6 ? scores.indexOf(Math.max(...scores)) : -1;
  return rows.map((r, i) => (i === best ? { ...r, likely: true } : r));
}

export function rot5(text: string): string {
  return text.replace(/\d/g, (c) => String((Number(c) + 5) % 10));
}

/** Alle druckbaren Zeichen von ! bis ~ um 47 verschieben */
export function rot47(text: string): string {
  return text.replace(/[!-~]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 33 + 47) % 94) + 33));
}

export function atbash(text: string): string {
  return text.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(base + 25 - (c.charCodeAt(0) - base));
  });
}

/** Vigenère; das Schlüsselwort läuft nur bei Buchstaben weiter */
export function vigenere(text: string, key: string, encrypt = false): string {
  const k = upper(key).replace(/[^A-Z]/g, '');
  if (!k) return '';
  let i = 0;
  return text.replace(/[a-z]/gi, (c) => {
    const by = k.charCodeAt(i++ % k.length) - A;
    return shift(c, encrypt ? by : -by);
  });
}

/* ---------- Morse ---------- */

const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  Ä: '.-.-', Ö: '---.', Ü: '..--', ß: '...--..',
  0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', ':': '---...', '/': '-..-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '@': '.--.-.', '(': '-.--.', ')': '-.--.-', "'": '.----.',
};
const FROM_MORSE = new Map([...Object.entries(MORSE).map(([c, m]) => [m, c] as const), ['----', 'CH'] as const]);

export const isMorse = (text: string) => /[.\-·•−–—_]/.test(text) && !/[\p{L}\d]/u.test(text);

export function decodeMorse(text: string): string {
  return text
    .replace(/[·•]/g, '.')
    .replace(/[−–—_]/g, '-')
    .trim()
    // Wortgrenze: Schrägstrich, senkrechter Strich, Zeilenumbruch oder mehrere Leerzeichen
    .split(/\s*[/|\n]+\s*|\s{2,}/)
    .map((w) => w.split(/\s+/).filter(Boolean).map((x) => FROM_MORSE.get(x) ?? '?').join(''))
    .join(' ');
}

export function encodeMorse(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((w) => [...w].map((c) => MORSE[c === 'ß' ? c : c.toUpperCase()] ?? '').filter(Boolean).join(' '))
    .join(' / ');
}

/* ---------- Braille ---------- */

/** Punkte 1–6 je Zeichen (links 1-2-3 von oben, rechts 4-5-6), deutsche Schreibweise */
const BRAILLE: Record<string, string> = {
  1: 'a', 12: 'b', 14: 'c', 145: 'd', 15: 'e', 124: 'f', 1245: 'g', 125: 'h', 24: 'i', 245: 'j', 13: 'k', 123: 'l', 134: 'm', 1345: 'n',
  135: 'o', 1234: 'p', 12345: 'q', 1235: 'r', 234: 's', 2345: 't', 136: 'u', 1236: 'v', 2456: 'w', 1346: 'x', 13456: 'y', 1356: 'z',
  345: 'ä', 246: 'ö', 1256: 'ü', 2346: 'ß', 16: 'au', 34: 'äu', 126: 'eu', 146: 'ei', 346: 'ie', 156: 'sch', 1456: 'ch', 23456: 'st',
  2: ',', 23: ';', 25: ':', 26: '?', 235: '!', 3: '.', 36: '-', 2356: '(', 256: '/',
};
const NUMBER_SIGN = '3456';
const DIGITS = 'jabcdefghi';

/** Braille-Zeichen (⠁) in Punkte: "1" */
export function brailleDots(char: string): string {
  const bits = char.codePointAt(0)! - 0x2800;
  return [1, 2, 3, 4, 5, 6].filter((d) => bits & (1 << (d - 1))).join('');
}

export function brailleChar(dots: string): string {
  return String.fromCodePoint(0x2800 + [...dots].reduce((s, d) => s | (1 << (Number(d) - 1)), 0));
}

/** Liest Braille-Zeichen oder Punktnummern wie "1 12 145"; ein Leerzeichen als ⠀ oder "/" */
export function decodeBraille(text: string): string {
  const cells: string[] = [];
  for (const m of text.matchAll(/[\u2800-\u28ff]|[1-6](?:[-+]?[1-6])*|\/|\n/g)) {
    const t = m[0];
    if (t === '/' || t === '\n') cells.push('');
    else if (t >= '\u2800') cells.push(brailleDots(t));
    else cells.push([...new Set(t.replace(/[-+]/g, ''))].sort().join(''));
  }
  let numbers = false;
  return cells
    .map((d) => {
      if (d === '') {
        numbers = false;
        return ' ';
      }
      if (d === NUMBER_SIGN) {
        numbers = true;
        return '';
      }
      // Zeichen für Großschreibung
      if (d === '6' || d === '46') return '';
      const c = BRAILLE[d];
      if (numbers && c && c.length === 1 && DIGITS.includes(c)) return String(DIGITS.indexOf(c));
      numbers = false;
      return c ?? '?';
    })
    .join('');
}

/* ---------- Zahlensysteme ---------- */

const printable = (codes: number[]) => codes.length > 0 && codes.every((c) => (c >= 32 && c < 127) || (c >= 0xa0 && c < 0x2000) || c === 10);
const asText = (codes: number[]) => String.fromCodePoint(...codes);

/** Deutet Ziffernfolgen als Binär-, Oktal-, Dezimal- und Hexadezimalzahlen – einzeln und als Zeichencodes */
export function decodeNumbers(text: string): Decoded[] {
  const t = text.trim().replace(/\b0([xb])/gi, '').replace(/[,;|/]+/g, ' ');
  if (!t) return [];
  let parts = t.split(/\s+/).filter(Boolean);
  const out: Decoded[] = [];
  const add = (name: string, re: RegExp, base: number, size: number[]) => {
    let p = parts;
    if (!p.every((x) => re.test(x))) return;
    // Lange Folge ohne Leerzeichen in Zeichen zerlegen
    if (p.length === 1) {
      const w = size.find((n) => p[0].length > n && p[0].length % n === 0);
      if (w) p = p[0].match(new RegExp(`.{${w}}`, 'g'))!;
    }
    const v = p.map((x) => Number.parseInt(x, base));
    if (v.some((x) => !Number.isSafeInteger(x))) return;
    if (parts.length === 1 && parts[0].length <= 53) {
      const whole = Number.parseInt(parts[0], base);
      if (base !== 10 && Number.isSafeInteger(whole)) out.push({ label: `${name} → Dezimal`, value: String(whole) });
    } else if (base !== 10) out.push({ label: `${name} → Dezimal`, value: v.join(' ') });
    if (v.every((x) => x < 0x110000) && printable(v)) out.push({ label: `${name} → Text (ASCII)`, value: asText(v) });
    if (base === 2 && v.every((x) => x >= 1 && x <= 26)) out.push({ label: 'Binär → Buchstaben (A=1)', value: v.map((x) => String.fromCharCode(64 + x)).join('') });
  };
  add('Binär', /^[01]+$/, 2, [8, 7, 5]);
  add('Oktal', /^[0-7]+$/, 8, [3]);
  add('Dezimal', /^\d+$/, 10, []);
  add('Hexadezimal', /^[\da-f]+$/i, 16, [2]);
  if (parts.every((x) => /^\d{1,15}$/.test(x))) {
    out.push({ label: 'Dezimal → Binär', value: parts.map((x) => Number(x).toString(2)).join(' ') });
    out.push({ label: 'Dezimal → Hexadezimal', value: parts.map((x) => Number(x).toString(16).toUpperCase()).join(' ') });
  }
  if (!out.length) {
    // Kein Zahlensystem: Text in Codes umwandeln
    const codes = [...text.trim()].map((c) => c.codePointAt(0)!);
    out.push({ label: 'Text → Dezimal', value: codes.join(' ') });
    out.push({ label: 'Text → Hexadezimal', value: codes.map((c) => c.toString(16).toUpperCase().padStart(2, '0')).join(' ') });
    out.push({ label: 'Text → Binär', value: codes.map((c) => c.toString(2).padStart(8, '0')).join(' ') });
  }
  return out;
}

/* ---------- Buchstaben und Zahlen ---------- */

/** Quersumme */
export const digitSum = (n: number) => [...String(n)].reduce((s, d) => s + Number(d), 0);

/** Buchstabenwert wie in der Formel bww(): A=1 … Z=26, Ä=27, Ö=28, Ü=29, ß=30 */
export function letterNumber(c: string): number | null {
  if (c === 'ß' || c === 'ẞ') return 30;
  const u = c.toUpperCase();
  if (/^[A-Z]$/.test(u)) return u.charCodeAt(0) - 64;
  const i = 'ÄÖÜ'.indexOf(u);
  return i >= 0 && u ? 27 + i : null;
}

export function lettersNumbers(text: string): Decoded[] {
  const out: Decoded[] = [];
  const values = [...text].map(letterNumber).filter((v): v is number => v !== null);
  if (values.length) {
    const words = text.trim().split(/\s+/).map((w) => [...w].map(letterNumber).filter((v) => v !== null));
    const sum = values.reduce((a, b) => a + b, 0);
    let root = sum;
    while (root > 9) root = digitSum(root);
    out.push({ label: 'Buchstaben → Zahlen (A=1)', value: words.filter((w) => w.length).map((w) => w.join(' ')).join(' / ') });
    out.push({ label: 'Wortwert (Summe)', value: String(sum) });
    if (words.filter((w) => w.length).length > 1) out.push({ label: 'Wortwert je Wort', value: words.filter((w) => w.length).map((w) => w.reduce<number>((a, b) => a + b!, 0)).join(' ') });
    out.push({ label: 'Quersumme des Wortwerts', value: String(digitSum(sum)) });
    out.push({ label: 'Iterierte Quersumme', value: String(root) });
    return out;
  }
  const words = text.trim().split(/\s*[/|\n]\s*/).map((w) => (w.match(/\d+/g) ?? []).map(Number));
  const all = words.flat();
  if (all.length && all.every((n) => n >= 1 && n <= 26)) {
    out.push({ label: 'Zahlen → Buchstaben (A=1)', value: words.map((w) => w.map((n) => String.fromCharCode(64 + n)).join('')).join(' ') });
  }
  if (all.length && all.every((n) => n <= 25)) {
    out.push({ label: 'Zahlen → Buchstaben (A=0)', value: words.map((w) => w.map((n) => String.fromCharCode(65 + n)).join('')).join(' ') });
  }
  return out;
}

/* ---------- Handytasten ---------- */

const KEYS = [' ', '', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
const FOLD: Record<string, string> = { Ä: 'A', Ö: 'O', Ü: 'U', ß: 'S' };

export function phoneKeys(text: string): Decoded[] {
  if (/\p{L}/u.test(text)) {
    const keys = [...text].map((c) => {
      const u = c === 'ß' ? 'ß' : c.toUpperCase();
      const l = FOLD[u] ?? u;
      const k = /[A-Z]/.test(l) ? KEYS.findIndex((x) => x.includes(l)) : -1;
      return k < 0 ? null : { key: String(k), times: KEYS[k].indexOf(l) + 1 };
    });
    const known = keys.filter((k) => k !== null);
    return [
      { label: 'Eine Ziffer je Buchstabe (Vanity)', value: known.map((k) => k.key).join('') },
      { label: 'Mehrfach drücken', value: known.map((k) => k.key.repeat(k.times)).join(' ') },
    ];
  }
  const groups = text.match(/(\d)\1*/g) ?? [];
  if (!groups.length) return [];
  return [
    {
      label: 'Mehrfach drücken → Text',
      value: groups
        .map((g) => {
          const k = KEYS[Number(g[0])];
          if (g[0] === '0') return ' ';
          return k ? k[(g.length - 1) % k.length] : '?';
        })
        .join(''),
    },
  ];
}

/* ---------- Polybios ---------- */

/** 5×5-Quadrat, I und J teilen sich ein Feld; ein Schlüsselwort steht vorne */
export function polybiosSquare(key = ''): string {
  const seen = new Set<string>();
  for (const c of `${upper(key)}ABCDEFGHIJKLMNOPQRSTUVWXYZ`) if (/[A-Z]/.test(c)) seen.add(c === 'J' ? 'I' : c);
  return [...seen].join('');
}

export function polybios(text: string, key = ''): Decoded[] {
  const sq = polybiosSquare(key);
  if (/[a-z]/i.test(text)) {
    const pairs = [...upper(text)].filter((c) => /[A-Z]/.test(c)).map((c) => sq.indexOf(c === 'J' ? 'I' : c));
    return [{ label: 'Text → Zeile/Spalte', value: pairs.map((i) => `${Math.floor(i / 5) + 1}${(i % 5) + 1}`).join(' ') }];
  }
  const decode = (swap: boolean) =>
    text
      .trim()
      .split(/\s*[/|\n]\s*/)
      .map((w) =>
        (w.replace(/[^1-5]/g, '').match(/../g) ?? [])
          .map((p) => {
            const [a, b] = [Number(p[0]) - 1, Number(p[1]) - 1];
            return sq[swap ? b * 5 + a : a * 5 + b];
          })
          .join(''),
      )
      .join(' ');
  if (!/[1-5]{1}\D*[1-5]/.test(text)) return [];
  return [
    { label: 'Zeile, dann Spalte', value: decode(false) },
    { label: 'Spalte, dann Zeile', value: decode(true) },
  ];
}
