import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  atbash, brailleChar, caesarAll, decodeBraille, decodeMorse, decodeNumbers, encodeMorse, isMorse, lettersNumbers, phoneKeys, polybios, polybiosSquare,
  rot47, rot5, vigenere, type Decoded,
} from '../ciphers';
import { copyText, pasteText } from '../clipboard';
import { Header } from '../components/Header';
import { PhotoCheck } from '../components/PhotoCheck';
import { VariableDialog } from '../components/VariableDialog';
import { getSummary, getWaypoints, saveOwnWaypoint } from '../db';
import { formatCoords, parseCoords } from '../format';
import { bearing, distance, formatDistance, intersection, type LatLon } from '../geo';
import { usePosition } from '../hooks/usePosition';
import { Icon } from '../icons/Icon';
import type { CacheSummary } from '../types';

interface Props {
  /** Cache, für den gerätselt wird: Ergebnisse lassen sich dann übernehmen */
  code?: string;
  onBack: () => void;
}

const TOOLS = {
  caesar: 'Caesar / ROT',
  vigenere: 'Vigenère',
  atbash: 'Atbash',
  morse: 'Morse',
  braille: 'Braille',
  numbers: 'Binär / Hex',
  letters: 'Buchstaben ↔ Zahlen',
  phone: 'Handytasten',
  polybios: 'Polybios',
  bearings: 'Peilungen',
  photo: 'Foto-Daten',
} as const;
type Tool = keyof typeof TOOLS;

const HINTS: Partial<Record<Tool, string>> = {
  caesar: 'Verschiebt jeden Buchstaben im Alphabet. Alle 25 Möglichkeiten auf einmal.',
  vigenere: 'Wie Caesar, aber mit einem Schlüsselwort.',
  atbash: 'Alphabet umgedreht: A wird Z, B wird Y.',
  morse: 'Punkte und Striche, ein Leerzeichen zwischen Buchstaben, / zwischen Wörtern. Text wird in Morse übersetzt.',
  braille: 'Erhabene Punkte antippen und einfügen. Oder Punktnummern tippen, z. B. 145 135 234 15.',
  numbers: 'Binär-, Oktal-, Dezimal- und Hexadezimalzahlen, auch als Zeichencodes (ASCII). Text wird in Codes übersetzt.',
  letters: 'A=1, B=2 … Z=26 (Ä=27, Ö=28, Ü=29, ß=30), mit Wortwert und Quersumme. Zahlen werden zu Buchstaben.',
  phone: 'Zifferntasten alter Handys: 44 ist H. Text wird in Ziffern übersetzt.',
  polybios: 'Buchstabenquadrat 5×5: 11 ist A, 15 ist E. I und J teilen sich ein Feld.',
};

/** Eingaben bleiben beim Wechsel zwischen Cache und Werkzeugen erhalten */
const memory = { tool: 'caesar' as Tool, text: '', key: '', encrypt: false };

