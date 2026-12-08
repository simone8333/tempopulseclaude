import React from 'react';
import { SoundKit } from '../utils/audioEngine';

interface HeaderProps {
  soundKit: SoundKit;
  onSoundKitChange: (kit: SoundKit) => void;
}

const KITS: { id: SoundKit; label: string; aria: string }[] = [
  { id: 'mechanical', label: 'Mech', aria: 'Mechanical metronome (vintage wooden pendulum with bell)' },
  { id: 'korg', label: 'Korg', aria: 'Classic 90s digital electronic metronome' },
  { id: 'woodblock', label: 'Wood', aria: 'Acoustic woodblock' },
  { id: 'stick', label: 'Stick', aria: 'Drum stick cross-stick (phone speaker optimized)' },
  { id: 'clave', label: 'Clave', aria: 'Cuban rosewood clave' },
];

export const Header: React.FC<HeaderProps> = ({
  soundKit,
  onSoundKitChange,
}) => {
  return (
    <header className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/90 backdrop-blur-xs border border-[#e5dfd3] shadow-[0_2px_8px_-2px_rgba(31,30,27,0.04)] text-[#1f1e1b] select-none">
      {/* Brand Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="w-2 h-2 rounded-full bg-[#2e684c]" aria-hidden="true" />
        <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#1f1e1b]">
          TempoPulse
        </h1>
      </div>

      {/* Sound Kit Selector: 5 Authentic Instrument Kits */}
      <div
        role="group"
        aria-label="Sound kit selection"
        className="flex items-center p-0.5 rounded-xl bg-[#f2efe6] border border-[#e5dfd3] text-xs font-semibold overflow-x-auto"
      >
        {KITS.map((kit) => {
          const isSelected = soundKit === kit.id;
          return (
            <button
              key={kit.id}
              type="button"
              onClick={() => onSoundKitChange(kit.id)}
              aria-pressed={isSelected}
              aria-label={kit.aria}
              className={`min-h-[30px] px-2 sm:px-2.5 py-1 rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 text-[11px] sm:text-xs ${
                isSelected
                  ? 'bg-[#2e684c] text-white shadow-xs font-bold'
                  : 'text-[#615c53] hover:text-[#1f1e1b]'
              }`}
            >
              {kit.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
