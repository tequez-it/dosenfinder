import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { attributeName } from '../attributes';
import {
  DEFAULT_FILTERS, deleteNamedFilter, isDefault, loadNamedFilters, matches, saveNamedFilter, sectionText, STATUS_LABELS,
  type FilterContext, type Filters, type FilterSection, type StatusKey,
} from '../filters';
import { Icon } from '../icons/Icon';
import { sizeRank } from '../sort';
import { CACHE_TYPE_LABELS, sizeName, type CacheListInfo, type CacheSummary, type CacheType } from '../types';
import { AttributeIcon } from './AttributeIcon';
import { Dialog } from './Dialog';
import { Header, IconButton } from './Header';
import { MenuButton } from './Menu';
import { TypeIcon } from './TypeIcon';

interface Props {
  filters: Filters;
  /** Caches, auf die der Filter wirkt (Liste oder Karte) */
  caches: CacheSummary[];
  ctx: FilterContext;
  lists: CacheListInfo[];
  /** Jede Änderung wirkt sofort */
  onChange: (f: Filters) => void;
  onClose: () => void;
}

const STEPS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const fmt = (n: number) => String(n).replace('.', ',');

const TITLES: Record<FilterSection, string> = {
  type: 'Cache-Typ',
  rating: 'Schwierigkeit/Gelände',
  size: 'Cache-Größe',
  status: 'Status',
  distance: 'Entfernung',
  attributes: 'Cache-Attribute',
  owner: 'Cache-Besitzer',
  note: 'Persönliche Notizen',
  lists: 'Gespeicherte Listen',
};

