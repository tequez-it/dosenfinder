import { fromUtm } from './utm';

/** Eine Koordinate im Geocaching-üblichen Format: N 50° 59.227' */
function part(value: number, pos: string, neg: string, degDigits: number): string {
  const hemi = value < 0 ? neg : pos;
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60 * 1000) / 1000;
  if (min >= 60) {
    deg += 1;
    min = 0;
  }
  return `${hemi} ${String(deg).padStart(degDigits, '0')}° ${min.toFixed(3).padStart(6, '0')}'`;
}

export function formatCoords(lat: number, lon: number): string {
  return `${part(lat, 'N', 'S', 2)} ${part(lon, 'E', 'W', 3)}`;
}

/** Zur Anzeige, wie c:geo mit Punkt zwischen Breite und Länge */
export function formatCoordsDot(lat: number, lon: number): string {
  return `${part(lat, 'N', 'S', 2)} · ${part(lon, 'E', 'W', 3)}`;
}

/** "vor etwa 3 Tagen" – ungefähr, wie in c:geo */
export function formatAgo(ms: number, now = Date.now()): string {
  const min = Math.max(0, now - ms) / 60000;
  if (min < 10) return 'vor ein paar Minuten';
  if (min < 50) return `vor etwa ${Math.round(min)} Minuten`;
  const h = Math.max(1, Math.round(min / 60));
  if (h < 24) return `vor etwa ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`;
  const d = Math.max(1, Math.round(h / 24));
  if (d < 60) return `vor etwa ${d} ${d === 1 ? 'Tag' : 'Tagen'}`;
  if (d < 365) return `vor etwa ${Math.round(d / 30)} Monaten`;
  return 'vor über einem Jahr';
}

/** ROT13 – so verschlüsselt geocaching.com Hinweise. Zweimal angewendet = Klartext. */
export function rot13(s: string): string {
  return s.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

const df = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** ISO-Datum aus der GPX-Datei als "01.10.2026"; unlesbare Werte unverändert. */
export function formatDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : df.format(d);
}

/** "50.98538, 10.02427" */
export function formatDecimal(lat: number, lon: number): string {
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}

/** N 50° 59' 07.40" E 010° 01' 27.40" */
export function formatDms(lat: number, lon: number): string {
  const one = (v: number, pos: string, neg: string, w: number) => {
    const total = Math.round(Math.abs(v) * 360000);
    const p = (n: number, l: number) => String(n).padStart(l, '0');
    return `${v < 0 ? neg : pos} ${p(Math.floor(total / 360000), w)}° ${p(Math.floor(total / 6000) % 60, 2)}' ${((total % 6000) / 100).toFixed(2).padStart(5, '0')}"`;
  };
  return `${one(lat, 'N', 'S', 2)} ${one(lon, 'E', 'W', 3)}`;
}

/**
 * Liest Koordinaten in den üblichen Schreibweisen:
 *   N 50° 59.123 E 010° 01.456        (Grad + Dezimalminuten, wie auf geocaching.com)
 *   N 50° 59' 07.4" E 10° 01' 27.3"   (Grad, Minuten, Sekunden)
 *   N 50.98538° E 10.02427°, 50.98538, 10.02427   (Dezimalgrad)
 *   32U 571925 5648420                (UTM)
 * Die Buchstaben dürfen auch hinten stehen (50.98538 N), Leerzeichen dürfen fehlen,
 * "O" statt "E" (Ost) und Komma statt Punkt sind erlaubt.
 * Gibt null zurück, wenn nichts Gültiges erkannt wird.
 */
export function parseCoords(input: string): { lat: number; lon: number } | null {
  const s = input
    .trim()
    .toUpperCase()
    .replace(/[′’‘´`]/g, "'")
    .replace(/[″“”]|''/g, '"')
    .replace(/[º˚]/g, '°')
    .replace(/\s*·\s*/g, ' ')
    .replace(/\s+/g, ' ');
  const num = (v: string) => Number.parseFloat(v.replace(',', '.'));
  const check = (lat: number, lon: number) =>
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;

  const utm = s.match(/^(?:UTM\s*)?(\d{1,2})\s*([C-HJ-NP-X])\s*E?\s*(\d{6,7}(?:[.,]\d+)?)\s*M?\s*[,;]?\s*N?\s*(\d{4,8}(?:[.,]\d+)?)\s*M?$/);
  if (utm) return fromUtm({ zone: Number(utm[1]), band: utm[2], east: num(utm[3]), north: num(utm[4]) });

  // Dezimalgrad ohne Buchstaben: "50.98538, 10.02427" oder "50,98538; 10,02427" oder "50.98538 10.02427"
  const bare = s.replace(/°/g, '');
  const dec = bare.match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[;\s/]\s*(-?\d{1,3}(?:[.,]\d+)?)$/) ?? bare.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (dec) return check(num(dec[1]), num(dec[2]));

  // Mit Buchstaben, vorne oder hinten
  const m = s.match(/^([NS])([^A-Z]+)([EWO])([^A-Z]+)$/);
  const r = m ? null : s.match(/^([^A-Z]+)([NS])([^A-Z]+)([EWO])$/);
  if (!m && !r) return null;
  const [latHemi, latText, lonHemi, lonText] = m ? [m[1], m[2], m[3], m[4]] : [r![2], r![1], r![4], r![3]];
  const lat = degrees(latText);
  const lon = degrees(lonText);
  if (lat === null || lon === null) return null;
  return check(latHemi === 'S' ? -lat : lat, lonHemi === 'W' ? -lon : lon);
}

/** Eine Hälfte ohne Buchstaben: "50° 59.123'", "50° 59' 07.4\"", "50.98538°" oder "50 59 123" */
function degrees(text: string): number | null {
  // Trennzeichen zwischen den beiden Hälften gehören nicht zur Zahl
  const t = text.replace(/^[\s,;/:]+|[\s,;/:]+$/g, '');
  if (!/^\d{1,3}(?:[.,]\d+)?\s*°?(?:\s*[-:]?\s*\d[\d.,\s'":-]*)?$/.test(t)) return null;
  const parts = t.match(/\d+(?:[.,]\d+)?/g)!;
  const v = parts.map((p) => Number.parseFloat(p.replace(',', '.')));
  const whole = (i: number) => Number.isInteger(v[i]) && !/[.,]/.test(parts[i]);
  if (parts.length === 1) return v[0];
  if (parts.length === 2) return whole(0) && v[1] < 60 ? v[0] + v[1] / 60 : null;
  if (parts.length === 3 && whole(0) && whole(1) && v[1] < 60) {
    // "50 59 123": drei Ziffern ohne Sekundenzeichen sind Tausendstel-Minuten
    if (/^\d{3}$/.test(parts[2]) && !t.includes('"')) return v[0] + (v[1] + v[2] / 1000) / 60;
    return v[2] < 60 ? v[0] + v[1] / 60 + v[2] / 3600 : null;
  }
  return null;
}
