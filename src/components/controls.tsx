import React, { useEffect, useId, useRef } from 'react';
import { CloseIcon, MinusIcon, PlusIcon } from './icons';

// Exit transitions for top-layer elements (Modern Web Guidance: animate-to-from-top-layer).
// Chromium animates the exit with `overlay` + discrete `display`; Safari and Firefox need the
// data-closing fallback, which keeps the dialog open until its transition has finished.
let displayTransition: boolean | undefined;
function canTransitionDisplay() {
  if (displayTransition !== undefined) return displayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  // Firefox parses allow-discrete without transitioning display (bug 1882408): probe it.
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  displayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return displayTransition;
}

const supportsTopLayerExit = () => Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();

async function closeTopLayer(dialog: HTMLDialogElement) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return; // opened again meanwhile
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

/**
 * Bottom sheet on the native modal <dialog>. It closes with the ×, Esc, the back gesture and a
 * tap outside (closedby="any", with a fallback where that is missing), always with its transition.
 */
export function Sheet({
  open,
  onClose,
  title,
  aside,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** The sheet's heading; it also names the dialog. */
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      dialog.removeAttribute('data-closing'); // reopened while closing
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      void closeTopLayer(dialog);
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Esc, back gesture and light dismiss are close requests: give them the exit transition too.
    const onCancel = (e: Event) => {
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    dialog.addEventListener('cancel', onCancel);

    // Light dismiss where <dialog closedby> is missing (Safari): press and release outside,
    // tested on the pointer position so a drag that ends on the backdrop does not close it.
    let removeFallback = () => {};
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const down = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const up = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) void closeTopLayer(dialog);
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', down);
      dialog.addEventListener('pointerup', up);
      removeFallback = () => {
        dialog.removeEventListener('pointerdown', down);
        dialog.removeEventListener('pointerup', up);
      };
    }
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      removeFallback();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as object)}
      onClose={onClose}
    >
      <div className="sheet-inner">
        <header className="sheet-head">
          <h1 id={titleId} className="sheet-title">
            {title}
          </h1>
          {aside}
          <button
            type="button"
            className="icon-btn"
            onClick={() => ref.current && void closeTopLayer(ref.current)}
            aria-label="Close"
          >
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
