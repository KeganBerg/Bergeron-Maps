import { useEffect, useRef, useState } from 'react';
import { useDismiss } from './useDismiss';
import { useMenuPlacement } from './useMenuPlacement';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A small pick-one list for tool bars, drawn by the app rather than the browser. A browser's own
 * list on a Mac opens on top of the box with the chosen item over it; this one always opens just
 * below its button, lined up with its left edge (above it near the bottom of the window), in the
 * same style as the app's other menus. Closes on a pick, a press elsewhere or Escape; arrow keys
 * move through the choices and Enter picks.
 */
export function DropdownSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  title,
  testId,
}: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  /** Read out by screen readers as the control's name. */
  label: string;
  title?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const wrap = useDismiss<HTMLDivElement>(open, () => {
    if (wrap.current?.contains(document.activeElement)) button.current?.focus();
    setOpen(false);
  });
  const place = useMenuPlacement(open, button, list);
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }, [open]);

  const pick = (v: T) => {
    setOpen(false);
    button.current?.focus();
    if (v !== value) onChange(v);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const all = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
  };

  return (
    <div className="dropdown" ref={wrap} onKeyDown={onKey}>
      <button
        ref={button}
        type="button"
        className="dropdown-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current.label}`}
        title={title}
        onClick={() => setOpen((o) => !o)}
        data-testid={testId}
        data-value={value}
      >
        <span>{current.label}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div className="menu dropdown-menu" role="listbox" aria-label={label} ref={list} style={place}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={o.value === value ? 'on' : undefined}
              onClick={() => pick(o.value)}
              data-testid={testId ? `${testId}-${o.value}` : undefined}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
