import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { MusicNoteIcon } from './MusicNoteIcon';

interface ProDisplayProps {
  currentBpm: number;
  numerator: number;
  denominator: number;
  beatAccents: boolean[];
  onToggleAccent: (beatIndex: number) => void;
  onPreviewSound: (isAccent: boolean) => void;
  activeBeat: number; // 0-indexed, -1 if inactive
  isPlaying: boolean;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}

export const ProDisplay: React.FC<ProDisplayProps> = ({
  currentBpm,
  numerator,
  denominator,
  beatAccents,
  onToggleAccent,
  onPreviewSound,
  activeBeat,
  isPlaying,
  drawerOpen,
  onToggleDrawer,
}) => {
  const handleBeatClick = (index: number) => {
    const nextAccent = !beatAccents[index];
    onToggleAccent(index);
    if (!isPlaying) {
      onPreviewSound(nextAccent);
    }
  };

  const roundedBpm = Math.round(currentBpm);

  return (
    <div className="relative w-full bg-white rounded-2xl border border-[#e5dfd3] shadow-[0_4px_16px_-4px_rgba(31,30,27,0.05)] p-3.5 sm:p-4 select-none flex flex-col gap-2.5 sm:gap-3">
      {/* Top Labels Bar */}
      <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#6d695f] uppercase px-0.5">
        <span>TEMPO</span>

        {/* T.S. Modal trigger button */}
        <button
          type="button"
          onClick={onToggleDrawer}
          className={`min-h-[30px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer border ${
            drawerOpen
              ? 'bg-[#2e684c] text-white border-[#2e684c] shadow-xs'
              : 'bg-[#f4f1e8] hover:bg-[#eae5d8] text-[#1f1e1b] border-[#e2dcd0]'
          }`}
          aria-label="Time signature settings"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
        >
          <span>T.S.</span>
          {drawerOpen ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>

        <span>SUB DIV.</span>
      </div>

      {/* Main Info Values Row */}
      <div className="flex items-center justify-between px-1">
        {/* BPM reading with note icon */}
        <div className="flex items-baseline gap-2.5">
          <MusicNoteIcon
            type={denominator as 2 | 4 | 8 | 16}
            className="w-4 h-5 text-[#1f1e1b] self-center shrink-0 opacity-80"
          />
          <span className="text-4xl sm:text-5xl font-black text-[#1f1e1b] tracking-tight tabular-nums">
            {roundedBpm}
          </span>
          <span className="text-xs font-bold text-[#6d695f] uppercase tracking-wider">
            BPM
          </span>
        </div>

        {/* Time Signature Indicator & Sub Div note icon */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleDrawer}
            className="min-h-[36px] px-1.5 rounded-lg text-xl sm:text-2xl font-black text-[#1f1e1b] hover:text-[#2e684c] transition-colors cursor-pointer tabular-nums"
            aria-label={`Time signature: ${numerator}/${denominator}`}
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
          >
            {numerator}/{denominator}
          </button>
          <MusicNoteIcon
            type={denominator as 2 | 4 | 8 | 16}
            className="w-5 h-6 text-[#1f1e1b] opacity-80"
          />
        </div>
      </div>

      {/* Beat Rectangular Level Meters */}
      <div
        role="group"
        aria-label="Beat accents"
        className="flex items-end justify-center gap-2 h-14 sm:h-16 px-0.5 pt-2 border-t border-[#ede8de]"
      >
        {Array.from({ length: numerator }).map((_, index) => {
          const isAccent = beatAccents[index] ?? false;
          const isActive = isPlaying && activeBeat === index;

          return (
            <button
              key={index}
              type="button"
              onClick={() => handleBeatClick(index)}
              aria-pressed={isAccent}
              className={`relative flex-1 max-w-[64px] h-full rounded-xl border flex flex-col justify-end p-1 transition-colors duration-100 overflow-hidden cursor-pointer ${
                isActive
                  ? 'bg-[#eaf3ec] border-[#7cb08f] ring-2 ring-[#2e684c]/20'
                  : 'bg-[#f5f2ea] hover:bg-[#ede8dc] border-[#e2ddd1]'
              }`}
              aria-label={`Beat ${index + 1}: ${isAccent ? 'Accent (full)' : 'Normal (half)'}`}
            >
              {/* Vertical Level Bar: Full (Accent) vs Half (Normal) */}
              <div
                className={`w-full rounded-lg transition-all duration-100 ${
                  isAccent ? 'h-full' : 'h-1/2'
                } ${
                  isActive
                    ? 'bg-[#256b46] shadow-xs'
                    : isAccent
                    ? 'bg-[#3b7556]'
                    : 'bg-[#8faea0]'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
