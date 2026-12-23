import type { CacheType } from '../types';
import { TYPE_STYLE, type Shape } from '../icons/shapes';

interface Props {
  type: CacheType;
  found?: boolean;
  dimmed?: boolean;
  size?: number;
  /** weißer Rand, z. B. auf farbigem Grund */
  ring?: boolean;
}

export function Shapes({ shapes }: { shapes: Shape[] }) {
  return (
    <>
      {shapes.map((s) => (
        <path
          d={s.d}
          fill={s.fill ?? 'none'}
          stroke={s.stroke}
          stroke-width={s.width}
          stroke-dasharray={s.dash?.join(' ')}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      ))}
    </>
  );
}

/** Eigenes Bildsymbol je Cache-Typ: runder Grund in der Farbe des Typs, weißes Bild darauf. */
export function TypeIcon({ type, found = false, dimmed = false, size = 34, ring = false }: Props) {
  const s = TYPE_STYLE[type];
  return (
    <svg width={size} height={size} viewBox="0 0 29.500 29.500" class="type-icon" style={{ opacity: dimmed ? 0.55 : 1 }} aria-hidden="true">
      <circle cx="14" cy="14" r={ring ? 12.7 : 13.5} fill={s.color} stroke={ring ? '#fff' : undefined} stroke-width={ring ? 1.6 : undefined} />
      <Shapes shapes={s.shapes} />
      {found && (
        <>
          <circle cx="23.500" cy="23.500" r="5.200" fill="#fff" stroke="#1a1a1a" stroke-width="1" />
          <path d="M21.200 23.700l1.700 1.700 3-3.200" fill="none" stroke="#12803c" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" />
        </>
      )}
    </svg>
  );
}
