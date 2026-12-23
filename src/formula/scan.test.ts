import { describe, expect, it } from 'vitest';
import { evaluateCalcCoord } from './calcCoords';
import { cellInput, cellText, fromCells, splitDigits, toCells } from './guided';
import { findCoordFormulas, findVariableFormulas } from './scan';

const first = (t: string) => {
  const f = findCoordFormulas(t)[0];
  return f && `${f.latHemi} ${f.lat} ${f.lonHemi} ${f.lon}`;
};

describe('Formeln in der Beschreibung finden', () => {
  it('übliche Schreibweisen', () => {
    expect(first('Das Final liegt bei N 50° 5A.B(C+1)7 E 010° 0D.EFG.')).toBe('N 50° 5A.B(C+1)7 E 010° 0D.EFG');
    expect(first("N 50° AB.CDE' O 10° 0F.GHA'")).toBe('N 50° AB.CDE E 10° 0F.GHA');
    expect(first('N50°59.(A*B)(C-1), E010°01.(D+E)[F-2]')).toBe('N 50° 59.(A*B)(C-1) E 010° 01.(D+E)(F-2)');
    expect(first('N 50° 59,A B C\nE 010° 01,D E F\nViel Spaß')).toBe('N 50° 59.ABC E 010° 01.DEF');
    expect(first('N 50 5A.BCD E 010 0E.FGH')).toBe('N 50° 5A.BCD E 010° 0E.FGH');
    expect(first('N 50° 59.((A+B)×2) E 010° 01.(C x D)')).toBe('N 50° 59.((A+B)*2) E 010° 01.(C*D)');
    expect(first('N 50°2*a,(c+20*b):2+5   E 010°10*b-1,c:4-a+5 danach')).toBe('N 50° 2*a.(c+20*b)/2+5 E 010° 10*b-1.c/4-a+5');
    expect(first('N 50° 59.abc und dann E 010° 01.def m entfernt')).toBe('N 50° 59.abc E 010° 01.def');
    expect(first('[N 50° 5(A-1).(B*50+85)]\n[E 010° (B+C+A).(D+45)]')).toBe('N 50° 5(A-1).(B*50+85) E 010° (B+C+A).(D+45)');
  });
  it('gewöhnliche Koordinaten und Text zählen nicht', () => {
    expect(findCoordFormulas('N 50° 59.123 E 010° 01.456')).toEqual([]);
    expect(findCoordFormulas('Nimm Essen mit. Es sind 3.5 km und Es geht 2.1 km bergauf.')).toEqual([]);
    expect(findCoordFormulas('N 50° 5A.BCD')).toEqual([]);
  });
  it('gefundene Formel lässt sich ausrechnen', () => {
    const f = findCoordFormulas('N 50° 5A.B(C+1)7 E 010° 0D.EFG Parken verboten')[0];
    const [p] = evaluateCalcCoord(f, { A: '9', B: '1', C: '1', D: '1', E: '4', F: '5', G: '6' }).points;
    expect(p.lat).toBeCloseTo(50 + 59.127 / 60, 8);
    expect(p.lon).toBeCloseTo(10 + 1.456 / 60, 8);
  });
  it('Zuweisungen', () => {
    expect(findVariableFormulas('A = 12\nB=(A+3)*2 C = Anzahl der Fenster\nD = 5 Bänke, X=A-B; DNA = 7, E = B')).toEqual([
      { name: 'A', value: '12' },
      { name: 'B', value: '(A+3)*2' },
      { name: 'D', value: '5' },
      { name: 'X', value: 'A-B' },
    ]);
  });
});

describe('Geführter Modus', () => {
  it('zerlegt in Stellen und zurück', () => {
    expect(splitDigits('5A(B+1)cs(12)[:0-9]')).toEqual(['5', 'A', '(B+1)', 'cs(12)', '[:0-9]']);
    expect(splitDigits('A+B')).toBeNull();
    const c = toCells('50° 5A.B(C+1)7', 2)!;
    expect(c).toEqual(['5', '0', '5', 'A', 'B', '(C+1)', '7']);
    expect(fromCells(c, 2)).toBe('50° 5A.B(C+1)7');
    expect(toCells('10° 1.456', 3)).toEqual(['0', '1', '0', '0', '1', '4', '5', '6']);
    expect(toCells('50° 59.(A*B)', 2)).toBeNull();
    expect(toCells('50° 59.5', 2)).toEqual(['5', '0', '5', '9', '0', '0', '5']);
  });
  it('schreibt eine Stelle so, dass sie eine bleibt', () => {
    expect([cellText('7'), cellText('A'), cellText('A+1'), cellText('(A+1)'), cellText('cs(A)'), cellText('')]).toEqual(['7', 'A', '(A+1)', '(A+1)', 'cs(A)', '0']);
    expect([cellInput('(A+1)'), cellInput('7'), cellInput('cs(A)')]).toEqual(['A+1', '7', 'cs(A)']);
  });
});

describe('Peilung und Verschiebung mit Variablen', () => {
  const def = { latHemi: 'N' as const, lat: '50° 59.100', lonHemi: 'E' as const, lon: '010° 01.400' };
  it('Verschiebung in Tausendstel-Minuten', () => {
    const r = evaluateCalcCoord({ ...def, projection: { kind: 'offset', a: 'A+3', b: '-A' } }, { A: '20' });
    expect(r.points[0].lat).toBeCloseTo(50 + 59.123 / 60, 8);
    expect(r.points[0].lon).toBeCloseTo(10 + 1.38 / 60, 8);
    expect(r.neededVars).toEqual(['A']);
  });
  it('Peilung mit Formel und Bereich', () => {
    const r = evaluateCalcCoord({ ...def, projection: { kind: 'bearing', a: 'A*90', b: '100' } }, { A: '[:0-3]' });
    expect(r.points).toHaveLength(4);
    expect(r.points[0].lat).toBeGreaterThan(r.points[2].lat);
    expect(r.points[1].lon).toBeGreaterThan(r.points[3].lon);
    expect(r.points.map((p) => p.label)).toEqual(['A=0', 'A=1', 'A=2', 'A=3']);
  });
  it('fehlende Angaben', () => {
    expect(evaluateCalcCoord({ ...def, projection: { kind: 'bearing', a: '', b: '5' } }, {}).error).toBe('Richtung fehlt');
    expect(evaluateCalcCoord({ ...def, projection: { kind: 'bearing', a: 'X', b: '5' } }, {}).missing).toEqual(['X']);
    expect(evaluateCalcCoord({ ...def, projection: { kind: 'bearing', a: '45', b: '12,5' } }, {}).points).toHaveLength(1);
  });
});
