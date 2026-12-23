import { describe, expect, it } from 'vitest';
import { coordsFromText } from './clipboard';

describe('Koordinate aus der Zwischenablage', () => {
  it('auch mitten im Text', () => {
    const want = { lat: 50.98538, lon: 10.02427 };
    for (const t of ['50.98538, 10.02427', 'Parken: 50.98538 N, 10.02427 E', 'Hier ist es:\nN 50° 59.1228 E 010° 01.4562\nViel Spaß', 'Das Final liegt bei N 50° 59.1228 E 010° 01.4562.', 'Ziel 50.98538 10.02427 (Bank)']) {
      const c = coordsFromText(t);
      expect(c, t).not.toBeNull();
      expect(c!.lat, t).toBeCloseTo(want.lat, 5);
      expect(c!.lon, t).toBeCloseTo(want.lon, 5);
    }
    expect(coordsFromText('Treffen um 14.30 am Turm')).toBeNull();
    expect(coordsFromText('Tel. 0171 1234567')).toBeNull();
  });
});
