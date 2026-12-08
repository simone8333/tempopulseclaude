import React from 'react';
import { NOTE_VALUES, NoteValue, Settings } from '../hooks/useSettings';
import { MAX_BPM, MIN_BPM, StepPlan, formatTime } from '../utils/ramp';
import { Segmented, Sheet, Stepper, Switch } from './controls';
import { NoteGlyph } from './icons';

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
      label="Time signature"
      title={
        <span className="ts-title">
          {settings.beatsPerBar}/{settings.noteValue}
        </span>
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

export function RampSheet({
  open,
  onClose,
  settings,
  update,
  plan,
}: {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  update: Update;
  plan: StepPlan;
}) {
  // Touching any ramp control means "I want a ramp".
  const set: Update = (patch) => update({ rampOn: true, ...patch });
  const steps = settings.rampMode === 'steps';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label="Ramp"
      title="Ramp"
      aside={<Switch label="Ramp" on={settings.rampOn} onChange={(rampOn) => update({ rampOn })} />}
    >
      <div className="sheet-rows" data-off={!settings.rampOn}>
        <Segmented
          label="Mode"
          value={settings.rampMode}
          options={[
            ['continuous', 'Continuous'],
            ['steps', 'Steps'],
          ]}
          onChange={(rampMode) => set({ rampMode })}
        />
        <Stepper label="From" value={settings.tempo} min={MIN_BPM} max={MAX_BPM} onChange={(tempo) => set({ tempo })} />
        <Stepper
          label="To"
          value={settings.rampTo}
          min={settings.tempo}
          max={MAX_BPM}
          onChange={(rampTo) => set({ rampTo })}
        />
        <div className="row">
          <label className="row-label" htmlFor="ramp-duration">
            Duration
          </label>
          <input
            id="ramp-duration"
            className="slider"
            type="range"
            min={15}
            max={600}
            step={15}
            value={settings.rampDuration}
            aria-valuetext={formatTime(settings.rampDuration)}
            onChange={(e) => set({ rampDuration: Number(e.target.value) })}
            style={{ '--fill': `${((settings.rampDuration - 15) / (600 - 15)) * 100}%` } as React.CSSProperties}
          />
          <output className="row-extra time">{formatTime(steps ? plan.totalSeconds : settings.rampDuration)}</output>
        </div>
        {steps && (
          <Stepper
            label="Every"
            value={settings.barsPerStep}
            min={1}
            max={16}
            display={`${settings.barsPerStep} ${settings.barsPerStep === 1 ? 'bar' : 'bars'}`}
            onChange={(barsPerStep) => set({ barsPerStep })}
            extra={plan.bpms.length > 1 ? `+${Math.round(plan.increment)} bpm` : undefined}
          />
        )}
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
