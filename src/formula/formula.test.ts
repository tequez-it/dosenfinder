import { describe, expect, it } from 'vitest';
import { checksum, compile, evaluate, letterValue, MissingVariablesError, resolveVariables, roman, rot, vanity } from './formula';
import { evaluateCalcCoord, recalcWaypoints, splitCoordPart } from './calcCoords';
import { formatCoords } from '../format';

describe('Rechnen', () => {
  it('Grundrechenarten und Vorrang', () => {
    expect(evaluate('1+2*3')).toBe(7);
    expect(evaluate('(1+2)*3')).toBe(9);
    expect(evaluate('2^3^2')).toBe(512);
    expect(evaluate('10/4')).toBe(2.5);
    expect(evaluate('7%3')).toBe(1);
    expect(evaluate('5!')).toBe(120);
    expect(evaluate('3²')).toBe(9);
    expect(evaluate('-3+5')).toBe(2);
    expect(evaluate('6 × 7')).toBe(42);
    expect(evaluate('12 : 4')).toBe(3);
  });
  it('Vergleiche', () => {
    expect(evaluate('3>2')).toBe(1);
    expect(evaluate('3<>3')).toBe(0);
    expect(evaluate('2<=2')).toBe(1);
  });
  it('Fehler', () => {
    expect(() => evaluate('1/0')).toThrow('Division durch 0');
    expect(() => evaluate('1+')).toThrow();
    expect(() => evaluate('(1+2')).toThrow('„)“ fehlt');
  });
});

describe('Variablen und Aneinanderhängen (wie c:geo)', () => {
  const v = { A: 1, B: 2, C: '05' };
  it('Buchstabenblöcke', () => {
    expect(evaluate('AB', v)).toBe('12');
    expect(evaluate('AA5(A+1)3', v)).toBe('11523');
    expect(evaluate('3(5+1)4')).toBe('364');
    expect(evaluate('A+B', v)).toBe(3);
    expect(evaluate('C', v)).toBe('05');
    expect(evaluate('0A', v)).toBe('01');
  });
  it('Leerzeichen hängen aneinander', () => {
    expect(evaluate('A B', v)).toBe('12');
  });
  it('fehlende Variablen', () => {
    try {
      evaluate('A+X', v);
      throw new Error('kein Fehler');
    } catch (e) {
      expect(e).toBeInstanceOf(MissingVariablesError);
      expect((e as MissingVariablesError).names).toEqual(['X']);
    }
    expect(compile('AB+C*D').neededVars).toEqual(['A', 'B', 'C', 'D']);
  });
  it('lange Namen mit $', () => {
    expect(evaluate('$Bank+1', { Bank: 4 })).toBe(5);
    expect(evaluate('${Bank}0', { Bank: 4 })).toBe('40');
  });
  it('Variablen dürfen Formeln sein, Zirkel wird erkannt', () => {
    const r = resolveVariables({ A: '3', B: 'A*2', C: 'AB', D: 'E', E: 'D' });
    expect(r.results.B.value).toBe(6);
    expect(r.results.C.value).toBe('36');
    expect(r.results.D.error).toContain('Zirkelbezug');
  });
});

describe('Rätsel-Funktionen', () => {
  it('Quersumme', () => {
    expect(evaluate('cs(1234)')).toBe(10);
    expect(evaluate('ics(1234)')).toBe(1);
    expect(checksum(99, true)).toBe(9);
  });
  it('Buchstabenwert', () => {
    expect(letterValue('Dose')).toBe(4 + 15 + 19 + 5);
    expect(letterValue('Äß')).toBe(57);
    expect(evaluate("bww('ABC')")).toBe(6);
  });
  it('ROT, römisch, Handy', () => {
    expect(rot('Hallo', 13)).toBe('Unyyb');
    expect(evaluate("rot('abc';1)")).toBe('bcd');
    expect(evaluate("rot13('Unyyb')")).toBe('Hallo');
    expect(roman('MCMXCIV')).toBe(1994);
    expect(evaluate("roman('XIV')")).toBe(14);
    expect(vanity('Dose')).toBe('3673');
  });
  it('Text', () => {
    expect(evaluate("len('Dose')")).toBe(4);
    expect(evaluate("sub('Dosenfinder';1;4)")).toBe('Dose');
    expect(evaluate("sub('Dosenfinder';-6)")).toBe('finder');
    expect(evaluate("ch('Dose';1;3)")).toBe('Ds');
  });
  it('Summe & Co. mit Variablenbereich', () => {
    const v = { A: 1, B: 2, C: 3 };
    expect(evaluate("sum('A-C';5)", v)).toBe(11);
    expect(evaluate("prod('A-C')", v)).toBe(6);
    expect(evaluate('max(A;B;5)', v)).toBe(5);
    expect(evaluate("avg('A-C')", v)).toBe(2);
    expect(evaluate("cnt('A-C')", v)).toBe(3);
  });
  it('Runden, Winkel, Wenn', () => {
    expect(evaluate('round(10/3;2)')).toBe(3.33);
    expect(evaluate('trunc(9.99)')).toBe(9);
    expect(evaluate('sin(30)')).toBeCloseTo(0.5, 10);
    expect(evaluate('if(2>1;7;8)')).toBe('7');
    expect(evaluate('sqrt(16)')).toBe(4);
  });
  it('Bereiche', () => {
    const f = compile('5[:1-3]');
    expect(f.combinations).toBe(3);
    expect([0, 1, 2].map((i) => f.evaluate(() => undefined, i))).toEqual(['51', '52', '53']);
  });
});

