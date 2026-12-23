import { describe, expect, it } from 'vitest';
import { markFor, statusText } from './marks';
import type { FieldNote } from './fieldnotes';
import type { CacheSummary } from './types';

const c = (p: Partial<CacheSummary> = {}): CacheSummary => ({
  code: 'GCX', name: 'X', lat: 0, lon: 0, type: 'traditional', typeLabel: '', container: '', difficulty: 1, terrain: 1,
  owner: '', found: false, available: true, archived: false, importedAt: 0, ...p,
});
const n = (p: Partial<FieldNote> = {}): FieldNote => ({ code: 'GCX', type: 'found', date: '2026-12-23T10:00:00Z', text: '', exported: false, updatedAt: 0, ...p });

describe('markFor', () => {
  it('Farben wie in c:geo', () => {
    expect(markFor(c())).toBe('');
    expect(markFor(c({ found: true }))).toBe('found');
    expect(markFor(c({ found: true }), n())).toBe('found-log');
    expect(markFor(c(), n({ type: 'dnf' }))).toBe('log');
    expect(markFor(c(), n({ type: 'dnf', exported: true }))).toBe('dnf');
    expect(markFor(c({ dnf: true }))).toBe('dnf');
  });
});

describe('statusText', () => {
  it('fasst den Stand zusammen', () => {
    const d = () => '23.12.2026';
    expect(statusText(c(), undefined, d)).toBe('');
    expect(statusText(c({ found: true }), n(), d)).toBe('Gespeicherter Log (23.12.2026), Gefunden');
    expect(statusText(c({ available: false, dnf: true }), undefined, d)).toBe('Nicht gefunden, Deaktiviert');
    expect(statusText(c({ archived: true, available: false }), undefined, d)).toBe('Archiviert');
  });
});
