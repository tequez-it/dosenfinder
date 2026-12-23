import { useRef, useState } from 'preact/hooks';
import { Header } from '../components/Header';
import { Confirm } from '../components/Dialog';
import { BackupError, clearAll, createBackup, restoreBackup } from '../db';
import { shareOrDownload } from '../share';

interface Props {
  onBack: () => void;
}

/** Sicherung aller Daten als Datei – schützt vor Verlust, z. B. wenn die App vom Homescreen gelöscht wird. */
export function BackupScreen({ onBack }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const doBackup = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const b = await createBackup();
      const date = b.exportedAt.slice(0, 10);
      const r = await shareOrDownload(JSON.stringify(b), `dosenfinder-sicherung-${date}.json`, 'application/json');
      if (r !== 'cancelled') {
        setMsg({ ok: true, text: `Sicherung erstellt: ${b.caches.length} Caches, ${b.fieldnotes.length} Logs, ${b.userdata.length} Caches mit eigenen Daten.` });
      }
    } catch {
      setMsg({ ok: false, text: 'Sicherung fehlgeschlagen.' });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: Event) => {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await restoreBackup(JSON.parse(await file.text()));
      setMsg({ ok: true, text: `Sicherung eingespielt: ${r.caches} Caches, ${r.fieldnotes} Logs, ${r.userdata} Caches mit eigenen Daten.` });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof BackupError ? err.message : 'Die Datei konnte nicht gelesen werden.' });
    } finally {
      setBusy(false);
    }
  };

  const doClear = async () => {
    await clearAll();
    setConfirmClear(false);
    setMsg({ ok: true, text: 'Alle Caches wurden gelöscht.' });
  };

  return (
    <div class="screen">
      <Header title="Sichern / Wiederherstellen" onBack={onBack} />
      <main class="content">
        <p>
          Sichert alle Caches, Logs, Notizen, korrigierten Koordinaten, Wegpunkte, Variablen, Listen, Log-Vorlagen und
          gespeicherten Filter in eine Datei. Bilder sind nicht dabei. Vor dem Löschen der App vom Homescreen unbedingt sichern.
        </p>
        <button class="primary-btn" disabled={busy} onClick={doBackup}>Sicherung erstellen</button>
        <button class="secondary-btn" disabled={busy} onClick={() => input.current?.click()}>Sicherung einspielen</button>
        <p class="muted">Beim Einspielen werden vorhandene Einträge mit gleichem Code ersetzt, alle anderen bleiben.</p>
        <input ref={input} type="file" class="hidden-input" onChange={onFile} />
        {msg && <p class={`status ${msg.ok ? 'status-ok' : 'status-error'}`}>{msg.text}</p>}

        <div class="danger-zone">
          <button class="text-btn danger" onClick={() => setConfirmClear(true)}>Alle Caches vom Gerät löschen</button>
        </div>
      </main>
      {confirmClear && (
        <Confirm
          title="Alle Caches löschen"
          text="Wirklich alle Caches von diesem Gerät löschen? Logs, Notizen und Listen bleiben erhalten."
          yes="Löschen"
          onYes={doClear}
          onClose={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}
