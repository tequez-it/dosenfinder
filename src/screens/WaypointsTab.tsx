import { useMemo, useState } from 'preact/hooks';
import { CoordsEditor } from '../components/CoordsEditor';
import { CoordsFormats } from '../components/CoordsFormats';
import { Confirm } from '../components/Dialog';
import { MenuButton } from '../components/Menu';
import { WaypointIcon } from '../components/WaypointIcon';
import { deleteOwnWaypoint, saveOwnWaypoint, setCorrectedCoords, setWaypointCoords, setWaypointVisited } from '../db';
import { formatCoords } from '../format';
import { distance, formatDistance, type LatLon } from '../geo';
import { Icon } from '../icons/Icon';
import { listingText } from '../listing';
import { findCoordsInText } from '../tools';
import type { CacheDetails, CacheSummary, UserData, Waypoint } from '../types';
import { waypointType, waypointTypeOr, WAYPOINT_TYPES } from '../waypointTypes';

interface Props {
  c: CacheSummary;
  d: CacheDetails | undefined;
  user: UserData;
  waypoints: Waypoint[];
  pos: LatLon | null;
  onNavigate: (wp?: string) => void;
  onShowMap: (wp?: string) => void;
  onChanged: () => void;
  /** gleich mit dem Formular für einen neuen Wegpunkt öffnen */
  startNew: boolean;
}

const newCode = (n = 0) => `EIGEN${Date.now().toString(36).toUpperCase()}${n || ''}`;
type Placed = Waypoint & { lat: number; lon: number };
const isPlaced = (w: Waypoint): w is Placed => w.lat !== null && w.lon !== null;