export function ToolsScreen({ code, onBack }: Props) {
  const [tool, setToolState] = useState<Tool>(memory.tool);
  const [text, setTextState] = useState(memory.text);
  const [key, setKeyState] = useState(memory.key);
  const [encrypt, setEncryptState] = useState(memory.encrypt);
  const [cache, setCache] = useState<CacheSummary>();
  const [adopt, setAdopt] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const setTool = (t: Tool) => setToolState((memory.tool = t));
  const setText = (t: string) => setTextState((memory.text = t));
  const setKey = (k: string) => setKeyState((memory.key = k));
  const setEncrypt = (e: boolean) => setEncryptState((memory.encrypt = e));

  useEffect(() => {
    if (code) void getSummary(code).then(setCache);
  }, [code]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 4000);
    return () => clearTimeout(t);
  }, [message]);

  const results = useMemo((): Decoded[] => {
    if (!text.trim()) return [];
    switch (tool) {
      case 'caesar': {
        const rows = caesarAll(text);
        return [...rows.filter((r) => r.likely), ...rows.filter((r) => !r.likely), ...(/\d/.test(text) ? [{ label: 'ROT5', value: rot5(text) }] : []), { label: 'ROT47', value: rot47(text) }];
      }
      case 'vigenere':
        return key.trim() ? [{ label: encrypt ? 'Verschlüsselt' : 'Entschlüsselt', value: vigenere(text, key, encrypt) }] : [];
      case 'atbash':
        return [{ label: 'Atbash', value: atbash(text) }];
      case 'morse':
        return isMorse(text) ? [{ label: 'Morse → Text', value: decodeMorse(text) }] : [{ label: 'Text → Morse', value: encodeMorse(text) }];
      case 'braille':
        return [{ label: 'Braille → Text', value: decodeBraille(text) }];
      case 'numbers':
        return decodeNumbers(text);
      case 'letters':
        return lettersNumbers(text);
      case 'phone':
        return phoneKeys(text);
      case 'polybios':
        return polybios(text, key);
      default:
        return [];
    }
  }, [tool, text, key, encrypt]);

  const append = (s: string) => setText(text + s);
  const isText = tool !== 'bearings' && tool !== 'photo';

  return (
    <div class="screen">
      <Header title="Rätsel-Werkzeuge" subtitle={cache ? `für ${cache.name}` : undefined} onBack={onBack} />
      <main class="content tools">
        <div class="chips tool-chips">
          {(Object.keys(TOOLS) as Tool[]).map((t) => (
            <button class={`chip chip-text ${t === tool ? 'chip-on' : ''}`} aria-pressed={t === tool} onClick={() => setTool(t)}>{TOOLS[t]}</button>
          ))}
        </div>
        {HINTS[tool] && <p class="muted tool-hint">{HINTS[tool]}</p>}

        {isText && (
          <>
            {tool === 'braille' && <BraillePad onAdd={append} onDelete={() => setText([...text].slice(0, -1).join(''))} />}
            <textarea
              ref={field}
              class="field tool-input"
              rows={3}
              value={text}
              placeholder="Text oder Zeichen eingeben"
              aria-label="Eingabe"
              autocapitalize="off"
              autocomplete="off"
              autocorrect="off"
              spellcheck={false}
              onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
            />
            <div class="tool-row">
              <button
                class="text-btn"
                onClick={async () => {
                  const t = await pasteText();
                  if (t) setText(t);
                  else setMessage('Zwischenablage nicht lesbar. Lange ins Feld tippen und „Einsetzen“ wählen.');
                }}
              >
                Einfügen
              </button>
              {text && <button class="text-btn" onClick={() => setText('')}>Leeren</button>}
              {tool === 'morse' && (
                <span class="morse-keys">
                  <button onClick={() => append('.')} aria-label="Punkt">•</button>
                  <button onClick={() => append('-')} aria-label="Strich">—</button>
                  <button onClick={() => append(' ')} aria-label="Nächster Buchstabe">␣</button>
                  <button onClick={() => append(' / ')} aria-label="Nächstes Wort">/</button>
                </span>
              )}
            </div>
            {(tool === 'vigenere' || tool === 'polybios') && (
              <input
                class="field"
                value={key}
                placeholder={tool === 'vigenere' ? 'Schlüsselwort' : 'Schlüsselwort (nur wenn es eines gibt)'}
                aria-label="Schlüsselwort"
                autocapitalize="characters"
                autocomplete="off"
                spellcheck={false}
                onInput={(e) => setKey((e.target as HTMLInputElement).value)}
              />
            )}
            {tool === 'vigenere' && (
              <div class="segmented tool-mode">
                <button class={encrypt ? '' : 'seg-on'} onClick={() => setEncrypt(false)}>Entschlüsseln</button>
                <button class={encrypt ? 'seg-on' : ''} onClick={() => setEncrypt(true)}>Verschlüsseln</button>
              </div>
            )}
            {tool === 'polybios' && <PolybiosTable square={polybiosSquare(key)} />}
            {text.trim() && results.length === 0 && <p class="muted">{tool === 'vigenere' ? 'Schlüsselwort eingeben.' : 'Damit lässt sich diese Eingabe nicht deuten.'}</p>}
            <ul class={`tool-results ${tool === 'caesar' ? 'tool-compact' : ''}`}>
              {results.map((r) => (
                <li class={r.likely ? 'tool-likely' : ''}>
                  <div class="tool-text">
                    <span class="muted">{r.label}{r.likely && ' · wahrscheinlich'}</span>
                    <span class="tool-value">{r.value}</span>
                  </div>
                  <button class="icon-btn" aria-label={`${r.label} kopieren`} onClick={async () => setMessage((await copyText(r.value)) ? 'Kopiert.' : 'Kopieren nicht möglich.')}><Icon name="copy" size={20} /></button>
                  {code && <button class="icon-btn" aria-label={`${r.label} als Variable übernehmen`} onClick={() => setAdopt(r.value)}><Icon name="insert" size={20} /></button>}
                </li>
              ))}
            </ul>
          </>
        )}
        {tool === 'bearings' && <Bearings cache={cache} onMessage={setMessage} />}
        {tool === 'photo' && <PhotoCheck code={code} />}

        <p class="muted tool-more">
          Verfahren nicht dabei? Die App <a class="link" href="https://apps.apple.com/app/id1506766126" target="_blank" rel="noopener noreferrer">GC Wizard</a> kann noch viel mehr.
        </p>
      </main>
      {message && <div class="toast" role="status">{message}</div>}
      {adopt !== null && code && (
        <VariableDialog
          code={code}
          value={adopt}
          onClose={() => setAdopt(null)}
          onDone={(name) => {
            setAdopt(null);
            setMessage(`In Variable ${name} übernommen.`);
          }}
        />
      )}
    </div>
  );
}

