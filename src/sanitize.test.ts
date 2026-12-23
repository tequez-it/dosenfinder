import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from './sanitize';

describe('sanitizeHtml', () => {
  it('entfernt alles Ausführbare', () => {
    const out = sanitizeHtml('<p onclick="x()">Hallo</p><script>x()</script><img src="x" onerror="x()"><a href="javascript:x()">Link</a>');
    expect(out).toContain('Hallo');
    expect(out).not.toMatch(/onclick|onerror|<script|javascript:/i);
  });

  it('lässt keine Ebenen über der App zu', () => {
    const out = sanitizeHtml('<div class="sheet-backdrop" style="position:fixed !important;top:0;left:0;z-index:9999;transform:scale(9);color:red">Bitte anmelden</div>');
    expect(out).not.toMatch(/position|z-index|top|left|transform|class=/);
  });

  it('behält normale Gestaltung (oft Teil von Rätseln)', () => {
    const out = sanitizeHtml('<span style="color: rgb(255, 255, 255); font-weight: bold;">N 50</span>');
    expect(out).toContain('color: rgb(255, 255, 255)');
    expect(out).toContain('font-weight: bold');
  });

  it('Links öffnen getrennt von der App', () => {
    expect(sanitizeHtml('<a href="https://example.invalid">x</a>')).toMatch(/target="_blank".*noopener noreferrer|noopener noreferrer.*target="_blank"/);
  });
});