export function WaypointsTab({ c, d, user, waypoints, pos, onNavigate, onShowMap, onChanged, startNew }: Props) {
  // Koordinaten aus Beschreibung und Hinweis, die noch kein Wegpunkt sind (wie c:geo "Wegpunkte extrahieren")
  const found = useMemo(() => {
    const known: LatLon[] = [c, ...waypoints.filter(isPlaced)];
    return findCoordsInText(listingText(d)).filter((p) => !known.some((k) => distance(k, p) < 2));
  }, [d, waypoints, c.lat, c.lon]);
  const own = waypoints.filter((w) => w.own);
  const visited = new Set(user.visited ?? []);

  const adopt = async (list: typeof found) => {
    let n = own.length;
    for (const p of list) {
      n++;
      await saveOwnWaypoint(c.code, { code: newCode(n), name: `Aus Beschreibung ${n}`, type: 'Reference Point', lat: p.lat, lon: p.lon, comment: p.text });
    }
    onChanged();
  };

  // null = kein Formular, 'new' = neuer Wegpunkt, sonst Code des bearbeiteten
  const [editing, setEditing] = useState<string | null>(startNew ? 'new' : null);
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [type, setType] = useState('Reference Point');
  const [formats, setFormats] = useState<Placed | null>(null);
  const [remove, setRemove] = useState<Waypoint | null>(null);
  const editWp = editing && editing !== 'new' ? waypoints.find((w) => w.code === editing) : undefined;
  const fromListing = !!editWp && !editWp.own;

  const startEdit = (w?: Waypoint) => {
    setEditing(w ? w.code : 'new');
    setName(w?.name ?? '');
    setComment(w?.comment ?? '');
    setType(w ? waypointTypeOr(w.type).gpx : 'Reference Point');
    window.scrollTo(0, 0);
  };

  /** Ohne eigenen Namen heißt der Wegpunkt wie sein Typ */
  const defaultName = () => {
    const label = waypointTypeOr(type).label;
    const same = own.filter((w) => w.code !== editWp?.code && w.name.startsWith(label)).length;
    return same ? `${label} ${same + 1}` : label;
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
            <label class="form-title" for="wp-type">Typ</label>
            <select id="wp-type" class="wp-type" value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value)}>
              {WAYPOINT_TYPES.map((t) => <option value={t.gpx}>{t.label}</option>)}
            </select>
            <label class="form-title" for="wp-name">Name</label>
            <input id="wp-name" class="field" value={name} placeholder={defaultName()} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <label class="form-title" for="wp-comment">Notiz</label>
            <textarea id="wp-comment" class="field wp-note" rows={2} value={comment} onInput={(e) => setComment((e.target as HTMLTextAreaElement).value)} />
          </>
        )}
        <div class="form-title">Koordinaten</div>
        {editWp?.calc && <p class="muted">Dieser Wegpunkt wird aus Variablen berechnet. Gespeicherte Koordinaten rechnen sich danach nicht mehr mit.</p>}
        <CoordsEditor
          initial={editWp && isPlaced(editWp) ? editWp : null}
          bases={[
            { lat: c.lat, lon: c.lon, label: 'Cache-Koordinaten' },
            ...waypoints.filter(isPlaced).filter((w) => w.code !== editWp?.code).map((w) => ({ lat: w.lat, lon: w.lon, label: w.name })),
          ]}
          pos={pos}
          onCancel={() => setEditing(null)}
          onSave={async (coords) => {
            if (fromListing) await setWaypointCoords(c.code, editWp!.code, coords);
            else {
              const unchanged = editWp && isPlaced(editWp) && distance(editWp, coords) < 0.5;
              await saveOwnWaypoint(c.code, {
                code: editWp?.code ?? newCode(),
                name: name.trim() || defaultName(),
                type,
                lat: coords.lat,
                lon: coords.lon,
                comment: comment.trim(),
                // Nur Name, Typ oder Notiz geändert: Berechnung behalten
                ...(editWp?.calc && unchanged ? { calc: editWp.calc, lat: editWp.lat, lon: editWp.lon } : {}),
              });
            }
            setEditing(null);
            onChanged();
          }}
        />
      </section>
    );
  }

  const duplicate = async (w: Waypoint) => {
    await saveOwnWaypoint(c.code, { code: newCode(), name: `${w.name} (Kopie)`, type: waypointTypeOr(w.type).gpx, lat: w.lat, lon: w.lon, comment: w.comment });
    onChanged();
  };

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
          const placed = isPlaced(w) ? w : null;
          const seen = visited.has(w.code);
          return (
            <li class={seen ? 'wp-visited' : ''}>
              <WaypointIcon type={w.type} />
              <div class="wp-main">
                <div class="wp-name">{w.name}</div>
                <div class="wp-meta">
                  {[
                    w.own ? waypointTypeOr(w.type).label : `${waypointType(w.type)?.label ?? w.type} · ${w.code}`,
                    w.calc && 'berechnet',
                    seen && 'besucht',
                    placed && pos && formatDistance(distance(pos, placed)),
                  ].filter(Boolean).join(' · ')}
                </div>
                {placed ? (
                  <button class="wp-coords" onClick={() => setFormats(placed)}>{formatCoords(placed.lat, placed.lon)}{w.userCoords ? ' (von dir)' : ''}</button>
                ) : (
                  <div class="wp-meta">Keine Koordinaten</div>
                )}
                {w.comment && <div class="wp-comment">{w.comment}</div>}
                {!w.own && !placed && <button class="text-btn wp-enter" onClick={() => startEdit(w)}>Koordinaten eintragen</button>}
              </div>
              <div class="wp-actions">
                {placed && (
                  <button class="icon-btn" onClick={() => onNavigate(w.code)} aria-label={`Zu ${w.name} navigieren`}>
                    <Icon name="compass" />
                  </button>
                )}
                <MenuButton
                  label={`Aktionen für ${w.name}`}
                  items={[
                    placed && { icon: 'map', label: 'Karte', onClick: () => onShowMap(w.code) },
                    {
                      icon: seen ? 'reset' : 'check',
                      label: seen ? 'Als nicht besucht markieren' : 'Als besucht markieren',
                      onClick: async () => {
                        await setWaypointVisited(c.code, w.code, !seen);
                        onChanged();
                      },
                    },
                    placed && {
                      icon: 'coords',
                      label: 'Als Cache-Koordinaten setzen',
                      onClick: async () => {
                        await setCorrectedCoords(c.code, { lat: placed.lat, lon: placed.lon });
                        onChanged();
                      },
                    },
                    (w.own || !placed || !!w.userCoords) && { icon: 'pen', label: w.own ? 'Bearbeiten' : 'Koordinaten eintragen', onClick: () => startEdit(w) },
                    { icon: 'copy', label: 'Wegpunkt duplizieren', onClick: () => void duplicate(w) },
                    !w.own && !!w.userCoords && {
                      icon: 'close',
                      label: 'Koordinaten entfernen',
                      onClick: async () => {
                        await setWaypointCoords(c.code, w.code, null);
                        onChanged();
                      },
                    },
                    !!w.own && { icon: 'trash', label: 'Löschen', danger: true, onClick: () => setRemove(w) },
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {formats && <CoordsFormats at={formats} title={formats.name} onClose={() => setFormats(null)} />}
      {remove && (
        <Confirm
          title="Wegpunkt löschen"
          text={`„${remove.name}“ löschen?`}
          yes="Löschen"
          onYes={async () => {
            await deleteOwnWaypoint(c.code, remove.code);
            setRemove(null);
            onChanged();
          }}
          onClose={() => setRemove(null)}
        />
      )}
    </section>
  );
}
