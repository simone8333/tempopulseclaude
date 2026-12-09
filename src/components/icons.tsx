import React from 'react';
import type { NoteValue } from '../hooks/useSettings';

type IconProps = { className?: string };

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const PlayIcon = ({ className }: IconProps) => (
  <svg {...base} className={className} strokeWidth={0} fill="currentColor">
    <path d="M8.5 5.6c0-.8.9-1.3 1.6-.9l9 5.9c.6.4.6 1.4 0 1.8l-9 5.9c-.7.4-1.6-.1-1.6-.9z" />
  </svg>
);

export const PauseIcon = ({ className }: IconProps) => (
  <svg {...base} className={className} strokeWidth={0} fill="currentColor">
    <rect x="6.5" y="5" width="3.8" height="14" rx="1.4" />
    <rect x="13.7" y="5" width="3.8" height="14" rx="1.4" />
  </svg>
);

export const StopIcon = ({ className }: IconProps) => (
  <svg {...base} className={className} strokeWidth={0} fill="currentColor">
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </svg>
);

export const ResetIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
    <path d="M4.5 4.5v3.4h3.4" />
  </svg>
);

/** A tempo line rising from low to high. */
export const RampIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M3.5 18.5c5 0 8-1.5 10.5-5.5s3.5-7 6.5-7.5" />
    <circle cx="20.5" cy="5.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

export const CloseIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </svg>
);

export const MinusIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M6 12h12" />
  </svg>
);

export const PlusIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M6 12h12M12 6v12" />
  </svg>
);

/** Note symbol for the beat unit: half, quarter, eighth or sixteenth note. */
export const NoteGlyph = ({ value, className }: IconProps & { value: NoteValue }) => {
  const head = <ellipse cx="8" cy="22" rx="5.6" ry="3.8" transform="rotate(-20 8 22)" />;
  const stem = <line x1="13.1" y1="21" x2="13.1" y2="4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />;
  if (value === 2) {
    return (
      <svg viewBox="0 0 24 32" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        {head}
        {stem}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 32" className={className} aria-hidden="true" fill="currentColor">
      {head}
      {stem}
      {value >= 8 && <path d="M13.1 4c4 3 5 7 6.6 9.5-2.1-2.4-4.6-3.6-6.6-4z" />}
      {value === 16 && <path d="M13.1 9.6c4 3 5 7 6.6 9.5-2.1-2.4-4.6-3.6-6.6-4z" />}
    </svg>
  );
};
