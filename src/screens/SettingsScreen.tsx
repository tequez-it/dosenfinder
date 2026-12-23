import { useEffect, useRef, useState } from 'preact/hooks';
import { Confirm, Dialog } from '../components/Dialog';
import { Header, IconButton } from '../components/Header';
import { PlaceholderButton } from '../components/PlaceholderButton';
import { Icon } from '../icons/Icon';
import { clearImages, countImages } from '../images';
import { loadLogSettings, saveLogSettings, type LogSettings, type LogTemplate } from '../logTemplates';

interface Props {
  onBack: () => void;
}

/** Einstellungen: Log-Vorlagen, Signatur und Speicher. Jede Änderung wird sofort gesichert. */
export function SettingsScreen({ onBack }: Props) {
  const [s, setS] = useState<LogSettings>(loadLogSettings);
  const [edit, setEdit] = useState<LogTemplate | null>(null);
  const [remove, setRemove] = useState<LogTemplate | null>(null);
  const [imageCount, setImageCount] = useState(0);
  const [confirmImages, setConfirmImages] = useState(false);
  const signature = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    void countImages().then(setImageCount);
  }, []);

  const set = (change: Partial<LogSettings>) => {
    const next = { ...s, ...change };
    setS(next);
    saveLogSettings(next);
  };

  return (
    <div class="screen">
      <Header title="Einstellungen" onBack={onBack} />
      <main class="settings">
        <section class="section section-first">
          <h2>Log-Vorlagen</h2>
          {s.templates.length === 0 && <p class="muted">Keine Log-Vorlagen angelegt.</p>}
          <ul class="tpl-list">
            {s.templates.map((t) => (
              <li>
                <button class="tpl-main" onClick={() => setEdit(t)}>
                  <b>{t.title}</b>
                  <span class="muted">{t.text}</span>
                </button>
                <IconButton icon="trash" label={`Vorlage ${t.title} löschen`} onClick={() => setRemove(t)} />
              </li>
            ))}
          </ul>
          <button class="text-btn" onClick={() => setEdit({ id: `v${Date.now().toString(36)}`, title: '', text: '' })}>Neue Vorlage hinzufügen</button>
        </section>

        <section class="section">
          <h2>Signatur</h2>
          <textarea
            ref={signature}
            class="field"
            rows={3}
            value={s.signature}
            aria-label="Signatur"
            placeholder="z. B. TFTC, Fund Nr. [NUMBER]"
            onInput={(e) => set({ signature: (e.target as HTMLTextAreaElement).value })}
          />
          <PlaceholderButton field={signature} onInsert={(v) => set({ signature: v })} />
          <label class="check-row">
            <input type="checkbox" checked={s.autoSignature} onChange={(e) => set({ autoSignature: (e.target as HTMLInputElement).checked })} />
            Automatisch in neue Logs einfügen
          </label>
        </section>

        <section class="section">
          <h2>Anzahl deiner Funde</h2>
          <FindCount value={s.findBase} onChange={(findBase) => set({ findBase, findBaseAt: findBase === null ? '' : new Date().toISOString() })} />
          <p class="muted">Für den Platzhalter „Nummer“: deine Funde laut geocaching.com, einschließlich der Logs, die schon in der App stehen. Neue Funde zählt die App dazu.</p>
        </section>

        <section class="section">
          <h2>Gespeicherte Bilder</h2>
          <p class="muted">{imageCount === 0 ? 'Keine Bilder gespeichert.' : `${imageCount.toLocaleString('de-DE')} ${imageCount === 1 ? 'Bild' : 'Bilder'} aus Beschreibungen auf dem Gerät.`}</p>
          {imageCount > 0 && <button class="text-btn danger" onClick={() => setConfirmImages(true)}>Bilder löschen</button>}
        </section>
      </main>

      {edit && (
        <TemplateDialog
          template={edit}
          onClose={() => setEdit(null)}
          onSave={(t) => {
            const known = s.templates.some((x) => x.id === t.id);
            set({ templates: known ? s.templates.map((x) => (x.id === t.id ? t : x)) : [...s.templates, t] });
            setEdit(null);
          }}
        />
      )}
      {remove && (
        <Confirm
          title="Vorlage löschen"
          text={`Vorlage „${remove.title}“ löschen?`}
          yes="Löschen"
          onYes={() => {
            set({ templates: s.templates.filter((x) => x.id !== remove.id) });
            setRemove(null);
          }}
          onClose={() => setRemove(null)}
        />
      )}
      {confirmImages && (
        <Confirm
          title="Bilder löschen"
          text="Alle gespeicherten Bilder vom Gerät löschen? Mit Internet lassen sie sich wieder laden."
          yes="Löschen"
          onYes={async () => {
            await clearImages();
            setImageCount(0);
            setConfirmImages(false);
          }}
          onClose={() => setConfirmImages(false)}
        />
      )}
    </div>
  );
}

function FindCount({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  return (
    <input
      class="field"
      inputMode="numeric"
      value={text}
      placeholder="nicht angegeben"
      aria-label="Anzahl deiner Funde"
      onInput={(e) => {
        const t = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 7);
        setText(t);
        onChange(t === '' ? null : Number(t));
      }}
    />
  );
}

function TemplateDialog({ template, onClose, onSave }: { template: LogTemplate; onClose: () => void; onSave: (t: LogTemplate) => void }) {
  const [title, setTitle] = useState(template.title);
  const [text, setText] = useState(template.text);
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <Dialog
      title="Log-Vorlage"
      onClose={onClose}
      actions={
        <>
          <button class="text-btn" onClick={onClose}>Abbrechen</button>
          <button class="text-btn" disabled={!title.trim() || !text.trim()} onClick={() => onSave({ ...template, title: title.trim(), text })}>Speichern</button>
        </>
      }
    >
      <input class="field" value={title} placeholder="Titel" aria-label="Titel der Vorlage" onInput={(e) => setTitle((e.target as HTMLInputElement).value)} />
      <textarea ref={field} class="field" rows={6} value={text} placeholder="Text" aria-label="Text der Vorlage" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
      <PlaceholderButton field={field} onInsert={setText} />
      <p class="muted tpl-info"><Icon name="info" size={16} /> Platzhalter wie [DATE] ersetzt die App beim Einfügen in den Log.</p>
    </Dialog>
  );
}
