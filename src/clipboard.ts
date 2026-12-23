import { parseCoords } from './format';
import type { LatLon } from './geo';
import { findCoordsInText } from './tools';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** iOS zeigt dafür kurz den Knopf „Einsetzen“; null = nicht erlaubt oder leer */
export async function pasteText(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim() || null;
  } catch {
    return null;
  }
}

/** Koordinate aus beliebigem Text, z. B. aus einer Nachricht */
export function coordsFromText(text: string): LatLon | null {
  // An Wörtern und Zeilen trennen: "Parken: 50.98538 N, 10.02427 E" → "50.98538 N, 10.02427 E"
  const pieces = text.split(/\n|[A-Za-zÄÖÜäöüß]{2,}/).map((p) => p.replace(/^[^\dNSEWO+-]+|[^\dA-Z°'"′″]+$/gi, ''));
  const piece = pieces.map((p) => parseCoords(p)).find((c) => c !== null);
  return parseCoords(text) ?? findCoordsInText(text)[0] ?? piece ?? null;
}
