import { describe, expect, it } from 'vitest';
import { formatCoords, formatDecimal, formatDms, parseCoords } from './format';
import { distance, project, bearing, intersection, offset } from './geo';
import { formatUtm, fromUtm, toUtm } from './utm';

describe('parseCoords', () => {
  it('Grad + Dezimalminuten in Varianten', () => {
    const want = { lat: 50 + 59.123 / 60, lon: 10 + 1.456 / 60 };
    for (const s of ["N 50° 59.123 E 010° 01.456", "N50 59.123 E10 01.456", "n 50° 59,123' o 010° 01,456'", "N 50° 59.123', E 010° 01.456'"]) {
      const r = parseCoords(s)!;
      expect(r, s).not.toBeNull();
      expect(r.lat).toBeCloseTo(want.lat, 6);
      expect(r.lon).toBeCloseTo(want.lon, 6);
    }
  });
  it('Süd/West negativ', () => {
    const r = parseCoords('S 33° 30.000 W 070° 15.000')!;
    expect(r.lat).toBeCloseTo(-33.5, 6);
    expect(r.lon).toBeCloseTo(-70.25, 6);
  });
  it('Grad, Minuten, Sekunden', () => {
    const r = parseCoords(`N 50° 59' 07.4" E 10° 01' 27.3"`)!;
    expect(r.lat).toBeCloseTo(50 + 59 / 60 + 7.4 / 3600, 6);
    expect(r.lon).toBeCloseTo(10 + 1 / 60 + 27.3 / 3600, 6);
  });
  it('Dezimalgrad', () => {
    expect(parseCoords('50.98538, 10.02427')).toEqual({ lat: 50.98538, lon: 10.02427 });
    expect(parseCoords('50,98538; 10,02427')).toEqual({ lat: 50.98538, lon: 10.02427 });
    expect(parseCoords('50.98538 10.02427')).toEqual({ lat: 50.98538, lon: 10.02427 });
  });
  it('Unsinn und ungültige Minuten', () => {
    expect(parseCoords('hallo')).toBeNull();
    expect(parseCoords('N 50° 61.000 E 010° 01.000')).toBeNull();
    expect(parseCoords('95.0, 10.0')).toBeNull();
  });
  it('Rundweg mit formatCoords', () => {
    const r = parseCoords(formatCoords(50.98712, 10.02345))!;
    expect(r.lat).toBeCloseTo(50.98712, 5);
    expect(r.lon).toBeCloseTo(10.02345, 5);
  });
});

describe('project', () => {
  it('120 m in Richtung 245°', () => {
    const start = { lat: 50.98712, lon: 10.02345 };
    const p = project(start, 245, 120);
    expect(distance(start, p)).toBeCloseTo(120, 0);
    expect(bearing(start, p)).toBeCloseTo(245, 0);
  });
});

describe('weitere Schreibweisen', () => {
  it('alle meinen denselben Punkt', () => {
    for (const s of [
      'N 50.98538 E 10.02427', 'N50.98538° E10.02427°', '50.98538N 10.02427E', '50.98538° N, 10.02427° O', '50.98538°, 10.02427°', '50.98538/10.02427',
      'N50°59.1228E010°01.4562', "50° 59.1228' N 10° 01.4562' E", "N50°59'07.368\"E10°01'27.372\"", "50°59'07.368''N 10°01'27.372''E", 'N 50 59 7.368 E 10 1 27.372',
      'N 50:59.1228 E 10:01.4562', 'N 50° 59,1228 / E 010° 01,4562',
    ]) {
      const r = parseCoords(s);
      expect(r, s).not.toBeNull();
      expect(r!.lat, s).toBeCloseTo(50.98538, 6);
      expect(r!.lon, s).toBeCloseTo(10.02427, 6);
    }
  });
  it('drei Ziffern hinten sind Tausendstel-Minuten', () => {
    expect(parseCoords('N 50 59 123 E 010 01 456')).toEqual(parseCoords('N 50° 59.123 E 010° 01.456'));
  });
  it('Unsinn bleibt Unsinn', () => {
    for (const s of ['N 50 E', 'N 50° 59.123', 'N E', 'N 50° 59.1.2 E 010° 01.456', 'N 50° 59 75 E 10° 1 2', '12', 'NORD 50 OST 10', 'N 50.5 59 E 10 1']) expect(parseCoords(s), s).toBeNull();
  });
  it('Ausgabe in anderen Formaten lässt sich wieder lesen', () => {
    for (const [lat, lon] of [[50.98538, 10.02427], [-33.856, -70.6712], [0.00001, -0.00001], [59.999999, 179.999999]]) {
      for (const f of [formatDecimal, formatDms]) {
        const r = parseCoords(f(lat, lon))!;
        expect(distance(r, { lat, lon })).toBeLessThan(0.3);
      }
    }
    expect(formatDms(50.98538, 10.02427)).toBe(`N 50° 59' 07.37" E 010° 01' 27.37"`);
  });
});

describe('UTM', () => {
  it('bekannte Punkte', () => {
    // Auf dem Mittelmeridian ist der Ostwert genau 500 000
    const u = toUtm({ lat: 50, lon: 9 })!;
    expect(u.zone).toBe(32);
    expect(u.band).toBe('U');
    expect(u.east).toBeCloseTo(500000, 3);
    expect(u.north).toBeCloseTo(5538630.703, 2);
    expect(toUtm({ lat: -33.5, lon: -70.5 })).toMatchObject({ zone: 19, band: 'H' });
    expect(toUtm({ lat: 60, lon: 5 })!.zone).toBe(32);
    expect(toUtm({ lat: 85, lon: 5 })).toBeNull();
  });
  it('Rundweg auf den Millimeter', () => {
    for (const p of [{ lat: 50.98538, lon: 10.02427 }, { lat: -33.9, lon: 18.4 }, { lat: 47.1, lon: 5.99 }, { lat: 0.5, lon: -78 }]) expect(distance(p, fromUtm(toUtm(p)!)!)).toBeLessThan(0.001);
  });
  it('Text lesen und schreiben', () => {
    const p = { lat: 50.98538, lon: 10.02427 };
    const text = formatUtm(p);
    expect(text).toMatch(/^32U E 57\d{4} N 56\d{5}$/);
    for (const s of [text, text.replace(/[EN] /g, ''), text.toLowerCase(), text.replace('32U', '32 U')]) expect(distance(p, parseCoords(s)!), s).toBeLessThan(1);
    expect(parseCoords('99U 500000 5000000')).toBeNull();
  });
});

describe('Peilungen', () => {
  const a = { lat: 50.98, lon: 10.02 };
  it('Schnittpunkt', () => {
    const goal = project(a, 40, 800);
    const b = project(a, 100, 900);
    const r = intersection(a, 40, b, bearing(b, goal))!;
    expect(distance(r, goal)).toBeLessThan(0.5);
    expect(distance(intersection(b, bearing(b, goal), a, 40)!, goal)).toBeLessThan(0.5);
  });
  it('kein Schnittpunkt: auseinander, parallel, gleicher Punkt', () => {
    const b = project(a, 90, 500);
    expect(intersection(a, 300, b, 60)).toBeNull();
    expect(intersection(a, 0, b, 180)).toBeNull();
    expect(intersection(a, 10, a, 50)).toBeNull();
  });
  it('Verschiebung', () => {
    const r = offset(a, 60, -30);
    expect(r.lat).toBeCloseTo(50.981, 9);
    expect(r.lon).toBeCloseTo(10.0195, 9);
  });
});
