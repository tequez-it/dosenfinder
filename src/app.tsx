import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { Home } from './screens/Home';
import { CacheList } from './screens/CacheList';
import { ImportScreen } from './screens/ImportScreen';
import { CacheDetail } from './screens/CacheDetail';
import { Navigate } from './screens/Navigate';
import { LogScreen } from './screens/LogScreen';
import { FieldNotesScreen } from './screens/FieldNotesScreen';
import { ListsScreen } from './screens/ListsScreen';
import { GotoScreen } from './screens/GotoScreen';
import { Header } from './components/Header';
import { hashFor, parseHash, type Route } from './routes';
import { requestCompass } from './hooks/useHeading';
import { updatePending } from './update';

/*
 * Verlauf innerhalb der App mitschreiben. "Zurück" geht dadurch dorthin, wo man
 * herkam (z. B. Karte → Details → zurück zur Karte). Ist kein Verlauf da
 * (App frisch geöffnet), springt "Zurück" zur übergeordneten Seite.
 */
const trail: string[] = [location.hash || '#/'];

function trackHash(hash: string) {
  const h = hash || '#/';
  if (trail.length > 1 && trail[trail.length - 2] === h) trail.pop();
  else if (trail[trail.length - 1] !== h) trail.push(h);
}

function go(r: Route) {
  location.hash = hashFor(r);
}

/** Navigation öffnen und dabei (im Tipp, das verlangt iOS) den Kompass freigeben lassen */
function goNav(r: Route) {
  void requestCompass()?.catch(() => {});
  go(r);
}

function back(fallback: Route) {
  if (trail.length > 1) {
    history.back();
  } else {
    const h = hashFor(fallback);
    trail[0] = h;
    location.replace(h);
  }
}

// Die Karte (MapLibre, ~1 MB) erst laden, wenn sie gebraucht wird
type MapProps = {
  target?: { code: string; waypoint?: string };
  onBack: () => void;
  onDetails: (code: string) => void;
  onNavigate: (code: string, waypoint?: string) => void;
  onImport: () => void;
};
let MapScreenCache: ComponentType<MapProps> | null = null;

function LazyMap(props: MapProps) {
  const [Comp, setComp] = useState<ComponentType<MapProps> | null>(() => MapScreenCache);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (Comp) return;
    import('./screens/MapScreen')
      .then((m) => {
        MapScreenCache = m.MapScreen;
        setComp(() => m.MapScreen);
      })
      .catch(() => {
        // Nach einem Update gibt es die alte Kartendatei nicht mehr
        if (updatePending()) location.reload();
        else setFailed(true);
      });
  }, []);
  if (Comp) return <Comp {...props} />;
  return (
    <div class="screen">
      <Header title="Karte" onBack={props.onBack} />
      <div class="empty">{failed ? 'Karte konnte nicht geladen werden.' : 'Lade Karte …'}</div>
    </div>
  );
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));

  useEffect(() => {
    const onHash = () => {
      trackHash(location.hash);
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  switch (route.name) {
    case 'list':
      return <CacheList onBack={() => back({ name: 'home' })} onImport={() => go({ name: 'import' })} />;
    case 'map':
      return (
        <LazyMap
          key={`${route.code ?? ''}/${route.waypoint ?? ''}`}
          target={route.code ? { code: route.code, waypoint: route.waypoint } : undefined}
          onBack={() => back(route.code ? { name: 'cache', code: route.code } : { name: 'home' })}
          onDetails={(code) => go({ name: 'cache', code })}
          onNavigate={(code, waypoint) => goNav({ name: 'nav', code, waypoint })}
          onImport={() => go({ name: 'import' })}
        />
      );
    case 'goto':
      return <GotoScreen onBack={() => back({ name: 'home' })} onGo={(lat, lon) => goNav({ name: 'point', lat, lon })} />;
    case 'point':
      return <Navigate key={`${route.lat}/${route.lon}`} point={{ lat: route.lat, lon: route.lon }} onBack={() => back({ name: 'goto' })} />;
    case 'lists':
      return <ListsScreen onBack={() => back({ name: 'list' })} />;
    case 'fieldnotes':
      return <FieldNotesScreen onBack={() => back({ name: 'home' })} />;
    case 'log':
      return <LogScreen key={route.code} code={route.code} onDone={() => back({ name: 'cache', code: route.code })} />;
    case 'import':
      return <ImportScreen onBack={() => back({ name: 'home' })} onShowList={() => go({ name: 'list' })} />;
    case 'cache':
      return (
        <CacheDetail
          key={route.code}
          code={route.code}
          onBack={() => back({ name: 'list' })}
          onNavigate={(waypoint) => goNav({ name: 'nav', code: route.code, waypoint })}
          onLog={() => go({ name: 'log', code: route.code })}
          onShowMap={(waypoint) => go({ name: 'map', code: route.code, waypoint })}
        />
      );
    case 'nav':
      return (
        <Navigate
          key={`${route.code}/${route.waypoint ?? ''}`}
          code={route.code}
          waypoint={route.waypoint}
          onBack={() => back({ name: 'cache', code: route.code })}
          onShowMap={() => go({ name: 'map', code: route.code, waypoint: route.waypoint })}
        />
      );
    default:
      return (
        <Home
          onList={() => go({ name: 'list' })}
          onMap={() => go({ name: 'map' })}
          onFieldNotes={() => go({ name: 'fieldnotes' })}
          onGoto={() => go({ name: 'goto' })}
          onImport={() => go({ name: 'import' })}
        />
      );
  }
}
