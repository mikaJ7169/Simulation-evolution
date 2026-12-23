import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './Icon';

export function Panel({ title, icon, children, actions, defaultOpen = true, className = '' }: { title: string; icon?: IconName; children: ReactNode; actions?: ReactNode; defaultOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <button type="button" className="panel-title" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {icon && <Icon name={icon} size={16} />}
          <span>{title}</span>
          <Icon name="chevron" size={15} className={open ? 'chevron open' : 'chevron'} />
        </button>
        {actions && <div className="panel-actions">{actions}</div>}
      </div>
      {open && <div className="panel-content">{children}</div>}
    </section>
  );
}

export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, disabled = false, hint }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; disabled?: boolean; hint?: string }) {
  const id = useId();
  return (
    <label className={`slider-field ${disabled ? 'disabled' : ''}`} htmlFor={id} title={hint}>
      <span className="slider-label"><span>{label}</span><output>{Math.round(value * 10) / 10}</output></span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function Meter({ label, value, max = 100, color, text }: { label: string; value: number; max?: number; color?: string; text?: string }) {
  const ratio = Math.max(0, Math.min(1, value / max));
  return (
    <div className="meter-field">
      <div className="meter-label"><span>{label}</span><span>{text ?? `${Math.round(value)} / ${max}`}</span></div>
      <div className="meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
        <span style={{ width: `${ratio * 100}%`, background: color ?? (ratio > 0.8 ? '#df7b6d' : ratio > 0.55 ? '#e8b86d' : '#69b7a5') }} />
      </div>
    </div>
  );
}

export function Tabs({ value, onChange, items, label }: { value: string; onChange: (value: string) => void; items: { id: string; label: string; icon?: IconName }[]; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={value === item.id} className={value === item.id ? 'tab active' : 'tab'} onClick={() => onChange(item.id)}>
          {item.icon && <Icon name={item.icon} size={15} />}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon = 'info', title, children }: { icon?: IconName; title: string; children: ReactNode }) {
  return <div className="empty-state"><Icon name={icon} size={25} /><strong>{title}</strong><p>{children}</p></div>;
}

export function Badge({ children, color }: { children: ReactNode; color?: string }) {
  return <span className="badge" style={color ? { color, borderColor: color } : undefined}>{children}</span>;
}
