/**
 * Tempo math for TempoPulse. Pure functions, no React, no Web Audio: easy to test.
 *
 * A ramp goes from `from` to `to` BPM in about `durationSec` seconds, in one of two ways:
 * - continuous: the tempo rises linearly, beat after beat;
 * - steps: the tempo stays fixed for `barsPerStep` bars, then jumps to the next whole BPM value.
 * Both modes land exactly on `to`; afterwards the metronome holds `to` or stops.
 */

export const MIN_BPM = 30;
export const MAX_BPM = 300;

export type RampMode = 'continuous' | 'steps';
export type RampEnd = 'hold' | 'stop';

export interface RampSettings {
  from: number;
  to: number;
  durationSec: number;
  mode: RampMode;
  barsPerStep: number;
  end: RampEnd;
}

export function clampBpm(bpm: number, min: number = MIN_BPM, max: number = MAX_BPM): number {
  if (!Number.isFinite(bpm)) return min;
  return Math.max(min, Math.min(max, Math.round(bpm)));
}

/** Seconds per beat at a given BPM. */
export function beatDuration(bpm: number): number {
  return bpm > 0 ? 60 / bpm : 1;
}

/** Tempo of a continuous ramp at ramp time `s` (seconds since the ramp started). */
export function continuousBpmAt(s: number, from: number, to: number, durationSec: number): number {
  if (durationSec <= 0 || s >= durationSec) return to;
  if (s <= 0) return from;
  return from + ((to - from) * s) / durationSec;
}

/**
 * Exact length of the beat that starts at ramp time `tau` in a continuous ramp.
 * The tempo B(s) rises linearly, so one beat is the Δ for which ∫ B(s)/60 ds over [tau, tau+Δ] = 1.
 * Past the end of the ramp the tempo holds at `to`.
 */
export function continuousBeatInterval(tau: number, from: number, to: number, durationSec: number): number {
  if (durationSec <= 0 || tau >= durationSec) return 60 / to;
  if (to === from) return 60 / from;

  const rate = (to - from) / durationSec; // BPM per second
  const bpmNow = from + rate * Math.max(0, tau);
  const beatsLeftInRamp = (((bpmNow + to) / 2) * (durationSec - tau)) / 60;

  if (beatsLeftInRamp >= 1) {
    // Root of (rate/2)Δ² + bpmNow·Δ − 60 = 0, written without cancellation for small rates.
    return 120 / (bpmNow + Math.sqrt(bpmNow * bpmNow + 120 * rate));
  }
  // The beat crosses the end of the ramp: finish the ramp, then the rest at `to`.
  return durationSec - tau + ((1 - beatsLeftInRamp) * 60) / to;
}

export interface StepPlan {
  /** Whole-number tempo of each step; the first is `from`, the last is `to`. */
  bpms: number[];
  /** Seconds each step lasts (barsPerStep bars at that step's tempo). */
  stepSeconds: number[];
  totalSeconds: number;
  /** Average BPM added per step, for display. */
  increment: number;
}

/**
 * Plans a stepped ramp: evenly spaced whole-number tempos from `from` to `to`,
 * choosing how many steps so the total time is as close as possible to `durationSec`.
 */
export function computeStepPlan(
  from: number,
  to: number,
  beatsPerBar: number,
  barsPerStep: number,
  durationSec: number,
  /**
   * Fit the number of steps as if the ramp started here (same width). A running ramp keeps its
   * step count when the dial moves it: every step just shifts by the same BPM.
   */
  fitFrom: number = from
): StepPlan {
  const start = Math.round(from);
  const end = Math.round(to);
  const barSeconds = (bpm: number) => (barsPerStep * beatsPerBar * 60) / bpm;

  if (end <= start) {
    const s = barSeconds(start);
    return { bpms: [start], stepSeconds: [s], totalSeconds: s, increment: 0 };
  }

  const build = (steps: number) => {
    const bpms = Array.from({ length: steps }, (_, i) =>
      Math.round(start + ((end - start) * i) / (steps - 1))
    );
    const stepSeconds = bpms.map(barSeconds);
    const totalSeconds = stepSeconds.reduce((a, b) => a + b, 0);
    return { bpms, stepSeconds, totalSeconds, increment: (end - start) / (steps - 1) };
  };

  if (Math.round(fitFrom) !== start) {
    const shift = Math.round(fitFrom) - start;
    const fitted = computeStepPlan(start + shift, end + shift, beatsPerBar, barsPerStep, durationSec);
    return build(fitted.bpms.length);
  }

  // More steps always means more time, so walk up until we pass the target.
  const maxSteps = end - start + 1; // at least 1 BPM per step
  let best = build(2);
  for (let steps = 3; steps <= maxSteps; steps++) {
    const plan = build(steps);
    if (Math.abs(plan.totalSeconds - durationSec) < Math.abs(best.totalSeconds - durationSec)) {
      best = plan;
    }
    if (plan.totalSeconds >= durationSec) break;
  }
  return best;
}

/** Total length of a ramp in seconds (steps: the real planned time). */
export function rampTotalSeconds(ramp: RampSettings, beatsPerBar: number): number {
  if (ramp.mode === 'steps') {
    return computeStepPlan(ramp.from, ramp.to, beatsPerBar, ramp.barsPerStep, ramp.durationSec).totalSeconds;
  }
  return ramp.durationSec;
}

export interface RangeGeometry {
  /** Left edge of the START→END segment, % of the 30–300 scale. */
  left: number;
  /** Width of the segment (never thinner than 3%, so it stays visible). */
  width: number;
  /** Where the current tempo sits on the scale, %. */
  ball: number;
}

/** Geometry of the START/END range bar and its moving ball, clamped inside the track. */
export function rangeGeometry(
  start: number,
  end: number,
  current: number,
  min: number = MIN_BPM,
  max: number = MAX_BPM
): RangeGeometry {
  const span = Math.max(1, max - min);
  const pct = (bpm: number) => Math.min(100, Math.max(0, ((bpm - min) / span) * 100));
  const startPct = pct(start);
  const endPct = Math.max(startPct, pct(end));
  const width = Math.max(3, endPct - startPct);
  return { left: Math.min(100 - width, startPct), width, ball: pct(current) };
}

/** Formats seconds as m:ss. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Tap tempo: averages the intervals of the taps inside the last `windowMs`.
 * Returns null until there are two taps close enough together.
 */
export function calculateTapTempoBpm(
  taps: number[],
  windowMs: number = 3000
): { bpm: number | null; recentTaps: number[] } {
  if (taps.length === 0) return { bpm: null, recentTaps: [] };
  const latest = taps[taps.length - 1];
  const recentTaps = taps.filter((t) => latest - t < windowMs);
  if (recentTaps.length < 2) return { bpm: null, recentTaps };

  const avgInterval = (recentTaps[recentTaps.length - 1] - recentTaps[0]) / (recentTaps.length - 1);
  if (avgInterval <= 0) return { bpm: null, recentTaps };
  return { bpm: clampBpm(60000 / avgInterval), recentTaps };
}
