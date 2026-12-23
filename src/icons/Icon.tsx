import type { JSX } from 'preact';

/** Bediensymbole der App (selbst gezeichnet, Linien im 24er-Raster). */
const dot = (x: number, y: number, r = 2) => <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;
const p = (d: string) => <path d={d} />;

const ICONS = {
  back: p('M20 12H4.500M11 5l-7 7 7 7'),
  search: p('M4.500 10.500a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5.500 5.500'),
  dots: <>{dot(12, 5)}{dot(12, 12)}{dot(12, 19)}</>,
  map: p('M3.500 6.500l5.500-2 6 2 5.500-2v13l-5.500 2-6-2-5.500 2zM9 4.500v13M15 6.500v13'),
  filter: p('M4 5h16l-6.200 7.500V19l-3.600-2v-4.500z'),
  sort: p('M7 5v14M4 16l3 3 3-3M12 7h8M12 12h6M12 17h3'),
  compass: <><circle cx="12" cy="12" r="8.500" /><path d="M12 6.500l2.600 5.500-2.600 5.500L9.400 12z" fill="currentColor" stroke="none" /></>,
  nav: p('M20 4L4 11l7 2 2 7z'),
  pen: p('M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500L17.500 10'),
  hint: p('M9 17h6M10 20.500h4M12 3.500a6 6 0 0 0-3.500 10.900V17h7v-2.600A6 6 0 0 0 12 3.500z'),
  home: p('M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z'),
  list: p('M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01'),
  near: <>{dot(12, 12, 2.2)}{p('M7.800 16.200a6 6 0 0 1 0-8.400M16.200 7.800a6 6 0 0 1 0 8.400M4.900 19.100a10 10 0 0 1 0-14.200M19.100 4.900a10 10 0 0 1 0 14.200')}</>,
  trash: p('M4.500 7h15M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10.500 11v5.500M13.500 11v5.500'),
  editlist: p('M4 6h12M4 11h8M4 16h6M13 18.500l.6-2.700 5.200-5.200 2.100 2.100-5.200 5.200z'),
  locate: <><circle cx="12" cy="12" r="6.500" />{dot(12, 12, 2.2)}{p('M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3')}</>,
  target: p('M5.500 12a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0M12 2.500v5M12 16.500v5M2.500 12h5M16.500 12h5'),
  clock: p('M3.500 12a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0M12 7v5.200l3.400 2'),
  reset: p('M5 12a7 7 0 1 0 2.200-5.100M5 4.500v4h4'),
  found: p('M3.500 12a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0M8 12.300l2.800 2.800L16 9.500'),
  dnf: p('M3.500 12a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0-17 0M9 9l6 6M15 9l-6 6'),
  note: p('M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 8.500h7M8.500 12h4'),
  coords: <>{p('M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z')}<circle cx="12" cy="10" r="2.200" /></>,
  extern: p('M13.500 4.500h6v6M19 5l-8 8M10 6H5v13h13v-5'),
  share: p('M12 14.500V3.500M8 7l4-4 4 4M6 11H4.500v9.500h15V11H18'),
  import: p('M12 3.500v11M7.500 10.500l4.500 4.500 4.500-4.500M4.500 16v4.500h15V16'),
  save: p('M4.500 4.500h12l3 3v12h-15zM8 4.500v5h7v-5M8 19.500v-6h8v6'),
  flag: p('M6 21V4h11l-2.500 4L17 12H6'),
  geocode: p('M4.500 8V4.500H8M16 4.500h3.500V8M19.500 16v3.500H16M8 19.500H4.500V16M8.500 9v6M12 9v6M15.500 9v6'),
  keyword: p('M4.500 6.500h15M4.500 11h9M4.500 15.500h6M13.500 15.500a3 3 0 1 0 6 0a3 3 0 1 0-6 0M18.700 17.700l2.300 2.300'),
  person: p('M8.500 8a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0M5 20c.5-4 3.300-6 7-6s6.500 2 7 6'),
  plus: p('M12 5v14M5 12h14'),
  minus: p('M5 12h14'),
  check: p('M4.500 12.500l5 5 10-11'),
  close: p('M6 6l12 12M18 6L6 18'),
  info: <><circle cx="12" cy="12" r="8.500" />{p('M12 11v5.500')}{dot(12, 7.7, 1.2)}</>,
  select: p('M4.500 4.500h15v15h-15zM8 12.300l2.800 2.800L16 9.500'),
  invert: p('M4.500 4.500h15v15h-15zM12 4.500v15M12 8h7.500M12 12h7.500M12 16h7.500'),
  move: p('M4 7h9M4 12h6M4 17h9M15 8l4.500 4-4.500 4M19 12h-6'),
  copy: p('M8.500 8.500h11v11h-11zM15.500 8.500v-4h-11v11h4'),
  settings: p('M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0'),
  right: p('M9.500 5.500L16 12l-6.500 6.500'),
  left: p('M14.500 5.500L8 12l6.500 6.500'),
  erase: p('M9 6h11v12H9l-5-6zM12 9.500l5 5M17 9.500l-5 5'),
  puzzle: p('M5 8.500h3.600a2.400 2.400 0 1 1 4.800 0H17v3.600a2.400 2.400 0 1 1 0 4.800V20H5z'),
  scan: p('M4.500 8V4.500H8M16 4.500h3.500V8M19.500 16v3.500H16M8 19.500H4.500V16M7.500 9.500h9M7.500 12.500h9M7.500 15.500h5'),
  func: p('M15.500 5.500c-2-1.200-3.700-.300-4.100 1.900L9.300 17c-.4 2-2 2.600-3.800 1.600M7.500 10.500h7M14.500 14l5 5M19.500 14l-5 5'),
  image: <>{p('M4 5h16v14H4zM4.500 17l5-5.500 4 4 2.500-2.500 3.500 3.500')}{dot(15.500, 9, 1.500)}</>,
  download: p('M12 4v10M8 10.500l4 4 4-4M5 19.500h14'),
  insert: p('M4.500 5.500h15M4.500 10h6M4.500 14.500h4M4.500 19h15M16 9v7M12.500 12.500h7'),
  rotate: p('M18.500 8A7.500 7.500 0 1 0 19.500 12M19 3.500V8h-4.500'),
} satisfies Record<string, JSX.Element>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
