import DOMPurify from 'dompurify';
import { secureUrl } from './images';

/*
 * Cache-Beschreibungen sind HTML von fremden Cache-Ownern. Bevor sie angezeigt
 * werden, entfernt DOMPurify alles Ausführbare (Skripte, Event-Handler,
 * javascript:-Links, eingebettete Seiten, Formulare). Außerdem darf eine
 * Beschreibung nicht über ihren Kasten hinausragen und die App überdecken
 * (z. B. mit einer gefälschten Anmeldeseite) – siehe auch .description in styles.css.
 */

/** CSS, mit dem sich Inhalte über andere Teile der App legen ließen */
const FORBIDDEN_CSS = ['position', 'z-index', 'inset', 'top', 'right', 'bottom', 'left', 'transform', 'translate', 'scale'];

let hooked = false;

function ensureHook() {
  if (hooked) return;
  hooked = true;
  // Links immer in neuem Tab öffnen, ohne Zugriff auf unsere Seite
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG' && node.getAttribute('src')) {
      node.setAttribute('src', secureUrl(node.getAttribute('src')!));
      node.setAttribute('loading', 'lazy');
    }
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
    const style = (node as HTMLElement).style;
    if (node.hasAttribute('style') && style) {
      for (const p of FORBIDDEN_CSS) style.removeProperty(p);
    }
  });
}

export function sanitizeHtml(html: string): string {
  ensureHook();
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ['style', 'iframe', 'frame', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base'],
    // class: sonst könnten fremde Inhalte die Klassen der App benutzen (z. B. Vollbild-Ebenen)
    FORBID_ATTR: ['srcset', 'class'],
  });
}
