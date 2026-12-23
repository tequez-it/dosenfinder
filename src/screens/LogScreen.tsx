import { useEffect, useRef, useState } from 'preact/hooks';
import { deleteFieldNote, getAllFieldNotes, getAllSummaries, getFieldNote, getSummary, saveFieldNote } from '../db';
import { FIELD_NOTE_TYPES, fromLocalInput, toLocalInput, typesFor, type FieldNote, type FieldNoteType } from '../fieldnotes';
import { clearDraft, loadDraft, saveDraft, type LogDraft } from '../logDraft';
import { fillTemplate, findNumber, loadLogSettings } from '../logTemplates';
import { Header, IconButton } from '../components/Header';
import { insertAt } from '../components/PlaceholderButton';
import { MenuButton } from '../components/Menu';
import { Confirm } from '../components/Dialog';
import { TypeIcon } from '../components/TypeIcon';
import { hashFor } from '../routes';
import type { CacheSummary } from '../types';

interface Props {
  code: string;
  onDone: () => void;
}

type Loaded = { summary: CacheSummary | undefined; existing: FieldNote | undefined } | null;

/** Field Note für einen Cache anlegen oder bearbeiten. */
export function LogScreen({ code, onDone }: Props) {
  const [data, setData] = useState<Loaded>(null);
  const [type, setType] = useState<FieldNoteType>('found');
  const [date, setDate] = useState(() => toLocalInput(new Date().toISOString()));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** beim Öffnen wurde ein nicht gespeicherter Entwurf geladen */
  const [restored, setRestored] = useState(false);
  const [settings] = useState(loadLogSettings);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    Promise.all([getSummary(code), getFieldNote(code)]).then(async ([summary, existing]) => {
      const draft = loadDraft(code);
      const start = draft ?? savedState(summary, existing);
      // Neuer Log: Signatur gleich einsetzen, wenn gewünscht
      if (!draft && !existing && settings.autoSignature && settings.signature.trim()) {
        start.text = `\n\n${await filled(settings.signature, summary, start.date)}`;
      }
      setData({ summary, existing });
      fill(start);
      setRestored(draft !== null);
      // Schreibmarke vor die Signatur
      if (!draft && !existing && start.text) requestAnimationFrame(() => field.current?.setSelectionRange(0, 0));
    });
  }, [code]);

  /** Platzhalter ersetzen; die Fundnummer nur ausrechnen, wenn sie gebraucht wird */
  const filled = async (template: string, summary: CacheSummary | undefined, localDate: string): Promise<string> => {
    const at = new Date(fromLocalInput(localDate));
    const number = template.includes('[NUMBER]')
      ? findNumber(settings, code, at, await getAllFieldNotes(), settings.findBase === null ? await getAllSummaries() : [])
      : 0;
    return fillTemplate(template, { code, cache: summary, date: at, number });
  };

  const savedState = (summary: CacheSummary | undefined, existing: FieldNote | undefined): LogDraft =>
    existing
      ? { type: existing.type, date: toLocalInput(existing.date), text: existing.text }
      : { type: summary ? typesFor(summary.type)[0] : 'found', date: toLocalInput(new Date().toISOString()), text: '' };

  const fill = (d: LogDraft) => {
    setType(d.type);
    setDate(d.date);
    setText(d.text);
  };

  // Jede Eingabe sofort als Entwurf sichern, damit "Zurück" oder Neuladen nichts verliert
  const edit = (change: Partial<LogDraft>) => {
    const next = { type, date, text, ...change };
    fill(next);
    saveDraft(code, next);
  };

  if (!data) return <div class="screen"><Header title="Besuch loggen" onBack={onDone} /></div>;

  const options = data.summary ? typesFor(data.summary.type) : (Object.keys(FIELD_NOTE_TYPES) as FieldNoteType[]);

  const save = async () => {
    setBusy(true);
    await saveFieldNote({
      code,
      type,
      date: fromLocalInput(date),
      text,
      // Nach einer Änderung muss die Note erneut exportiert werden
      exported: false,
      updatedAt: Date.now(),
    });
    clearDraft(code);
    onDone();
  };

  const insert = async (template: string) => {
    const add = await filled(template, data.summary, date);
    edit({ text: insertAt(field.current, field.current?.value ?? text, add).slice(0, 4000) });
  };

  const remove = async () => {
    await deleteFieldNote(code);
    clearDraft(code);
    onDone();
  };

  return (
    <div class="screen">
      <Header
        title={data.summary?.name ?? code}
        subtitle={data.existing ? 'Log bearbeiten' : 'Besuch loggen'}
        icon={data.summary && <TypeIcon type={data.summary.type} found={data.summary.found} size={28} />}
        onBack={onDone}
        actions={
          <>
            <IconButton icon="save" label="Speichern" disabled={busy} onClick={() => void save()} />
            <MenuButton
              items={[
                settings.templates.length > 0 && {
                  icon: 'insert',
                  label: 'Vorlage einfügen',
                  items: settings.templates.map((t) => ({ icon: 'insert' as const, label: t.title, onClick: () => void insert(t.text) })),
                },
                !!settings.signature.trim() && { icon: 'pen', label: 'Signatur einfügen', onClick: () => void insert(settings.signature) },
                { icon: 'settings', label: 'Vorlagen und Signatur bearbeiten', onClick: () => (location.hash = hashFor({ name: 'settings' })) },
                !!data.existing && { icon: 'trash', label: 'Log löschen', danger: true, onClick: () => setConfirmDelete(true) },
              ]}
            />
          </>
        }
      />
      <main class="content log-form">
        {restored && (
          <div class="draft-hint">
            <span>Nicht gespeicherter Entwurf wiederhergestellt.</span>
            <button
              class="text-btn"
              onClick={() => {
                clearDraft(code);
                fill(savedState(data.summary, data.existing));
                setRestored(false);
              }}
            >
              Verwerfen
            </button>
          </div>
        )}
        <div class="log-head-row">
          <select class="log-pick" value={type} aria-label="Logtyp" onChange={(e) => edit({ type: (e.target as HTMLSelectElement).value as FieldNoteType })}>
            {options.map((t) => <option value={t}>{FIELD_NOTE_TYPES[t].label}</option>)}
          </select>
          <input class="log-pick" type="datetime-local" value={date} aria-label="Datum und Uhrzeit" onInput={(e) => edit({ date: (e.target as HTMLInputElement).value })} />
        </div>
        <textarea
          ref={field}
          class="field log-text-field"
          rows={9}
          value={text}
          maxLength={4000}
          aria-label="Log-Text"
          placeholder="Log-Text"
          onInput={(e) => edit({ text: (e.target as HTMLTextAreaElement).value })}
        />
        <div class="log-count">{text.length} / 4000</div>
        <button class="primary-btn" disabled={busy} onClick={() => void save()}>Speichern</button>
        <p class="nav-hint log-info">
          Wird nur auf diesem Handy gespeichert. Auf geocaching.com kommt der Log über „Fundhistorie → Exportieren“.
        </p>
      </main>
      {confirmDelete && (
        <Confirm title="Log löschen" text="Diesen Log wirklich löschen?" yes="Löschen" onYes={remove} onClose={() => setConfirmDelete(false)} />
      )}
    </div>
  );
}
