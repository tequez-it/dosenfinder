import type { LatLon } from './geo';

/*
 * Liest versteckte Angaben aus Fotos: GPS-Koordinate, Beschreibung und Kommentar.
 * Gesucht wird der EXIF-Block selbst, dadurch gehen JPEG, HEIC, PNG und WebP.
 */
export interface PhotoInfo {
  coords: LatLon | null;
  /** weitere Texte aus dem Bild, z. B. Beschreibung oder Kommentar */
  texts: { label: string; value: string }[];
}

const TEXT_TAGS: Record<number, string> = {
  0x010e: 'Beschreibung', 0x010f: 'Hersteller', 0x0110: 'Kamera', 0x0131: 'Software', 0x0132: 'Datum', 0x013b: 'Urheber', 0x8298: 'Copyright',
  0x9003: 'Aufgenommen', 0x9286: 'Kommentar', 0x9c9b: 'Titel', 0x9c9c: 'Kommentar', 0x9c9e: 'Stichwörter', 0x9c9f: 'Thema',
};
const SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

const ascii = (b: Uint8Array) => new TextDecoder('utf-8').decode(b).replace(/\0+$/, '').trim();

/** Anfang des TIFF-Blocks oder -1 */
function findTiff(b: Uint8Array): number {
  const tiffAt = (i: number) => (b[i] === 0x49 && b[i + 1] === 0x49 && b[i + 2] === 0x2a && b[i + 3] === 0) || (b[i] === 0x4d && b[i + 1] === 0x4d && b[i + 2] === 0 && b[i + 3] === 0x2a);
  for (let i = 0; i < b.length - 14; i++) {
    // "Exif\0\0" (JPEG, HEIC, WebP) oder PNG-Block "eXIf"
    if ((b[i] | 0x20) !== 0x65 || (b[i + 1] | 0x20) !== 0x78 || (b[i + 2] | 0x20) !== 0x69 || (b[i + 3] | 0x20) !== 0x66) continue;
    if (tiffAt(i + 6)) return i + 6;
    if (tiffAt(i + 4)) return i + 4;
    // WebP: Länge des Blocks steht dazwischen
    if (tiffAt(i + 8)) return i + 8;
  }
  return -1;
}

export function readPhoto(bytes: Uint8Array): PhotoInfo {
  const texts: PhotoInfo['texts'] = [];
  let coords: LatLon | null = null;
  const addText = (label: string, value: string) => {
    if (value && !texts.some((t) => t.value === value)) texts.push({ label, value });
  };

  const base = findTiff(bytes);
  if (base >= 0) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + base, bytes.byteLength - base);
    const le = view.getUint8(0) === 0x49;
    const u16 = (o: number) => view.getUint16(o, le);
    const u32 = (o: number) => view.getUint32(o, le);
    type Entry = { type: number; count: number; at: number };
    const ifd = (start: number): Map<number, Entry> => {
      const m = new Map<number, Entry>();
      if (!start || start + 2 > view.byteLength) return m;
      const n = u16(start);
      for (let i = 0; i < n && start + 14 + i * 12 <= view.byteLength; i++) {
        const o = start + 2 + i * 12;
        const type = u16(o + 2);
        const count = u32(o + 4);
        const size = (SIZE[type] ?? 0) * count;
        const at = size > 4 ? u32(o + 8) : o + 8;
        if (size && at + size <= view.byteLength) m.set(u16(o), { type, count, at });
      }
      return m;
    };
    const raw = (e: Entry) => bytes.subarray(base + e.at, base + e.at + (SIZE[e.type] ?? 1) * e.count);
    const rationals = (e: Entry) => Array.from({ length: e.count }, (_, i) => u32(e.at + i * 8) / (u32(e.at + i * 8 + 4) || 1));
    const collect = (entries: Map<number, Entry>) => {
      for (const [tag, e] of entries) {
        const label = TEXT_TAGS[tag];
        if (!label) continue;
        let b = raw(e);
        if (tag >= 0x9c9b) addText(label, new TextDecoder('utf-16le').decode(b).replace(/\0+$/, '').trim());
        else {
          if (tag === 0x9286) {
            // Acht Zeichen Kennung vor dem Kommentar
            const kind = ascii(b.subarray(0, 8));
            b = b.subarray(8);
            if (kind === 'UNICODE') {
              addText(label, new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(b).replace(/\0+$/, '').trim());
              continue;
            }
          }
          addText(label, ascii(b));
        }
      }
    };
    try {
      const main = ifd(u32(4));
      collect(main);
      const sub = main.get(0x8769);
      if (sub) collect(ifd(u32(sub.at)));
      const gps = main.get(0x8825);
      if (gps) {
        const g = ifd(u32(gps.at));
        const angle = (tag: number, refTag: number, negative: string) => {
          const e = g.get(tag);
          const ref = g.get(refTag);
          if (!e || e.type !== 5 || e.count < 3) return null;
          const [d, m, s] = rationals(e);
          return (d + m / 60 + s / 3600) * (ref && ascii(raw(ref)).toUpperCase().startsWith(negative) ? -1 : 1);
        };
        const lat = angle(2, 1, 'S');
        const lon = angle(4, 3, 'W');
        if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0)) coords = { lat, lon };
      }
    } catch {
      /* beschädigter Block: nehmen, was schon gelesen wurde */
    }
  }

  // JPEG-Kommentar (eigener Block)
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let i = 2; i + 4 < bytes.length && bytes[i] === 0xff && bytes[i + 1] !== 0xda; ) {
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2) break;
      if (bytes[i + 1] === 0xfe) addText('Kommentar', ascii(bytes.subarray(i + 4, i + 2 + len)));
      i += 2 + len;
    }
  }
  return { coords, texts };
}
