import type { FieldNoteType } from './fieldnotes';

/*
 * Entwurf eines Logs, der noch nicht gespeichert wurde. Liegt im localStorage,
 * damit der Text "Zurück", Neuladen und App-Wechsel übersteht (iOS wirft Web-Apps
 * im Hintergrund gern aus dem Speicher).
 */
export interface LogDraft {
  type: FieldNoteType;
  /** Wert des Datumsfelds (lokale Zeit) */
  date: string;
  text: string;
}

const key = (code: string) => `dosenfinder.logdraft.${code}`;

export function loadDraft(code: string): LogDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key(code)) ?? 'null') as LogDraft | null;
    return d && typeof d.text === 'string' && typeof d.date === 'string' && typeof d.type === 'string' ? d : null;
  } catch {
    return null;
  }
}

export function saveDraft(code: string, draft: LogDraft): void {
  try {
    localStorage.setItem(key(code), JSON.stringify(draft));
  } catch {
    /* Speicher voll oder gesperrt – dann eben ohne Entwurf */
  }
}

export function clearDraft(code: string): void {
  try {
    localStorage.removeItem(key(code));
  } catch {
    /* ignorieren */
  }
}
