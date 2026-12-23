import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  createList, deleteCaches, deleteOwnWaypoint, getDetails, getFieldNote, getLists, getSummary, getUserData, saveNote,
  saveOwnWaypoint, setCacheLists, setCorrectedCoords, setFoundState, setWaypointCoords, type FoundState,
} from '../db';
import { AttributeIcon, attributeLabel } from '../components/AttributeIcon';
import { CoordsEditor } from '../components/CoordsEditor';
import { Confirm, Dialog } from '../components/Dialog';
import { Header, IconButton } from '../components/Header';
import { MenuButton } from '../components/Menu';
import { Stars } from '../components/Stars';
import { TypeIcon } from '../components/TypeIcon';
import { VariablesTab } from './VariablesTab';
import { ImagesTab } from './ImagesTab';
import { findImages } from '../images';
import { Icon } from '../icons/Icon';
import { findCheckers, findCoordsInText, htmlToText } from '../tools';
import { FIELD_NOTE_TYPES, type FieldNote } from '../fieldnotes';
import { buildGpx } from '../gpx/export';
import { shareOrDownload } from '../share';
import { distance, formatDistance, formatRating, type LatLon } from '../geo';
import { formatAgo, formatCoords, formatCoordsDot, formatDate, rot13 } from '../format';
import { statusText } from '../marks';
import { hashFor } from '../routes';
import { sanitizeHtml } from '../sanitize';
import { allWaypoints as mergeWaypoints, listingWaypoints } from '../waypoints';
import { usePosition } from '../hooks/usePosition';
import { useSetActiveList } from '../hooks/useLists';
import { sizeName, typeDisplayName, type CacheDetails, type CacheListInfo, type CacheLog, type CacheSummary, type UserData, type Waypoint } from '../types';

interface Props {
  code: string;
  onBack: () => void;
  /** ohne Argument = zum Cache, sonst zum Wegpunkt mit diesem Code */
  onNavigate: (waypoint?: string) => void;
  onLog: () => void;
  /** Karte mit diesem Cache (optional Wegpunkt) als Ziel */
  onShowMap: (waypoint?: string) => void;
}

type Tab = 'details' | 'description' | 'logs' | 'waypoints' | 'images' | 'variables';

type Loaded = { summary: CacheSummary; details: CacheDetails | undefined; note: FieldNote | undefined; user: UserData } | null | 'missing';

/** Zuletzt gewählter Reiter – bleibt beim Wechsel Details ↔ Navigation erhalten */
let lastTab: { code: string; tab: Tab } | null = null;

export function appleMapsUrl(lat: number, lon: number, name: string): string {
  return `https://maps.apple.com/?daddr=${lat},${lon}&q=${encodeURIComponent(name)}`;
}

