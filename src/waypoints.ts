import type { CacheDetails, UserData, Waypoint } from './types';

/**
 * Wegpunkte aus dem Listing, bei denen der Nutzer fehlende Koordinaten selbst
 * eingetragen hat (z. B. das Final eines Multis). Liefert die Datei später
 * eigene Koordinaten, gelten die aus der Datei.
 */
export function listingWaypoints(details: CacheDetails | undefined, user: UserData): Waypoint[] {
  return (details?.waypoints ?? []).map((w) => {
    const c = user.waypointCoords?.[w.code];
    return c && (w.lat === null || w.lon === null) ? { ...w, lat: c.lat, lon: c.lon, userCoords: true } : w;
  });
}

/** Wegpunkte aus dem Listing plus eigene Wegpunkte */
export function allWaypoints(details: CacheDetails | undefined, user: UserData): Waypoint[] {
  return [...listingWaypoints(details, user), ...user.ownWaypoints];
}
