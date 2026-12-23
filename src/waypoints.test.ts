import { describe, expect, it } from 'vitest';
import { allWaypoints } from './waypoints';
import type { CacheDetails, UserData, Waypoint } from './types';

const wp = (code: string, lat: number | null): Waypoint => ({ code, name: code, type: 'Final Location', lat, lon: lat === null ? null : 10, comment: '' });
const details = (w: Waypoint[]) => ({ waypoints: w }) as CacheDetails;
const user: UserData = {
  code: 'GCTEST2', note: '', corrected: null, original: null,
  ownWaypoints: [{ ...wp('EIGEN1', 52), own: true }],
  waypointCoords: { FNTEST2: { lat: 51, lon: 11 } },
};

describe('allWaypoints', () => {
  it('ergänzt eingetragene Koordinaten und hängt eigene Wegpunkte an', () => {
    const r = allWaypoints(details([wp('PKTEST2', 50), wp('FNTEST2', null)]), user);
    expect(r.map((w) => w.code)).toEqual(['PKTEST2', 'FNTEST2', 'EIGEN1']);
    expect(r[1]).toMatchObject({ lat: 51, lon: 11, userCoords: true });
    expect(r[0].userCoords).toBeUndefined();
  });

  it('Koordinaten aus der Datei haben Vorrang', () => {
    const r = allWaypoints(details([wp('FNTEST2', 50)]), user);
    expect(r[0]).toMatchObject({ lat: 50, lon: 10 });
    expect(r[0].userCoords).toBeUndefined();
  });
});
