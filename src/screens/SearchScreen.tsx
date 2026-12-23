import { useState } from 'preact/hooks';
import { getSummary } from '../db';
import { parseCoords } from '../format';
import { Header } from '../components/Header';
import { Dialog } from '../components/Dialog';
import { Icon, type IconName } from '../icons/Icon';
import { openFilterNext } from './CacheList';
import type { Route } from '../routes';

interface Props {
  go: (r: Route) => void;
}

type Kind = 'geocode' | 'stichwort' | 'koordinaten' | 'besitzer';

const FIELDS: Record<Kind, { icon: IconName; label: string; placeholder: string }> = {
  geocode: { icon: 'geocode', label: 'Geocode', placeholder: 'GC…' },
  stichwort: { icon: 'keyword', label: 'Stichwort', placeholder: 'Teil des Namens' },
  koordinaten: { icon: 'coords', label: 'Koordinaten', placeholder: 'N 50° 59.123 E 010° 01.456' },
  besitzer: { icon: 'person', label: 'Versteckt von', placeholder: 'Name des Besitzers' },
};

const KEY = 'dosenfinder.suche.';
function loadHistory(k: Kind): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY + k) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function remember(k: Kind, q: string) {
  try {
    localStorage.setItem(KEY + k, JSON.stringify([q, ...loadHistory(k).filter((x) => x !== q)].slice(0, 6)));
  } catch {
    /* ignorieren */
  }
}

/** Suche mit Kacheln wie in c:geo – durchsucht nur die gespeicherten Caches. */
export function SearchScreen({ go }: Props) {
  const [open, setOpen] = useState<Kind | null>(null);
  const card = (icon: IconName, label: string, onClick: () => void) => (
    <button class="search-card" onClick={onClick}>
      <Icon name={icon} size={32} />
      {label}
    </button>
  );
  return (
    <div class="screen">
      <Header title="Suche" />
      <main class="content">
        <div class="search-cards">
          {(Object.keys(FIELDS) as Kind[]).map((k) => card(FIELDS[k].icon, FIELDS[k].label, () => setOpen(k)))}
          {card('filter', 'Filter', () => {
            openFilterNext();
            go({ name: 'near' });
          })}
          {card('clock', 'Fundhistorie', () => go({ name: 'fieldnotes' }))}
        </div>
        <p class="muted">Durchsucht werden die gespeicherten Caches auf diesem Gerät.</p>
      </main>
      {open && <SearchDialog kind={open} go={go} onClose={() => setOpen(null)} />}
    </div>
  );
}

function SearchDialog({ kind, go, onClose }: { kind: Kind; go: (r: Route) => void; onClose: () => void }) {
  const f = FIELDS[kind];
  const [q, setQ] = useState(kind === 'geocode' ? 'GC' : '');
  const [error, setError] = useState('');
  const history = loadHistory(kind);

  const search = async (value: string) => {
    const v = value.trim();
    if (!v) return;
    if (kind === 'geocode') {
      const code = v.toUpperCase();
      if (!(await getSummary(code))) {
        setError(`${code} ist nicht gespeichert.`);
        return;
      }
      remember(kind, code);
      go({ name: 'cache', code });
    } else if (kind === 'koordinaten') {
      const c = parseCoords(v);
      if (!c) {
        setError('Koordinaten nicht erkannt.');
        return;
      }
      remember(kind, v);
      go({ name: 'results', kind: 'koordinate', q: `${c.lat.toFixed(6)},${c.lon.toFixed(6)}` });
    } else {
      remember(kind, v);
      go({ name: 'results', kind, q: v });
    }
  };

  return (
    <Dialog
      title={f.label}
      onClose={onClose}
      actions={
        <>
          <button class="text-btn" onClick={onClose}>Abbrechen</button>
          <button class="text-btn" onClick={() => void search(q)}>Suchen</button>
        </>
      }
    >
      <input
        class="field"
        value={q}
        placeholder={f.placeholder}
        aria-label={f.label}
        autofocus
        autocomplete="off"
        spellcheck={false}
        autocapitalize={kind === 'geocode' || kind === 'koordinaten' ? 'characters' : 'off'}
        enterkeyhint="search"
        onInput={(e) => {
          setQ((e.target as HTMLInputElement).value);
          setError('');
        }}
        onKeyDown={(e) => e.key === 'Enter' && void search(q)}
      />
      {error && <p class="status-error">{error}</p>}
      {history.length > 0 && (
        <div class="choices">
          {history.map((h) => (
            <button class="choice" onClick={() => void search(h)}>
              <Icon name="clock" size={18} />
              {h}
            </button>
          ))}
        </div>
      )}
    </Dialog>
  );
}
