import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addToList, createList, deleteCaches, getDetails, getSummary, getUserData, removeFromList } from '../db';
import { buildGpx } from '../gpx/export';
import { shareOrDownload } from '../share';
import { listingWaypoints } from '../waypoints';
import { findImages, saveImages } from '../images';
import { useCacheData } from '../hooks/useCacheData';
import { useLists } from '../hooks/useLists';
import { bearing, distance, type LatLon } from '../geo';
import { formatCoordsDot, parseCoords } from '../format';
import { filterText, isDefault, loadFilters, matches, saveFilters, type Filters } from '../filters';
import { usePosition } from '../hooks/usePosition';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { ChoiceDialog, Confirm } from '../components/Dialog';
import { FilterSheet } from '../components/FilterSheet';
import { CacheRow, CACHE_ROW_HEIGHT } from '../components/CacheRow';
import { VirtualRows } from '../components/VirtualRows';
import { HeadingVar } from '../components/HeadingVar';
import { Icon } from '../icons/Icon';
import { markFor } from '../marks';
import type { CacheSummary } from '../types';
import { hashFor, type ResultKind } from '../routes';
import { compareBy, loadSort, matchesSearch, normalize, saveSort, SORT_LABELS, type SortKey } from '../sort';

export type ListMode =
  /** gewählte eigene Liste */
  | { kind: 'list' }
  /** alle Caches nach Entfernung */
  | { kind: 'near' }
  | { kind: 'results'; result: ResultKind; q: string };

interface Props {
  mode: ListMode;
  onBack?: () => void;
  onImport: () => void;
  onMap: () => void;
  onFieldNotes: () => void;
}

/** Scrollposition merken, damit "Details → Zurück" an derselben Stelle der Liste landet */
const savedScroll = new Map<string, number>();

/** "Filter" auf der Suchseite: Liste mit offenem Filter zeigen */
let openFilterOnce = false;
export function openFilterNext(): void {
  openFilterOnce = true;
}

const plural = (n: number) => `${n.toLocaleString('de-DE')} ${n === 1 ? 'Cache' : 'Caches'}`;

