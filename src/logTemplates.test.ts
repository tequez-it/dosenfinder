import { beforeEach, describe, expect, it } from 'vitest';
import type { FieldNote } from './fieldnotes';
import { DEFAULT_LOG_SETTINGS, fillTemplate, findNumber, keepFindCount, loadLogSettings, saveLogSettings } from './logTemplates';
import type { CacheSummary } from './types';

const cache: CacheSummary = {
  code: 'GCTEST1', name: 'Die alte Mühle', lat: 0, lon: 0, type: 'mystery', typeLabel: 'Unknown Cache', container: 'Micro',
  difficulty: 2.5, terrain: 1, owner: 'Testowner', found: false, available: true, archived: false, importedAt: 0,
};
const note = (code: string, type: FieldNote['type'], at: string): FieldNote => ({ code, type, date: at, text: '', exported: false, updatedAt: Date.parse(at), createdAt: Date.parse(at) });

describe('Log-Vorlagen', () => {
  beforeEach(() => localStorage.clear());

  it('ersetzt die Platzhalter', () => {
    const date = new Date(2026, 11, 5, 9, 7);
    const t = '[DATE] [TIME] [DAYOFWEEK] #[NUMBER] [OWNER] „[NAME]“ [GEOCODE] D[DIFFICULTY]/T[TERRAIN] [SIZE] [TYPE] [WASANDERES]';
    expect(fillTemplate(t, { code: 'GCTEST1', cache, date, number: 813 })).toBe(
      '05.12.2026 09:07 Samstag #813 Testowner „Die alte Mühle“ GCTEST1 D2,5/T1 Micro Mystery-Cache [WASANDERES]',
    );
    expect(fillTemplate('[DATETIME]: [NAME][OWNER]', { code: 'GCZ', cache: undefined, date, number: 1 })).toBe('05.12.2026 09:07: GCZ');
  });

  it('zählt ab der eingetragenen Fundzahl weiter', () => {
    const s = { ...DEFAULT_LOG_SETTINGS, findBase: 812, findBaseAt: '2026-12-01T00:00:00Z' };
    const notes = [
      note('GCALT', 'found', '2026-11-30T10:00:00Z'), // schon in den 812 enthalten
      note('GCA', 'found', '2026-12-02T10:00:00Z'),
      note('GCB', 'dnf', '2026-12-02T11:00:00Z'),
      note('GCC', 'attended', '2026-12-02T12:00:00Z'),
      note('GCD', 'found', '2026-12-03T12:00:00Z'), // nach dem Log, der gerade geschrieben wird
    ];
    expect(findNumber(s, 'GCNEU', new Date('2026-12-02T15:00:00Z'), notes, [])).toBe(815);
    // Beim erneuten Öffnen bleibt die Nummer gleich
    expect(findNumber(s, 'GCA', new Date('2026-12-02T10:00:00Z'), notes, [])).toBe(813);
  });

  it('ohne Angabe zählen die Funde in der App', () => {
    expect(findNumber(DEFAULT_LOG_SETTINGS, 'GCNEU', new Date(), [], [{ ...cache, found: true }, cache])).toBe(2);
  });

  it('gelöschte Logs verändern die Nummer nicht', () => {
    saveLogSettings({ ...DEFAULT_LOG_SETTINGS, findBase: 10, findBaseAt: '2026-12-01T00:00:00Z' });
    keepFindCount([note('GCA', 'found', '2026-12-02T10:00:00Z'), note('GCB', 'dnf', '2026-12-02T10:00:00Z'), note('GCC', 'found', '2026-11-02T10:00:00Z')]);
    expect(loadLogSettings().findBase).toBe(11);
  });
});
