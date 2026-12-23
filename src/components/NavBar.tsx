import { Icon, type IconName } from '../icons/Icon';
import { hashFor, type Route } from '../routes';
import { requestCompassIfKnown } from '../hooks/useHeading';

const ITEMS: { route: Route; icon: IconName; label: string }[] = [
  { route: { name: 'home' }, icon: 'home', label: 'Start' },
  { route: { name: 'list' }, icon: 'list', label: 'Gespeichert' },
  { route: { name: 'map' }, icon: 'map', label: 'Karte' },
  { route: { name: 'search' }, icon: 'search', label: 'Suche' },
  { route: { name: 'near' }, icon: 'near', label: 'In der Nähe' },
];

/** Feste Leiste unten, wie in c:geo auf Start, Listen, Karte und Suche. */
export function NavBar({ active }: { active: Route['name'] | '' }) {
  return (
    <nav class="navbar" aria-label="Hauptleiste">
      {ITEMS.map((i) => (
        <a
          class={i.route.name === active ? 'on' : ''}
          href={hashFor(i.route)}
          aria-current={i.route.name === active ? 'page' : undefined}
          // iOS gibt den Kompass nur bei einem Tipp frei – hier für die Nadeln in der Liste
          onClick={requestCompassIfKnown}
        >
          <Icon name={i.icon} />
          {i.label}
        </a>
      ))}
    </nav>
  );
}
