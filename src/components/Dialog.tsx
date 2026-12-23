import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

interface Props {
  title: string;
  onClose: () => void;
  children?: ComponentChildren;
  /** Knöpfe unten rechts */
  actions?: ComponentChildren;
}

/** Dunkles Fenster in der Bildschirmmitte, wie die Dialoge in c:geo. */
export function Dialog({ title, onClose, children, actions }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="dialog-backdrop" onClick={onClose}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 class="dialog-title">{title}</h2>
        <div class="dialog-body">{children}</div>
        {actions && <div class="dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

/** Rückfrage vor Aktionen, die etwas löschen. */
export function Confirm(props: { title: string; text: string; yes: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog
      title={props.title}
      onClose={props.onClose}
      actions={
        <>
          <button class="text-btn" onClick={props.onClose}>Abbrechen</button>
          <button class={`text-btn ${props.danger === false ? '' : 'danger'}`} onClick={props.onYes}>{props.yes}</button>
        </>
      }
    >
      <p>{props.text}</p>
    </Dialog>
  );
}

/** Auswahl aus einer Liste; der aktuelle Wert ist markiert. */
export function ChoiceDialog<T extends string>(props: {
  title: string;
  options: { value: T; label: string }[];
  value?: T;
  onSelect: (v: T) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={props.title} onClose={props.onClose} actions={<button class="text-btn" onClick={props.onClose}>Abbrechen</button>}>
      <div class="choices" role="radiogroup" aria-label={props.title}>
        {props.options.map((o) => (
          <button class="choice" role="radio" aria-checked={o.value === props.value} onClick={() => props.onSelect(o.value)}>
            <span class="radio" />
            {o.label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
