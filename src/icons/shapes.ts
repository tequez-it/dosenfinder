/*
 * Selbst gezeichnete Symbole als Pfad-Daten. Aus denselben Daten entstehen die
 * Bilder in der App (SVG) und auf der Karte (Canvas, siehe map/icons.ts).
 */
import type { CacheType } from '../types';

export interface Shape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  dash?: number[];
}

const W = '#ffffff';
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Cache-Typen: Farbe des runden Grunds und weißes Bild darauf (Raster 28 × 28) */
export const TYPE_STYLE: Record<CacheType, { color: string; shapes: Shape[] }> = {
  // Dose mit Deckel
  traditional: {
    color: '#1f8a4c',
    shapes: [
      { d: 'M9.3 7h9.4a1.3 1.3 0 0 1 1.3 1.3v.8a1.3 1.3 0 0 1-1.3 1.300H9.300A1.300 1.300 0 0 1 8 9.100v-.8A1.300 1.300 0 0 1 9.300 7z', fill: W },
      { d: 'M9 11.800h10v7a2.200 2.200 0 0 1-2.200 2.200h-5.600A2.200 2.200 0 0 1 9 18.800z', fill: W },
    ],
  },
  // Stationen, durch einen Weg verbunden
  multi: {
    color: '#d97400',
    shapes: [
      { d: 'M8.500 19.500L13 9.500l6.800 6', stroke: W, width: 1.6 },
      { d: circle(8.5, 19, 2.5), fill: W },
      { d: circle(13, 9, 2.5), fill: W },
      { d: circle(20, 16, 3), fill: W },
    ],
  },
  // Puzzleteil
  mystery: { color: '#2566c4', shapes: [{ d: 'M7.500 11h3.400a2.400 2.400 0 1 1 4.200 0h3.400v3.300a2.400 2.400 0 1 1 0 4.200V21h-11z', fill: W }] },
  // Umschlag
  letterbox: {
    color: '#16758f',
    shapes: [
      { d: 'M8.100 9h11.800a1.600 1.600 0 0 1 1.600 1.600v7.300a1.600 1.600 0 0 1-1.600 1.600H8.100a1.600 1.600 0 0 1-1.600-1.600v-7.300A1.600 1.600 0 0 1 8.100 9z', fill: W },
      { d: 'M7.500 10.500l6.500 5 6.500-5', stroke: '#16758f', width: 1.6 },
    ],
  },
  // Gerät mit Abspielknopf
  wherigo: {
    color: '#6a5acd',
    shapes: [
      { d: 'M11 6h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', fill: W },
      { d: 'M12.200 10.600l4.600 3.400-4.600 3.400z', fill: '#6a5acd' },
    ],
  },
  // Berg mit Gesteinsschicht
  earth: {
    color: '#8a5a2b',
    shapes: [
      { d: 'M6 20L12.500 8l3.300 5.800 1.700-2.300L22 20z', fill: W },
      { d: 'M8.300 17.200h12', stroke: '#8a5a2b', width: 1.3 },
    ],
  },
  // Gestrichelte Dose: hier gibt es nichts zu finden
  virtual: { color: '#00808f', shapes: [{ d: 'M8.700 8.700h10.600M9.500 11.800v7a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-7', stroke: W, width: 1.8, dash: [2.2, 1.7] }] },
  webcam: {
    color: '#5d7a8c',
    shapes: [
      { d: 'M7.800 9.500h7.400a1.800 1.800 0 0 1 1.800 1.800v5.400a1.800 1.800 0 0 1-1.800 1.800H7.800A1.800 1.800 0 0 1 6 16.700v-5.400a1.800 1.800 0 0 1 1.800-1.800z', fill: W },
      { d: 'M18 13l4-2.500v7L18 15z', fill: W },
    ],
  },
  // Kalenderblatt
  event: {
    color: '#c5262c',
    shapes: [
      { d: 'M9.300 8.500h9.400a1.800 1.800 0 0 1 1.800 1.800v8.400a1.800 1.800 0 0 1-1.800 1.800H9.300a1.800 1.800 0 0 1-1.800-1.800v-8.400a1.800 1.800 0 0 1 1.800-1.800z', fill: W },
      { d: 'M10.800 6.500V10M17.200 6.500V10', stroke: W, width: 1.8 },
      { d: 'M7.500 12.200h13', stroke: '#c5262c', width: 1.3 },
      { d: circle(14, 16.3, 1.9), fill: '#c5262c' },
    ],
  },
  other: { color: '#6b6b6b', shapes: [{ d: 'M14 7.500l6.500 6.500-6.500 6.500L7.500 14z', fill: W }] },
};

