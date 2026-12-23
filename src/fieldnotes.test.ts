import { describe, expect, it } from 'vitest';
import { buildFieldNotesText, encodeUtf16le, foundAfter, typesFor, type FieldNote } from './fieldnotes';

const note = (p: Partial<FieldNote>): FieldNote => ({
  code: 'GCTEST1',
  type: 'found',
  date: '2026-11-12T18:30:05.000Z',
  text: 'TFTC',
  exported: false,
  updatedAt: 0,
  ...p,
});

describe('Field Notes', () => {
  it('Format wie geocache_visits.txt, älteste zuerst', () => {
    const txt = buildFieldNotesText([
      note({ code: 'GCTEST2', type: 'dnf', date: '2026-11-12T19:00:00.000Z', text: 'Nichts "gefunden"' }),
      note({}),
    ]);
    expect(txt).toBe(
      'GCTEST1,2026-11-12T18:30:05Z,Found it,"TFTC"\n' +
        "GCTEST2,2026-11-12T19:00:00Z,Didn't find it,\"Nichts 'gefunden'\"\n",
    );
  });

  it('mehrzeiliger Text bleibt erhalten', () => {
    expect(buildFieldNotesText([note({ text: 'Zeile 1\r\nZeile 2' })])).toContain('"Zeile 1\nZeile 2"');
  });

  it('UTF-16LE ohne BOM', () => {
    expect([...encodeUtf16le('Aä')]).toEqual([0x41, 0x00, 0xe4, 0x00]);
  });

  it('Logtypen je Cache-Typ', () => {
    expect(typesFor('event')).toEqual(['attended', 'note']);
    expect(typesFor('traditional')[0]).toBe('found');
  });

  it('Fund-Markierung: von der Note gesetzt und mit ihr wieder zurückgenommen', () => {
    // offen → gefunden geloggt
    expect(foundAfter(false, 'found')).toEqual({ found: true, setFound: true });
    const prev = note({ setFound: true });
    // auf DNF geändert, gelöscht, nur Text geändert
    expect(foundAfter(true, 'dnf', prev)).toEqual({ found: false, setFound: false });
    expect(foundAfter(true, null, prev).found).toBe(false);
    expect(foundAfter(true, 'found', prev)).toEqual({ found: true, setFound: true });
    // Notes aus älteren Versionen ohne die Angabe
    expect(foundAfter(true, null, note({})).found).toBe(false);
  });

  it('Fund-Markierung: ein schon bekannter Fund bleibt erhalten', () => {
    expect(foundAfter(true, 'found')).toEqual({ found: true, setFound: false });
    expect(foundAfter(true, null, note({ setFound: false })).found).toBe(true);
    expect(foundAfter(true, 'note').found).toBe(true);
  });
});
