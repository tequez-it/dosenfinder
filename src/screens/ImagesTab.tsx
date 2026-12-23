import { useEffect, useState } from 'preact/hooks';
import { Header, IconButton } from '../components/Header';
import { PhotoCheck, PhotoResult } from '../components/PhotoCheck';
import { readPhoto, type PhotoInfo } from '../exif';
import { Icon } from '../icons/Icon';
import { saveImages, savedImages, type CacheImage } from '../images';

/** Reiter „Bilder“: Bilder aus der Beschreibung, auf Wunsch für unterwegs gespeichert. */
export function ImagesTab({ images, code, onChanged }: { images: CacheImage[]; code: string; onChanged: () => void }) {
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const urls = images.map((i) => i.url);

  /** Stand neu lesen – nach dem Laden eines Bildes oder wenn eines ausfiel */
  const check = () => savedImages(urls).then(setSaved);
  useEffect(() => {
    void check();
  }, [images]);

  const missing = urls.filter((u) => !saved.has(u));
  const save = async () => {
    setMessage('');
    setProgress(0);
    const ok = await saveImages(missing, setProgress);
    setProgress(null);
    const failed = missing.length - ok;
    if (failed) setMessage(failed === 1 ? 'Ein Bild war nicht erreichbar.' : `${failed} von ${missing.length} Bildern waren nicht erreichbar.`);
    await check();
  };

  return (
    <section class="section section-first">
      {images.length === 0 ? (
        <div class="empty">In der Beschreibung sind keine Bilder.</div>
      ) : (
        <>
          <div class="img-save">
            {progress !== null ? (
              <span>Lade {progress} von {missing.length} …</span>
            ) : missing.length === 0 ? (
              <span class="img-ok"><Icon name="check" size={18} /> Alle Bilder sind offline verfügbar</span>
            ) : (
              <button class="secondary-btn" onClick={() => void save()}>
                <Icon name="download" size={20} />
                {missing.length === 1 ? 'Bild offline speichern' : `${missing.length} Bilder offline speichern`}
              </button>
            )}
            {message && <p class="status-error">{message}</p>}
          </div>
          <ul class="img-list">
            {images.map((i, n) => (
              <li>
                <button onClick={() => setOpen(n)} aria-label={i.title || `Bild ${n + 1}`}>
                  <Picture image={i} onLoad={() => void check()} />
                  <span class="img-title">
                    {i.title || `Bild ${n + 1}`}
                    {saved.has(i.url) && <Icon name="check" size={16} />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p class="nav-hint">GPX-Dateien enthalten nur die Bilder aus der Beschreibung. Galerie und Log-Bilder gibt es nur auf geocaching.com.</p>
      <PhotoCheck code={code} onChanged={onChanged} />
      {open !== null && images[open] && <Viewer images={images} index={open} code={code} onChanged={onChanged} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Picture({ image, onLoad }: { image: CacheImage; onLoad?: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image.url]);
  if (failed) return <span class="img-missing">{navigator.onLine ? 'Bild nicht erreichbar' : 'Offline nicht gespeichert'}</span>;
  // Kurz warten: Der Zwischenspeicher legt das Bild erst nach dem Anzeigen ab
  return <img src={image.url} alt={image.title} loading="lazy" onLoad={() => onLoad && setTimeout(onLoad, 300)} onError={() => { setFailed(true); if (onLoad) setTimeout(onLoad, 700); }} />;
}

/** Bild über den ganzen Bildschirm; antippen wechselt zwischen „ganz sichtbar“ und voller Größe. */
function Viewer({ images, index, code, onChanged, onIndex, onClose }: { images: CacheImage[]; index: number; code: string; onChanged: () => void; onIndex: (n: number) => void; onClose: () => void }) {
  const [full, setFull] = useState(false);
  const [info, setInfo] = useState<PhotoInfo | null>(null);
  const [message, setMessage] = useState('');
  const image = images[index];
  /** Klappt nur, wenn der fremde Server das Auslesen erlaubt – anzeigen darf man Bilder immer, auslesen nicht */
  const check = async () => {
    setInfo(null);
    setMessage('Lade Bild …');
    try {
      const r = await fetch(image.url);
      if (!r.ok) throw new Error();
      setInfo(readPhoto(new Uint8Array(await r.arrayBuffer())));
      setMessage('');
    } catch {
      setMessage('Der Server erlaubt das Auslesen nicht. Öffne das Bild oben rechts im Browser, sichere es in „Dateien“ und wähle es im Reiter „Bilder“ unten aus.');
    }
  };
  const step = (by: number) => {
    setFull(false);
    setInfo(null);
    setMessage('');
    onIndex((index + by + images.length) % images.length);
  };
  return (
    <div class="img-viewer" role="dialog" aria-modal="true" aria-label={image.title || 'Bild'} data-editing>
      <Header
        title={image.title || `Bild ${index + 1}`}
        subtitle={images.length > 1 ? `${index + 1} von ${images.length}` : undefined}
        onBack={onClose}
        actions={
          <>
            {images.length > 1 && <IconButton icon="left" label="Vorheriges Bild" onClick={() => step(-1)} />}
            {images.length > 1 && <IconButton icon="right" label="Nächstes Bild" onClick={() => step(1)} />}
            <IconButton icon="scan" label="Auf versteckte Daten prüfen" onClick={() => void check()} />
            <a class="icon-btn" href={image.url} target="_blank" rel="noopener noreferrer" aria-label="Im Browser öffnen"><Icon name="extern" /></a>
          </>
        }
      />
      <div class={`img-stage ${full ? 'img-full' : ''}`} onClick={() => setFull(!full)}>
        <Picture image={image} />
      </div>
      {(info || message) && (
        <div class="img-info">
          <PhotoResult info={info} code={code} onChanged={onChanged} onMessage={setMessage} />
          {message && <p>{message}</p>}
        </div>
      )}
    </div>
  );
}
