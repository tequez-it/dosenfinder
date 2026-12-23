import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MapPickerProps } from '../screens/MapPicker';
import { Dialog } from './Dialog';

let loaded: ComponentType<MapPickerProps> | null = null;

/** Lädt die Karten-Bibliothek erst, wenn jemand auf der Karte wählen will. */
export function LazyMapPicker(props: MapPickerProps) {
  const [Comp, setComp] = useState<ComponentType<MapPickerProps> | null>(() => loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (Comp) return;
    import('../screens/MapPicker')
      .then((m) => {
        loaded = m.MapPicker;
        setComp(() => m.MapPicker);
      })
      .catch(() => setFailed(true));
  }, []);
  if (Comp) return <Comp {...props} />;
  return (
    <Dialog title="Auf der Karte wählen" onClose={props.onClose} actions={<button class="text-btn" onClick={props.onClose}>Schließen</button>}>
      <p>{failed ? 'Karte konnte nicht geladen werden.' : 'Lade Karte …'}</p>
    </Dialog>
  );
}
