import { beforeEach, describe, expect, it } from 'vitest';
import type { FieldNote } from './fieldnotes';
import {
  DEFAULT_FILTERS, deleteNamedFilter, EMPTY_CONTEXT, filterText, isDefault, loadFilters, loadNamedFilters, matches, readFilters, saveNamedFilter,
  type FilterContext, type Filters,
} from './filters';
import { sizeName, typeDisplayName, type CacheSummary, type UserData } from './types';

const base: CacheSummary = {
  code: 'GCX', name: 'X', lat: 50, lon: 10, type: 'traditional', typeLabel: '', container: 'Micro',
  difficulty: 2, terrain: 3, owner: 'Müller & Co', found: false, available: true, archived: false, importedAt: 0,
  attrs: ['+dogs', '-available at all times'],
};
const user = (u: Partial<UserData>): UserData => ({ code: 'GCX', note: '', corrected: null, original: null, ownWaypoints: [], ...u }) as UserData;
const ctx = (c: { note?: Partial<FieldNote>; user?: Partial<UserData>; pos?: FilterContext['pos'] }): FilterContext => ({
  pos: c.pos ?? null,
  notes: new Map(c.note ? [['GCX', { code: 'GCX', type: 'note', date: '', text: '', exported: false, updatedAt: 0, ...c.note }]] : []),
  users: new Map(c.user ? [['GCX', user(c.user)]] : []),
});
const ok = (f: Partial<Filters>, c: Partial<CacheSummary> = {}, x: FilterContext = EMPTY_CONTEXT) => matches({ ...base, ...c }, { ...DEFAULT_FILTERS, ...f }, x);

describe('filters', () => {
  beforeEach(() => localStorage.clear());

  it('Standardfilter lässt alles durch', () => {
    expect(ok({})).toBe(true);
    expect(ok({}, { difficulty: null, attrs: undefined })).toBe(true);
    expect(isDefault(DEFAULT_FILTERS)).toBe(true);
  });

  it('Typ, D/T und Größe', () => {
    expect(ok({ types: ['multi'] })).toBe(false);
    expect(ok({ types: ['traditional', 'multi'] })).toBe(true);
    expect(ok({ dMin: 2.5 })).toBe(false);
    expect(ok({ tMax: 2.5 })).toBe(false);
    expect(ok({ dMin: 2 }, { difficulty: null })).toBe(false);
    expect(ok({ sizes: ['micro', 'small'] })).toBe(true);
    expect(ok({ sizes: ['small'] })).toBe(false);
  });

  it('Status mit Ja und Nein', () => {
    expect(ok({ status: { found: true } })).toBe(false);
    expect(ok({ status: { found: false } }, { found: true })).toBe(false);
    expect(ok({ status: { found: false } })).toBe(true);
    expect(ok({ status: { dnf: true } }, { dnf: true })).toBe(true);
    expect(ok({ status: { dnf: true } }, {}, ctx({ note: { type: 'dnf' } }))).toBe(true);
    expect(ok({ status: { dnf: true } }, { found: true, dnf: true })).toBe(false);
    expect(ok({ status: { log: true } }, {}, ctx({ note: {} }))).toBe(true);
    expect(ok({ status: { log: true } }, {}, ctx({ note: { exported: true } }))).toBe(false);
    expect(ok({ status: { disabled: true } }, { available: false })).toBe(true);
    expect(ok({ status: { disabled: true } }, { available: false, archived: true })).toBe(false);
    expect(ok({ status: { disabled: false, archived: false } }, { available: false, archived: true })).toBe(false);
    expect(ok({ status: { corrected: true } }, { corrected: true })).toBe(true);
    expect(ok({ status: { ownWaypoints: true } }, {}, ctx({ user: { ownWaypoints: [{} as never] } }))).toBe(true);
    expect(ok({ status: { ownWaypoints: true } })).toBe(false);
  });

  it('Attribute, Besitzer und Entfernung', () => {
    expect(ok({ attributes: { dogs: true } })).toBe(true);
    expect(ok({ attributes: { dogs: false } })).toBe(false);
    expect(ok({ attributes: { 'available at all times': false } })).toBe(true);
    expect(ok({ attributes: { boat: true } }, { attrs: undefined })).toBe(false);
    expect(ok({ owner: 'muller' })).toBe(true);
    expect(ok({ owner: 'meier' })).toBe(false);
    const near = ctx({ pos: { lat: 50.01, lon: 10 } }); // etwa 1,1 km
    expect(ok({ distMax: 1 }, {}, near)).toBe(false);
    expect(ok({ distMax: 2 }, {}, near)).toBe(true);
    expect(ok({ distMin: 2 }, {}, near)).toBe(false);
    // Ohne Standort nichts wegfiltern
    expect(ok({ distMax: 1 })).toBe(true);
  });

  it('Notiz und Listen', () => {
    const x = ctx({ user: { note: 'Lösung ist 42', lists: ['a'] } });
    expect(ok({ note: 'with' }, {}, x)).toBe(true);
    expect(ok({ note: 'with' })).toBe(false);
    expect(ok({ note: 'without' }, {}, x)).toBe(false);
    expect(ok({ note: 'without' })).toBe(true);
    expect(ok({ noteText: 'losung' }, {}, x)).toBe(true);
    expect(ok({ noteText: 'xyz' }, {}, x)).toBe(false);
    expect(ok({ lists: ['a', 'b'] }, {}, x)).toBe(true);
    expect(ok({ lists: ['b'] }, {}, x)).toBe(false);
  });

  it('liest Filter aus Version 0.9 und älter', () => {
    localStorage.setItem('dosenfinder.filters', JSON.stringify({ types: ['multi'], dMin: 1, dMax: 3, tMin: 1, tMax: 5, found: 'open' }));
    const f = loadFilters();
    expect(f).toEqual({ ...DEFAULT_FILTERS, types: ['multi'], dMax: 3, status: { found: false } });
    expect(readFilters({ found: 'all' })).toEqual(DEFAULT_FILTERS);
    expect(readFilters(null)).toEqual(DEFAULT_FILTERS);
  });

  it('Kurztext und benannte Filter', () => {
    const f: Filters = { ...DEFAULT_FILTERS, dMax: 2, status: { found: false }, distMax: 2.5, attributes: { dogs: true }, lists: ['a'] };
    expect(filterText(f, () => 'Harz')).toBe('D 1–2 · Nicht: Gefunden · bis 2,5 km · Hunde erlaubt · Harz');
    saveNamedFilter('Leicht', f);
    saveNamedFilter('Abends', DEFAULT_FILTERS);
    saveNamedFilter('Leicht', { ...f, dMax: 1 });
    expect(loadNamedFilters().map((x) => x.name)).toEqual(['Abends', 'Leicht']);
    expect(loadNamedFilters()[1].filters.dMax).toBe(1);
    expect(deleteNamedFilter('Leicht')).toHaveLength(1);
  });
});

describe('Typ-Anzeigename', () => {
  it('alte GPX-Namen werden übersetzt', () => {
    expect(typeDisplayName('Unknown Cache', 'mystery')).toBe('Mystery-Cache');
    expect(typeDisplayName('Cache In Trash Out Event', 'event')).toBe('CITO-Event');
    expect(sizeName('Other')).toBe('Sonstige');
    expect(sizeName('Micro')).toBe('Micro');
    expect(typeDisplayName('', 'multi')).toBe('Multi');
    expect(typeDisplayName('Irgendwas Neues', 'other')).toBe('Irgendwas Neues');
  });
});