describe('Berechnete Koordinaten', () => {
  const vars = { A: 3, B: 1, C: 4 };
  const lookup = (n: string) => (vars as Record<string, number>)[n];

  it('zerlegt Grad/Minuten/Dezimalen', () => {
    expect(splitCoordPart('50° 5A.B(C*2)7')).toEqual({ deg: '50', min: '5A', frac: 'B(C*2)7' });
    expect(splitCoordPart('010 0A.BC0')).toEqual({ deg: '010', min: '0A', frac: 'BC0' });
  });

  it('rechnet aus', () => {
    const r = evaluateCalcCoord({ latHemi: 'N', lat: '50° 5A.B(C*2)7', lonHemi: 'E', lon: '010° 0C.ABC' }, lookup);
    expect(r.error).toBeUndefined();
    expect(r.points).toHaveLength(1);
    expect(formatCoords(r.points[0].lat, r.points[0].lon)).toBe("N 50° 53.187' E 010° 04.314'");
  });

  it('meldet fehlende Variablen', () => {
    const r = evaluateCalcCoord({ latHemi: 'N', lat: '50° 5X.000', lonHemi: 'E', lon: '010° 0Y.000' }, lookup);
    expect(r.missing).toEqual(['X', 'Y']);
  });

  it('prüft Minuten', () => {
    const r = evaluateCalcCoord({ latHemi: 'N', lat: '50° 7A.000', lonHemi: 'E', lon: '010° 00.000' }, lookup);
    expect(r.error).toContain('Minuten');
  });

  it('Bereiche ergeben mehrere Punkte', () => {
    const r = evaluateCalcCoord({ latHemi: 'N', lat: '50° 5[:1-2].000', lonHemi: 'E', lon: '010° 0[:3-4].000' }, lookup);
    expect(r.points).toHaveLength(4);
  });
});

describe('Schreibweisen wie in c:geo', () => {
  it('Punkt zwischen Variablen', () => {
    expect(evaluate('A.(A+1)(A+10)', { A: 1 })).toBe('1.211');
    expect(evaluate('3.A4A5', { A: 1 })).toBe('3.1415');
    expect(evaluate('A8.A2+1', { A: 10 })).toBeCloseTo(109.102, 9);
    expect(evaluate('.12*2')).toBeCloseTo(0.24, 9);
  });
  it('Platzhalter _', () => {
    const v = (e: string, A = 8) => Number(evaluate(e, { A }));
    expect(v('_A8._A2')).toBe(88.082);
    expect(v('_A8._A2', 10)).toBe(108.102);
    expect(v('8._1_A2')).toBe(8.01082);
    expect(v('8.A__A2', 14)).toBe(8.140142);
    expect(v('_A._A', 143)).toBe(143.143);
    expect(v('5._1')).toBe(5.01);
    expect(v('5._12')).toBe(5.012);
    expect(v('5._(8+1)')).toBe(5.09);
    expect(v('5._(8+5)')).toBe(5.13);
    expect(evaluate('_5.12')).toBe('5.12');
  });
  it('Kommentare', () => {
    expect(evaluate('4! #Kommentar')).toBe(24);
    expect(evaluate('123 #4# * 5')).toBe(615);
    expect(evaluate('123##*4')).toBe(492);
    expect(evaluate("len('a#b')")).toBe(3);
  });
  it('Anführungszeichen im Text', () => {
    expect(evaluate("'a\"b''c'")).toBe('a"b\'c');
    expect(evaluate("''''")).toBe("'");
  });
  it('Zahlenbereiche in Summe & Co., ungültige Länge, Variablenbedarf', () => {
    expect(evaluate("add('0-5')")).toBe(15);
    expect(evaluate("avg(10;'1-4')")).toBe(4);
    expect(() => evaluate("substr('abcde';2;8)")).toThrow();
    expect(compile("sum('A-C';D)").neededVars).toEqual(['A', 'B', 'C', 'D']);
  });
  it('Bereiche großzügig lesen', () => {
    const all = (e: string) => {
      const f = compile(e);
      return Array.from({ length: f.combinations }, (_, i) => Number(f.evaluate(() => undefined, i)));
    };
    expect(all('[:1-2, 8]*3')).toEqual([3, 6, 24]);
    expect(all('[:2-]')).toEqual([2]);
    expect(() => compile('[: ]')).toThrow();
  });
});

