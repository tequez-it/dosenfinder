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
