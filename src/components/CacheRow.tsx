import { formatDistance, formatRating } from '../geo';
import { hashFor } from '../routes';
import type { Mark } from '../marks';
import { sizeName, type CacheSummary } from '../types';
import { TypeIcon } from './TypeIcon';

export const CACHE_ROW_HEIGHT = 67;

/** Kleine Kompassnadel zum Cache. Dreht sich über --heading mit (siehe HeadingVar). */
export function Needle({ bearing }: { bearing: number }) {
  return (
    <svg class="needle" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" style={{ '--bearing': `${Math.round(bearing)}deg` }}>
      <path d="M11 1.500l6 18-6-4.200-6 4.200z" fill="#f39200" />
      <path d="M11 1.500v13.800l-6 4.200z" fill="#ffc46b" />
    </svg>
  );
}

interface Props {
  cache: CacheSummary;
  mark: Mark;
  dist: number | null;
  bearing: number | null;
  /** Auswahlmodus: true/false = Häkchen, undefined = aus */
  selected?: boolean;
  onOpen?: () => void;
  onToggle?: () => void;
}

/** Eine Zeile der Cache-Liste: Fund-Streifen, Typ, Name mit Eckdaten, Entfernung mit Nadel. */
export function CacheRow({ cache: c, mark, dist, bearing, selected, onOpen, onToggle }: Props) {
  const off = c.archived || !c.available;
  const body = (
    <>
      <span class={`mark ${mark ? `mark-${mark}` : ''}`} />
      {selected !== undefined && <span class={`checkbox ${selected ? 'checkbox-on' : ''}`} />}
      <TypeIcon type={c.type} found={c.found} dimmed={off} />
      <div class="cache-main">
        <div class={`cache-name ${off ? 'disabled' : ''} ${c.archived ? 'archived' : ''}`}>{c.name}</div>
        <div class="cache-meta">
          {c.code} · D {formatRating(c.difficulty)} · T {formatRating(c.terrain)}
          {c.container && ` · ${sizeName(c.container)}`}
        </div>
      </div>
      <div class="cache-dist">
        {dist !== null && bearing !== null ? (
          <>
            {formatDistance(dist)}
            <Needle bearing={bearing} />
          </>
        ) : (
          '–'
        )}
      </div>
    </>
  );
  if (selected !== undefined) {
    return (
      <button class="cache-row" role="checkbox" aria-checked={selected} onClick={onToggle}>
        {body}
      </button>
    );
  }
  return (
    <a class="cache-row" href={hashFor({ name: 'cache', code: c.code })} onClick={onOpen}>
      {body}
    </a>
  );
}
