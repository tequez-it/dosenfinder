import { TYPE_STYLE } from '../icons/shapes';
import type { CacheType } from '../types';

/** Größe eines Markers auf der Karte in CSS-Pixeln: runde Scheibe mit Spitze nach unten */
export const ICON_WIDTH = 38;
export const ICON_HEIGHT = 44;

export type IconState = 'open' | 'found' | 'log' | 'dnf';
export const ICON_STATES: IconState[] = ['open', 'found', 'log', 'dnf'];

export function iconName(type: CacheType, state: IconState): string {
  return `cache-${type}-${state}`;
}

function canvas(width: number, height: number, ratio: number): CanvasRenderingContext2D {
  const el = document.createElement('canvas');
  el.width = Math.round(width * ratio);
  el.height = Math.round(height * ratio);
  const ctx = el.getContext('2d')!;
  ctx.scale(ratio, ratio);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return ctx;
}

const imageOf = (ctx: CanvasRenderingContext2D) => ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

/**
 * Zeichnet die Typ-Symbole (gleiche Bilder wie in der Liste) als Marker für die Karte.
 * Gezeichnet wird in Geräteauflösung, damit sie auf dem iPhone scharf sind.
 */
export function createIcon(type: CacheType, state: IconState, ratio: number): ImageData {
  const ctx = canvas(ICON_WIDTH, ICON_HEIGHT, ratio);
  const s = TYPE_STYLE[type];
  // Spitze zeigt auf den genauen Punkt
  ctx.fillStyle = '#383838';
  ctx.fill(new Path2D('M18 43.500l-6-9h12z'));
  ctx.beginPath();
  ctx.arc(18, 19, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#383838';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(18, 19, 13.8, 0, Math.PI * 2);
  ctx.fillStyle = s.color;
  ctx.fill();
  // Bild aus dem 28er-Raster in die Scheibe setzen
  ctx.save();
  ctx.translate(18 - 14, 19 - 14);
  for (const shape of s.shapes) {
    const path = new Path2D(shape.d);
    if (shape.fill) {
      ctx.fillStyle = shape.fill;
      ctx.fill(path);
    }
    if (shape.stroke) {
      ctx.strokeStyle = shape.stroke;
      ctx.lineWidth = shape.width ?? 1.5;
      ctx.setLineDash(shape.dash ?? []);
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
  }
  ctx.restore();

  if (state !== 'open') {
    // Plakette unten rechts: Haken = gefunden, Stift-Punkt = gespeicherter Log, Kreuz = nicht gefunden
    ctx.beginPath();
    ctx.arc(30, 29, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = state === 'log' ? '#ff7700' : '#fff';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#1a1a1a';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = state === 'found' ? '#12803c' : state === 'dnf' ? '#c8202a' : '#fff';
    const mark = state === 'found' ? 'M27 29.300l2.100 2.100 3.900-4.200' : state === 'dnf' ? 'M27.700 26.700l4.600 4.600M32.300 26.700l-4.600 4.600' : 'M27.500 29h.01M30 29h.01M32.500 29h.01';
    ctx.stroke(new Path2D(mark));
  }
  return imageOf(ctx);
}

/** Oranger Ring um den ausgewählten Marker, gleiche Größe und Lage wie die Marker */
export function createRing(ratio: number): ImageData {
  const ctx = canvas(ICON_WIDTH + 8, ICON_HEIGHT + 4, ratio);
  ctx.beginPath();
  ctx.arc(22, 23, 19.5, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#f39200';
  ctx.stroke();
  return imageOf(ctx);
}

/** Eigener Standort: blauer Punkt, mit bekannter Blickrichtung zusätzlich ein Pfeil nach oben */
export const ME_SIZE = 52;
export function createMe(arrow: boolean, ratio: number): ImageData {
  const ctx = canvas(ME_SIZE, ME_SIZE, ratio);
  const m = ME_SIZE / 2;
  if (arrow) {
    ctx.fillStyle = '#1a73e8';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    const tip = new Path2D(`M${m} 2l10 15q-10-6-20 0z`);
    ctx.fill(tip);
    ctx.stroke(tip);
  }
  ctx.beginPath();
  ctx.arc(m, m, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#1a73e8';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  return imageOf(ctx);
}

/** Kleines Schild mit Text und Spitze, für mögliche Lösungen einer Formel */
export function createLabel(text: string, ratio: number): ImageData {
  const short = text.length > 14 ? `${text.slice(0, 13)}…` : text;
  const font = '600 13px -apple-system, sans-serif';
  const probe = canvas(1, 1, 1);
  probe.font = font;
  const w = Math.ceil(probe.measureText(short).width) + 16;
  const ctx = canvas(w, 32, ratio);
  ctx.fillStyle = '#6a1b9a';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  const m = w / 2;
  const box = new Path2D(`M4 1h${w - 8}a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3h${-(m - 9)}l-5 8-5-8H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z`);
  ctx.fill(box);
  ctx.stroke(box);
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(short, m, 12.5);
  return imageOf(ctx);
}
