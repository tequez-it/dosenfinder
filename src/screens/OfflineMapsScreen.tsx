import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Confirm, Dialog } from '../components/Dialog';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { formatDate } from '../format';
import { usePosition } from '../hooks/usePosition';
import { useWakeLock } from '../hooks/useWakeLock';
import { Icon } from '../icons/Icon';
import { cancelDownload, clearResult, downloadState, startDownload, subscribe } from '../map/downloads';
import { setLastView } from '../map/mapView';
import { deleteRegion, getRegions, renameRegion, type DownloadResult, type Region } from '../map/offline';
import { saveMapSource } from '../map/style';
import type { RegionPickerProps } from './RegionPicker';

interface Props {
  onBack: () => void;
  onShowMap: () => void;
}

const mb = (bytes: number) => `${(bytes / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;

const RESULTS: Record<DownloadResult, { ok: boolean; text: string }> = {
  complete: { ok: true, text: 'ist gespeichert. Ohne Netz nimmt die Karte sie von selbst.' },
  limit: { ok: true, text: 'hat die Grenze von 50 MB je Download erreicht. Die Mitte ist gespeichert, mit „Weiterladen“ kommt der Rest.' },
  failed: { ok: false, text: 'konnte nicht ganz geladen werden. Was schon da ist, bleibt. Mit „Weiterladen“ geht es weiter.' },
  full: { ok: false, text: 'passt nicht mehr auf das Gerät. Lösche andere Regionen oder schaffe Platz.' },
  cancelled: { ok: true, text: 'wurde angehalten. Mit „Weiterladen“ geht es weiter.' },
};

/** Beim Aktualisieren ist die alte Karte weiter da */
const REFRESH: Partial<Record<DownloadResult, string>> = {
  complete: 'ist auf dem neuesten Stand.',
  failed: 'konnte nicht ganz aktualisiert werden. Die gespeicherte Karte bleibt nutzbar.',
  cancelled: 'wurde nicht fertig aktualisiert. Die gespeicherte Karte bleibt nutzbar.',
};

export function OfflineMapsScreen({ onBack, onShowMap }: Props) {
  const [regions, setRegions] = useState<Region[] | null>(null);
  const [state, setState] = useState(downloadState);
  const [picking, setPicking] = useState(false);
  const [remove, setRemove] = useState<Region | null>(null);
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const position = usePosition();
  // Beim Sperren des Displays hält iOS den Download an
  useWakeLock();

  const load = () => getRegions().then(setRegions).catch(() => setRegions([]));
  useEffect(() => subscribe(setState), []);
  useEffect(() => {
    void load();
  }, [!!state.running, state.last]);
  useEffect(() => () => clearResult(), []);

  const running = state.running;
  const p = running?.progress;
  const total = (regions ?? []).reduce((n, r) => n + r.bytes, 0);

  return (
    <div class="screen">
      <Header
        title="Offline-Karten"
        subtitle={regions?.length ? `${regions.length} ${regions.length === 1 ? 'Region' : 'Regionen'} · ${mb(total)}` : undefined}
        onBack={onBack}
        actions={<IconButton icon="plus" label="Region auswählen" disabled={!!running} onClick={() => setPicking(true)} />}
      />
      <main class="content">
        {running && (
          <div class="status" role="status">
            <p><b>{running.region.name}</b> wird geladen …</p>
            <progress class="map-progress" max={p?.total ?? 1} value={p?.done ?? 0} />
            <p class="muted">{p ? `${p.done.toLocaleString('de-DE')} von ${p.total.toLocaleString('de-DE')} Kacheln · ${mb(p.bytes)}` : 'Frage Kartenquelle …'}<br />App bitte offen lassen.</p>
            <button class="secondary-btn" onClick={cancelDownload}>Anhalten</button>
          </div>
        )}
        {state.last && (
          <p class={`status ${RESULTS[state.last.result].ok ? 'status-ok' : 'status-error'}`}>„{state.last.name}“ {(state.last.refresh && REFRESH[state.last.result]) || RESULTS[state.last.result].text}</p>
        )}

        {regions?.length === 0 && !running && (
          <>
            <p>Lade die Karte für dein nächstes Gebiet, dann funktioniert sie auch ohne Netz.</p>
            <button class="primary-btn" onClick={() => setPicking(true)}>Region auswählen</button>
          </>
        )}

        <ul class="region-list">
          {(regions ?? []).filter((r) => r.id !== running?.region.id).map((r) => {
            const missing = r.total - r.done;
            return (
              <li>
                <Icon name="map" />
                <div class="cache-main">
                  <div class="cache-name">{r.name}</div>
                  <div class="cache-meta">{mb(r.bytes)} · {formatDate(new Date(r.savedAt).toISOString())}</div>
                  {missing > 0 && (
                    <div class="region-missing">
                      {r.since ? 'Aktualisierung' : 'Download'} zu {Math.floor((r.done / r.total) * 100)} % fertig
                      <button class="text-btn" disabled={!!running} onClick={() => startDownload(r)}>Weiterladen</button>
                    </div>
                  )}
                </div>
                <MenuButton
                  label={`Aktionen für ${r.name}`}
                  items={[
                    {
                      icon: 'map',
                      label: 'Auf Karte anzeigen',
                      onClick: () => {
                        const b = r.bounds;
                        setLastView({ lng: (b.west + b.east) / 2, lat: (b.south + b.north) / 2, zoom: 13, bearing: 0 });
                        saveMapSource('vektor');
                        onShowMap();
                      },
                    },
                    { icon: 'reset', label: 'Aktualisieren', disabled: !!running, onClick: () => startDownload(r, true) },
                    { icon: 'pen', label: 'Umbenennen', onClick: () => setRename({ id: r.id, name: r.name }) },
                    { icon: 'trash', label: 'Löschen', danger: true, disabled: busy, onClick: () => setRemove(r) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
        {busy && <p class="muted">Lösche …</p>}
        <p class="muted region-source">
          Karte: <a class="link" href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>, Daten von OpenStreetMap. Ein Download umfasst höchstens 3.000 Kacheln und
          50 MB, so verlangt es die Kartenquelle. Größere Gebiete einfach in mehreren Regionen laden.
        </p>
      </main>

      {picking && (
        <LazyRegionPicker
          regions={regions ?? []}
          pos={position.status === 'ok' ? position.pos : null}
          onClose={() => setPicking(false)}
          onPick={(bounds, name) => {
            setPicking(false);
            startDownload({ id: `r${Date.now().toString(36)}`, name, bounds });
          }}
        />
      )}
      {remove && (
        <Confirm
          title="Region löschen"
          text={`Offline-Karte „${remove.name}“ vom Gerät löschen? Caches sind davon nicht betroffen.`}
          yes="Löschen"
          onYes={async () => {
            const id = remove.id;
            setRemove(null);
            setBusy(true);
            await deleteRegion(id).catch(() => {});
            setBusy(false);
            await load();
          }}
          onClose={() => setRemove(null)}
        />
      )}
      {rename && (
        <Dialog
          title="Umbenennen"
          onClose={() => setRename(null)}
          actions={
            <>
              <button class="text-btn" onClick={() => setRename(null)}>Abbrechen</button>
              <button
                class="text-btn"
                disabled={!rename.name.trim()}
                onClick={async () => {
                  await renameRegion(rename.id, rename.name.trim());
                  setRename(null);
                  await load();
                }}
              >
                Speichern
              </button>
            </>
          }
        >
          <input class="field" value={rename.name} aria-label="Name der Region" onInput={(e) => setRename({ ...rename, name: (e.target as HTMLInputElement).value })} />
        </Dialog>
      )}
    </div>
  );
}

let loaded: ComponentType<RegionPickerProps> | null = null;

function LazyRegionPicker(props: RegionPickerProps) {
  const [Comp, setComp] = useState<ComponentType<RegionPickerProps> | null>(() => loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (Comp) return;
    import('./RegionPicker')
      .then((m) => {
        loaded = m.RegionPicker;
        setComp(() => m.RegionPicker);
      })
      .catch(() => setFailed(true));
  }, []);
  if (Comp) return <Comp {...props} />;
  return (
    <Dialog title="Region auswählen" onClose={props.onClose} actions={<button class="text-btn" onClick={props.onClose}>Schließen</button>}>
      <p>{failed ? 'Karte konnte nicht geladen werden.' : 'Lade Karte …'}</p>
    </Dialog>
  );
}
