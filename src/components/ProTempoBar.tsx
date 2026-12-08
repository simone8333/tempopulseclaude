import React from 'react';

interface ProTempoBarProps {
  initialBpm: number;
  onInitialBpmChange: (bpm: number) => void;
  currentBpm: number;
}

const MIN_BPM = 30;
const MAX_BPM = 300;

export const ProTempoBar: React.FC<ProTempoBarProps> = ({
  initialBpm,
  onInitialBpmChange,
  currentBpm,
}) => {
  const sliderVars = {
    '--attr-min': String(MIN_BPM),
    '--attr-max': String(MAX_BPM),
    '--control-value': String(initialBpm),
  } as React.CSSProperties;

  return (
    <div className="w-full bg-white rounded-2xl border border-[#e5dfd3] p-3.5 shadow-[0_4px_16px_-4px_rgba(31,30,27,0.05)] select-none">
      <div className="flex items-center justify-between text-xs font-semibold text-[#6d695f] mb-1">
        <label
          htmlFor="constant-tempo-slider"
          className="text-[#1f1e1b] uppercase tracking-wider text-[11px] font-bold cursor-pointer"
        >
          TEMPO SLIDER
        </label>
        <span className="text-[#2e684c] font-black text-sm tabular-nums">
          {Math.round(currentBpm)} BPM
        </span>
      </div>

      <div className="relative flex items-center">
        <input
          id="constant-tempo-slider"
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={initialBpm}
          aria-valuetext={`${Math.round(currentBpm)} BPM`}
          onChange={(e) => onInitialBpmChange(Number(e.target.value))}
          style={sliderVars}
          className="tempo-slider"
        />
      </div>
    </div>
  );
};
