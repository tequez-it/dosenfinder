import { htmlToText } from './tools';
import type { CacheDetails } from './types';

/** Beschreibung und Hinweis als reiner Text, für die Suche nach Koordinaten und Formeln */
export function listingText(d: CacheDetails | undefined): string {
  if (!d) return '';
  return [
    d.shortDescriptionHtml ? htmlToText(d.shortDescription) : d.shortDescription,
    d.longDescriptionHtml ? htmlToText(d.longDescription) : d.longDescription,
    d.hint,
    ...d.waypoints.map((w) => w.comment),
  ].join('\n');
}
