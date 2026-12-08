import React from 'react';

/**
 * Zen Kaku Gothic New has proportional figures ("1" is narrower than "8"), so a changing number
 * would change width and shift what is around it. Each digit gets a cell of the same width.
 */
export function Digits({ value, className }: { value: string | number; className?: string }) {
  return (
    <span className={className}>
      {String(value)
        .split('')
        .map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={i} className="dg">
              {ch}
            </span>
          ) : (
            <span key={i}>{ch}</span>
          )
        )}
    </span>
  );
}
