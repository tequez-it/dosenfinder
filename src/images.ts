import type { CacheDetails } from './types';

/*
 * Bilder eines Caches. Pocket Queries enthalten keine Bilder, nur Adressen in der
 * Beschreibung. Angesehene Bilder merkt sich der Service Worker (siehe
 * vite.config.ts), saveImages lädt sie gezielt für unterwegs.
 */
export const IMAGE_CACHE = 'cache-bilder';

export interface CacheImage {
  url: string;
  title: string;
}

const IMAGE_LINK = /\.(jpe?g|png|gif|webp|bmp)(\?.*)?$/i;

/** http-Bilder lädt der Browser in einer sicheren Seite nicht – fast alle gibt es auch per https */
export function secureUrl(url: string): string {
  return url.trim().replace(/^http:\/\//i, 'https://').replace(/^\/\//, 'https://');
}

export function findImages(d: CacheDetails | undefined): CacheImage[] {
  if (!d) return [];
  const out = new Map<string, CacheImage>();
  const add = (raw: string | null, title: string) => {
    if (!raw) return;
    const url = secureUrl(raw);
    if (!/^https:\/\//i.test(url) || out.has(url)) return;
    out.set(url, { url, title: title.trim().slice(0, 80) });
  };
  for (const [html, isHtml] of [[d.shortDescription, d.shortDescriptionHtml], [d.longDescription, d.longDescriptionHtml]] as const) {
    if (!isHtml) continue;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('img[src]').forEach((i) => add(i.getAttribute('src'), i.getAttribute('alt') || i.getAttribute('title') || ''));
    // Links auf Bilder, z. B. Spoiler
    doc.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href')!.trim();
      if (IMAGE_LINK.test(href)) add(href, a.textContent ?? '');
    });
  }
  return [...out.values()];
}

/** Welche dieser Bilder sind schon auf dem Gerät? */
export async function savedImages(urls: string[]): Promise<Set<string>> {
  const saved = new Set<string>();
  try {
    const cache = await caches.open(IMAGE_CACHE);
    await Promise.all(urls.map(async (u) => (await cache.match(u, { ignoreVary: true })) && saved.add(u)));
  } catch {
    /* kein Speicher verfügbar */
  }
  return saved;
}

/**
 * Fremde Server verraten dem Service Worker nicht, ob ein Bild geladen wurde oder nur eine
 * Fehlerseite. Lässt sich ein Bild nicht anzeigen, fliegt es deshalb wieder aus dem Speicher –
 * sonst gälte es als „offline verfügbar“ und bliebe für immer kaputt.
 */
export async function forgetImage(url: string): Promise<void> {
  // Der Service Worker legt die Antwort erst kurz nach dem Anzeigen ab
  await new Promise((r) => setTimeout(r, 400));
  try {
    await (await caches.open(IMAGE_CACHE)).delete(url, { ignoreVary: true });
  } catch {
    /* kein Speicher verfügbar */
  }
}

/** Fängt alle Bilder ab, die sich nicht anzeigen lassen, auch die in Beschreibungen */
export function watchBrokenImages(): void {
  window.addEventListener(
    'error',
    (e) => {
      if (e.target instanceof HTMLImageElement && e.target.src.startsWith('https:')) void forgetImage(e.target.src);
    },
    true,
  );
}

async function saveImage(url: string): Promise<boolean> {
  try {
    const cache = await caches.open(IMAGE_CACHE);
    // Als Bild laden: Nur so zeigt sich, ob es wirklich ein Bild ist
    await new Promise<void>((ok, fail) => {
      const img = new Image();
      img.onload = () => ok();
      img.onerror = () => fail(new Error('kein Bild'));
      img.src = url;
    });
    if (!(await cache.match(url, { ignoreVary: true }))) await cache.put(url, await fetch(url, { mode: 'no-cors' }));
    return true;
  } catch {
    await forgetImage(url);
    return false;
  }
}

/** Lädt Bilder auf das Gerät, vier gleichzeitig. Gibt zurück, wie viele geklappt haben. */
export async function saveImages(urls: string[], onProgress?: (done: number) => void): Promise<number> {
  const queue = [...new Set(urls)];
  let done = 0;
  let ok = 0;
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      if (await saveImage(u)) ok++;
      onProgress?.(++done);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return ok;
}

export async function countImages(): Promise<number> {
  try {
    return (await (await caches.open(IMAGE_CACHE)).keys()).length;
  } catch {
    return 0;
  }
}

export async function clearImages(): Promise<void> {
  try {
    await caches.delete(IMAGE_CACHE);
  } catch {
    /* kein Speicher verfügbar */
  }
}