/** Eine Eigenschaft zurücksetzen */
const CLEAR: Record<FilterSection, Partial<Filters>> = {
  type: { types: [] },
  rating: { dMin: 1, dMax: 5, tMin: 1, tMax: 5 },
  size: { sizes: [] },
  status: { status: {} },
  distance: { distMin: null, distMax: null },
  attributes: { attributes: {} },
  owner: { owner: '' },
  note: { note: 'all', noteText: '' },
  lists: { lists: [] },
};

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Filter über den ganzen Bildschirm, aufgebaut wie in c:geo: eine Zeile je Kriterium, antippen klappt sie auf. */
export function FilterSheet({ filters: f, caches, ctx, lists, onChange, onClose }: Props) {
  const [open, setOpen] = useState<FilterSection | null>(null);
  const [named, setNamed] = useState(loadNamedFilters);
  const [saving, setSaving] = useState<string | null>(null);
  const set = (change: Partial<Filters>) => onChange({ ...f, ...change });

  // Nur anbieten, was in den Daten vorkommt – und was gerade ausgewählt ist
  const options = useMemo(() => {
    const types = new Set<CacheType>(f.types);
    const sizes = new Set<string>(f.sizes);
    const attrs = new Set<string>(Object.keys(f.attributes));
    for (const c of caches) {
      types.add(c.type);
      if (c.container.trim()) sizes.add(c.container.trim().toLowerCase());
      for (const a of c.attrs ?? []) attrs.add(a.slice(1));
    }
    return {
      types: [...types].sort(),
      sizes: [...sizes].sort((a, b) => sizeRank(a) - sizeRank(b)),
      attrs: [...attrs].sort((a, b) => attributeName(a).localeCompare(attributeName(b), 'de')),
    };
  }, [caches, open]);
  const count = useMemo(() => caches.filter((c) => matches(c, f, ctx)).length, [caches, f, ctx]);
  const listName = (id: string) => lists.find((l) => l.id === id)?.name ?? 'Gelöschte Liste';
  const same = (x: Filters) => JSON.stringify(x) === JSON.stringify(f);

  const section = (id: FilterSection, body: () => ComponentChildren) => {
    const text = sectionText(f, id, listName);
    const isOpen = open === id;
    return (
      <section class="fs-section">
        <div class="fs-head">
          <button class="fs-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}>
            <Icon name="right" size={18} />
            <span>
              {TITLES[id]}
              {text && <span class="fs-value">{text}</span>}
            </span>
          </button>
          {text && <IconButton icon="close" label={`${TITLES[id]} zurücksetzen`} onClick={() => set(CLEAR[id])} />}
        </div>
        {isOpen && <div class="fs-body">{body()}</div>}
      </section>
    );
  };

  return (
    <div class="filter-sheet" role="dialog" aria-modal="true" aria-label="Filter">
      <Header
        title="Filter"
        subtitle={`${count.toLocaleString('de-DE')} von ${caches.length.toLocaleString('de-DE')} Caches`}
        onBack={onClose}
        actions={
          <>
            <IconButton icon="reset" label="Filter zurücksetzen" disabled={isDefault(f)} onClick={() => onChange(DEFAULT_FILTERS)} />
            <IconButton icon="check" label="Filter anwenden" onClick={onClose} />
            <MenuButton
              items={[
                { icon: 'save', label: 'Filter speichern …', disabled: isDefault(f), onClick: () => setSaving('') },
                named.length > 0 && {
                  icon: 'trash',
                  label: 'Gespeicherten Filter löschen',
                  items: named.map((n) => ({ icon: 'trash' as const, label: n.name, danger: true, onClick: () => setNamed(deleteNamedFilter(n.name)) })),
                },
              ]}
            />
          </>
        }
      />
      <div class="fs-scroll">
        {named.length > 0 && (
          <div class="fs-named">
            <div class="fs-named-title">Filter auswählen</div>
            <div class="chips">
              {named.map((n) => (
                <button class={`chip chip-text ${same(n.filters) ? 'chip-on' : ''}`} aria-pressed={same(n.filters)} onClick={() => onChange(n.filters)}>
                  {n.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {section('type', () => (
          <div class="chips">
            {options.types.map((t) => (
              <button class={`chip ${f.types.includes(t) ? 'chip-on' : ''}`} aria-pressed={f.types.includes(t)} onClick={() => set({ types: toggle(f.types, t) })}>
                <TypeIcon type={t} size={20} />
                {CACHE_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        ))}

        {section('rating', () => (
          <>
            <RangeRow label="Schwierigkeit" min={f.dMin} max={f.dMax} onChange={(dMin, dMax) => set({ dMin, dMax })} />
            <RangeRow label="Gelände" min={f.tMin} max={f.tMax} onChange={(tMin, tMax) => set({ tMin, tMax })} />
          </>
        ))}

        {section('size', () => (
          <div class="chips">
            {options.sizes.map((s) => (
              <button class={`chip chip-text ${f.sizes.includes(s) ? 'chip-on' : ''}`} aria-pressed={f.sizes.includes(s)} onClick={() => set({ sizes: toggle(f.sizes, s) })}>
                <span class="cap">{sizeName(s)}</span>
              </button>
            ))}
          </div>
        ))}

        {section('status', () =>
          (Object.keys(STATUS_LABELS) as StatusKey[]).map((k) => (
            <div class="fs-status">
              <span>{STATUS_LABELS[k]}</span>
              <div class="segmented" role="radiogroup" aria-label={STATUS_LABELS[k]}>
                {([undefined, true, false] as const).map((v) => (
                  <button
                    role="radio"
                    aria-checked={f.status[k] === v}
                    class={f.status[k] === v ? 'seg-on' : ''}
                    onClick={() => {
                      const status = { ...f.status };
                      if (v === undefined) delete status[k];
                      else status[k] = v;
                      set({ status });
                    }}
                  >
                    {v === undefined ? 'Alle' : v ? 'Ja' : 'Nein'}
                  </button>
                ))}
              </div>
            </div>
          )),
        )}

        {section('distance', () => (
          <>
            <div class="fs-range">
              <KmInput label="von" value={f.distMin} onChange={(distMin) => set({ distMin })} />
              <KmInput label="bis" value={f.distMax} onChange={(distMax) => set({ distMax })} />
            </div>
            <p class="muted fs-note">{ctx.pos ? 'Gemessen von deiner Position.' : 'Wirkt erst, wenn dein Standort bekannt ist.'}</p>
          </>
        ))}

        {section('attributes', () =>
          options.attrs.length === 0 ? (
            <p class="muted fs-note">In den gespeicherten Caches stehen keine Attribute.</p>
          ) : (
            <>
              <p class="muted fs-note">Einmal tippen: muss angegeben sein. Zweimal: muss ausgeschlossen sein (durchgestrichen).</p>
              <div class="fs-attrs">
                {options.attrs.map((a) => {
                  const v = f.attributes[a];
                  return (
                    <button
                      class={v === undefined ? '' : 'on'}
                      aria-label={`${attributeName(a)}: ${v === undefined ? 'egal' : v ? 'ja' : 'nein'}`}
                      onClick={() => {
                        const attributes = { ...f.attributes };
                        if (v === undefined) attributes[a] = true;
                        else if (v) attributes[a] = false;
                        else delete attributes[a];
                        set({ attributes });
                      }}
                    >
                      <AttributeIcon attribute={{ id: 0, name: a, inc: v !== false }} size={34} />
                      <span>{attributeName(a)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ),
        )}

        {section('owner', () => (
          <input
            class="field"
            value={f.owner}
            placeholder="Name oder Teil davon"
            aria-label="Cache-Besitzer"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            onInput={(e) => set({ owner: (e.target as HTMLInputElement).value })}
          />
        ))}

        {section('note', () => (
          <>
            <div class="segmented" role="radiogroup" aria-label="Persönliche Notizen">
              {([['all', 'Alle'], ['with', 'Mit Notiz'], ['without', 'Ohne Notiz']] as const).map(([v, label]) => (
                <button role="radio" aria-checked={f.note === v} class={f.note === v ? 'seg-on' : ''} onClick={() => set({ note: v })}>{label}</button>
              ))}
            </div>
            {f.note !== 'without' && (
              <input
                class="field"
                value={f.noteText}
                placeholder="Text in der Notiz"
                aria-label="Text in der Notiz"
                autocomplete="off"
                onInput={(e) => set({ noteText: (e.target as HTMLInputElement).value })}
              />
            )}
          </>
        ))}

        {lists.length > 0 &&
          section('lists', () => (
            <div class="choices fs-choices">
              {lists.map((l) => (
                <button class="choice" role="checkbox" aria-checked={f.lists.includes(l.id)} onClick={() => set({ lists: toggle(f.lists, l.id) })}>
                  <span class={`checkbox ${f.lists.includes(l.id) ? 'checkbox-on' : ''}`} />
                  {l.name}
                </button>
              ))}
            </div>
          ))}
      </div>

      {saving !== null && (
        <Dialog
          title="Filter speichern"
          onClose={() => setSaving(null)}
          actions={
            <>
              <button class="text-btn" onClick={() => setSaving(null)}>Abbrechen</button>
              <button
                class="text-btn"
                disabled={!saving.trim()}
                onClick={() => {
                  setNamed(saveNamedFilter(saving, f));
                  setSaving(null);
                }}
              >
                Speichern
              </button>
            </>
          }
        >
          <input class="field" value={saving} autofocus placeholder="Name" aria-label="Name des Filters" onInput={(e) => setSaving((e.target as HTMLInputElement).value)} />
          {named.some((n) => n.name === saving.trim()) && <p class="muted">Der vorhandene Filter mit diesem Namen wird ersetzt.</p>}
        </Dialog>
      )}
    </div>
  );
}

function RangeRow({ label, min, max, onChange }: { label: string; min: number; max: number; onChange: (min: number, max: number) => void }) {
  const steps = STEPS.map((s) => <option value={s}>{fmt(s)}</option>);
  return (
    <div class="filter-row">
      <span class="filter-label">{label}</span>
      <select
        value={min}
        aria-label={`${label} von`}
        onChange={(e) => {
          const v = Number((e.target as HTMLSelectElement).value);
          onChange(v, Math.max(v, max));
        }}
      >
        {steps}
      </select>
      <span class="filter-sep">bis</span>
      <select
        value={max}
        aria-label={`${label} bis`}
        onChange={(e) => {
          const v = Number((e.target as HTMLSelectElement).value);
          onChange(Math.min(v, min), v);
        }}
      >
        {steps}
      </select>
    </div>
  );
}

function KmInput({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : fmt(value));
  // "Zurücksetzen" oder ein gespeicherter Filter ändern den Wert von außen
  const own = text.trim() === '' ? null : Number(text.replace(',', '.'));
  const shown = own === value || (own !== null && !(own >= 0) && value === null) ? text : value === null ? '' : fmt(value);
  return (
    <label class="fs-km">
      {label}
      <input
        class="field"
        inputMode="decimal"
        value={shown}
        aria-label={`Entfernung ${label}`}
        onInput={(e) => {
          const t = (e.target as HTMLInputElement).value;
          setText(t);
          const v = Number(t.replace(',', '.'));
          onChange(t.trim() !== '' && v >= 0 ? v : null);
        }}
      />
      km
    </label>
  );
}
