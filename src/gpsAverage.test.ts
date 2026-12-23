import { describe, expect, it } from 'vitest';
import { averagePosition } from './gpsAverage';
import { distance } from './geo';

describe('GPS-Mittelung', () => {
  it('genaue Messungen zählen mehr', () => {
    expect(averagePosition([])).toBeNull();
    const r = averagePosition([{ lat: 50, lon: 10, accuracy: 5 }, { lat: 50.0002, lon: 10, accuracy: 5 }, { lat: 51, lon: 10, accuracy: 5000 }])!;
    expect(distance(r, { lat: 50.0001, lon: 10 })).toBeLessThan(1);
    expect(averagePosition([{ lat: 0, lon: 179.9999, accuracy: 3 }, { lat: 0, lon: -179.9999, accuracy: 3 }])!.lon).toBeCloseTo(180, 5);
  });
});