export function CacheList({ mode, onBack, onImport, onMap, onFieldNotes }: Props) {
  const key = mode.kind === 'results' ? `${mode.result}/${mode.q}` : mode.kind;
  const { caches, notes, users, reload } = useCacheData();
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const [showFilters, setShowFilters] = useState(() => {
    const open = openFilterOnce;
    openFilterOnce = false;
    return open;
  });
  const [sort, setSortState] = useState<SortKey>(() => (mode.kind === 'list' ? loadSort() : 'distance'));
  const [dialog, setDialog] = useState<'sort' | 'copy' | 'move' | 'delete' | 'remove' | null>(null);
  /** null = Auswahlmodus aus */
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState('');
  const position = usePosition();
  const listsState = useLists();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const y = savedScroll.get(key) ?? 0;
    if (caches && y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
  }, [caches]);

  const setSort = (k: SortKey) => {
    if (mode.kind === 'list') saveSort(k);
    setSortState(k);
  };
  const updateFilters = (f: Filters) => {
    setFilters(f);
    saveFilters(f);
  };

  const pos = position.status === 'ok' ? position.pos : null;
  // Mittelpunkt einer Umkreis-Suche: ein Cache oder eine Koordinate
  const center: LatLon | null = useMemo(() => {
    if (mode.kind !== 'results') return null;
    if (mode.result === 'umkreis') return (caches ?? []).find((c) => c.code === mode.q) ?? null;
    return mode.result === 'koordinate' ? parseCoords(mode.q.replace(',', ', ')) : null;
  }, [key, caches]);
  const from = center ?? pos;
  // Position auf ~10 m runden, damit die Liste nicht bei jedem GPS-Zucken neu sortiert
  const posKey = from ? `${from.lat.toFixed(4)},${from.lon.toFixed(4)}` : '';

  const inScope = useMemo(() => {
    if (!caches) return [];
    if (mode.kind === 'near') return caches;
    if (mode.kind === 'list') return caches.filter((c) => listsState.inActive(c.code));
    if (mode.result === 'stichwort') return caches.filter((c) => matchesSearch(c, mode.q));
    if (mode.result === 'karte') {
      const [w, s, e, n] = mode.q.split(',').map(Number);
      return caches.filter((c) => listsState.inActive(c.code) && c.lat >= s && c.lat <= n && c.lon >= w && c.lon <= e);
    }
    if (mode.result === 'besitzer') return caches.filter((c) => normalize(c.owner).includes(normalize(mode.q)));
    return caches.filter((c) => c.code !== mode.q);
  }, [caches, key, listsState.active, listsState.memberships]);

  const ownKey = pos ? `${pos.lat.toFixed(4)},${pos.lon.toFixed(4)}` : '';
  const ctx = useMemo(() => ({ pos, notes, users }), [ownKey, notes, users]);

  const rows = useMemo(() => {
    const list = inScope
      .filter((c) => matches(c, filters, ctx))
      .map((cache) => ({
        cache,
        dist: from ? distance(from, cache) : null,
        bearing: from ? bearing(from, cache) : null,
        mark: markFor(cache, notes.get(cache.code)),
      }));
    return list.sort(compareBy(sort));
  }, [inScope, filters, posKey, sort, ctx]);

  const total = caches?.length ?? 0;
  const listName = (id: string) => listsState.lists.find((l) => l.id === id)?.name ?? 'Gelöschte Liste';
  const codes = selected ? rows.map((r) => r.cache.code).filter((c) => selected.has(c)) : rows.map((r) => r.cache.code);
  const activeList = mode.kind === 'list' ? listsState.lists.find((l) => l.id === listsState.active) : undefined;
  const count = rows.length === inScope.length ? plural(rows.length) : `${rows.length} von ${plural(inScope.length)}`;
  const which = selected ? `Ausgewählte (${codes.length})` : 'Alle';

  const done = async () => {
    setDialog(null);
    setSelected(null);
    await Promise.all([reload(), listsState.reload()]);
  };

  const exportGpx = async () => {
    setBusy('Exportiere …');
    try {
      const items = [];
      for (const code of codes) {
        const [summary, details, user] = await Promise.all([getSummary(code), getDetails(code), getUserData(code)]);
        if (summary) items.push({ summary, details: details && { ...details, waypoints: listingWaypoints(details, user) }, ownWaypoints: user.ownWaypoints, original: user.original });
      }
      const date = new Date().toISOString().slice(0, 10);
      await shareOrDownload(buildGpx(items), `dosenfinder-${date}.gpx`, 'application/gpx+xml');
    } finally {
      setBusy('');
    }
  };

  /** Bilder aus den Beschreibungen für unterwegs laden */
  const storeImages = async () => {
    setBusy('Suche Bilder …');
    const urls = new Set<string>();
    for (const code of codes) for (const i of findImages(await getDetails(code))) urls.add(i.url);
    if (urls.size === 0) {
      setBusy('In den Beschreibungen sind keine Bilder.');
      return;
    }
    const ok = await saveImages([...urls], (n) => setBusy(`Lade Bilder … ${n} von ${urls.size}`));
    setBusy(ok === urls.size ? `${ok} ${ok === 1 ? 'Bild' : 'Bilder'} gespeichert.` : `${ok} von ${urls.size} Bildern gespeichert. Der Rest war nicht erreichbar.`);
  };

  const title =
    mode.kind === 'near' ? 'In der Nähe'
      : mode.kind === 'list' ? <ListTitle state={listsState} total={total} />
      : mode.result === 'stichwort' ? `„${mode.q}“`
      : mode.result === 'besitzer' ? mode.q
      : mode.result === 'karte' ? 'Kartenausschnitt'
      : 'Im Umkreis';
  const subtitle =
    caches === null ? 'Lade …'
      : selected ? `${codes.length} von ${rows.length} ausgewählt`
      : mode.kind === 'near' ? `${count} aus allen Listen`
      : mode.kind === 'results' && mode.result === 'umkreis' ? `${count} um ${(center as CacheSummary | null)?.name ?? mode.q}`
      : mode.kind === 'results' && mode.result === 'koordinate' && center ? `um ${formatCoordsDot(center.lat, center.lon)}`
      : count;

  return (
    <div class="screen">
      <Header
        title={title}
        subtitle={subtitle}
        onBack={onBack && (() => {
          savedScroll.delete(key);
          onBack();
        })}
        actions={
          <>
            {selected && <IconButton icon="close" label="Auswahlmodus beenden" onClick={() => setSelected(null)} />}
            {!selected && mode.kind !== 'results' && total > 0 && <IconButton icon="map" label="Zeige auf Karte" onClick={onMap} />}
            {!selected && total > 0 && (
              <IconButton icon="filter" label="Filter" active={!isDefault(filters)} onClick={() => setShowFilters(true)} />
            )}
            <MenuButton
              items={[
                total > 0 && { icon: 'sort', label: 'Sortierung', onClick: () => setDialog('sort') },
                total > 0 && !selected && { icon: 'select', label: 'Auswahlmodus', onClick: () => setSelected(new Set()) },
                !!selected && {
                  icon: 'invert',
                  label: 'Auswahl invertieren',
                  onClick: () => setSelected(new Set(rows.map((r) => r.cache.code).filter((c) => !selected.has(c)))),
                },
                codes.length > 0 && {
                  icon: 'editlist',
                  label: 'Caches verwalten',
                  items: [
                    !!activeList && { icon: 'move', label: `${which} in andere Liste verschieben`, onClick: () => setDialog('move') },
                    { icon: 'copy', label: `${which} in andere Liste kopieren`, onClick: () => setDialog('copy') },
                    { icon: 'image', label: selected ? `Bilder der Ausgewählten (${codes.length}) speichern` : 'Alle Bilder offline speichern', onClick: () => void storeImages() },
                    !!activeList && { icon: 'close', label: `${which} aus Liste entfernen`, onClick: () => setDialog('remove') },
                    { icon: 'trash', label: `${which} vom Gerät löschen`, danger: true, onClick: () => setDialog('delete') },
                  ],
                },
                { icon: 'list', label: 'Listen verwalten', onClick: () => (location.hash = hashFor({ name: 'lists' })) },
                { icon: 'import', label: 'Importieren', onClick: onImport },
                {
                  icon: 'share',
                  label: 'Exportieren',
                  items: [
                    codes.length > 0 && { icon: 'share', label: 'GPX exportieren', onClick: () => void exportGpx() },
                    { icon: 'pen', label: 'Field notes exportieren', onClick: onFieldNotes },
                  ],
                },
              ]}
            />
          </>
        }
      />

      {total > 0 && (
        <div class="filter-bar">
          {!isDefault(filters) && (
            <button class="filter-bar-filter" onClick={() => setShowFilters(true)}>
              <Icon name="filter" size={18} />
              <span>{filterText(filters, listName)}</span>
            </button>
          )}
          <button class="filter-bar-sort" onClick={() => setDialog('sort')} aria-label={`Sortierung: ${SORT_LABELS[sort]}`}>
            <Icon name="sort" size={18} />
            {SORT_LABELS[sort]}
          </button>
        </div>
      )}

      {showFilters && (
        <FilterSheet filters={filters} caches={inScope} ctx={ctx} lists={listsState.lists} onChange={updateFilters} onClose={() => setShowFilters(false)} />
      )}
      {!center && <PositionHint state={position.status} />}
      {busy && <div class="position-hint">{busy}</div>}

      {caches !== null && total === 0 && (
        <div class="empty">
          <p>Noch keine Caches gespeichert.</p>
          <button class="primary-btn" onClick={onImport}>GPX importieren</button>
        </div>
      )}
      {total > 0 && rows.length === 0 && (
        <div class="empty">
          <p>
            {inScope.length > 0
              ? 'Kein Cache passt zum Filter.'
              : mode.kind === 'list'
                ? 'Diese Liste ist leer. Caches fügst du über ⋮ → „Caches verwalten“ oder in den Cache-Details hinzu.'
                : 'Keine passenden Caches gespeichert.'}
          </p>
          {inScope.length > 0 && <button class="text-btn" onClick={() => setShowFilters(true)}>Filter ändern</button>}
        </div>
      )}

      <HeadingVar target={main} />
      <main ref={main}>
        <VirtualRows
          items={rows}
          rowHeight={CACHE_ROW_HEIGHT}
          keyOf={(r) => r.cache.code}
          render={(r) => (
            <CacheRow
              cache={r.cache}
              mark={r.mark}
              dist={r.dist}
              bearing={r.bearing}
              selected={selected ? selected.has(r.cache.code) : undefined}
              onOpen={() => savedScroll.set(key, window.scrollY)}
              onToggle={() =>
                setSelected((s) => {
                  const next = new Set(s);
                  if (!next.delete(r.cache.code)) next.add(r.cache.code);
                  return next;
                })
              }
            />
          )}
        />
      </main>

      {dialog === 'sort' && (
        <ChoiceDialog
          title="Sortierung"
          value={sort}
          options={(Object.keys(SORT_LABELS) as SortKey[]).map((k) => ({ value: k, label: SORT_LABELS[k] }))}
          onSelect={(k) => {
            setSort(k);
            setDialog(null);
            window.scrollTo(0, 0);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog === 'copy' || dialog === 'move') && (
        <ChoiceDialog
          title={dialog === 'move' ? 'Verschieben nach' : 'Kopieren nach'}
          options={[
            ...listsState.lists.filter((l) => l.id !== activeList?.id).map((l) => ({ value: l.id, label: l.name })),
            { value: '__new', label: 'Neue Liste …' },
          ]}
          onSelect={async (id) => {
            let target = id;
            if (id === '__new') {
              const name = window.prompt('Name der neuen Liste');
              if (!name?.trim()) return;
              target = (await createList(name)).id;
            }
            await addToList(codes, target);
            if (dialog === 'move' && activeList) await removeFromList(codes, activeList.id);
            await done();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'remove' && activeList && (
        <Confirm
          title="Aus Liste entfernen"
          text={`${plural(codes.length)} aus „${activeList.name}“ entfernen? Die Caches bleiben auf dem Gerät.`}
          yes="Entfernen"
          onYes={async () => {
            await removeFromList(codes, activeList.id);
            await done();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <Confirm
          title="Vom Gerät löschen"
          text={`${plural(codes.length)} löschen? Logs, Notizen und Korrekturen bleiben erhalten.`}
          yes="Löschen"
          onYes={async () => {
            await deleteCaches(codes);
            await done();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

/** Titel der Liste, zugleich Auswahl der eigenen Listen (wie der Listenname in c:geo). */
export function ListTitle({ state, total, all = 'Alle' }: { state: ReturnType<typeof useLists>; total: number; all?: string }) {
  const { lists, active, setActive, countFor } = state;
  const name = lists.find((l) => l.id === active)?.name ?? all;
  return (
    <span class="title-select">
      <span class="title-select-text">{name}</span>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.500 4h9L6 9z" fill="currentColor" /></svg>
      <select
        value={active}
        aria-label="Liste wählen"
        onChange={(e) => {
          const el = e.target as HTMLSelectElement;
          if (el.value === '__manage') {
            el.value = active;
            location.hash = hashFor({ name: 'lists' });
            return;
          }
          setActive(el.value);
          window.scrollTo(0, 0);
        }}
      >
        <option value="">Alle ({total})</option>
        {lists.map((l) => (
          <option value={l.id}>
            {l.name} ({countFor(l.id)})
          </option>
        ))}
        <option value="__manage">Listen verwalten …</option>
      </select>
    </span>
  );
}

function PositionHint({ state }: { state: string }) {
  if (state === 'ok') return null;
  const text: Record<string, string> = {
    pending: 'Suche GPS-Position …',
    denied: 'Kein Standortzugriff – keine Entfernungen. Freigabe am iPhone: Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Safari-Websites.',
    unsupported: 'Dieses Gerät liefert keinen Standort – keine Entfernungen.',
    error: 'GPS-Position nicht verfügbar – keine Entfernungen.',
  };
  return <div class="position-hint">{text[state]}</div>;
}
