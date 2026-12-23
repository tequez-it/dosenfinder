import { useCallback, useEffect, useState } from 'preact/hooks';
import { angleDelta, smoothAngle } from '../compass';

export type HeadingState =
  | { status: 'pending' }
  /** iOS: braucht einen Tipp des Nutzers, bevor der Kompass läuft */
  | { status: 'needs-permission' }
  | { status: 'denied' }
  | { status: 'unsupported' }
  /** accuracy: Abweichung in Grad laut iOS, null = unbekannt, -1 = nicht kalibriert */
  | { status: 'ok'; heading: number; accuracy: number | null };

type IOSOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};
type PermissionFn = () => Promise<'granted' | 'denied'>;

const permissionFn = (): PermissionFn | undefined =>
  typeof DeviceOrientationEvent === 'undefined'
    ? undefined
    : (DeviceOrientationEvent as unknown as { requestPermission?: PermissionFn }).requestPermission?.bind(DeviceOrientationEvent);

/** Freigabe gilt, bis die App neu gestartet wird – deshalb nur einmal fragen */
let permission: Promise<'granted' | 'denied'> | null = null;
/** Schon sichtbare Seiten, die von einer späteren Freigabe erfahren müssen (z. B. die Karte) */
const waiting = new Set<(p: Promise<'granted' | 'denied'>) => void>();

/**
 * iOS gibt den Kompass nur nach einem Tipp frei. Deshalb direkt beim Tippen auf
 * "Navigieren" aufrufen. Hat iOS keinen Tipp erkannt, zählt der Versuch nicht –
 * dann erscheint auf der Navigationsseite der Knopf "Kompass aktivieren".
 */
export function requestCompass(): Promise<'granted' | 'denied'> | null {
  const fn = permissionFn();
  if (!fn) return null;
  if (!permission) {
    const p = fn();
    permission = p;
    p.then((r) => {
      try {
        if (r === 'granted') localStorage.setItem(KNOWN_KEY, '1');
        else localStorage.removeItem(KNOWN_KEY);
      } catch {
        /* ignorieren */
      }
    }).catch(() => {
      permission = null;
    });
    waiting.forEach((f) => f(p));
  }
  return permission;
}

const KNOWN_KEY = 'dosenfinder.kompass';

/**
 * Wie requestCompass, aber nur, wenn der Nutzer den Kompass schon einmal freigegeben
 * hat. iOS vergisst die Freigabe mit jedem Neustart der App; wer den Kompass nie
 * benutzt, soll beim Tippen auf die Leiste nicht gefragt werden.
 */
export function requestCompassIfKnown(): void {
  try {
    if (localStorage.getItem(KNOWN_KEY)) void requestCompass()?.catch(() => {});
  } catch {
    /* ignorieren */
  }
}

/** Glättung pro Messwert: klein genug gegen Zittern, groß genug, um nicht hinterherzuhinken */
const SMOOTHING = 0.4;
/** Änderungen darunter lösen kein neues Zeichnen aus */
const MIN_CHANGE_DEG = 0.5;

function screenAngle(): number {
  return (screen.orientation?.angle ?? 0) % 360;
}

/**
 * Blickrichtung des Geräts in Grad (0 = Norden).
 * iOS liefert sie als webkitCompassHeading, Android über deviceorientationabsolute.
 * Messwerte kommen sehr oft (bis 60×/s); gezeichnet wird höchstens einmal pro Bildschirm-Frame.
 */
export function useHeading(): { state: HeadingState; requestPermission: () => void } {
  const needsPermission = permissionFn() !== undefined;

  const [state, setState] = useState<HeadingState>(needsPermission && !permission ? { status: 'needs-permission' } : { status: 'pending' });
  const [listening, setListening] = useState(!needsPermission);

  const waitFor = useCallback((p: Promise<'granted' | 'denied'> | null) => {
    if (!p) return;
    p.then((r) => {
      setState({ status: r === 'granted' ? 'pending' : 'denied' });
      if (r === 'granted') setListening(true);
    }).catch(() => setState({ status: 'needs-permission' }));
  }, []);

  // Freigabe läuft schon (Tipp auf "Navigieren") oder liegt von vorhin vor
  useEffect(() => {
    waitFor(permission);
    waiting.add(waitFor);
    return () => void waiting.delete(waitFor);
  }, []);

  useEffect(() => {
    if (!listening) return;
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setState({ status: 'unsupported' });
      return;
    }

    let smoothed: number | null = null;
    let shown: number | null = null;
    let accuracy: number | null = null;
    let frame = 0;

    const commit = () => {
      frame = 0;
      if (smoothed === null) return;
      if (shown !== null && Math.abs(angleDelta(shown, smoothed)) < MIN_CHANGE_DEG) return;
      shown = smoothed;
      setState({ status: 'ok', heading: smoothed, accuracy });
    };

    const update = (raw: number) => {
      const h = (raw + screenAngle() + 360) % 360;
      smoothed = smoothed === null ? h : smoothAngle(smoothed, h, SMOOTHING);
      if (!frame) frame = requestAnimationFrame(commit);
    };

    const onIOS = (e: Event) => {
      const ev = e as IOSOrientationEvent;
      if (typeof ev.webkitCompassHeading === 'number' && ev.webkitCompassHeading >= 0) {
        accuracy = typeof ev.webkitCompassAccuracy === 'number' ? ev.webkitCompassAccuracy : null;
        update(ev.webkitCompassHeading);
      }
    };
    const onAbsolute = (e: Event) => {
      const a = (e as DeviceOrientationEvent).alpha;
      if (typeof a === 'number') update(360 - a);
    };

    window.addEventListener('deviceorientation', onIOS);
    window.addEventListener('deviceorientationabsolute', onAbsolute);

    // Kommt nach 3 s nichts, hat das Gerät keinen nutzbaren Kompass
    const timer = window.setTimeout(() => {
      if (smoothed === null) setState({ status: 'unsupported' });
    }, 3000);

    return () => {
      window.clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('deviceorientation', onIOS);
      window.removeEventListener('deviceorientationabsolute', onAbsolute);
    };
  }, [listening]);

  const requestPermission = useCallback(() => {
    // Ist die Freigabe schon da, meldet sich requestCompass nicht noch einmal
    waitFor(requestCompass());
  }, []);

  return { state, requestPermission };
}
