import React from 'react';

export const MusicNoteIcon: React.FC<{
  type: 2 | 4 | 8 | 16;
  className?: string;
}> = ({ type, className = 'w-4 h-5' }) => {
  if (type === 2) {
    // Half note (minim): open note head with stem
    return (
      <svg viewBox="0 0 24 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="8" cy="22" rx="6" ry="4" transform="rotate(-20 8 22)" fill="none" />
        <line x1="13.5" y1="21" x2="13.5" y2="4" strokeWidth="2.2" stroke="currentColor" />
      </svg>
    );
  }

  if (type === 8) {
    // Eighth note (quaver): filled note head with stem and single flag
    return (
      <svg viewBox="0 0 24 32" className={className} fill="currentColor">
        <ellipse cx="8" cy="22" rx="6" ry="4" transform="rotate(-20 8 22)" />
        <line x1="13.5" y1="21" x2="13.5" y2="4" strokeWidth="2.4" stroke="currentColor" strokeLinecap="round" />
        <path d="M13.5 4 C 18 8, 19 14, 21 16 C 18.5 13, 15 11, 13.5 10 Z" />
      </svg>
    );
  }

  if (type === 16) {
    // Sixteenth note (semiquaver): filled note head with double flag
    return (
      <svg viewBox="0 0 24 32" className={className} fill="currentColor">
        <ellipse cx="8" cy="22" rx="6" ry="4" transform="rotate(-20 8 22)" />
        <line x1="13.5" y1="21" x2="13.5" y2="4" strokeWidth="2.4" stroke="currentColor" strokeLinecap="round" />
        <path d="M13.5 4 C 18 8, 19 13, 21 15 C 18.5 12, 15 10, 13.5 9 Z" />
        <path d="M13.5 10 C 18 14, 19 19, 21 21 C 18.5 18, 15 16, 13.5 15 Z" />
      </svg>
    );
  }

  // Default: Quarter note (crotchet): filled note head with stem
  return (
    <svg viewBox="0 0 24 32" className={className} fill="currentColor">
      <ellipse cx="8" cy="22" rx="6" ry="4" transform="rotate(-20 8 22)" />
      <line x1="13.5" y1="21" x2="13.5" y2="4" strokeWidth="2.4" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
};

export function getTempoItalianName(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 168) return 'Allegro';
  if (bpm < 200) return 'Vivace';
  return 'Presto';
}