/**
 * Attribut-Symbole (Raster 24 × 24, Zeichenfläche 4–20). Schlüssel wie in attributes.ts.
 * f = gefüllt, s = Linie, t = kurzer Text (bis zu zwei Zeilen).
 */
type AttrShape = { f: string } | { s: string } | { t: string[] };

const wheels = (x1: number, x2: number, y: number, r: number) => circle(x1, y, r) + circle(x2, y, r);
const WAVES = 'M4 15.500c1.800-1.500 2.700-1.500 4 0s2.700 1.500 4 0 2.700-1.500 4 0 2.200 1.500 4 0M4 19c1.800-1.500 2.700-1.500 4 0s2.700 1.500 4 0 2.700-1.500 4 0 2.200 1.500 4 0';

export const ATTRIBUTE_SHAPES: Record<string, AttrShape[]> = {
  'dogs': [{ f: 'M4 9.500l3.500-3 2 2.500h7l3-2.500V11l-1.500 1v6.500h-2V14.500h-6v4h-2V12z' }],
  'access or parking fee': [{ s: circle(12, 12, 7.5) }, { t: ['€'] }],
  'climbing gear': [{ s: 'M8 9.500V16a3 3 0 0 0 3 3h2.500a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H11a3 3 0 0 0-2.700 1.700M8 9.500l2.500-3' }],
  'boat': [{ f: 'M4 14.500h16l-2.500 4.500h-11z' }, { s: 'M11.500 14V4.500l6 7h-6' }],
  'scuba gear': [{ s: 'M4 8h12.500v4.500a2 2 0 0 1-2 2h-1.700l-2.500-2-2.500 2H6a2 2 0 0 1-2-2zM19.500 4.500V16a2.500 2.500 0 0 1-2.500 2.500h-3' }],
  'recommended for kids': [{ f: circle(12, 6.8, 2.8) }, { s: 'M12 10.500v5M7.500 9.500L12 12l4.500-2.500M9 20l3-4.500 3 4.500' }],
  'takes less than an hour': [{ s: circle(12, 12, 7.5) + 'M12 7.500V12l3 2' }],
  'scenic view': [{ s: 'M3.500 18.500l5.500-8 4 5.500 2.500-3 5 5.500z' }, { f: circle(16.5, 7, 2.2) }],
  'significant hike': [{ f: circle(11.5, 5, 1.8) }, { s: 'M11.500 8.500l-1 5 3 2.500.5 4M10.500 13.500L7.500 20M11.500 9l3 3h2.500M17.500 9.500V20' }],
  'difficult climbing': [{ f: circle(10.5, 5.2, 1.8) }, { s: 'M19 4v16M15.500 6.500L12 9l1.500 4.500L10 17v3M12 9l-4 1.500M13.500 13.500l2.500 3' }],
  'may require wading': [{ s: 'M9.500 4v8.500M14.500 4v8.500' }, { s: WAVES }],
  'may require swimming': [{ f: circle(16.5, 8.5, 2) }, { s: 'M5 12.500l5-4.500 4.500 4.500' }, { s: WAVES }],
  'available at all times': [{ t: ['24h'] }],
  'recommended at night': [{ f: 'M18.500 14.500A7.500 7.500 0 1 1 10 5a6 6 0 0 0 8.500 9.500z' }],
  'available during winter': [{ s: 'M12 4v16M5.100 8l13.800 8M18.900 8L5.100 16M10 5.500l2 2 2-2M10 18.500l2-2 2 2' }],
  'poison plants': [{ s: 'M5 19.500c0-9 4.500-14 14.500-14.500.5 9-4 14-11.500 13M5 19.500l8-8' }],
  'dangerous animals': [{ f: circle(6.8, 11, 1.8) + circle(10, 7.2, 1.9) + circle(14, 7.2, 1.9) + circle(17.2, 11, 1.8) + 'M12 11.500c2.500 0 5 3 4.500 5.300-.4 2-2.500 1.700-4.500 1.700s-4.100.300-4.500-1.700C7 14.500 9.500 11.500 12 11.500z' }],
  'ticks': [{ f: 'M12 8.500a3.800 5 0 0 1 0 10a3.800 5 0 0 1 0-10z' }, { s: 'M12 8V5.500M8.500 11L5 9M8 14H4.500M8.800 17L6 19.500M15.500 11L19 9M16 14h3.500M15.200 17l2.800 2.500' }],
  'abandoned mines': [{ s: 'M4.500 9c4-4.500 11-4.500 15 0M12 6v14' }],
  'cliff / falling rocks': [{ s: 'M5 4v16h6l-2-5 2-4-3-3 1-4z' }, { f: circle(15.5, 8.5, 1.8) + circle(18.2, 13.5, 1.5) + circle(14.8, 17.8, 1.8) }],
  'hunting': [{ s: circle(12, 12, 5.5) + 'M12 3.800v5M12 15.200v5M3.800 12h5M15.200 12h5' }],
  'dangerous area': [{ s: 'M12 4.500L20.500 19h-17zM12 10v4' }, { f: circle(12, 16.7, 1.1) }],
  'wheelchair accessible': [{ f: circle(10.5, 5, 1.8) }, { s: 'M10.500 8.500V14h5l2.500 5M8 11.500A5 5 0 1 0 14.500 18' }],
  'parking available': [{ s: 'M9 19V5.500h4.200a3.900 3.900 0 0 1 0 7.800H9' }],
  'public transportation': [{ s: 'M6 5h12a1.500 1.500 0 0 1 1.500 1.500V16h-15V6.500A1.500 1.500 0 0 1 6 5zM4.500 11.500h15' }, { f: wheels(8, 16, 17.6, 1.9) }],
  'drinking water nearby': [{ f: 'M12 4c3.500 4.500 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0C6.500 11 8.500 8.500 12 4z' }],
  'public restrooms nearby': [{ t: ['WC'] }],
  'telephone nearby': [{ f: 'M6.500 4.500l3 .500 1 4-2 1.500c1 2.200 2.800 4 5 5l1.500-2 4 1 .500 3c-7.500 3-16-5.500-13-13z' }],
  'picnic tables nearby': [{ s: 'M5 8.500h14M8.500 8.500L6 18.500M15.500 8.500L18 18.500M4 13.500h16' }],
  'camping available': [{ s: 'M12 5L4 19h16zM12 11.500L8.500 19h7z' }],
  'bicycles': [{ s: wheels(7, 17, 15.5, 3.3) + 'M7 15.500L10 9h5l2 6.500M10 9l3 6.500h4M8.500 9H11' }],
  'motorcycles': [{ s: wheels(6.8, 17.2, 15.5, 3) + 'M6.800 15.500l4-4.500h4l2.400 4.500M13.500 7.500H16l1.200 3.500M5.500 11h5.300' }],
  'quads': [{ s: wheels(7, 17, 15.8, 3) }, { f: 'M4.500 11.500h4.300L10 9h4.500l1-3 1.700.5-.8 5h3.100V13h-15z' }],
  'off-road vehicles': [{ s: 'M4 15.500V11h3l2-4.500h6.500L17 11h3v4.500z' }, { f: wheels(8, 16, 16.8, 2.2) }],
  'snowmobiles': [{ s: 'M4 19h13c2 0 3-1 3-2.500M8 15.500V19M14.500 15.500V19' }, { f: 'M4.500 15.500V11.500h5l1.500 1.500 3-5 1.500 1-1 3.500 5 3z' }],
  'horses': [{ f: 'M7.500 20c0-4-2-5-2-9 0-3.500 3-6.500 7-6.500l1-1.500 1.500 2.500 5 6-2 2.200-4.200-1.500c0 3 2 4.300 2 7.800z' }],
  'campfires': [{ f: 'M12 3.800c3 3 4.500 5 4.500 7.700a4.500 4.500 0 0 1-9 0c0-1.500.800-2.500 1.500-3.500 0 1.500.500 2 1.200 2C11.500 9 10.500 6.800 12 3.800z' }, { s: 'M5 20l14-2.500M5 17.500L19 20' }],
  'thorns': [{ s: 'M12 20V4M12 9l5-3.500M12 13L7 9.500M12 17l5-3.500' }],
  'stealth required': [{ f: 'M7 9l1.500-4.500h7L17 9z' }, { s: 'M4 9.500h16M11 14.500h2' + circle(8.3, 14.8, 2.6) + circle(15.7, 14.8, 2.6) }],
  'stroller accessible': [{ s: 'M4.500 5H7l2.500 9h8a6.500 6.500 0 0 0-6-8.500V14' }, { f: wheels(10.5, 16.5, 17.8, 1.9) }],
  'needs maintenance': [{ f: 'M19 8a4.500 4.500 0 0 1-6 5l-5 5.200a1.800 1.800 0 0 1-2.600-2.500L10.600 10.500a4.500 4.500 0 0 1 5.700-5.700L13.800 7.300l.6 2.400 2.400.6z' }],
  'watch for livestock': [{ f: 'M7.500 8h9l-1 6-1 4.500h-5l-1-4.500zM3.500 7l4 .800-1 2.700c-1.700 0-2.800-1.300-3-3.500zM20.500 7l-4 .800 1 2.700c1.700 0 2.800-1.300 3-3.500zM8 5l1 2.500H7zM16 5l1 2.500h-2z' }],
  'flashlight required': [{ f: 'M13 6.500l4.500 4.500-2.800 1.300-6.500 6.500a1.300 1.300 0 0 1-1.800 0L5.200 17.600a1.300 1.300 0 0 1 0-1.800l6.500-6.500z' }, { s: 'M15.800 4.800l.700-1.300M18 7l2-1.300M19.200 9.300l1.500-.200' }],
  'lost and found tour': [{ t: ['L&F'] }],
  'truck driver/rv': [{ s: 'M4 7h10v9H4zM14 10h3.500L20 13v3h-6' }, { f: wheels(8, 16.5, 17.2, 1.9) }],
  'field puzzle': [{ f: 'M5.500 9.500h3.800a2.500 2.500 0 1 1 4.400 0h3.800v3.300a2.500 2.500 0 1 1 0 4.400v2.800h-12z' }],
  'uv light required': [{ t: ['UV'] }],
  'snowshoes': [{ s: 'M8.500 4.500c3 0 3 9 0 15-3-6-3-15 0-15zM15.500 4.500c3 0 3 9 0 15-3-6-3-15 0-15zM6.500 10h4M13.500 10h4' }],
  'cross country skis': [{ s: 'M4.500 19L16 4.500M8.500 20L20 5.500M6 8l9.500 9M4.500 9.500L7.500 6.500' }],
  'special tool required': [{ f: 'M4.500 5.500h10l3 2.200V10h-13z' }, { s: 'M9.500 10v10' }],
  'night cache': [{ f: 'M15 13.500A6 6 0 1 1 8.500 6a5 5 0 0 0 6.500 7.500z' + circle(17.5, 6.5, 1.4) + circle(19, 11.5, 1.1) + circle(14, 5, 1) }],
  'park and grab': [{ t: ['P&G'] }],
  'abandoned structure': [{ s: 'M5 20V10l7-5.500 7 5.500v2.500l-2 2 2 2V20zM10 20v-5h4v5' }],
  'short hike (less than 1km)': [{ t: ['<1', 'km'] }],
  'medium hike (1km-10km)': [{ t: ['1-10', 'km'] }],
  'long hike (+10km)': [{ t: ['>10', 'km'] }],
  'fuel nearby': [{ s: 'M6 20V5.500h7V20M4.500 20h10M6 10.500h7M13 9l3 2.500V17a1.500 1.500 0 0 0 3 0V9l-2.500-2.500' }],
  'food nearby': [{ s: 'M8 4.500v15M5.500 4.500v4a2.500 2.500 0 0 0 5 0v-4M16.500 19.500v-15c-2.500 1.500-3 5-2.500 8h2.500' }],
  'wireless beacon': [{ f: circle(12, 12, 2) }, { s: 'M8.200 15.800a5.500 5.500 0 0 1 0-7.600M15.800 8.200a5.500 5.500 0 0 1 0 7.600M5.500 18.500a9.300 9.300 0 0 1 0-13M18.500 5.500a9.300 9.300 0 0 1 0 13' }],
  'partnership cache': [{ s: circle(9.2, 12, 4.7) + circle(14.8, 12, 4.7) }],
  'seasonal access': [{ s: 'M5 6.500h14V19H5zM5 10.500h14M9 4.500V8M15 4.500V8' }],
  'tourist friendly': [{ s: 'M4 8h4l1.500-2.500h5L16 8h4v10.500H4z' + circle(12, 13, 3) }],
  'tree climbing': [{ f: 'M12 3.500l5.500 8h-3l4 5h-13l4-5h-3z' }, { s: 'M12 16.500v4' }],
  'front yard (private residence)': [{ s: 'M4.500 12L12 5.500 19.500 12M7 10v9.500h10V10M10.500 19.500V14h3v5.500' }],
  'teamwork required': [{ f: circle(8.5, 7.5, 2.5) + circle(15.5, 7.5, 2.5) + 'M4.500 19c0-4.500 1.500-7.500 4-7.500 1.500 0 2.700 1 3.500 2.700.8-1.700 2-2.700 3.500-2.700 2.500 0 4 3 4 7.500z' }],
  'geotour': [{ s: 'M12 20.500s-5.500-5.500-5.500-10a5.500 5.500 0 0 1 11 0c0 4.500-5.500 10-5.500 10z' }, { f: circle(12, 10.5, 2) }],
  'bonus cache': [{ f: 'M12 4l2.500 5.200 5.500.700-4 3.900 1 5.700-5-2.800-5 2.800 1-5.700-4-3.900 5.500-.700z' }],
  'power trail': [{ s: 'M4.500 18L19.500 6' }, { f: circle(5.5, 17.2, 2.2) + circle(12, 12, 2.2) + circle(18.5, 6.8, 2.2) }],
  'challenge cache': [{ s: 'M8 5h8v5a4 4 0 0 1-8 0zM8 6.500H5C5 9.500 6 11 8.200 11M16 6.500h3c0 3-1 4.500-3.200 4.500M12 14v4.500M8.500 19.500h7' }],
  'geocaching.com solution checker': [{ s: circle(12, 12, 7.5) + 'M8.500 12.300l2.500 2.500 4.500-5' }],
};
// Gleiche Bedeutung, andere Schreibweise in manchen Dateien
ATTRIBUTE_SHAPES['cliff/falling rocks'] = ATTRIBUTE_SHAPES['cliff / falling rocks'];
