import { useState } from 'preact/hooks';
import { copyText } from '../clipboard';
import { formatCoords, formatDecimal, formatDms } from '../format';
import type { LatLon } from '../geo';
import { formatUtm } from '../utm';
import { Icon } from '../icons/Icon';
import { Dialog } from './Dialog';

/** Eine Koordinate in allen Schreibweisen, antippen kopiert. */
export function CoordsFormats({ at, title = 'Koordinaten', onClose }: { at: LatLon; title?: string; onClose: () => void }) {
  const [copied, setCopied] = useState('');
  const rows = [
    ['Grad, Minuten', formatCoords(at.lat, at.lon)],
    ['Dezimalgrad', formatDecimal(at.lat, at.lon)],
    ['Grad, Minuten, Sekunden', formatDms(at.lat, at.lon)],
    ['UTM', formatUtm(at)],
  ].filter(([, v]) => v);
  return (
    <Dialog title={title} onClose={onClose} actions={<button class="text-btn" onClick={onClose}>Schließen</button>}>
      <div class="choices">
        {rows.map(([label, value]) => (
          <button class="choice" onClick={async () => setCopied((await copyText(value)) ? value : '')} aria-label={`${label} kopieren`}>
            <span class="choice-main">
              <span class="muted choice-small">{label}</span>
              {value}
            </span>
            <Icon name={copied === value ? 'check' : 'copy'} size={20} />
          </button>
        ))}
      </div>
    </Dialog>
  );
}
