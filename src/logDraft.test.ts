import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, loadDraft, saveDraft } from './logDraft';

describe('Log-Entwurf', () => {
  beforeEach(() => localStorage.clear());

  it('übersteht Verlassen und Neuladen, getrennt je Cache', () => {
    saveDraft('GCTEST1', { type: 'dnf', date: '2026-12-23T16:30', text: 'Nichts gefunden' });
    expect(loadDraft('GCTEST1')).toEqual({ type: 'dnf', date: '2026-12-23T16:30', text: 'Nichts gefunden' });
    expect(loadDraft('GCTEST2')).toBeNull();
    clearDraft('GCTEST1');
    expect(loadDraft('GCTEST1')).toBeNull();
  });

  it('ignoriert unlesbare Einträge', () => {
    localStorage.setItem('dosenfinder.logdraft.GCTEST1', '{kaputt');
    expect(loadDraft('GCTEST1')).toBeNull();
    localStorage.setItem('dosenfinder.logdraft.GCTEST1', '{"text":1}');
    expect(loadDraft('GCTEST1')).toBeNull();
  });
});
