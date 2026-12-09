import { useCallback, useEffect, useState } from 'react';
import type { SoundKit } from '../utils/audioSamples';
import { SOUND_KITS } from '../utils/audioSamples';
import { MAX_BPM, MIN_BPM, RampEnd, RampMode, clampBpm } from '../utils/ramp';

export type NoteValue = 2 | 4 | 8 | 16;
export const NOTE_VALUES: NoteValue[] = [2, 4, 8, 16];

export interface Settings {
  kit: SoundKit;
  /** Steady tempo, and the FROM of the ramp. */
  tempo: number;
  beatsPerBar: number;
  noteValue: NoteValue;
  accents: boolean[];
  rampOn: boolean;
  rampTo: number;
  rampDuration: number;
  rampMode: RampMode;
  barsPerStep: number;
  rampEnd: RampEnd;
}

export const DEFAULT_SETTINGS: Settings = {
  kit: 'mechanical',
  tempo: 100,
  beatsPerBar: 4,
  noteValue: 4,
  accents: [true, false, false, false],
  rampOn: false,
  rampTo: 140,
  rampDuration: 180,
  rampMode: 'continuous',
  barsPerStep: 4,
  rampEnd: 'hold',
};

const STORAGE_KEY = 'tempopulse.settings.v1';

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback;

/** Makes any (possibly stored, possibly old) settings object valid. */
export function normalizeSettings(input: Partial<Settings>): Settings {
  const s = { ...DEFAULT_SETTINGS, ...input };
  const beatsPerBar = clampInt(s.beatsPerBar, 1, 32, 4);
  const tempo = clampBpm(typeof s.tempo === 'number' ? s.tempo : DEFAULT_SETTINGS.tempo);
  const accents = Array.from({ length: beatsPerBar }, (_, i) =>
    Array.isArray(s.accents) && typeof s.accents[i] === 'boolean' ? s.accents[i] : false
  );
  return {
    kit: SOUND_KITS.includes(s.kit) ? s.kit : DEFAULT_SETTINGS.kit,
    tempo,
    beatsPerBar,
    noteValue: NOTE_VALUES.includes(s.noteValue) ? s.noteValue : 4,
    accents,
    rampOn: Boolean(s.rampOn),
    rampTo: Math.max(tempo, clampBpm(typeof s.rampTo === 'number' ? s.rampTo : 140, MIN_BPM, MAX_BPM)),
    rampDuration: clampInt(s.rampDuration, 15, 600, 180),
    rampMode: s.rampMode === 'steps' ? 'steps' : 'continuous',
    barsPerStep: clampInt(s.barsPerStep, 1, 64, 4),
    rampEnd: s.rampEnd === 'stop' ? 'stop' : 'hold',
  };
}

export type SettingsPatch = Partial<Settings> | ((s: Settings) => Partial<Settings>);

/**
 * Applies a change. Turning the ramp on when there is nothing to ramp (END at or below START,
 * e.g. after tapping a faster tempo) gives it the default width instead of a flat line.
 */
export function applySettingsPatch(prev: Settings, patch: SettingsPatch): Settings {
  const p = typeof patch === 'function' ? patch(prev) : patch;
  const next = normalizeSettings({ ...prev, ...p });
  if (!prev.rampOn && next.rampOn && p.rampTo === undefined && next.rampTo <= next.tempo) {
    return { ...next, rampTo: clampBpm(next.tempo + DEFAULT_SETTINGS.rampTo - DEFAULT_SETTINGS.tempo) };
  }
  return next;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeSettings(JSON.parse(raw));
  } catch {
    // Private mode or corrupted value: start from defaults.
  }
  return DEFAULT_SETTINGS;
}

/** App settings, remembered between visits. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage full or unavailable: settings just won't persist.
    }
  }, [settings]);

  const update = useCallback((patch: SettingsPatch) => {
    setSettings((prev) => applySettingsPatch(prev, patch));
  }, []);

  return [settings, update] as const;
}
