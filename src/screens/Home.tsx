import { useEffect, useState } from 'preact/hooks';
import { getAllFieldNotes, getAllSummaries } from '../db';
import { formatAgo } from '../format';
import { usePosition } from '../hooks/usePosition';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { Dialog } from '../components/Dialog';
import { LocationStatus } from '../components/LocationStatus';
import { Icon, type IconName } from '../icons/Icon';
import type { Route } from '../routes';

interface Props {
  go: (r: Route) => void;
}

interface Stats {
  total: number;
  found: number;
  lastImport: number;
  pendingLogs: number;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`;

/** Startseite wie in c:geo: Stand der Daten in der Mitte, Schnellstart und Standort unten. */
export function Home({ go }: Props) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [about, setAbout] = useState(false);
  const position = usePosition();

  useEffect(() => {
    Promise.all([getAllSummaries(), getAllFieldNotes()])
      .then(([c, n]) =>
        setStats({
          total: c.length,
          found: c.filter((x) => x.found).length,
          lastImport: c.reduce((m, x) => Math.max(m, x.importedAt), 0),
          pendingLogs: n.filter((x) => !x.exported).length,
        }),
      )
      .catch(() => setStats({ total: 0, found: 0, lastImport: 0, pendingLogs: 0 }));
  }, []);

  return (
    <div class="screen home">
      <Header
        icon={<img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} width="32" height="32" alt="" />}
        title="Dosenfinder"
        actions={
          <>
            <IconButton icon="search" label="Suche" onClick={() => go({ name: 'search' })} />
            <IconButton icon="clock" label="Fundhistorie" onClick={() => go({ name: 'fieldnotes' })} />
            <MenuButton
              items={[
                { icon: 'target', label: 'Gehe zu', onClick: () => go({ name: 'goto' }) },
                { icon: 'puzzle', label: 'Rätsel-Werkzeuge', onClick: () => go({ name: 'tools' }) },
                { icon: 'import', label: 'Importieren', onClick: () => go({ name: 'import' }) },
                { icon: 'download', label: 'Offline-Karten', onClick: () => go({ name: 'offline' }) },
                { icon: 'list', label: 'Listen verwalten', onClick: () => go({ name: 'lists' }) },
                { icon: 'save', label: 'Sichern / Wiederherstellen', onClick: () => go({ name: 'backup' }) },
                { icon: 'settings', label: 'Einstellungen', onClick: () => go({ name: 'settings' }) },
                { icon: 'info', label: 'Über Dosenfinder', onClick: () => setAbout(true) },
              ]}
            />
          </>
        }
      />

      <main class="home-main">
        {!!stats?.pendingLogs && (
          <button class="reminder" onClick={() => go({ name: 'fieldnotes' })}>
            <Icon name="pen" size={28} />
            <span>{plural(stats.pendingLogs, 'Log', 'Logs')} noch nicht exportiert</span>
            <b>Exportieren</b>
          </button>
        )}

        <div class="home-status">
          <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
            <rect x="0.500" y="0.500" width="95" height="95" rx="8" fill="#1f1f1f" stroke="#3a3a3a" />
            <rect x="28" y="22" width="40" height="12" rx="4" fill="#f39200" />
            <path d="M31 38h34v30a7 7 0 0 1-7 7H38a7 7 0 0 1-7-7z" fill="#f39200" />
            <path d="M39 55l6.500 6.500L58 49" fill="none" stroke="#1f1f1f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          {stats && stats.total > 0 && (
            <>
              <h2>Auf dem Gerät</h2>
              <p class="home-count">{plural(stats.total, 'Cache', 'Caches')} · {stats.found.toLocaleString('de-DE')} gefunden</p>
              <p class="muted">Letzter Import {formatAgo(stats.lastImport)}</p>
            </>
          )}
          {stats && stats.total === 0 && (
            <>
              <h2>Noch keine Caches</h2>
              <p class="muted">Lade eine Pocket Query oder GPX-Datei, dann geht es los.</p>
            </>
          )}
        </div>

        <div class="quicklaunch">
          <QuickButton icon="target" label="Gehe zu" onClick={() => go({ name: 'goto' })} />
          <QuickButton icon="puzzle" label="Werkzeuge" onClick={() => go({ name: 'tools' })} />
          <QuickButton icon="import" label="Importieren" onClick={() => go({ name: 'import' })} />
          <QuickButton icon="save" label="Sichern" onClick={() => go({ name: 'backup' })} />
        </div>
        <LocationStatus position={position} />
      </main>

      {about && (
        <Dialog title="Über Dosenfinder" onClose={() => setAbout(false)} actions={<button class="text-btn" onClick={() => setAbout(false)}>Schließen</button>}>
          <p>Version {__APP_VERSION__}</p>
          <p>Findet Caches aus GPX-Dateien und Pocket Queries, auch ohne Netz. Alle Daten bleiben auf diesem Gerät.</p>
          <p class="muted">Aufbau und Bedienung nach dem Vorbild von c:geo. Kein Angebot von geocaching.com oder c:geo.</p>
          <p class="muted">Kartendaten: © OpenStreetMap-Mitwirkende. Wander- und Offline-Karte: OpenFreeMap, © OpenMapTiles.</p>
        </Dialog>
      )}
    </div>
  );
}

function QuickButton({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}>
      <span><Icon name={icon} size={28} /></span>
      {label}
    </button>
  );
}