/** Sechs Punkte zum Antippen, wie man sie auf dem Schild fühlt */
function BraillePad({ onAdd, onDelete }: { onAdd: (s: string) => void; onDelete: () => void }) {
  const [dots, setDots] = useState('');
  const toggle = (d: string) => setDots(dots.includes(d) ? dots.replace(d, '') : [...dots, d].sort().join(''));
  return (
    <div class="braille-pad">
      <div class="braille-dots">
        {['1', '4', '2', '5', '3', '6'].map((d) => (
          <button class={dots.includes(d) ? 'on' : ''} aria-pressed={dots.includes(d)} aria-label={`Punkt ${d}`} onClick={() => toggle(d)} />
        ))}
      </div>
      <div class="braille-side">
        <div class="braille-show">{dots ? `${brailleChar(dots)} = ${decodeBraille(dots) || 'Zahlzeichen'}` : 'Punkte antippen'}</div>
        <button
          class="secondary-btn"
          disabled={!dots}
          onClick={() => {
            onAdd(brailleChar(dots));
            setDots('');
          }}
        >
          Zeichen einfügen
        </button>
        <div class="braille-row">
          <button class="secondary-btn" onClick={() => onAdd('/')}>Leerzeichen</button>
          <button class="secondary-btn" onClick={onDelete} aria-label="Letztes Zeichen löschen"><Icon name="erase" size={22} /></button>
        </div>
      </div>
    </div>
  );
}

