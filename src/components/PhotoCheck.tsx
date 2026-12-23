import { useRef, useState } from 'preact/hooks';
import { copyText } from '../clipboard';
import { saveOwnWaypoint } from '../db';
import { readPhoto, type PhotoInfo } from '../exif';
import { formatCoords } from '../format';
import { Icon } from '../icons/Icon';

interface Props {
  /** Cache, in den eine gefundene Koordinate als Wegpunkt kommen kann */
  code?: string;
  onChanged?: () => void;
}

/** Bild vom Handy auf versteckte Koordinaten und Texte prüfen (EXIF-Daten). */
export function PhotoCheck({ code, onChanged }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<PhotoInfo | null>(null);
  const [message, setMessage] = useState('');

  const onFile = async (e: Event) => {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    setMessage('');
    setInfo(readPhoto(new Uint8Array(await file.arrayBuffer())));
  };

  return (
    <div class="photo-check">
      <button class="secondary-btn" onClick={() => input.current?.click()}>
        <Icon name="scan" size={20} />
        Bild auf versteckte Daten prüfen
      </button>
      {/* Ohne "accept": Über „Datei auswählen“ kommt das Bild unverändert an, die Fotos-App kann die Koordinate entfernen */}
      <input ref={input} type="file" class="hidden-input" onChange={onFile} aria-label="Bild auswählen" />
      <PhotoResult info={info} code={code} onChanged={onChanged} onMessage={setMessage} />
      {message && <p class="muted">{message}</p>}
      <p class="muted photo-hint">
        Bild zuerst in „Dateien“ sichern und dort auswählen. Aus der Fotos-App kommt es manchmal ohne Koordinate an.
      </p>
    </div>
  );
}

export function PhotoResult({ info, code, onChanged, onMessage }: Props & { info: PhotoInfo | null; onMessage: (m: string) => void }) {
  if (!info) return null;
  const { coords, texts } = info;
  if (!coords && texts.length === 0) return <p class="status">Keine Koordinate und kein Text im Bild versteckt.</p>;
  return (
    <div class="status">
      {coords ? (
        <>
          <p>Koordinate im Bild: <b>{formatCoords(coords.lat, coords.lon)}</b></p>
          <div class="calc-actions">
            <button class="text-btn" onClick={async () => onMessage((await copyText(formatCoords(coords.lat, coords.lon))) ? 'Kopiert.' : 'Kopieren nicht möglich.')}>Kopieren</button>
            {code && (
              <button
                class="text-btn"
                onClick={async () => {
                  await saveOwnWaypoint(code, { code: `EIGEN${Date.now().toString(36).toUpperCase()}`, name: 'Aus Bild', type: 'Reference Point', lat: coords.lat, lon: coords.lon, comment: '' });
                  onMessage('Wegpunkt „Aus Bild“ gespeichert.');
                  onChanged?.();
                }}
              >
                Als Wegpunkt
              </button>
            )}
          </div>
        </>
      ) : (
        <p>Keine Koordinate im Bild.</p>
      )}
      {texts.map((t) => (
        <p><span class="muted">{t.label}:</span> {t.value}</p>
      ))}
    </div>
  );
}
