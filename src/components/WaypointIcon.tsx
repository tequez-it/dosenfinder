import { waypointTypeOr } from '../waypointTypes';

const SIGNS: Record<string, string> = {
  flag: 'M8 19V5h9l-2 3.500 2 3.500H8',
  stage: 'M6 17l5-9 3 5 2-3 3 7z',
  question: 'M9 9a3 3 0 1 1 4 2.800c-.8.400-1 1-1 2.200M12 17.500h.01',
  parking: 'M9 18V6h4a3.500 3.500 0 0 1 0 7H9',
  trail: 'M12 18v-5M12 13l-5-4M12 13l5-4M7 13V9h4M17 13V9h-4',
  dot: 'M12 8v8M8 12h8',
};

/** Kleines Symbol je Wegpunkt-Typ (selbst gezeichnet) */
export function WaypointIcon({ type, size = 30 }: { type: string; size?: number }) {
  const t = waypointTypeOr(type);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" class="wp-icon" role="img" aria-label={t.label}>
      <rect x="1" y="1" width="22" height="22" rx="5" fill={t.color} stroke="#fff" stroke-width="1.200" />
      <path d={SIGNS[t.sign]} fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
