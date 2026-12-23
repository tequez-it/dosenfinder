import { attributeName } from '../attributes';
import { ATTRIBUTE_SHAPES } from '../icons/shapes';
import type { CacheAttribute } from '../types';

export function attributeLabel(a: CacheAttribute): string {
  return a.inc ? attributeName(a.name) : `Nicht: ${attributeName(a.name)}`;
}

/** Attribut als kleines Bild; rot durchgestrichen heißt „nicht“. Unbekannte zeigen ihre Anfangsbuchstaben. */
export function AttributeIcon({ attribute, size = 38 }: { attribute: CacheAttribute; size?: number }) {
  const shapes = ATTRIBUTE_SHAPES[attribute.name.trim().toLowerCase()] ?? [{ t: [attribute.name.trim().slice(0, 3)] }];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" class="attr-icon" role="img" aria-label={attributeLabel(attribute)}>
      <rect x="1" y="1" width="22" height="22" rx="4.500" fill="#000" stroke="#fff" stroke-width="1.300" />
      {shapes.map((s) => {
        if ('f' in s) return <path d={s.f} fill="#fff" />;
        if ('s' in s) return <path d={s.s} fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" />;
        const two = s.t.length > 1;
        const longest = Math.max(...s.t.map((x) => x.length));
        const fs = longest <= 1 ? 11 : longest === 2 ? 10 : longest === 3 ? 8.5 : 7;
        return s.t.map((line, i) => (
          <text x="12" y={two ? (i === 0 ? 11.5 : 19) : 12 + fs * 0.36} text-anchor="middle" font-size={two ? Math.min(fs, 8) : fs} font-weight="700" fill="#fff">
            {line}
          </text>
        ));
      })}
      {!attribute.inc && <path d="M4 20L20 4" stroke="#ff5a5f" stroke-width="2.600" stroke-linecap="round" />}
    </svg>
  );
}
