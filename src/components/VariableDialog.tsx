import { useEffect, useState } from 'preact/hooks';
import { getUserData, setVariable } from '../db';
import { Dialog } from './Dialog';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Zahlen bleiben Zahlen, Text kommt in Anführungszeichen, damit Formeln damit rechnen können */
export function variableValue(value: string): string {
  const v = value.trim();
  return /^\d+(\.\d+)?$/.test(v) ? v : `'${v.replace(/'/g, '')}'`;
}

/** Ergebnis eines Werkzeugs in eine Variable des Caches übernehmen. */
export function VariableDialog({ code, value, onDone, onClose }: { code: string; value: string; onDone: (name: string) => void; onClose: () => void }) {
  const [vars, setVars] = useState<Record<string, string>>({});
  useEffect(() => {
    void getUserData(code).then((u) => setVars(u.variables ?? {}));
  }, [code]);
  return (
    <Dialog title="Als Variable übernehmen" onClose={onClose} actions={<button class="text-btn" onClick={onClose}>Abbrechen</button>}>
      <p class="tool-value">{value}</p>
      <p class="muted">Variable wählen. Belegte sind orange und werden ersetzt.</p>
      <div class="letter-grid">
        {LETTERS.map((l) => (
          <button
            class={vars[l] ? 'on' : ''}
            aria-label={vars[l] ? `${l}, belegt mit ${vars[l]}` : l}
            onClick={async () => {
              await setVariable(code, l, variableValue(value));
              onDone(l);
            }}
          >
            {l}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
