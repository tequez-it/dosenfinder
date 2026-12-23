import type { RefObject } from 'preact';
import { useState } from 'preact/hooks';
import { PLACEHOLDERS } from '../logTemplates';
import { Dialog } from './Dialog';

/** Fügt Text an der Schreibmarke ein und gibt den neuen Inhalt zurück */
export function insertAt(field: HTMLTextAreaElement | null, value: string, text: string): string {
  const from = field?.selectionStart ?? value.length;
  const to = field?.selectionEnd ?? from;
  const next = value.slice(0, from) + text + value.slice(to);
  if (field) {
    requestAnimationFrame(() => field.setSelectionRange(from + text.length, from + text.length));
  }
  return next;
}

/** Knopf „Platzhalter einfügen“ mit der Auswahl aller Platzhalter */
export function PlaceholderButton({ field, onInsert }: { field: RefObject<HTMLTextAreaElement | null>; onInsert: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class="text-btn" onClick={() => setOpen(true)}>Platzhalter einfügen</button>
      {open && (
        <Dialog title="Platzhalter einfügen" onClose={() => setOpen(false)} actions={<button class="text-btn" onClick={() => setOpen(false)}>Abbrechen</button>}>
          <div class="choices">
            {PLACEHOLDERS.map((p) => (
              <button
                class="choice"
                onClick={() => {
                  onInsert(insertAt(field.current, field.current?.value ?? '', `[${p.token}]`));
                  setOpen(false);
                }}
              >
                <span class="choice-main">{p.label}</span>
                <span class="muted">[{p.token}]</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
