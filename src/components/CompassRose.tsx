interface Props {
  /** Drehung der Rose in Grad (fortlaufend, damit die Animation den kurzen Weg nimmt) */
  rose: number;
  /** Drehung des Zielzeigers, null = Richtung unbekannt */
  target: number | null;
  /** ohne Kompass weich bewegen (Werte kommen dann nur ca. einmal pro Sekunde) */
  smooth: boolean;
  label: string;
}

const NUMBERS = Array.from({ length: 12 }, (_, i) => i * 30);
const LETTERS: [string, number][] = [['N', 0], ['O', 90], ['S', 180], ['W', 270]];

/** Kompassrose: Die Scheibe dreht sich mit Norden, der orange Zeiger weist zum Ziel. */
export function CompassRose({ rose, target, smooth, label }: Props) {
  const cls = smooth ? 'rose-turn rose-smooth' : 'rose-turn';
  return (
    <svg class="rose" viewBox="0 0 320 320" role="img" aria-label={label}>
      <circle cx="160" cy="160" r="140" fill="#33393f" stroke="#c9ced2" stroke-width="3" />
      <g class={cls} style={{ transform: `rotate(${rose}deg)` }}>
        <circle cx="160" cy="160" r="109" fill="#eceff1" />
        <circle cx="160" cy="160" r="112" fill="none" stroke="#c9ced2" stroke-width="7" pathLength={360} stroke-dasharray="0.7 4.3" stroke-dashoffset="0.350" />
        <circle cx="160" cy="160" r="102" fill="none" stroke="#2b3035" stroke-width="10" pathLength={360} stroke-dasharray="1.2 28.8" stroke-dashoffset="0.600" />
        {NUMBERS.map((a) => (
          <text x="160" y="39" text-anchor="middle" font-size="13" font-weight="600" fill="#fff" transform={`rotate(${a} 160 160)`}>{a}</text>
        ))}
        {LETTERS.map(([l, a]) => (
          <text x="160" y="93" text-anchor="middle" font-size="24" font-weight="700" fill={l === 'N' ? '#c8202a' : '#2b3035'} transform={`rotate(${a} 160 160)`}>{l}</text>
        ))}
        <path d="M160 102l11 58h-22z" fill="#c8202a" />
        <path d="M160 218l11-58h-22z" fill="#8d959b" />
      </g>
      {target !== null && (
        <g class={cls} style={{ transform: `rotate(${target}deg)` }}>
          <path d="M160 26v118" stroke="#f39200" stroke-width="4" stroke-linecap="round" />
          <path d="M160 1l19 31q-19-8-38 0z" fill="#f39200" stroke="#000" stroke-width="2" stroke-linejoin="round" />
        </g>
      )}
      <circle cx="160" cy="160" r="8" fill="#33393f" stroke="#fff" stroke-width="2" />
    </svg>
  );
}
