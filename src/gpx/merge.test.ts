import { describe, expect, it } from 'vitest';
import { mergeLogs } from './merge';
import type { CacheLog } from '../types';

const log = (id: string, date: string, text = ''): CacheLog => ({ id, date, type: 'Found it', finder: 'Test', text });

describe('mergeLogs', () => {
  it('behält alte Logs, neueste zuerst, neue Fassung gewinnt', () => {
    const stored = [log('2', '2026-10-02T00:00:00Z', 'alt'), log('1', '2026-10-01T00:00:00Z')];
    const fresh = [log('3', '2026-10-03T00:00:00Z'), log('2', '2026-10-02T00:00:00Z', 'geändert')];
    const r = mergeLogs(fresh, stored);
    expect(r.map((l) => l.id)).toEqual(['3', '2', '1']);
    expect(r[1].text).toBe('geändert');
  });

  it('ein Import ohne Logs löscht nichts', () => {
    expect(mergeLogs([], [log('1', '2026-10-01T00:00:00Z')])).toHaveLength(1);
  });

  it('erkennt gleiche Logs auch ohne ID', () => {
    const l = log('', '2026-10-01T00:00:00Z');
    expect(mergeLogs([l], [{ ...l }])).toHaveLength(1);
  });
});
