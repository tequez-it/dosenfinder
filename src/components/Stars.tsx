const STAR = 'M8 1.300l2.050 4.250 4.650.650-3.380 3.250.820 4.650L8 11.900l-4.140 2.200.820-4.650L1.300 6.200l4.650-.650z';
const HALF = 'M8 1.300L5.950 5.550 1.300 6.200l3.380 3.250-.820 4.650L8 11.900z';

/** Wertung von 1 bis 5 als Sterne, auch halbe. */
export function Stars({ value, size = 17 }: { value: number | null; size?: number }) {
  if (value === null) return null;
  return (
    <span class="stars" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg width={size} height={size} viewBox="0 0 16 16">
          <path d={STAR} fill={value >= i + 1 ? 'var(--accent)' : '#5a5a5a'} />
          {value >= i + 0.5 && value < i + 1 && <path d={HALF} fill="var(--accent)" />}
        </svg>
      ))}
    </span>
  );
}
