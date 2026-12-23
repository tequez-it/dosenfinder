import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

interface Props<T> {
  items: T[];
  rowHeight: number;
  keyOf: (item: T) => string;
  render: (item: T) => ComponentChildren;
}

const OVERSCAN = 8;

/**
 * Zeichnet nur die Zeilen, die gerade zu sehen sind. Damit bleibt die Liste auch
 * bei mehreren tausend Caches flüssig. Alle Zeilen haben dieselbe Höhe.
 */
export function VirtualRows<T>({ items, rowHeight, keyOf, render }: Props<T>) {
  const ref = useRef<HTMLUListElement>(null);
  const [range, setRange] = useState<[number, number]>([0, 30]);

  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const top = -el.getBoundingClientRect().top;
      const from = Math.max(0, Math.floor(top / rowHeight) - OVERSCAN);
      const to = Math.ceil((top + window.innerHeight) / rowHeight) + OVERSCAN;
      setRange((r) => (r[0] === from && r[1] === to ? r : [from, to]));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [items.length, rowHeight]);

  const from = Math.min(range[0], Math.max(0, items.length - 1));
  return (
    <ul class="cache-list" ref={ref} style={{ height: `${items.length * rowHeight}px` }}>
      {items.slice(from, range[1]).map((item, i) => (
        <li key={keyOf(item)} style={{ transform: `translateY(${(from + i) * rowHeight}px)`, height: `${rowHeight}px` }}>
          {render(item)}
        </li>
      ))}
    </ul>
  );
}