describe('Dezimalen einer Koordinate', () => {
  const at = (lat: string, vars: Record<string, string>) => {
    const r = evaluateCalcCoord({ latHemi: 'N', lat, lonHemi: 'E', lon: '010° 01.456' }, vars);
    return r.points.map((p) => formatCoords(p.lat, p.lon).slice(0, 13));
  };
  it('ergänzt vorne Nullen wie c:geo (nie hinten)', () => {
    expect(at('50° 59.(A*B)', { A: '2', B: '4' })).toEqual(["N 50° 59.008'"]);
    expect(at('50° 59.(A*B)', { A: '3', B: '8' })).toEqual(["N 50° 59.024'"]);
    expect(at('50° 59.AB', { A: '1', B: '2' })).toEqual(["N 50° 59.012'"]);
    expect(at('50° 59.A00', { A: '8' })).toEqual(["N 50° 59.800'"]);
    expect(at('50° 59.1(A+B)', { A: '2', B: '1' })).toEqual(["N 50° 59.013'"]);
  });
  it('meldet ergänzte Nullen', () => {
    const d = { latHemi: 'N' as const, lonHemi: 'E' as const, lon: '010° 01.456' };
    expect(evaluateCalcCoord({ ...d, lat: '50° 59.(A*B)' }, { A: '2', B: '4' }).points[0].padded).toBe(true);
    expect(evaluateCalcCoord({ ...d, lat: '50° 59.123' }, {}).points[0].padded).toBe(false);
  });
  it('ohne Punkt darf das Ergebnis selbst Kommastellen haben', () => {
    expect(at('50° A/100', { A: '40' })).toEqual(["N 50° 00.400'"]);
  });
});

describe('Bereiche in Variablen', () => {
  const def = { latHemi: 'N' as const, lat: '50° 59.1C3', lonHemi: 'E' as const, lon: '010° 01.4C6' };
  it('rechnet alle Möglichkeiten durch, gleiche Variable hat überall denselben Wert', () => {
    const r = evaluateCalcCoord(def, { C: '[:0-9]' });
    expect(r.points).toHaveLength(10);
    expect(r.points[3].label).toBe('C=3');
    expect(formatCoords(r.points[3].lat, r.points[3].lon)).toBe("N 50° 59.133' E 010° 01.436'");
  });
  it('auch über andere Variablen', () => {
    const r = evaluateCalcCoord(def, { C: 'D+1', D: '[:1,4]' });
    expect(r.points.map((p) => p.label)).toEqual(['D=1', 'D=4']);
    expect(formatCoords(r.points[1].lat, r.points[1].lon)).toBe("N 50° 59.153' E 010° 01.456'");
  });
  it('überspringt ungültige Kombinationen, Nummern bleiben gleich', () => {
    const r = evaluateCalcCoord({ ...def, lat: '50° C9.000' }, { C: '[:4-7]' });
    expect(r.points.map((p) => p.index)).toEqual([0, 1]);
    expect(r.skipped).toBe(2);
  });
  it('zeigt im Reiter die Anzahl der Werte', () => {
    expect(resolveVariables({ C: '[:0-9]' }).results.C.combinations).toBe(10);
    expect(resolveVariables({ C: '4' }).results.C.combinations).toBeUndefined();
  });
});

describe('recalcWaypoints', () => {
  const def = { id: 'C1', name: 'Final', latHemi: 'N' as const, lat: '50° 59.(A*B)', lonHemi: 'E' as const, lon: '010° 01.456' };
  const wp = { code: 'E1', name: 'Final', type: '', lat: 50.99667, lon: 10.02427, comment: '', own: true, calc: { defId: 'C1', index: 0 } };
  it('korrigiert alte Werte, lässt andere Wegpunkte in Ruhe', () => {
    const own = { ...wp, code: 'E2', calc: undefined };
    const r = recalcWaypoints([wp, own], [def], { A: '2', B: '4' }, true);
    expect(formatCoords(r[0].lat!, r[0].lon!)).toBe("N 50° 59.008' E 010° 01.456'");
    expect(r[1]).toBe(own);
  });
  it('behält bei der Umstellung alte Koordinaten, wenn Werte fehlen', () => {
    expect(recalcWaypoints([wp], [def], {}, true)[0]).toBe(wp);
    expect(recalcWaypoints([wp], [def], {})[0].lat).toBeNull();
  });
});
