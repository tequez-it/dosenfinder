import { describe, expect, it } from 'vitest';
import { readPhoto } from './exif';

/** Baut ein winziges JPEG mit EXIF-Block von Hand */
function jpeg(le: boolean, comment = ''): Uint8Array {
  const b = new Uint8Array(400);
  const v = new DataView(b.buffer);
  const T = 12; // Anfang des TIFF-Blocks
  b.set([0xff, 0xd8, 0xff, 0xe1, 0x01, 0x2c], 0);
  b.set(new TextEncoder().encode('Exif\0\0'), 6);
  b.set(le ? [0x49, 0x49] : [0x4d, 0x4d], T);
  v.setUint16(T + 2, 42, le);
  v.setUint32(T + 4, 8, le);
  const entry = (o: number, tag: number, type: number, count: number, value: number | string) => {
    v.setUint16(T + o, tag, le);
    v.setUint16(T + o + 2, type, le);
    v.setUint32(T + o + 4, count, le);
    if (typeof value === 'string') b.set(new TextEncoder().encode(value), T + o + 8);
    else v.setUint32(T + o + 8, value, le);
  };
  v.setUint16(T + 8, 2, le);
  entry(10, 0x010e, 2, 9, 60); // Beschreibung bei 60
  b.set(new TextEncoder().encode('Hinweis!\0'), T + 60);
  entry(22, 0x8825, 4, 1, 80);
  v.setUint16(T + 80, 4, le);
  entry(82, 1, 2, 2, 'S\0');
  entry(94, 2, 5, 3, 140);
  entry(106, 3, 2, 2, 'E\0');
  entry(118, 4, 5, 3, 170);
  const rat = (o: number, x: [number, number][]) => x.forEach(([n, d], i) => {
    v.setUint32(T + o + i * 8, n, le);
    v.setUint32(T + o + i * 8 + 4, d, le);
  });
  rat(140, [[50, 1], [59, 1], [738, 100]]);
  rat(170, [[10, 1], [1, 1], [2736, 100]]);
  const end = 6 - 2 + 0x012c - 0; // Länge ab Byte 4
  const c = new TextEncoder().encode(comment);
  b.set([0xff, 0xfe, 0, c.length + 2, ...c], end);
  return b;
}

describe('Foto-Daten', () => {
  it.each([true, false])('liest GPS und Texte (Intel: %s)', (le) => {
    const r = readPhoto(jpeg(le, 'geheim'));
    expect(r.coords!.lat).toBeCloseTo(-(50 + 59 / 60 + 7.38 / 3600), 8);
    expect(r.coords!.lon).toBeCloseTo(10 + 1 / 60 + 27.36 / 3600, 8);
    expect(r.texts).toEqual([{ label: 'Beschreibung', value: 'Hinweis!' }, { label: 'Kommentar', value: 'geheim' }]);
  });
  it('Bilder ohne Angaben und kaputte Dateien', () => {
    expect(readPhoto(new Uint8Array(0))).toEqual({ coords: null, texts: [] });
    expect(readPhoto(new Uint8Array(500).fill(0x45))).toEqual({ coords: null, texts: [] });
    expect(readPhoto(jpeg(true).subarray(0, 60)).coords).toBeNull();
  });
});
