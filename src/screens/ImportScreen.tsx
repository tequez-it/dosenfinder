import { useEffect, useRef, useState } from 'preact/hooks';
import { Header } from '../components/Header';
import { parseFile } from '../gpx/import';
import { GpxError } from '../gpx/parse';
import { createList, getLists, requestPersistentStorage, saveImport, type ImportStats } from '../db';
import type { CacheListInfo } from '../types';

interface Props {
  onBack: () => void;
  onShowList: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Status =
  | { kind: 'idle' }
  | { kind: 'busy'; file: string }
  | { kind: 'done'; file: string; stats: ImportStats; total: number }
  | { kind: 'error'; message: string };

export function ImportScreen({ onBack, onShowList }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [lists, setLists] = useState<CacheListInfo[]>([]);
  // '' = keine Liste, '__new' = neue Liste anlegen
  const [targetList, setTargetList] = useState('');
  const [newListName, setNewListName] = useState('');

  useEffect(() => {
    getLists().then(setLists).catch(() => setLists([]));
  }, []);

  const onFile = async (e: Event) => {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = ''; // gleiche Datei erneut wählbar
    if (!file) return;
    setStatus({ kind: 'busy', file: file.name });
    try {
      const parsed = await parseFile(file);
      if (parsed.caches.length === 0 && parsed.waypoints.length === 0) {
        setStatus({ kind: 'error', message: 'In der Datei wurden keine Caches gefunden.' });
        return;
      }
      let listId = targetList;
      if (targetList === '__new') {
        const l = await createList(newListName || file.name.replace(/\.(gpx|zip)$/i, ''));
        listId = l.id;
        setLists(await getLists());
        setTargetList(l.id);
        setNewListName('');
      }
      const stats = await saveImport(parsed, listId || undefined);
      void requestPersistentStorage();
      setStatus({ kind: 'done', file: file.name, stats, total: parsed.caches.length });
    } catch (err) {
      if (err instanceof GpxError) {
        setStatus({ kind: 'error', message: err.message });
      } else {
        console.error(err);
        setStatus({ kind: 'error', message: 'Import fehlgeschlagen. Ist das eine GPX- oder Pocket-Query-ZIP-Datei?' });
      }
    }
  };

  return (
    <div class="screen">
      <Header title="Importieren" onBack={onBack} />
      <main class="content">
        <p>
          Wähle eine <b>GPX-Datei</b> oder eine <b>Pocket-Query-ZIP</b> von geocaching.com. Die Caches werden nur auf
          diesem Gerät gespeichert.
        </p>

        <div class="import-list">
          <label class="filter-section-title" for="import-list">Zusätzlich in Liste</label>
          <select id="import-list" value={targetList} onChange={(e) => setTargetList((e.target as HTMLSelectElement).value)}>
            <option value="">Keine Liste</option>
            {lists.map((l) => (
              <option value={l.id}>{l.name}</option>
            ))}
            <option value="__new">Neue Liste …</option>
          </select>
          {targetList === '__new' && (
            <input
              class="field"
              value={newListName}
              placeholder="Name (sonst Dateiname)"
              onInput={(e) => setNewListName((e.target as HTMLInputElement).value)}
              aria-label="Name der neuen Liste"
            />
          )}
        </div>

        <input ref={input} type="file" class="hidden-input" onChange={onFile} />
        <button class="primary-btn" disabled={status.kind === 'busy'} onClick={() => input.current?.click()}>
          {status.kind === 'busy' ? 'Importiere …' : 'Datei auswählen'}
        </button>

        {status.kind === 'busy' && <p class="status">Lese {status.file} …</p>}
        {status.kind === 'error' && <p class="status status-error">{status.message}</p>}
        {status.kind === 'done' && (
          <div class="status status-ok">
            <p>
              <b>{status.total}</b> Caches aus {status.file} gelesen:
            </p>
            <ul>
              <li>{status.stats.newCaches} neu</li>
              <li>{status.stats.updatedCaches} aktualisiert</li>
              {status.stats.waypointsAttached > 0 && (
                <li>{plural(status.stats.waypointsAttached, 'Wegpunkt', 'Wegpunkte')} zugeordnet</li>
              )}
              {status.stats.waypointsOrphaned > 0 && (
                <li>{plural(status.stats.waypointsOrphaned, 'Wegpunkt', 'Wegpunkte')} ohne passenden Cache übersprungen</li>
              )}
            </ul>
            <button class="primary-btn" onClick={onShowList}>Zur Liste</button>
          </div>
        )}

        <details class="howto">
          <summary>So kommst du an die Dateien</summary>
          <ol>
            <li>Auf geocaching.com eine Pocket Query anlegen (z. B. 500 Caches im Umkreis von 20 km).</li>
            <li>Wenn sie fertig ist, die ZIP-Datei auf dem iPhone herunterladen (landet in „Dateien → Downloads“).</li>
            <li>Hier auf „Datei auswählen“ tippen und die ZIP wählen – nicht entpacken nötig.</li>
            <li>
              Für bereits gefundene Caches zusätzlich die Pocket Query „Meine Funde“ importieren. Gefundene bleiben auch
              bei späteren Importen markiert.
            </li>
          </ol>
        </details>
      </main>
    </div>
  );
}
