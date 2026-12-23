import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deleteOwnWaypoint, getDetails, getFieldNote, getLists, getSummary, getUserData, saveNote, saveOwnWaypoint, setCacheLists, setCorrectedCoords, setFound, setWaypointCoords } from '../db';
import { attributeName } from '../attributes';
import { CoordsEditor } from '../components/CoordsEditor';
import { VariablesTab } from './VariablesTab';
import { findCheckers, findCoordsInText, htmlToText } from '../tools';
import { FIELD_NOTE_TYPES, type FieldNote } from '../fieldnotes';
import { bearing, cardinal, distance, formatDistance, formatRating, type LatLon } from '../geo';
import { formatCoords, formatDate, rot13 } from '../format';
import { sanitizeHtml } from '../sanitize';
import { allWaypoints as mergeWaypoints } from '../waypoints';
import { usePosition } from '../hooks/usePosition';
import { Header } from '../components/Header';
import { TypeIcon } from '../components/TypeIcon';
import { typeDisplayName, type CacheDetails, type CacheListInfo, type CacheLog, type CacheSummary, type UserData, type Waypoint } from '../types';

interface Props {
  code: string;
  onBack: () => void;
  /** ohne Argument = zum Cache, sonst zum Wegpunkt mit diesem Code */
  onNavigate: (waypoint?: string) => void;
  onLog: () => void;
  /** Karte mit diesem Cache (optional Wegpunkt) als Ziel */
  onShowMap: (waypoint?: string) => void;
}

type Tab = 'details' | 'description' | 'logs' | 'waypoints' | 'variables';

type Loaded = { summary: CacheSummary; details: CacheDetails | undefined; note: FieldNote | undefined; user: UserData } | null | 'missing';

/** Zuletzt gewählter Reiter – bleibt beim Wechsel Details ↔ Navigation erhalten */
let lastTab: { code: string; tab: Tab } | null = null;

