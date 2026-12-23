import { useEffect, useState } from 'preact/hooks';
import { Icon, type IconName } from '../icons/Icon';

export interface MenuItem {
  icon?: IconName;
  label: string;
  onClick?: () => void;
  /** Link statt Aktion (öffnet außerhalb der App) */
  href?: string;
  items?: (MenuItem | false | null | undefined)[];
  disabled?: boolean;
  danger?: boolean;
}

export type MenuItems = (MenuItem | false | null | undefined)[];

interface Props {
  items: MenuItems;
  icon?: IconName;
  label?: string;
}

/** Symbol in der Kopfleiste, das ein Menü mit weiteren Aktionen öffnet (wie ⋮ in c:geo). */
export function MenuButton({ items, icon = 'dots', label = 'Weitere Aktionen' }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class={`icon-btn ${icon === 'dots' ? 'icon-btn-dots' : ''}`} onClick={() => setOpen(true)} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}>
        <Icon name={icon} />
      </button>
      {open && <Popup items={items} label={label} onClose={() => setOpen(false)} />}
    </>
  );
}

function Popup({ items, label, onClose }: { items: MenuItems; label: string; onClose: () => void }) {
  const [sub, setSub] = useState<MenuItem | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const shown = ((sub ? sub.items : items) ?? []).filter((i): i is MenuItem => !!i);
  return (
    <div class="menu-backdrop" onClick={onClose}>
      <div class="menu" role="menu" aria-label={sub?.label ?? label} onClick={(e) => e.stopPropagation()}>
        {sub && (
          <button class="menu-item menu-head" onClick={() => setSub(null)}>
            <Icon name="back" />
            <span>{sub.label}</span>
          </button>
        )}
        {shown.map((i) => {
          const body = (
            <>
              {i.icon ? <Icon name={i.icon} /> : <span class="menu-noicon" />}
              <span>{i.label}</span>
              {i.items && <Icon name="right" size={18} />}
            </>
          );
          const cls = `menu-item ${i.danger ? 'danger' : ''}`;
          if (i.href) {
            return (
              <a class={cls} role="menuitem" href={i.href} target="_blank" rel="noopener noreferrer" onClick={onClose}>
                {body}
              </a>
            );
          }
          return (
            <button
              class={cls}
              role="menuitem"
              disabled={i.disabled}
              onClick={() => {
                if (i.items) {
                  setSub(i);
                  return;
                }
                onClose();
                i.onClick?.();
              }}
            >
              {body}
            </button>
          );
        })}
      </div>
    </div>
  );
}
