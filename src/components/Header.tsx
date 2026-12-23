import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../icons/Icon';

interface Props {
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  /** Symbol vor dem Titel, z. B. der Cache-Typ */
  icon?: ComponentChildren;
  onBack?: () => void;
  actions?: ComponentChildren;
}

/** Kopfleiste im Stil von c:geo: Zurück, Symbol, Titel mit Untertitel, Aktionen als Symbole. */
export function Header({ title, subtitle, icon, onBack, actions }: Props) {
  return (
    <header class={`header ${onBack ? 'header-back' : ''}`}>
      {onBack && <IconButton icon="back" label="Zurück" onClick={onBack} />}
      {icon && <div class="header-icon">{icon}</div>}
      <div class="header-titles">
        <h1 class="header-title">{title}</h1>
        {subtitle && <div class="header-subtitle">{subtitle}</div>}
      </div>
      <div class="header-actions">{actions}</div>
    </header>
  );
}

interface ButtonProps {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}

export function IconButton({ icon, label, onClick, active, disabled }: ButtonProps) {
  return (
    <button class={`icon-btn ${active ? 'icon-btn-active' : ''}`} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  );
}
