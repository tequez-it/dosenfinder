import type { LatLon } from '../geo';

/** Punkte, die nur vorübergehend auf der Karte stehen, z. B. alle möglichen Lösungen einer Formel */
export interface PreviewPoint extends LatLon {
  label: string;
}

let preview: { code: string; points: PreviewPoint[] } | null = null;

export function setPreview(code: string, points: PreviewPoint[]): void {
  preview = { code, points };
}

export function getPreview(code: string | undefined): PreviewPoint[] {
  return preview && preview.code === code ? preview.points : [];
}

export function clearPreview(): void {
  preview = null;
}
