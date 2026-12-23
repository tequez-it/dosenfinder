import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { countTiles, inBounds, MAX_ZOOM, tileKey, tilesFor } from './region';
import { mapStyle } from './style';

const b = { west: 11.4, south: 49.9, east: 11.67, north: 50.09 };

describe('Kacheln einer Region', () => {
  it('Anzahl stimmt mit der Aufzählung überein, jede Kachel nur einmal', () => {
    const t = tilesFor(b);
    expect(t).toHaveLength(countTiles(b));
    expect(new Set(t.map(tileKey)).size).toBe(t.length);
    expect(t[0]).toEqual({ z: 0, x: 0, y: 0 });
    expect(t.filter((x) => x.z === MAX_ZOOM).length).toBeGreaterThan(150);
  });
  it('bekannte Kachel ist dabei, Mitte kommt vor dem Rand', () => {
    // Berlin, Brandenburger Tor: 14/8800/5373
    expect(tilesFor({ west: 13.377, east: 13.378, south: 52.516, north: 52.5165 }).map(tileKey)).toContain('14/8800/5373');
    const t = tilesFor(b).filter((x) => x.z === MAX_ZOOM);
    const mx = (Math.min(...t.map((x) => x.x)) + Math.max(...t.map((x) => x.x))) / 2;
    expect(Math.abs(t[0].x - mx)).toBeLessThanOrEqual(1);
    expect(Math.abs(t[t.length - 1].x - mx)).toBeGreaterThan(3);
  });
  it('Weltkarte bleibt in den Grenzen', () => {
    const all = countTiles({ west: -180, south: -90, east: 180, north: 90 });
    expect(all).toBe(Array.from({ length: MAX_ZOOM + 1 }, (_, z) => 4 ** z).reduce((x, y) => x + y, 0));
    expect(inBounds({ lat: 50, lon: 11.5 }, b)).toBe(true);
    expect(inBounds({ lat: 51, lon: 11.5 }, b)).toBe(false);
  });
});

describe('Kartenstil', () => {
  it('ist gültig und zeigt immer nur eine Quelle', () => {
    for (const s of ['osm', 'vektor'] as const) {
      const style = mapStyle(s);
      expect(validateStyleMin(style).map((e) => e.message)).toEqual([]);
      const visible = style.layers.filter((l) => l.layout?.visibility === 'visible').map((l) => (l.id === 'osm' ? 'osm' : 'vektor'));
      expect([...new Set(visible)]).toEqual([s]);
    }
  });
});
