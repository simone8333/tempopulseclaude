import React, { useEffect, useRef } from 'react';
import { CloseIcon, MinusIcon, PlusIcon } from './icons';

/** Bottom sheet built on the native <dialog>: Esc, backdrop tap and the × close it. */
export function Sheet({
  open,
  onClose,
  label,
  title,
  aside,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-inner">
        <header className="sheet-head">
          <div className="sheet-title">{title}</div>
          {aside}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** − value + with press-and-hold repeat (faster after a second). */
export function Stepper({
  label,
  value,
  display,
  min,
  max,
  onChange,
  extra,
}: {
  label: string;
  value: number;
  display?: React.ReactNode;
  min: number;
  max: number;
  onChange: (v: number) => void;
  extra?: React.ReactNode;
}) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const hold = useRef<{ timeout?: number; interval?: number }>({});

  const stop = () => {
    window.clearTimeout(hold.current.timeout);
    window.clearInterval(hold.current.interval);
    hold.current = {};
  };
  useEffect(() => stop, []);

  const nudge = (delta: number) => {
    const next = Math.max(min, Math.min(max, valueRef.current + delta));
    if (next !== valueRef.current) onChangeRef.current(next);
  };

  const press = (dir: 1 | -1) => (e: React.PointerEvent) => {
    e.preventDefault();
    stop();
    nudge(dir);
    let repeats = 0;
    hold.current.timeout = window.setTimeout(() => {
      hold.current.interval = window.setInterval(() => {
        repeats += 1;
        nudge(dir * (repeats > 14 ? 5 : 1));
      }, 70);
    }, 380);
  };

  const button = (dir: 1 | -1) => (
    <button
      type="button"
      className="step-btn"
      aria-label={`${dir > 0 ? 'Increase' : 'Decrease'} ${label}`}
      disabled={dir > 0 ? value >= max : value <= min}
      onPointerDown={press(dir)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) nudge(dir); // keyboard
      }}
    >
      {dir > 0 ? <PlusIcon /> : <MinusIcon />}
    </button>
  );

  return (
    <div className="row">
      <span className="row-label">{label}</span>
      <div className="stepper">
        {button(-1)}
        <output className="step-value" aria-live="off">
          {display ?? value}
        </output>
        {button(1)}
      </div>
      {extra && <span className="row-extra">{extra}</span>}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  // Same shape as every other block in the sheets: caption on top, equal chips below.
  return (
    <section className="block">
      <div className="block-head">
        <span className="cap">{label}</span>
      </div>
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}
