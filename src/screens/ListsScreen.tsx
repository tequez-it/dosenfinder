import { useState } from 'preact/hooks';
import { createList, deleteList, renameList } from '../db';
import { useLists } from '../hooks/useLists';
import { Header, IconButton } from '../components/Header';
import { Confirm } from '../components/Dialog';

interface Props {
  onBack: () => void;
}

/** Eigene Listen anlegen, umbenennen, löschen. */
export function ListsScreen({ onBack }: Props) {
  const state = useLists();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const add = async () => {
    if (!newName.trim()) return;
    await createList(newName);
    setNewName('');
    await state.reload();
  };

  const deleting = state.lists.find((l) => l.id === confirmDelete);

  return (
    <div class="screen">
      <Header title="Listen verwalten" subtitle={state.lists.length === 1 ? '1 eigene Liste' : `${state.lists.length} eigene Listen`} onBack={onBack} />
      <div class="content">
        <p class="muted">
          Listen sortieren deine Caches, z. B. „Urlaub Harz“ oder „Mysteries gelöst“. Ein Cache kann in mehreren Listen
          liegen. Löschen einer Liste löscht keine Caches.
        </p>
        <div class="list-add">
          <input
            class="field"
            value={newName}
            placeholder="Name der neuen Liste"
            onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            aria-label="Name der neuen Liste"
          />
          <button class="primary-btn" disabled={!newName.trim()} onClick={add}>Anlegen</button>
        </div>
      </div>

      <ul class="list-items">
        {state.lists.map((l) => (
          <li key={l.id} class="list-item">
            {editing === l.id ? (
              <div class="list-edit">
                <input class="field" value={editName} onInput={(e) => setEditName((e.target as HTMLInputElement).value)} aria-label="Neuer Name" />
                <button class="text-btn" onClick={() => setEditing(null)}>Abbrechen</button>
                <button
                  class="text-btn"
                  onClick={async () => {
                    await renameList(l.id, editName);
                    setEditing(null);
                    await state.reload();
                  }}
                >
                  Speichern
                </button>
              </div>
            ) : (
              <div class="list-row">
                <div class="cache-main">
                  <div class="cache-name">{l.name}</div>
                  <div class="cache-meta">{state.countFor(l.id) === 1 ? '1 Cache' : `${state.countFor(l.id)} Caches`}</div>
                </div>
                <IconButton icon="pen" label={`${l.name} umbenennen`} onClick={() => { setEditing(l.id); setEditName(l.name); }} />
                <IconButton icon="trash" label={`${l.name} löschen`} onClick={() => setConfirmDelete(l.id)} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {deleting && (
        <Confirm
          title="Liste löschen"
          text={`Liste „${deleting.name}“ löschen? Die Caches bleiben erhalten.`}
          yes="Löschen"
          onYes={async () => {
            await deleteList(deleting.id);
            setConfirmDelete(null);
            await state.reload();
          }}
          onClose={() => setConfirmDelete(null)}
        />
      )}
      {state.lists.length === 0 && <div class="empty">Noch keine eigenen Listen.</div>}
    </div>
  );
}
