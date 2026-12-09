import React from 'react';
import { NOTE_VALUES, NoteValue, Settings } from '../hooks/useSettings';
import { MAX_BPM, MIN_BPM, StepPlan, formatTime } from '../utils/ramp';
import { Segmented, Sheet, Stepper, Switch } from './controls';
import { Digits } from './Digits';
import { NoteGlyph } from './icons';
import { RangeBar } from './RangeBar';

type Update = (patch: Partial<Settings>) => void;

export function TimeSignatureSheet({
  open,
  onClose,
  settings,
  update,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: Update;
}) {
  const noteIndex = NOTE_VALUES.indexOf(settings.noteValue);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        <>
          <span className="visually-hidden">Time signature </span>
          <span className="ts-title">
            {settings.beatsPerBar}/{settings.noteValue}
          </span>
        </>
      }
    >
      <Stepper
        label="Beats"
        value={settings.beatsPerBar}
        min={1}
        max={32}
        onChange={(beatsPerBar) => update({ beatsPerBar })}
      />
      <Stepper
        label="Note"
        value={noteIndex}
        min={0}
        max={NOTE_VALUES.length - 1}
        display={<NoteGlyph value={settings.noteValue} className="note-lg" />}
        onChange={(i) => update({ noteValue: NOTE_VALUES[i] as NoteValue })}
      />
    </Sheet>
  );
}

/** A labelled range slider with the moss fill up to the thumb. */
function Slider({
  id,
  label,
  min,
  max,
  step = 1,
  value,
  valueText,
  onChange,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  valueText: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="slider-row">
      <label className="cap" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

const DURATION_PRESETS: [number, string][] = [
  [60, '1m'],
  [120, '2m'],
  [180, '3m'],
  [300, '5m'],
];
const STEP_PRESETS = [1, 2, 4, 8];

export function RampSheet({
  open,
  onClose,
  settings,
  update,
  plan,
  liveBpm,
  started,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: Update;
  plan: StepPlan;
  liveBpm: number;
  started: boolean;
}) {
  // Touching any ramp control means "I want a ramp".
  const set: Update = (patch) => update({ rampOn: true, ...patch });
  const steps = settings.rampMode === 'steps';
  const bars = settings.barsPerStep;
  const duration = steps ? plan.totalSeconds : settings.rampDuration;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ramp"
      aside={<Switch label="Ramp" on={settings.rampOn} onChange={(rampOn) => update({ rampOn })} />}
    >
      <div className="sheet-rows" data-off={!settings.rampOn}>
        <section className="block">
          <div className="block-head">
            <span className="cap">
              Start <Digits className="cap-value" value={settings.tempo} />
            </span>
            <span className="cap">
              End <Digits className="cap-value" value={settings.rampTo} />
            </span>
          </div>
          <RangeBar start={settings.tempo} end={settings.rampTo} current={liveBpm} showBall={started} />
          <Slider
            id="ramp-start"
            label="Start"
            min={MIN_BPM}
            max={MAX_BPM}
            value={settings.tempo}
            valueText={`${settings.tempo} BPM`}
            onChange={(tempo) => set({ tempo })}
          />
          <Slider
            id="ramp-end"
            label="End"
            min={MIN_BPM}
            max={MAX_BPM}
            value={settings.rampTo}
            valueText={`${settings.rampTo} BPM`}
            onChange={(rampTo) => set({ rampTo: Math.max(rampTo, settings.tempo) })}
          />
        </section>

        <Segmented
          label="Mode"
          value={settings.rampMode}
          options={[
            ['continuous', 'Gradual'],
            ['steps', 'Steps'],
          ]}
          onChange={(rampMode) => set({ rampMode })}
        />

        {steps && (
          <section className="block">
            <div className="block-head">
              <span className="cap">Step every</span>
              <span className="block-value">
                {bars} {bars === 1 ? 'bar' : 'bars'}
                {plan.bpms.length > 1 && <small> · +{Math.round(plan.increment)} bpm</small>}
              </span>
            </div>
            <div className="chips">
              <button
                type="button"
                onClick={() => set({ barsPerStep: Math.max(1, bars - 1) })}
                disabled={bars <= 1}
                aria-label="One bar less"
              >
                −1
              </button>
              {STEP_PRESETS.map((m) => (
                <button key={m} type="button" aria-pressed={bars === m} onClick={() => set({ barsPerStep: m })}>
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={() => set({ barsPerStep: Math.min(64, bars + 1) })}
                disabled={bars >= 64}
                aria-label="One bar more"
              >
                +1
              </button>
            </div>
          </section>
        )}

        <section className="block">
          <div className="block-head">
            <label className="cap" htmlFor="ramp-duration">
              Duration
            </label>
            <Digits className="block-value" value={formatTime(duration)} />
          </div>
          <input
            id="ramp-duration"
            className="slider"
            type="range"
            min={15}
            max={600}
            step={15}
            value={settings.rampDuration}
            aria-valuetext={formatTime(duration)}
            onChange={(e) => set({ rampDuration: Number(e.target.value) })}
            style={{ '--fill': `${((settings.rampDuration - 15) / (600 - 15)) * 100}%` } as React.CSSProperties}
          />
          <div className="chips">
            {DURATION_PRESETS.map(([secs, label]) => (
              <button
                key={secs}
                type="button"
                aria-pressed={settings.rampDuration === secs}
                onClick={() => set({ rampDuration: secs })}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <Segmented
          label="Then"
          value={settings.rampEnd}
          options={[
            ['hold', 'Hold'],
            ['stop', 'Stop'],
          ]}
          onChange={(rampEnd) => set({ rampEnd })}
        />
      </div>
    </Sheet>
  );
}
