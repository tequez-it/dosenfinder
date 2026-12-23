/*
 * Neue App-Version: nicht mitten in einer Eingabe neu laden, sondern erst auf
 * der Startseite. Beim nächsten Öffnen ist die neue Version ohnehin da.
 */
let pending = false;

const onHome = () => location.hash === '' || location.hash === '#/';

function reloadIfHome() {
  // Kurz warten, damit gerade laufende Speichervorgänge fertig werden
  if (onHome()) setTimeout(() => onHome() && location.reload(), 500);
}

export function onUpdateReady(): void {
  if (pending) return;
  pending = true;
  window.addEventListener('hashchange', reloadIfHome);
  reloadIfHome();
}

/** Wartet eine neue Version? Dann gibt es nachgeladene Teile der alten evtl. nicht mehr. */
export function updatePending(): boolean {
  return pending;
}

/** Führt eine einmalige Umstellung nach einem Update aus. Schlägt sie fehl, folgt beim nächsten Start ein neuer Versuch. */
export async function runOnce(key: string, job: () => Promise<unknown>): Promise<void> {
  const k = `dosenfinder.einmal.${key}`;
  try {
    if (localStorage.getItem(k)) return;
    await job();
    localStorage.setItem(k, '1');
  } catch {
    /* beim nächsten Start erneut */
  }
}