export function CacheDetail({ code, onBack, onNavigate, onLog, onShowMap }: Props) {
  const [data, setData] = useState<Loaded>(null);
  const [tab, setTabState] = useState<Tab>(() => (lastTab?.code === code ? lastTab.tab : 'details'));
  const [dialog, setDialog] = useState<'coords' | 'lists' | 'delete' | 'note' | null>(null);
  const [newWaypoint, setNewWaypoint] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const tabsRef = useRef<HTMLElement>(null);
  // Gewählten Reiter sichtbar halten, wenn die Leiste breiter als der Bildschirm ist
  useEffect(() => {
    const el = tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab, data]);
  const setTab = (t: Tab) => {
    lastTab = { code, tab: t };
    setTabState(t);
    window.scrollTo(0, 0);
  };
  const position = usePosition();
  const images = useMemo(() => (data && data !== 'missing' ? findImages(data.details) : []), [data]);

  const reload = () =>
    Promise.all([getSummary(code), getDetails(code), getFieldNote(code), getUserData(code)])
      .then(([summary, details, note, user]) => setData(summary ? { summary, details, note, user } : 'missing'))
      .catch(() => setData('missing'));

  useEffect(() => {
    void reload();
  }, [code]);

  if (data === null) return <div class="screen"><Header title={code} onBack={onBack} /></div>;
  if (data === 'missing') {
    return (
      <div class="screen">
        <Header title={code} onBack={onBack} />
        <div class="empty">Dieser Cache ist nicht (mehr) gespeichert.</div>
      </div>
    );
  }

  const { summary: c, details: d, note, user } = data;
  const allWaypoints = mergeWaypoints(d, user);
  const pos = position.status === 'ok' ? position.pos : null;
  const web = d?.url && /^https?:\/\//i.test(d.url) ? d.url : '';

  const tabs: { id: Tab; label: string }[] = [
    { id: 'details', label: 'Details' },
    { id: 'description', label: 'Beschreibung' },
    { id: 'logs', label: `Logbuch${d?.logs.length ? ` (${d.logs.length})` : ''}` },
    { id: 'waypoints', label: `Wegpunkte${allWaypoints.length ? ` (${allWaypoints.length})` : ''}` },
    { id: 'images', label: `Bilder${images.length ? ` (${images.length})` : ''}` },
    { id: 'variables', label: `Variablen${Object.keys(user.variables ?? {}).length ? ` (${Object.keys(user.variables ?? {}).length})` : ''}` },
  ];

  const setState = async (s: FoundState) => {
    await setFoundState(c.code, s);
    await reload();
  };
  const shareCache = async () => {
    const text = `${c.name} (${c.code})`;
    try {
      if (navigator.share) await navigator.share(web ? { title: text, url: web } : { text });
      else await navigator.clipboard.writeText(web || text);
    } catch {
      /* abgebrochen */
    }
  };
  const exportGpx = () =>
    shareOrDownload(
      buildGpx([{ summary: c, details: d && { ...d, waypoints: listingWaypoints(d, user) }, ownWaypoints: user.ownWaypoints, original: user.original }]),
      `${c.code}.gpx`,
      'application/gpx+xml',
    );

  // Wischen nach links/rechts wechselt den Reiter – wie in c:geo
  const onTouchStart = (e: TouchEvent) => {
    touch.current = null;
    if (!swipeAllowed(e.currentTarget as HTMLElement, e.target as Element)) return;
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    const i = tabs.findIndex((x) => x.id === tab);
    const next = tabs[i + (dx < 0 ? 1 : -1)];
    if (next) setTab(next.id);
  };

  return (
    <div class="screen">
      <Header
        title={c.name}
        icon={<TypeIcon type={c.type} found={c.found} dimmed={!c.available || c.archived} size={28} />}
        onBack={onBack}
        actions={
          <>
            <IconButton icon="compass" label="Kompass" onClick={() => onNavigate()} />
            <MenuButton
              icon="nav"
              label="Navigieren"
              items={[
                { icon: 'compass', label: 'Kompass', onClick: () => onNavigate() },
                { icon: 'map', label: 'Karte', onClick: () => onShowMap() },
                { icon: 'extern', label: 'Apple Karten', href: appleMapsUrl(c.lat, c.lon, c.name) },
              ]}
            />
            <IconButton icon="pen" label="Besuch loggen" onClick={onLog} active={!!note && !note.exported} />
            <MenuButton
              items={[
                !c.found && { icon: 'found', label: 'Als gefunden setzen', onClick: () => void setState('found') },
                !c.dnf && { icon: 'dnf', label: 'Als nicht gefunden setzen', onClick: () => void setState('dnf') },
                (c.found || c.dnf) && { icon: 'reset', label: 'Fundstatus zurücksetzen', onClick: () => void setState('none') },
                { icon: 'note', label: 'Persönliche Notiz bearbeiten', onClick: () => setDialog('note') },
                { icon: 'coords', label: 'Koordinaten festlegen', onClick: () => setDialog('coords') },
                c.corrected && {
                  icon: 'reset',
                  label: 'Koordinaten zurücksetzen',
                  onClick: async () => {
                    await setCorrectedCoords(c.code, null);
                    await reload();
                  },
                },
                !!web && { icon: 'extern', label: 'Im Browser öffnen', href: web },
                {
                  icon: 'flag',
                  label: 'Wegpunkt hinzufügen',
                  onClick: () => {
                    setTab('waypoints');
                    setNewWaypoint((n) => n + 1);
                  },
                },
                {
                  icon: 'share',
                  label: 'Teilen / Exportieren',
                  items: [
                    { icon: 'share', label: 'Cache teilen', onClick: () => void shareCache() },
                    { icon: 'share', label: 'GPX exportieren', onClick: () => void exportGpx() },
                  ],
                },
                { icon: 'near', label: 'Caches im Umkreis', onClick: () => (location.hash = hashFor({ name: 'results', kind: 'umkreis', q: c.code })) },
              ]}
            />
          </>
        }
      />

      <nav class="tabs" role="tablist" ref={tabsRef}>
        {tabs.map((t) => (
          <button role="tab" aria-selected={tab === t.id} class={tab === t.id ? 'tab-on' : ''} data-tab={t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main class="tab-body" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {tab === 'details' && (
          <DetailsTab c={c} d={d} note={note} user={user} pos={pos} onEditLists={() => setDialog('lists')} onDelete={() => setDialog('delete')} />
        )}
        {tab === 'description' && <DescriptionTab c={c} d={d} user={user} onEditNote={() => setDialog('note')} />}
        {tab === 'logs' && <LogsTab d={d} note={note} onLog={onLog} />}
        {tab === 'images' && <ImagesTab images={images} />}
        {tab === 'variables' && <VariablesTab c={c} user={user} pos={pos} onChanged={reload} onNavigate={onNavigate} />}
        {tab === 'waypoints' && (
          <WaypointsTab
            key={newWaypoint}
            startNew={newWaypoint > 0}
            c={c}
            d={d}
            waypoints={allWaypoints}
            pos={pos}
            onNavigate={onNavigate}
            onShowMap={onShowMap}
            onChanged={reload}
          />
        )}
      </main>

      {dialog === 'coords' && (
        <Dialog title="Koordinaten festlegen" onClose={() => setDialog(null)}>
          <CoordsEditor
            initial={{ lat: c.lat, lon: c.lon }}
            base={user.original ?? { lat: c.lat, lon: c.lon }}
            baseLabel="Listing-Koordinaten"
            pos={pos}
            onCancel={() => setDialog(null)}
            onSave={async (coords) => {
              await setCorrectedCoords(c.code, coords);
              setDialog(null);
              await reload();
            }}
          />
        </Dialog>
      )}
      {dialog === 'note' && (
        <NoteDialog
          code={c.code}
          note={user.note}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void reload();
          }}
        />
      )}
      {dialog === 'lists' && <ListsDialog code={c.code} selected={user.lists ?? []} onClose={() => setDialog(null)} onChanged={reload} />}
      {dialog === 'delete' && (
        <Confirm
          title="Vom Gerät löschen"
          text={`„${c.name}“ löschen? Log, Notiz und Korrekturen bleiben erhalten.`}
          yes="Löschen"
          onYes={async () => {
            await deleteCaches([c.code]);
            onBack();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

/**
 * Wischen wechselt den Reiter nicht, solange ein Formular offen ist (sonst ginge die
 * Eingabe verloren) und nicht in Feldern oder seitlich scrollbaren Tabellen.
 */
function swipeAllowed(body: HTMLElement, target: Element): boolean {
  if (body.querySelector('[data-editing]') || target.closest('input, textarea, select')) return false;
  for (let el: Element | null = target; el && el !== body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}

function DetailsTab(props: {
  c: CacheSummary;
  d: CacheDetails | undefined;
  note: FieldNote | undefined;
  user: UserData;
  pos: LatLon | null;
  onEditLists: () => void;
  onDelete: () => void;
}) {
  const { c, d, note, user, pos, onEditLists, onDelete } = props;
  const [attrText, setAttrText] = useState(false);
  const [lists, setLists] = useState<CacheListInfo[]>([]);
  const setActiveList = useSetActiveList();
  useEffect(() => {
    getLists().then(setLists).catch(() => setLists([]));
  }, [user.lists]);
  const mine = lists.filter((l) => user.lists?.includes(l.id));
  const status = statusText(c, note, formatDate);
  const lastLogs = (d?.logs ?? []).slice(0, 10);

  return (
    <>
      <dl class="info">
        <Row label="Name" value={c.name} />
        <Row label="Typ" value={typeDisplayName(c.typeLabel, c.type)} />
        {c.container && <Row label="Größe" value={sizeName(c.container)} />}
        <Row label="Geocode" value={c.code} />
        {status && <Row label="Status" value={status} />}
        {pos && <Row label="Entfernung" value={formatDistance(distance(pos, c))} />}
        <Row label="Schwierigkeit" value={<>{formatRating(c.difficulty)} von 5 <Stars value={c.difficulty} /></>} />
        <Row label="Gelände" value={<>{formatRating(c.terrain)} von 5 <Stars value={c.terrain} /></>} />
        {c.owner && <Row label="Besitzer" value={<a class="link" href={hashFor({ name: 'results', kind: 'besitzer', q: c.owner })}>{c.owner}</a>} />}
        {d?.placedAt && <Row label={c.type === 'event' ? 'Datum' : 'Versteckt'} value={formatDate(d.placedAt)} />}
        {d && (d.state || d.country) && <Row label="Bundesland" value={[d.state, d.country].filter(Boolean).join(', ')} />}
        <Row label="Koordinaten" value={`${formatCoordsDot(c.lat, c.lon)}${c.corrected ? ' (korrigiert)' : ''}`} />
        {c.corrected && user.original && <Row label="Original" value={formatCoordsDot(user.original.lat, user.original.lon)} />}
        {lastLogs.length > 0 && (
          <Row
            label="Letzte Logs"
            value={
              <span class="last-logs">
                {lastLogs.map((l) => {
                  const t = logType(l.type);
                  return <span class={`last-log ${t.cls}`} role="img" aria-label={t.label} title={`${t.label}, ${formatDate(l.date)}`} />;
                })}
              </span>
            }
          />
        )}
      </dl>

      {d && d.attributes.length > 0 && (
        <button class="box attributes" onClick={() => setAttrText(!attrText)} aria-label={attrText ? 'Attribute als Symbole zeigen' : 'Attribute als Text zeigen'}>
          {attrText ? d.attributes.map((a) => <span class={`attr-text ${a.inc ? '' : 'attr-no'}`}>{attributeLabel(a)}</span>) : d.attributes.map((a) => <AttributeIcon attribute={a} />)}
        </button>
      )}

      <div class="box box-row">
        <div class="box-main">
          Gespeichert {formatAgo(c.importedAt)}
          <br />
          {mine.length === 0 ? (
            <span class="muted">In keiner Liste</span>
          ) : (
            <>
              Listen:{' '}
              {mine.map((l, i) => (
                <>
                  {i > 0 && ', '}
                  <a class="link" href={hashFor({ name: 'list' })} onClick={() => setActiveList(l.id)}>{l.name}</a>
                </>
              ))}
            </>
          )}
        </div>
        <button class="square-btn" onClick={onEditLists} aria-label="Listen auswählen"><Icon name="editlist" /></button>
        <button class="square-btn" onClick={onDelete} aria-label="Vom Gerät löschen"><Icon name="trash" /></button>
      </div>
    </>
  );
}

/** Lösungsprüfer aus dem Listing (wie c:geo): mit der eigenen Lösung als Koordinate */
function CheckerLinks({ c, d, user }: { c: CacheSummary; d: CacheDetails | undefined; user: UserData }) {
  const checkers = useMemo(() => {
    if (!d) return [];
    const final = c.corrected
      ? { lat: c.lat, lon: c.lon }
      : mergeWaypoints(d, user).find((w) => (w.own || w.userCoords) && w.lat !== null && w.lon !== null && (w.calc || /final/i.test(`${w.name} ${w.type}`)));
    const coord = final && final.lat !== null && final.lon !== null ? { lat: final.lat, lon: final.lon } : null;
    return findCheckers(`${d.shortDescription} ${d.longDescription}`, d.url, d.attributes, coord);
  }, [c, d, user]);
  return (
    <>
      {checkers.map((k) => (
        <div class="box box-row">
          <div class="box-main">
            Lösungsprüfer: {k.name}
            {k.withCoords && <div class="muted">öffnet mit deiner Koordinate</div>}
          </div>
          <a class="square-btn" href={k.url} target="_blank" rel="noopener noreferrer" aria-label={`Lösung prüfen: ${k.name}`}>
            <Icon name="found" />
          </a>
        </div>
      ))}
    </>
  );
}

function NoteDialog({ code, note, onClose, onSaved }: { code: string; note: string; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(note);
  return (
    <Dialog
      title="Persönliche Notiz"
      onClose={onClose}
      actions={
        <>
          <button class="text-btn" onClick={onClose}>Abbrechen</button>
          <button
            class="text-btn"
            onClick={async () => {
              await saveNote(code, text);
              onSaved();
            }}
          >
            Speichern
          </button>
        </>
      }
    >
      <textarea class="field" rows={8} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} aria-label="Persönliche Notiz" placeholder="Lösungsweg, Zwischenergebnisse, Erinnerungen …" />
    </Dialog>
  );
}

function ListsDialog({ code, selected, onClose, onChanged }: { code: string; selected: string[]; onClose: () => void; onChanged: () => void }) {
  const [lists, setLists] = useState<CacheListInfo[]>([]);
  const [newName, setNewName] = useState('');
  useEffect(() => {
    getLists().then(setLists).catch(() => setLists([]));
  }, []);
  const toggle = async (id: string) => {
    await setCacheLists(code, selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    onChanged();
  };
  const add = async () => {
    if (!newName.trim()) return;
    const l = await createList(newName);
    setNewName('');
    await setCacheLists(code, [...selected, l.id]);
    setLists(await getLists());
    onChanged();
  };
  return (
    <Dialog title="Listen wählen" onClose={onClose} actions={<button class="text-btn" onClick={onClose}>Fertig</button>}>
      <div class="choices">
        {lists.map((l) => (
          <button class="choice" role="checkbox" aria-checked={selected.includes(l.id)} onClick={() => void toggle(l.id)}>
            <span class={`checkbox ${selected.includes(l.id) ? 'checkbox-on' : ''}`} />
            {l.name}
          </button>
        ))}
      </div>
      <div class="list-add">
        <input class="field" value={newName} placeholder="Neue Liste" aria-label="Name der neuen Liste" onInput={(e) => setNewName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && void add()} />
        <button class="secondary-btn" disabled={!newName.trim()} onClick={() => void add()}>Erstellen</button>
      </div>
    </Dialog>
  );
}

function HintBox({ hint }: { hint: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section class="section">
      <h2>Hinweis</h2>
      <button class="hint" onClick={() => setOpen(!open)} aria-pressed={open}>
        <span>{open ? hint : rot13(hint)}</span>
        <span class="hint-toggle">{open ? 'Verschlüsseln' : 'Entschlüsseln'}</span>
      </button>
    </section>
  );
}

function DescriptionTab({ c, d, user, onEditNote }: { c: CacheSummary; d: CacheDetails | undefined; user: UserData; onEditNote: () => void }) {
  const shortHtml = useMemo(() => (d?.shortDescriptionHtml ? sanitizeHtml(d.shortDescription) : ''), [d]);
  const longHtml = useMemo(() => (d?.longDescriptionHtml ? sanitizeHtml(d.longDescription) : ''), [d]);
  const empty = !d || !(d.shortDescription.trim() || d.longDescription.trim());
  return (
    <>
      {empty ? (
        <div class="empty">Keine Beschreibung gespeichert.</div>
      ) : (
        <section class="section section-first">
          <div class="description">
            {d.shortDescription.trim() &&
              (d.shortDescriptionHtml ? <div dangerouslySetInnerHTML={{ __html: shortHtml }} /> : <p class="plain">{d.shortDescription}</p>)}
            {d.longDescription.trim() &&
              (d.longDescriptionHtml ? <div dangerouslySetInnerHTML={{ __html: longHtml }} /> : <p class="plain">{d.longDescription}</p>)}
          </div>
        </section>
      )}
      <CheckerLinks c={c} d={d} user={user} />
      {d?.hint && <HintBox hint={d.hint} />}
      <section class="section">
        <h2>Persönliche Notiz</h2>
        <button class="note-view" onClick={onEditNote}>
          <span class={user.note ? 'plain' : 'muted'}>{user.note || 'Tippen, um eine Notiz anzulegen'}</span>
          <Icon name="pen" size={20} />
        </button>
      </section>
    </>
  );
}

function LogsTab({ d, note, onLog }: { d: CacheDetails | undefined; note: FieldNote | undefined; onLog: () => void }) {
  return (
    <section class="section section-first">
      {note && (
        <>
          <h2>Mein Log{note.exported ? ' (exportiert)' : ' (gespeichert)'}</h2>
          <button class="log own-log" onClick={onLog}>
            <div class="log-head">
              <span class={`log-type ${FIELD_NOTE_TYPES[note.type].cls}`}>{FIELD_NOTE_TYPES[note.type].label}</span>
              <span class="log-meta">{formatDate(note.date)}</span>
            </div>
            {note.text && <p class="plain log-text">{note.text}</p>}
          </button>
          <h2>Logbuch</h2>
        </>
      )}
      {!d || d.logs.length === 0 ? (
        <div class="empty">Keine Logs in der importierten Datei.</div>
      ) : (
        <>
          <ul class="logs">
            {d.logs.map((l) => (
              <LogItem log={l} />
            ))}
          </ul>
          <p class="nav-hint">Pocket Queries enthalten nur die letzten Logs.</p>
        </>
      )}
    </section>
  );
}

function WaypointsTab(props: {
  c: CacheSummary;
  d: CacheDetails | undefined;
  waypoints: Waypoint[];
  pos: LatLon | null;
  onNavigate: (wp?: string) => void;
  onShowMap: (wp?: string) => void;
  onChanged: () => void;
  /** gleich mit dem Formular für einen neuen Wegpunkt öffnen */
  startNew: boolean;
}) {
  const { c, d, waypoints, pos, onNavigate, onShowMap, onChanged, startNew } = props;
  // Koordinaten aus Beschreibung und Hinweis, die noch kein Wegpunkt sind (wie c:geo "Wegpunkte extrahieren")
  const found = useMemo(() => {
    if (!d) return [];
    const text = [
      d.shortDescriptionHtml ? htmlToText(d.shortDescription) : d.shortDescription,
      d.longDescriptionHtml ? htmlToText(d.longDescription) : d.longDescription,
      d.hint,
    ].join('\n');
    const known = [{ lat: c.lat, lon: c.lon }, ...waypoints.filter((w) => w.lat !== null && w.lon !== null).map((w) => ({ lat: w.lat!, lon: w.lon! }))];
    return findCoordsInText(text).filter((p) => !known.some((k) => distance(k, p) < 2));
  }, [d, waypoints, c.lat, c.lon]);
  const adopt = async (list: typeof found) => {
    let n = waypoints.filter((w) => w.own).length;
    for (const p of list) {
      n++;
      await saveOwnWaypoint(c.code, {
        code: `EIGEN${Date.now().toString(36).toUpperCase()}${n}`,
        name: `Aus Beschreibung ${n}`,
        type: 'Eigener Wegpunkt',
        lat: p.lat,
        lon: p.lon,
        comment: p.text,
      });
    }
    onChanged();
  };
  // null = kein Formular, 'new' = neuer Wegpunkt, sonst Code des bearbeiteten
  const [editing, setEditing] = useState<string | null>(startNew ? 'new' : null);
  const [name, setName] = useState(startNew ? `Eigener Wegpunkt ${waypoints.filter((x) => x.own).length + 1}` : '');
  const [comment, setComment] = useState('');
  const editWp = editing && editing !== 'new' ? waypoints.find((w) => w.code === editing) : undefined;
  const fromListing = !!editWp && !editWp.own;

  const startEdit = (w?: Waypoint) => {
    setEditing(w ? w.code : 'new');
    setName(w?.name ?? `Eigener Wegpunkt ${waypoints.filter((x) => x.own).length + 1}`);
    setComment(w?.comment ?? '');
    window.scrollTo(0, 0);
  };

  if (editing) {
    return (
      <section class="section section-first">
        <h2>{editing === 'new' ? 'Wegpunkt hinzufügen' : fromListing ? editWp!.name : 'Wegpunkt bearbeiten'}</h2>
        {fromListing ? (
          // Name und Text stammen aus dem Listing, nur die Koordinaten fehlen
          editWp!.comment && <p class="wp-comment">{editWp!.comment}</p>
        ) : (
          <>
            <label class="form-title" for="wp-name">Name</label>
            <input id="wp-name" class="field" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <label class="form-title" for="wp-comment">Notiz</label>
            <input id="wp-comment" class="field" value={comment} onInput={(e) => setComment((e.target as HTMLInputElement).value)} />
          </>
        )}
        <div class="form-title">Koordinaten</div>
        <CoordsEditor
          initial={editWp && editWp.lat !== null && editWp.lon !== null ? { lat: editWp.lat, lon: editWp.lon } : null}
          base={{ lat: c.lat, lon: c.lon }}
          baseLabel="Cache-Koordinaten"
          pos={pos}
          onCancel={() => setEditing(null)}
          onSave={async (coords) => {
            if (fromListing) {
              await setWaypointCoords(c.code, editWp!.code, coords);
              setEditing(null);
              onChanged();
              return;
            }
            await saveOwnWaypoint(c.code, {
              code: editWp?.code ?? `EIGEN${Date.now().toString(36).toUpperCase()}`,
              name: name.trim() || 'Eigener Wegpunkt',
              type: 'Eigener Wegpunkt',
              lat: coords.lat,
              lon: coords.lon,
              comment: comment.trim(),
            });
            setEditing(null);
            onChanged();
          }}
        />
      </section>
    );
  }

  return (
    <section class="section section-first">
      <button class="secondary-btn add-wp" onClick={() => startEdit()}><Icon name="plus" /> Wegpunkt hinzufügen</button>
      {found.length > 0 && (
        <div class="found-coords">
          <div class="found-coords-head">
            <span>In der Beschreibung gefunden ({found.length})</span>
            {found.length > 1 && <button class="text-btn" onClick={() => adopt(found)}>Alle übernehmen</button>}
          </div>
          {found.map((p) => (
            <div class="found-coord">
              <span>{formatCoords(p.lat, p.lon)}</span>
              <button class="text-btn" onClick={() => adopt([p])}>Übernehmen</button>
            </div>
          ))}
        </div>
      )}
      {waypoints.length === 0 && <div class="empty">Keine Wegpunkte.</div>}
      <ul class="waypoints">
        {waypoints.map((w) => {
          const has = w.lat !== null && w.lon !== null;
          return (
            <li class={w.own ? 'wp-own' : ''}>
              <div class="wp-main">
                <div class="wp-name">{w.name}</div>
                <div class="wp-meta">
                  {w.own ? (w.calc ? 'Berechneter Wegpunkt' : 'Eigener Wegpunkt') : `${w.code} · ${w.type}`}
                  {has && pos ? ` · ${formatDistance(distance(pos, { lat: w.lat!, lon: w.lon! }))}` : ''}
                </div>
                <div class="wp-meta">{has ? `${formatCoords(w.lat!, w.lon!)}${w.userCoords ? ' (von dir)' : ''}` : 'Keine Koordinaten'}</div>
                {w.comment && <div class="wp-comment">{w.comment}</div>}
                {!w.own && (!has || w.userCoords) && (
                  <div class="wp-own-actions">
                    <button class="text-btn" onClick={() => startEdit(w)}>{has ? 'Koordinaten ändern' : 'Koordinaten eintragen'}</button>
                    {has && (
                      <button
                        class="text-btn danger"
                        onClick={async () => {
                          await setWaypointCoords(c.code, w.code, null);
                          onChanged();
                        }}
                      >
                        Entfernen
                      </button>
                    )}
                  </div>
                )}
                {w.own && (
                  <div class="wp-own-actions">
                    <button class="text-btn" onClick={() => startEdit(w)}>Bearbeiten</button>
                    <button
                      class="text-btn danger"
                      onClick={async () => {
                        await deleteOwnWaypoint(c.code, w.code);
                        onChanged();
                      }}
                    >
                      Löschen
                    </button>
                  </div>
                )}
              </div>
              {has && (
                <div class="wp-actions">
                  <button class="icon-btn" onClick={() => onShowMap(w.code)} aria-label={`${w.name} auf Karte zeigen`}>
                    <Icon name="map" />
                  </button>
                  <button class="icon-btn" onClick={() => onNavigate(w.code)} aria-label={`Zu ${w.name} navigieren`}>
                    <Icon name="compass" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Row({ label, value }: { label: string; value: preact.ComponentChildren }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

const LOG_TYPES: Record<string, { label: string; cls: string }> = {
  'found it': { label: 'Gefunden', cls: 'log-found' },
  "didn't find it": { label: 'Nicht gefunden', cls: 'log-dnf' },
  'write note': { label: 'Notiz', cls: '' },
  'attended': { label: 'Teilgenommen', cls: 'log-found' },
  'will attend': { label: 'Will teilnehmen', cls: '' },
  'webcam photo taken': { label: 'Webcam-Foto', cls: 'log-found' },
  'needs maintenance': { label: 'Wartung nötig', cls: 'log-dnf' },
  'owner maintenance': { label: 'Wartung durch Owner', cls: '' },
  'temporarily disable listing': { label: 'Deaktiviert', cls: 'log-dnf' },
  'enable listing': { label: 'Aktiviert', cls: '' },
  'archive': { label: 'Archiviert', cls: 'log-dnf' },
  'publish listing': { label: 'Veröffentlicht', cls: '' },
};

const logType = (type: string) => LOG_TYPES[type.toLowerCase()] ?? { label: type, cls: '' };

function LogItem({ log }: { log: CacheLog }) {
  const t = logType(log.type);
  return (
    <li class="log">
      <div class="log-head">
        <span class={`log-type ${t.cls}`}>{t.label}</span>
        <span class="log-meta">
          {formatDate(log.date)} · {log.finder}
        </span>
      </div>
      {log.text && <p class="plain log-text">{log.text}</p>}
    </li>
  );
}
