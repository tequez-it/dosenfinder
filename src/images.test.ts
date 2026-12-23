import { describe, expect, it } from 'vitest';
import { findImages, secureUrl } from './images';
import type { CacheDetails } from './types';

const d = (short: string, long: string, html = true) =>
  ({ shortDescription: short, shortDescriptionHtml: html, longDescription: long, longDescriptionHtml: html }) as CacheDetails;

describe('Bilder aus der Beschreibung', () => {
  it('findet Bilder und Links auf Bilder, jedes nur einmal', () => {
    const r = findImages(d(
      '<img src="http://example.org/a.jpg" alt="Start">',
      '<p><IMG SRC="https://example.org/a.jpg"><img src="//example.org/b.png"><a href="https://example.org/spoiler.JPG">Spoiler</a> <a href="https://example.org/seite.html">x</a><img src="data:image/gif;base64,AAAA"></p>',
    ));
    expect(r).toEqual([
      { url: 'https://example.org/a.jpg', title: 'Start' },
      { url: 'https://example.org/b.png', title: '' },
      { url: 'https://example.org/spoiler.JPG', title: 'Spoiler' },
    ]);
  });
  it('Text ohne HTML und fehlende Details', () => {
    expect(findImages(d('', '<img src="https://example.org/a.jpg">', false))).toEqual([]);
    expect(findImages(undefined)).toEqual([]);
    expect(secureUrl(' HTTP://example.org/x ')).toBe('https://example.org/x');
  });
});