export function CacheDetail({ code, onBack, onNavigate, onLog, onShowMap }: Props) {
  const [data, setData] = useState<Loaded>(null);
  const [tab, setTabState] = useState<Tab>(() => (lastTab?.code === code ? lastTab.tab : 'details'));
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

  const tabs: { id: Tab; label: string }[] = [
    { id: 'details', label: 'Details' },
    { id: 'description', label: 'Beschreibung' },
    { id: 'logs', label: `Logbuch${d?.logs.length ? ` (${d.logs.length})` : ''}` },
    { id: 'waypoints', label: `Wegpunkte${allWaypoints.length ? ` (${allWaypoints.length})` : ''}` },
    { id: 'variables', label: `Variablen${Object.keys(user.variables ?? {}).length ? ` (${Object.keys(user.variables ?? {}).length})` : ''}` },
  ];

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
        subtitle={c.code}
        onBack={onBack}
        actions={
          <>
            <button class="icon-btn" onClick={() => onShowMap()} aria-label="Auf Karte zeigen">
              <MapIcon />
            </button>
            <button class="icon-btn" onClick={() => onNavigate()} aria-label="Zum Cache navigieren">
              <NavIcon />
            </button>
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

      <div class="tab-body" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {tab === 'details' && (
          <DetailsTab c={c} d={d} note={note} user={user} pos={pos} onNavigate={onNavigate} onLog={onLog} onShowMap={onShowMap} onChanged={reload} />
        )}
        {tab === 'description' && <DescriptionTab d={d} />}
        {tab === 'logs' && <LogsTab d={d} />}
        {tab === 'variables' && <VariablesTab c={c} user={user} pos={pos} onChanged={reload} onNavigate={onNavigate} />}
        {tab === 'waypoints' && (
          <WaypointsTab c={c} d={d} waypoints={allWaypoints} pos={pos} onNavigate={onNavigate} onShowMap={onShowMap} onChanged={reload} />
        )}
      </div>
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

function appleMapsUrl(lat: number, lon: number, name: string): string {
  return `https://maps.apple.com/?daddr=${lat},${lon}&q=${encodeURIComponent(name)}`;
}

function DetailsTab(props: {
  c: CacheSummary;
  d: CacheDetails | undefined;
  note: FieldNote | undefined;
  user: UserData;
  pos: LatLon | null;
  onNavigate: (wp?: string) => void;
  onLog: () => void;
  onShowMap: (wp?: string) => void;
  onChanged: () => void;
}) {
  const { c, d, note, user, pos, onNavigate, onLog, onShowMap, onChanged } = props;
  const [editCoords, setEditCoords] = useState(false);
  const listing = user.original ?? { lat: c.lat, lon: c.lon };
  return (
    <>
      <div class="detail-top">
        <TypeIcon type={c.type} found={c.found} dimmed={!c.available || c.archived} size={44} />
        <div class={`detail-name ${c.archived ? 'archived' : ''}`}>{c.name}</div>
      </div>

      {(c.archived || !c.available) && (
        <div class="banner banner-warn">{c.archived ? 'Dieser Cache ist archiviert.' : 'Dieser Cache ist deaktiviert.'}</div>
      )}

      <dl class="info">
        <Row label="Typ" value={typeDisplayName(c.typeLabel, c.type)} />
        {c.container && <Row label="Größe" value={c.container} />}
        <Row label="Geocode" value={c.code} />
        {pos && <Row label="Entfernung" value={`${formatDistance(distance(pos, c))} ${cardinal(bearing(pos, c))}`} />}
        <Row label="Schwierigkeit" value={`${formatRating(c.difficulty)} von 5`} />
        <Row label="Gelände" value={`${formatRating(c.terrain)} von 5`} />
        {c.owner && <Row label="Besitzer" value={c.owner} />}
        {d?.placedAt && <Row label="Versteckt" value={formatDate(d.placedAt)} />}
        {d && (d.state || d.country) && <Row label="Region" value={[d.state, d.country].filter(Boolean).join(', ')} />}
        <Row label="Koordinaten" value={`${formatCoords(c.lat, c.lon)}${c.corrected ? ' (korrigiert)' : ''}`} />
        {c.corrected && user.original && <Row label="Listing" value={formatCoords(user.original.lat, user.original.lon)} />}
        {c.found && <Row label="Status" value="Gefunden ✓" />}
      </dl>

      {editCoords ? (
        <div class="content">
          <CoordsEditor
            initial={{ lat: c.lat, lon: c.lon }}
            base={listing}
            baseLabel="Listing-Koordinaten"
            pos={pos}
            onCancel={() => setEditCoords(false)}
            onSave={async (coords) => {
              await setCorrectedCoords(c.code, coords);
              setEditCoords(false);
              onChanged();
            }}
          />
        </div>
      ) : (
        <div class="content coords-links">
          <button class="text-btn" onClick={() => setEditCoords(true)}>Koordinaten ändern</button>
          {c.corrected && (
            <button
              class="text-btn"
              onClick={async () => {
                await setCorrectedCoords(c.code, null);
                onChanged();
              }}
            >
              Original wiederherstellen
            </button>
          )}
        </div>
      )}

      <div class="content detail-actions">
        <button class="primary-btn" onClick={() => onNavigate()}>Navigieren</button>
        <button class="secondary-btn" onClick={onLog}>{note ? 'Field Note ändern' : 'Loggen'}</button>
      </div>
      <CheckerLinks c={c} d={d} user={user} />

      <div class="content detail-actions detail-actions-2">
        <button class="secondary-btn" onClick={() => onShowMap()}>Auf Karte zeigen</button>
        <a class="secondary-btn" href={appleMapsUrl(c.lat, c.lon, c.name)} target="_blank" rel="noopener">
          Apple Karten
        </a>
      </div>

      {note && (
        <section class="section">
          <h2>Meine Field Note{note.exported ? ' (exportiert)' : ''}</h2>
          <div class="log">
            <div class="log-head">
              <span class={`log-type ${FIELD_NOTE_TYPES[note.type].cls}`}>{FIELD_NOTE_TYPES[note.type].label}</span>
              <span class="log-meta">{formatDate(note.date)}</span>
            </div>
            {note.text && <p class="plain log-text">{note.text}</p>}
          </div>
        </section>
      )}

      <NoteBox code={c.code} note={user.note} onChanged={onChanged} />

      <ListsBox code={c.code} selected={user.lists ?? []} onChanged={onChanged} />

      <div class="content found-toggle">
        <button
          class="text-btn"
          onClick={async () => {
            await setFound(c.code, !c.found);
            onChanged();
          }}
        >
          {c.found ? 'Als nicht gefunden markieren' : 'Als gefunden markieren'}
        </button>
      </div>

      {d && d.attributes.length > 0 && (
        <section class="section">
          <h2>Attribute</h2>
          <ul class="attributes">
            {d.attributes.map((a) => (
              <li class={a.inc ? '' : 'attr-no'}>{a.inc ? attributeName(a.name) : `Nicht: ${attributeName(a.name)}`}</li>
            ))}
          </ul>
        </section>
      )}

      {d?.hint && <HintBox hint={d.hint} />}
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
  if (!checkers.length) return null;
  return (
    <div class="content checkers">
      {checkers.map((k) => (
        <a class="secondary-btn" href={k.url} target="_blank" rel="noopener noreferrer">
          Lösung prüfen: {k.name}
          {k.withCoords && <span class="muted"> (mit deiner Koordinate)</span>}
        </a>
      ))}
    </div>
  );
}

function NoteBox({ code, note, onChanged }: { code: string; note: string; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note);
  return (
    <section class="section">
      <h2>Persönliche Notiz</h2>
      {editing ? (
        <>
          <textarea data-editing class="field" rows={5} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder="Lösungsweg, Zwischenergebnisse, Erinnerungen …" />
          <div class="detail-actions">
            <button class="secondary-btn" onClick={() => { setText(note); setEditing(false); }}>Abbrechen</button>
            <button
              class="primary-btn"
              onClick={async () => {
                await saveNote(code, text);
                setEditing(false);
                onChanged();
              }}
            >
              Speichern
            </button>
          </div>
        </>
      ) : (
        <button class="note-view" onClick={() => setEditing(true)}>
          {note ? <span class="plain">{note}</span> : <span class="muted">Tippen, um eine Notiz anzulegen</span>}
        </button>
      )}
    </section>
  );
}

function ListsBox({ code, selected, onChanged }: { code: string; selected: string[]; onChanged: () => void }) {
  const [lists, setLists] = useState<CacheListInfo[] | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    getLists().then(setLists).catch(() => setLists([]));
  }, []);
  if (!lists) return null;
  const names = lists.filter((l) => selected.includes(l.id)).map((l) => l.name);
  return (
    <section class="section">
      <h2>Listen</h2>
      {lists.length === 0 ? (
        <p class="muted">
          Keine eigenen Listen. <a class="link" href="#/listen">Liste anlegen</a>
        </p>
      ) : editing ? (
        <div class="list-checks">
          {lists.map((l) => (
            <label class="check-row">
              <input
                type="checkbox"
                checked={selected.includes(l.id)}
                onChange={async (e) => {
                  const on = (e.target as HTMLInputElement).checked;
                  await setCacheLists(code, on ? [...selected, l.id] : selected.filter((x) => x !== l.id));
                  onChanged();
                }}
              />
              {l.name}
            </label>
          ))}
          <button class="text-btn" onClick={() => setEditing(false)}>Fertig</button>
        </div>
      ) : (
        <button class="note-view" onClick={() => setEditing(true)}>
          {names.length ? names.join(', ') : <span class="muted">In keiner Liste – tippen zum Zuordnen</span>}
        </button>
      )}
    </section>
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

function DescriptionTab({ d }: { d: CacheDetails | undefined }) {
  const shortHtml = useMemo(() => (d?.shortDescriptionHtml ? sanitizeHtml(d.shortDescription) : ''), [d]);
  const longHtml = useMemo(() => (d?.longDescriptionHtml ? sanitizeHtml(d.longDescription) : ''), [d]);
  if (!d || !(d.shortDescription.trim() || d.longDescription.trim())) {
    return <div class="empty">Keine Beschreibung gespeichert.</div>;
  }
  return (
    <>
      <section class="section section-first">
        <div class="description">
          {d.shortDescription.trim() &&
            (d.shortDescriptionHtml ? (
              <div dangerouslySetInnerHTML={{ __html: shortHtml }} />
            ) : (
              <p class="plain">{d.shortDescription}</p>
            ))}
          {d.longDescription.trim() &&
            (d.longDescriptionHtml ? (
              <div dangerouslySetInnerHTML={{ __html: longHtml }} />
            ) : (
              <p class="plain">{d.longDescription}</p>
            ))}
        </div>
      </section>
      {d.hint && <HintBox hint={d.hint} />}
    </>
  );
}

function LogsTab({ d }: { d: CacheDetails | undefined }) {
  if (!d || d.logs.length === 0) return <div class="empty">Keine Logs in der importierten Datei.</div>;
  return (
    <section class="section section-first">
      <ul class="logs">
        {d.logs.map((l) => (
          <LogItem log={l} />
        ))}
      </ul>
      <p class="nav-hint">Pocket Queries enthalten nur die letzten Logs.</p>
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
}) {
  const { c, d, waypoints, pos, onNavigate, onShowMap, onChanged } = props;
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
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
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
            <label class="filter-section-title" for="wp-name">Name</label>
            <input id="wp-name" class="field" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <label class="filter-section-title" for="wp-comment">Notiz</label>
            <input id="wp-comment" class="field" value={comment} onInput={(e) => setComment((e.target as HTMLInputElement).value)} />
          </>
        )}
        <div class="filter-section-title">Koordinaten</div>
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
      <button class="secondary-btn add-wp" onClick={() => startEdit()}>+ Wegpunkt hinzufügen</button>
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
                    <MapIcon />
                  </button>
                  <button class="icon-btn" onClick={() => onNavigate(w.code)} aria-label={`Zu ${w.name} navigieren`}>
                    <NavIcon />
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

function Row({ label, value }: { label: string; value: string }) {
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

function LogItem({ log }: { log: CacheLog }) {
  const t = LOG_TYPES[log.type.toLowerCase()] ?? { label: log.type, cls: '' };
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

function MapIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="2" />
    </svg>
  );
}

function NavIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l7 19-7-4-7 4z" fill="currentColor" />
    </svg>
  );
}
