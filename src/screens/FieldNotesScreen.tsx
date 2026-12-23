import { useEffect, useState } from 'preact/hooks';
import { deleteExportedFieldNotes, getAllFieldNotes, getAllSummaries, markFieldNotesExported } from '../db';
import { buildFieldNotesText, encodeUtf16le, FIELD_NOTE_TYPES, type FieldNote } from '../fieldnotes';
import { formatDate } from '../format';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { Confirm } from '../components/Dialog';
import { markFor } from '../marks';
import { TypeIcon } from '../components/TypeIcon';
import { hashFor } from '../routes';
import { shareOrDownload } from '../share';
import type { CacheSummary } from '../types';

interface Props {
  onBack: () => void;
}

const FILE_NAME = 'geocache_visits.txt';

export function FieldNotesScreen({ onBack }: Props) {
  const [notes, setNotes] = useState<FieldNote[] | null>(null);
  const [caches, setCaches] = useState<Map<string, CacheSummary>>(new Map());
  const [includeExported, setIncludeExported] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = async () => {
    const [n, s] = await Promise.all([getAllFieldNotes(), getAllSummaries()]);
    setNotes(n.sort((a, b) => b.date.localeCompare(a.date)));
    setCaches(new Map(s.map((c) => [c.code, c])));
  };

  useEffect(() => {
    void load();
  }, []);

  if (!notes) return <div class="screen"><Header title="Fundhistorie" onBack={onBack} /></div>;

  const toExport = notes.filter((n) => includeExported || !n.exported);
  const exportedCount = notes.filter((n) => n.exported).length;

  const doExport = async () => {
    setMessage('');
    const result = await shareOrDownload(encodeUtf16le(buildFieldNotesText(toExport)), FILE_NAME, 'text/plain');
    if (result === 'cancelled') return;
    await markFieldNotesExported(toExport.map((n) => n.code));
    setMessage(`${toExport.length} ${toExport.length === 1 ? 'Log' : 'Logs'} exportiert.`);
    await load();
  };

  const doDelete = async () => {
    const count = await deleteExportedFieldNotes();
    setConfirmDelete(false);
    setMessage(`${count} ${count === 1 ? 'exportierter Log' : 'exportierte Logs'} gelöscht.`);
    await load();
  };

  return (
    <div class="screen">
      <Header
        title="Fundhistorie"
        subtitle={`${notes.length - exportedCount} neu · ${exportedCount} exportiert`}
        onBack={onBack}
        actions={
          notes.length > 0 && (
            <>
              <IconButton icon="share" label="Field notes exportieren" disabled={toExport.length === 0} onClick={() => void doExport()} />
              {exportedCount > 0 && <MenuButton items={[{ icon: 'trash', label: 'Exportierte löschen', danger: true, onClick: () => setConfirmDelete(true) }]} />}
            </>
          )
        }
      />

      {notes.length === 0 ? (
        <div class="empty">
          <p>Noch keine Logs.</p>
          <p>Öffne einen Cache und tippe oben auf den Stift.</p>
        </div>
      ) : (
        <>
          <div class="content">
            <button class="primary-btn" disabled={toExport.length === 0} onClick={doExport}>
              {toExport.length === 0 ? 'Nichts Neues zu exportieren' : `${toExport.length} exportieren`}
            </button>
            {exportedCount > 0 && (
              <label class="check-row">
                <input type="checkbox" checked={includeExported} onChange={(e) => setIncludeExported((e.target as HTMLInputElement).checked)} />
                Bereits exportierte erneut mitnehmen
              </label>
            )}
            {message && <p class="status status-ok">{message}</p>}
          </div>

          <ul class="note-list">
            {notes.map((n) => {
              const c = caches.get(n.code);
              const t = FIELD_NOTE_TYPES[n.type];
              return (
                <li key={n.code}>
                  <a class="cache-row" href={hashFor({ name: 'log', code: n.code })}>
                    <span class={`mark mark-${c ? markFor(c, n) : 'log'}`} />
                    {c ? <TypeIcon type={c.type} /> : <TypeIcon type="other" />}
                    <div class="cache-main">
                      <div class="cache-name">{c?.name ?? n.code}</div>
                      <div class="cache-meta">
                        <span class={t.cls}>{t.label}</span> · {formatDate(n.date)} · {n.code}
                      </div>
                      {n.text && <div class="cache-meta">{n.text}</div>}
                    </div>
                    {n.exported && <span class="badge">exportiert</span>}
                  </a>
                </li>
              );
            })}
          </ul>

          <details class="howto content">
            <summary>So kommen die Logs auf geocaching.com</summary>
            <ol>
              <li>Hier auf „exportieren“ tippen und die Datei in „Dateien“ sichern (oder per Mail/AirDrop an den PC schicken).</li>
              <li>Auf geocaching.com die Datei als Field Notes / Drafts hochladen (Hilfe-Artikel „Upload drafts (field notes)“).</li>
              <li>Dort jeden Entwurf öffnen, Text prüfen und den Log abschicken.</li>
              <li>Danach hier ⋮ → „Exportierte löschen“.</li>
            </ol>
          </details>
        </>
      )}
      {confirmDelete && (
        <Confirm
          title="Exportierte löschen"
          text={`${exportedCount} ${exportedCount === 1 ? 'exportierten Log' : 'exportierte Logs'} vom Handy löschen?`}
          yes="Löschen"
          onYes={doDelete}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