function PolybiosTable({ square }: { square: string }) {
  return (
    <table class="polybios">
      <tbody>
        <tr><th />{[1, 2, 3, 4, 5].map((n) => <th>{n}</th>)}</tr>
        {[0, 1, 2, 3, 4].map((r) => (
          <tr>
            <th>{r + 1}</th>
            {[...square.slice(r * 5, r * 5 + 5)].map((c) => <td>{c === 'I' ? 'I/J' : c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Schnittpunkt zweier Peilungen, dazu Richtung und Entfernung zwischen den Punkten */
function Bearings({ cache, onMessage }: { cache?: CacheSummary; onMessage: (m: string) => void }) {
  const position = usePosition();
  const pos = position.status === 'ok' ? position.pos : null;
  const [known, setKnown] = useState<{ label: string; at: LatLon }[]>([]);
  const [p, setP] = useState(['', '']);
  const [b, setB] = useState(['', '']);

  useEffect(() => {
    if (!cache) return;
    void getWaypoints(cache.code).then((w) =>
      setKnown([
        { label: 'Cache-Koordinaten', at: cache },
        ...w.flatMap((x) => (x.lat !== null && x.lon !== null ? [{ label: x.name, at: { lat: x.lat, lon: x.lon } }] : [])),
      ]),
    );
  }, [cache]);
  const choices = pos ? [...known, { label: 'Mein Standort', at: pos }] : known;

  const points = p.map(parseCoords);
  const angles = b.map((x) => (/^\s*\d+([.,]\d+)?\s*$/.test(x) ? Number(x.replace(',', '.')) : NaN));
  const both = points[0] && points[1];
  const ready = both && angles.every((a) => a >= 0 && a <= 360);
  const hit = ready ? intersection(points[0]!, angles[0], points[1]!, angles[1]) : null;
  const put = (list: string[], i: number, v: string) => list.map((x, k) => (k === i ? v : x));

  return (
    <div class="bearings">
      <p class="muted tool-hint">Schnittpunkt zweier Peilungen: von jedem Punkt aus die Richtung in Grad angeben.</p>
      {[0, 1].map((i) => (
        <div class="calc-card">
          <div class="calc-line">
            <b class="bearings-name">Punkt {i + 1}</b>
            {choices.length > 0 && (
              <select
                aria-label={`Punkt ${i + 1} auswählen`}
                value=""
                onChange={(e) => {
                  const c = choices[Number((e.target as HTMLSelectElement).value)];
                  if (c) setP(put(p, i, formatCoords(c.at.lat, c.at.lon)));
                  (e.target as HTMLSelectElement).value = '';
                }}
              >
                <option value="">auswählen …</option>
                {choices.map((c, k) => <option value={k}>{c.label}</option>)}
              </select>
            )}
          </div>
          <input class="field coords-input" value={p[i]} placeholder="N 50° 59.123 E 010° 01.456" aria-label={`Koordinaten Punkt ${i + 1}`} autocapitalize="characters" autocomplete="off" spellcheck={false} onInput={(e) => setP(put(p, i, (e.target as HTMLInputElement).value))} />
          {p[i].trim() && !points[i] && <p class="status-error coords-msg">Koordinaten nicht erkannt.</p>}
          <div class="coords-row">
            <span class="filter-label-wide">Richtung</span>
            <input class="field" inputMode="decimal" value={b[i]} placeholder="z. B. 245" aria-label={`Richtung von Punkt ${i + 1}`} onInput={(e) => setB(put(b, i, (e.target as HTMLInputElement).value))} />
            <span class="coords-unit">°</span>
          </div>
        </div>
      ))}
      {both && (
        <p class="muted">Von Punkt 1 zu Punkt 2: {formatDistance(distance(points[0]!, points[1]!))}, Richtung {bearing(points[0]!, points[1]!).toFixed(1).replace('.', ',')}°</p>
      )}
      {ready && !hit && <p class="status-error">Die Peilungen treffen sich nicht.</p>}
      {hit && (
        <div class="status">
          <p>Schnittpunkt: <b>{formatCoords(hit.lat, hit.lon)}</b></p>
          <p class="muted">{formatDistance(distance(points[0]!, hit))} von Punkt 1, {formatDistance(distance(points[1]!, hit))} von Punkt 2</p>
          <div class="calc-actions">
            <button class="text-btn" onClick={async () => onMessage((await copyText(formatCoords(hit.lat, hit.lon))) ? 'Kopiert.' : 'Kopieren nicht möglich.')}>Kopieren</button>
            {cache && (
              <button
                class="text-btn"
                onClick={async () => {
                  await saveOwnWaypoint(cache.code, { code: `EIGEN${Date.now().toString(36).toUpperCase()}`, name: 'Schnittpunkt', type: 'Reference Point', lat: hit.lat, lon: hit.lon, comment: `Peilungen ${b[0]}° und ${b[1]}°` });
                  onMessage('Wegpunkt „Schnittpunkt“ gespeichert.');
                }}
              >
                Als Wegpunkt
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
