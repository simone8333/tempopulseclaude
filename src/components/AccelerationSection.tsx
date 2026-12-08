import React from 'react';
import { AccelMode } from '../hooks/useMetronome';
import { computeAccelerationBarGeometry, formatTime } from '../utils/tempoCalculator';

interface AccelerationSectionProps {
  accelerationEnabled: boolean;
  onToggleAcceleration: (enabled: boolean) => void;
  accelMode: AccelMode;
  onAccelModeChange: (mode: AccelMode) => void;
  durationSeconds: number;
  onDurationSecondsChange: (secs: number) => void;
  measuresPerStep: number;
  onMeasuresPerStepChange: (measures: number) => void;
  initialBpm: number;
  onInitialBpmChange: (bpm: number) => void;
  finalBpm: number;
  onFinalBpmChange: (bpm: number) => void;
  isPlaying: boolean;
  currentBpm: number;
}

const MIN_BPM = 30;
const MAX_BPM = 300;

export const AccelerationSection: React.FC<AccelerationSectionProps> = ({
  accelerationEnabled,
  onToggleAcceleration,
  accelMode,
  onAccelModeChange,
  durationSeconds,
  onDurationSecondsChange,
  measuresPerStep,
  onMeasuresPerStepChange,
  initialBpm,
  onInitialBpmChange,
  finalBpm,
  onFinalBpmChange,
  isPlaying,
  currentBpm,
}) => {
  const presets = [
    { label: '1m', secs: 60 },
    { label: '2m', secs: 120 },
    { label: '3m', secs: 180 },
    { label: '5m', secs: 300 },
  ];

  const { rangeLeftPct, rangeWidthPct, playheadPct } = computeAccelerationBarGeometry(
    initialBpm,
    finalBpm,
    currentBpm,
    MIN_BPM,
    MAX_BPM
  );

  const startSliderVars = {
    '--attr-min': String(MIN_BPM),
    '--attr-max': String(MAX_BPM),
    '--control-value': String(initialBpm),
  } as React.CSSProperties;

  const endSliderVars = {
    '--attr-min': String(MIN_BPM),
    '--attr-max': String(MAX_BPM),
    '--control-value': String(finalBpm),
  } as React.CSSProperties;

  const gradualDurationVars = {
    '--attr-min': '15',
    '--attr-max': '600',
    '--control-value': String(durationSeconds),
  } as React.CSSProperties;

  const steppedDurationVars = {
    '--attr-min': '30',
    '--attr-max': '600',
    '--control-value': String(durationSeconds),
  } as React.CSSProperties;

  return (
    <section
      aria-label="Tempo acceleration settings"
      className="w-full bg-white rounded-2xl border border-[#e5dfd3] p-3.5 shadow-[0_4px_16px_-4px_rgba(31,30,27,0.05)] select-none shrink-0"
    >
      {/* Header Row: Accessible Switch Control */}
      <button
        type="button"
        role="switch"
        aria-checked={accelerationEnabled}
        aria-expanded={accelerationEnabled}
        aria-controls="acceleration-panel"
        onClick={() => onToggleAcceleration(!accelerationEnabled)}
        className="w-full flex items-center justify-between min-h-[38px] px-1 py-0.5 rounded-xl cursor-pointer hover:bg-[#f8f5ee] active:bg-[#f0ebe0] transition-colors"
        aria-label="Acceleration mode"
      >
        <span className="text-xs font-bold tracking-wider text-[#1f1e1b] uppercase">
          ACCELERATION
        </span>

        {/* High-Contrast Switch Track & Thumb */}
        <span
          aria-hidden="true"
          className={`w-12 h-6.5 flex items-center rounded-full p-0.5 border transition-colors duration-150 ${
            accelerationEnabled ? 'bg-[#2e684c] border-[#2e684c]' : 'bg-[#e5e0d4] border-[#c8c1b2]'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full bg-white shadow-xs transform transition-transform duration-150 ${
              accelerationEnabled ? 'translate-x-5.5' : 'translate-x-0'
            }`}
          />
        </span>
      </button>

      {/* Smooth Collapsible Expanded Controls */}
      <div
        id="acceleration-panel"
        className="accel-collapse"
        data-open={accelerationEnabled}
        aria-hidden={!accelerationEnabled}
        inert={!accelerationEnabled}
      >
        <div className="accel-collapse-inner">
          <div className="mt-2.5 pt-2.5 border-t border-[#ede8de] space-y-2.5">
            {/* Start & End BPM Range Sliders */}
            <div className="bg-[#f6f3eb] p-3 rounded-xl border border-[#e5dfd3] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold px-0.5">
                <span className="text-[#1f1e1b] tabular-nums">
                  START: <strong className="text-[#2e684c] font-black">{initialBpm} BPM</strong>
                </span>
                <span className="text-[#1f1e1b] tabular-nums">
                  END: <strong className="text-[#1f1e1b] font-black">{finalBpm} BPM</strong>
                </span>
              </div>

              {/* Visual Range Progress Bar (unclipped wrapper for live playhead dot) */}
              <div
                aria-hidden="true"
                className="relative w-full h-4 flex items-center"
              >
                <div className="relative w-full h-2 bg-white rounded-full overflow-hidden border border-[#ded8cb]">
                  <div
                    className="absolute inset-y-0 bg-[#2e684c] rounded-full transition-all duration-150"
                    style={{
                      left: `${rangeLeftPct}%`,
                      width: `${rangeWidthPct}%`,
                    }}
                  />
                </div>
                {isPlaying && (
                  <div
                    data-testid="accel-playhead-dot"
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#1f1e1b] rounded-full border-2 border-white shadow-xs pointer-events-none"
                    style={{
                      left: `clamp(7px, ${playheadPct}%, calc(100% - 7px))`,
                    }}
                  />
                )}
              </div>

              {/* Start & End Sliders */}
              <div className="grid grid-cols-1 gap-1 pt-0.5">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="accel-start-bpm"
                    className="text-[11px] font-bold text-[#615c53] w-12 shrink-0 cursor-pointer"
                  >
                    START
                  </label>
                  <input
                    id="accel-start-bpm"
                    type="range"
                    min={MIN_BPM}
                    max={MAX_BPM}
                    value={initialBpm}
                    aria-valuetext={`${initialBpm} BPM`}
                    onChange={(e) => onInitialBpmChange(Number(e.target.value))}
                    style={startSliderVars}
                    className="tempo-slider flex-1"
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="accel-end-bpm"
                    className="text-[11px] font-bold text-[#615c53] w-12 shrink-0 cursor-pointer"
                  >
                    END
                  </label>
                  <input
                    id="accel-end-bpm"
                    type="range"
                    min={MIN_BPM}
                    max={MAX_BPM}
                    value={finalBpm}
                    aria-valuetext={`${finalBpm} BPM`}
                    onChange={(e) => onFinalBpmChange(Number(e.target.value))}
                    style={endSliderVars}
                    className="tempo-slider flex-1"
                  />
                </div>
              </div>
            </div>

            {/* Mode Switcher: GRADUAL vs STEPS */}
            <div
              role="group"
              aria-label="Acceleration mode type"
              className="grid grid-cols-2 gap-1.5 bg-[#f2efe6] p-1 rounded-xl border border-[#e5dfd3]"
            >
              <button
                type="button"
                onClick={() => onAccelModeChange('gradual')}
                aria-pressed={accelMode === 'gradual'}
                className={`min-h-[34px] py-1.5 text-xs font-bold rounded-lg transition-colors duration-150 cursor-pointer ${
                  accelMode === 'gradual'
                    ? 'bg-white text-[#1f1e1b] border border-[#e0dad0] shadow-xs'
                    : 'text-[#615c53] hover:text-[#1f1e1b]'
                }`}
                aria-label="Gradual mode"
              >
                GRADUAL
              </button>
              <button
                type="button"
                onClick={() => onAccelModeChange('stepped')}
                aria-pressed={accelMode === 'stepped'}
                className={`min-h-[34px] py-1.5 text-xs font-bold rounded-lg transition-colors duration-150 cursor-pointer ${
                  accelMode === 'stepped'
                    ? 'bg-white text-[#1f1e1b] border border-[#e0dad0] shadow-xs'
                    : 'text-[#615c53] hover:text-[#1f1e1b]'
                }`}
                aria-label="Steps mode"
              >
                STEPS
              </button>
            </div>

            {/* Mode 1: GRADUAL Parameters */}
            {accelMode === 'gradual' && (
              <div className="bg-[#f6f3eb] p-3 rounded-xl border border-[#e5dfd3] space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="accel-gradual-duration"
                    className="text-xs text-[#615c53] font-semibold cursor-pointer"
                  >
                    DURATION
                  </label>
                  <span className="text-xs font-black text-[#1f1e1b] tabular-nums">
                    {formatTime(durationSeconds)}
                  </span>
                </div>

                <input
                  id="accel-gradual-duration"
                  type="range"
                  min={15}
                  max={600}
                  step={15}
                  value={durationSeconds}
                  aria-valuetext={formatTime(durationSeconds)}
                  onChange={(e) => onDurationSecondsChange(Number(e.target.value))}
                  style={gradualDurationVars}
                  className="tempo-slider"
                />

                <div className="flex items-center gap-1.5">
                  {presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onDurationSecondsChange(preset.secs)}
                      aria-pressed={durationSeconds === preset.secs}
                      className={`flex-1 min-h-[32px] py-1 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer border ${
                        durationSeconds === preset.secs
                          ? 'bg-[#2e684c] text-white border-[#2e684c] shadow-xs'
                          : 'bg-white text-[#1f1e1b] border-[#ded8cb] hover:bg-[#ede8dc]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Mode 2: STEPS Parameters with -1, narrowed 1 2 4 8 presets, and +1 */}
            {accelMode === 'stepped' && (
              <div className="bg-[#f6f3eb] p-3 rounded-xl border border-[#e5dfd3] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#615c53] font-semibold">
                    STEP EVERY
                  </span>
                  <span className="text-xs font-black text-[#2e684c] tabular-nums">
                    {measuresPerStep} {measuresPerStep === 1 ? 'BAR' : 'BARS'}
                  </span>
                </div>

                {/* Step selector: -1 on left, 1 2 4 8 narrowed blocks, +1 on right */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onMeasuresPerStepChange(Math.max(1, measuresPerStep - 1))}
                    disabled={measuresPerStep <= 1}
                    className="min-h-[42px] min-w-[40px] sm:min-w-[44px] px-2.5 rounded-lg text-xs font-black border border-[#ded8cb] bg-white text-[#1f1e1b] hover:bg-[#ede8dc] active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shrink-0 shadow-2xs flex items-center justify-center"
                    aria-label="Decrease by 1 bar"
                  >
                    -1
                  </button>

                  <div className="grid grid-cols-4 gap-1.5 flex-1 min-w-0">
                    {[1, 2, 4, 8].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onMeasuresPerStepChange(m)}
                        aria-pressed={measuresPerStep === m}
                        className={`min-h-[42px] rounded-lg text-xs font-bold border transition-colors duration-150 cursor-pointer flex items-center justify-center ${
                          measuresPerStep === m
                            ? 'bg-[#2e684c] text-white border-[#2e684c] shadow-xs font-black'
                            : 'bg-white text-[#1f1e1b] border-[#ded8cb] hover:bg-[#ede8dc]'
                        }`}
                        aria-label={`${m} ${m === 1 ? 'bar' : 'bars'}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onMeasuresPerStepChange(Math.min(64, measuresPerStep + 1))}
                    disabled={measuresPerStep >= 64}
                    className="min-h-[42px] min-w-[40px] sm:min-w-[44px] px-2.5 rounded-lg text-xs font-black border border-[#ded8cb] bg-white text-[#1f1e1b] hover:bg-[#ede8dc] active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shrink-0 shadow-2xs flex items-center justify-center"
                    aria-label="Increase by 1 bar"
                  >
                    +1
                  </button>
                </div>

                <div className="pt-2 border-t border-[#ede8de]">
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="accel-stepped-duration"
                      className="text-xs text-[#615c53] font-semibold cursor-pointer"
                    >
                      DURATION
                    </label>
                    <span className="text-xs font-black text-[#1f1e1b] tabular-nums">
                      {formatTime(durationSeconds)}
                    </span>
                  </div>
                  <input
                    id="accel-stepped-duration"
                    type="range"
                    min={30}
                    max={600}
                    step={15}
                    value={durationSeconds}
                    aria-valuetext={formatTime(durationSeconds)}
                    onChange={(e) => onDurationSecondsChange(Number(e.target.value))}
                    style={steppedDurationVars}
                    className="tempo-slider"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
