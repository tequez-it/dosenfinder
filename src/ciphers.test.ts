import { describe, expect, it } from 'vitest';
import {
  atbash, brailleChar, caesarAll, decodeBraille, decodeMorse, decodeNumbers, encodeMorse, isMorse, lettersNumbers, phoneKeys, polybios, polybiosSquare,
  rot47, rot5, shift, vigenere, type Decoded,
} from './ciphers';

const row = (r: Decoded[], label: string) => r.find((x) => x.label.startsWith(label))?.value;

describe('Entschlüsselung', () => {
  it('Caesar: alle Verschiebungen, die wahrscheinliche ist markiert', () => {
    expect(shift('Dose Zz!', 1)).toBe('Eptf Aa!');
    const r = caesarAll(shift('Der Schatz liegt unter der alten Brücke', 7));
    expect(r).toHaveLength(25);
    expect(r.find((x) => x.likely)?.value).toBe('Der Schatz liegt unter der alten Brücke');
    expect(r.find((x) => x.likely)?.label).toBe('ROT19');
    expect(caesarAll('abc').some((x) => x.likely)).toBe(false);
    expect(caesarAll('123')).toEqual([]);
  });

  it('ROT5, ROT47, Atbash', () => {
    expect(rot5('N 50 12')).toBe('N 05 67');
    expect(rot47('Hallo 123')).toBe('w2==@ `ab');
    expect(rot47(rot47('Dose #42'))).toBe('Dose #42');
    expect(atbash('Abc XYZ')).toBe('Zyx CBA');
  });

  it('Vigenère', () => {
    // Bekanntes Beispiel aus Lehrbüchern
    expect(vigenere('ATTACKATDAWN', 'LEMON', true)).toBe('LXFOPVEFRNHR');
    expect(vigenere('LXFOPVEFRNHR', 'lemon')).toBe('ATTACKATDAWN');
    expect(vigenere('Lxf opv, EFRNHR', 'LEMON')).toBe('Att ack, ATDAWN');
    expect(vigenere('ABC', '')).toBe('');
  });

  it('Morse', () => {
    expect(decodeMorse('... --- ...')).toBe('SOS');
    expect(decodeMorse('−·· −−− ··· · / ..... -----')).toBe('DOSE 50');
    expect(decodeMorse('-. --- .-. -..  ..-. ..--')).toBe('NORD FÜ');
    expect(decodeMorse('..-..-..')).toBe('?');
    expect(encodeMorse('Dose 5')).toBe('-.. --- ... . / .....');
    expect(isMorse('.- / -...')).toBe(true);
    expect(isMorse('a.b')).toBe(false);
  });

  it('Braille', () => {
    expect(decodeBraille('⠙⠕⠎⠑')).toBe('dose');
    expect(decodeBraille('145 135 234 15')).toBe('dose');
    expect(decodeBraille('1-4-5 / 3456 15 245')).toBe('d 50');
    expect(decodeBraille('3456 1 12 / 1 12')).toBe('12 ab');
    expect(brailleChar('145')).toBe('⠙');
  });

  it('Zahlensysteme', () => {
    expect(row(decodeNumbers('01000100 01101111 01110011 01100101'), 'Binär → Text')).toBe('Dose');
    expect(row(decodeNumbers('01000100011011110111001101100101'), 'Binär → Text')).toBe('Dose');
    expect(row(decodeNumbers('101010'), 'Binär → Dezimal')).toBe('42');
    expect(row(decodeNumbers('00100 01111'), 'Binär → Buchstaben')).toBe('DO');
    expect(row(decodeNumbers('44 6F 73 65'), 'Hexadezimal → Text')).toBe('Dose');
    expect(row(decodeNumbers('446F7365'), 'Hexadezimal → Text')).toBe('Dose');
    expect(row(decodeNumbers('FF'), 'Hexadezimal → Dezimal')).toBe('255');
    expect(row(decodeNumbers('68 111 115 101'), 'Dezimal → Text')).toBe('Dose');
    expect(row(decodeNumbers('255'), 'Dezimal → Hexadezimal')).toBe('FF');
    expect(row(decodeNumbers('Dose!'), 'Text → Dezimal')).toBe('68 111 115 101 33');
    expect(decodeNumbers('  ')).toEqual([]);
  });

  it('Buchstaben und Zahlen', () => {
    const r = lettersNumbers('Alte Dose');
    expect(row(r, 'Buchstaben')).toBe('1 12 20 5 / 4 15 19 5');
    expect(row(r, 'Wortwert (Summe)')).toBe('81');
    expect(row(r, 'Wortwert je Wort')).toBe('38 43');
    expect(row(r, 'Quersumme')).toBe('9');
    expect(row(lettersNumbers('4-15-19-5'), 'Zahlen → Buchstaben (A=1)')).toBe('DOSE');
    expect(row(lettersNumbers('3 14 18 4'), 'Zahlen → Buchstaben (A=0)')).toBe('DOSE');
    expect(lettersNumbers('99')).toEqual([]);
  });

  it('Handytasten', () => {
    expect(row(phoneKeys('3 666 7777 33'), 'Mehrfach')).toBe('DOSE');
    expect(row(phoneKeys('44 33 0 555'), 'Mehrfach')).toBe('HE L');
    expect(row(phoneKeys('Dose'), 'Eine Ziffer')).toBe('3673');
    expect(row(phoneKeys('Dose'), 'Mehrfach')).toBe('3 666 7777 33');
  });

  it('Polybios', () => {
    expect(polybiosSquare()).toBe('ABCDEFGHIKLMNOPQRSTUVWXYZ');
    expect(polybiosSquare('Jasmin')).toMatch(/^IASMNBCDEF/);
    expect(row(polybios('14 34 43 15'), 'Zeile')).toBe('DOSE');
    expect(row(polybios('41 43 34 51'), 'Spalte')).toBe('DOSE');
    expect(row(polybios('Dose'), 'Text')).toBe('14 34 43 15');
  });
});
