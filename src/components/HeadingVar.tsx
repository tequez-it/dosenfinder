import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { angleDelta } from '../compass';
import { useHeading } from '../hooks/useHeading';

/** Änderungen darunter sieht man an den kleinen Nadeln nicht (c:geo nutzt denselben Wert). */
const MIN_CHANGE = 5;

/**
 * Schreibt die Blickrichtung als CSS-Variable --heading in das Element. So drehen
 * sich alle Kompassnadeln der Liste, ohne dass die Liste neu gezeichnet wird.
 * Ohne Kompass zeigen die Nadeln die Richtung, wenn man nach Norden schaut.
 */
export function HeadingVar({ target }: { target: RefObject<HTMLElement | null> }) {
  const { state } = useHeading();
  const shown = useRef(0);
  const heading = state.status === 'ok' ? state.heading : null;
  useEffect(() => {
    if (heading === null || !target.current) return;
    if (Math.abs(angleDelta(shown.current, heading)) < MIN_CHANGE) return;
    shown.current = heading;
    target.current.style.setProperty('--heading', `${heading}deg`);
  }, [heading]);
  return null;
}
