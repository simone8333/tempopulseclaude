/**
 * Core mathematical models for metronome timing and acceleration.
 * Pure logic decoupled from React for rigorous testing.
 */

export interface StepAccelerationPlan {
  totalSteps: number;
  bpmPerStep: number; // May have decimal precision
  steps: Array<{
    stepIndex: number;
    bpm: number;
    measures: number;
    durationSeconds: number;
  }>;
  totalDurationSeconds: number;
  targetDurationSeconds: number;
  lastIntervalShortened: boolean;
  actualDurationSeconds: number;
}

/**
 * Calculates the exact duration in seconds for one beat at a given BPM.
 * In this metronome, 1 click = 1 beat (the denominator unit).
 */
export function getBeatDuration(bpm: number): number {
  if (bpm <= 0) return 1;
  return 60 / bpm;
}

/**
 * Calculates the exact duration in seconds for a measure of `numerator` beats at a given BPM.
 */
export function getMeasureDuration(bpm: number, numerator: number): number {
  return numerator * getBeatDuration(bpm);
}

/**
 * Calculates gradual acceleration progression:
 * Given B0, B1, and total duration T (seconds).
 * At time t (0 <= t <= T), returns the instantaneous BPM.
 */
export function getGradualBpmAtTime(
  t: number,
  startBpm: number,
  endBpm: number,
  durationSeconds: number
): number {
  if (durationSeconds <= 0 || startBpm >= endBpm) {
    return Math.max(startBpm, endBpm);
  }
  const clampedT = Math.max(0, Math.min(t, durationSeconds));
  const progress = clampedT / durationSeconds;
  return startBpm + (endBpm - startBpm) * progress;
}

/**
 * Analytical timestamp for beat `k` (0-indexed) in gradual acceleration.
 * Phase phi(t) = integral_0^t (B(tau)/60) dtau
 * beat k occurs when phi(t_k) = k.
 */
export function getGradualBeatTimestamp(
  k: number,
  startBpm: number,
  endBpm: number,
  durationSeconds: number
): number {
  if (k <= 0) return 0;
  if (startBpm === endBpm || durationSeconds <= 0) {
    return (60 * k) / startBpm;
  }

  const deltaBpm = endBpm - startBpm;
  const a = deltaBpm / (2 * durationSeconds);
  const b = startBpm;
  const c = -60 * k;

  // Quadratic equation: a * t^2 + b * t + c = 0
  // t = (-b + sqrt(b^2 - 4ac)) / (2a)
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    // Beyond duration, progresses at endBpm
    const totalBeatsInAcceleration = (startBpm + endBpm) * durationSeconds / 120;
    const remainingBeats = k - totalBeatsInAcceleration;
    return durationSeconds + (60 * remainingBeats) / endBpm;
  }

  const t = (-b + Math.sqrt(discriminant)) / (2 * a);
  if (t <= durationSeconds) {
    return t;
  }

  // After durationSeconds has elapsed, tempo is locked at endBpm
  const beatsAtEnd = (startBpm + endBpm) * durationSeconds / 120;
  const extraBeats = k - beatsAtEnd;
  return durationSeconds + (60 * extraBeats) / endBpm;
}

/**
 * Calculates the stepped acceleration plan ("A scatti").
 *
 * Rules:
 * - User selects measuresPerStep (from 1 to 12).
 * - User sets targetDurationSeconds.
 * - Start BPM and End BPM.
 * - Numerator = beats per measure.
 *
 * The app calculates how many BPM to increase at each step to reach final BPM in time.
 * If target duration does not match a complete interval, shortens only the last interval.
 */
export function computeSteppedAccelerationPlan(
  startBpm: number,
  endBpm: number,
  numerator: number,
  measuresPerStep: number,
  targetDurationSeconds: number
): StepAccelerationPlan {
  if (startBpm >= endBpm || targetDurationSeconds <= 0) {
    return {
      totalSteps: 1,
      bpmPerStep: 0,
      steps: [
        {
          stepIndex: 0,
          bpm: startBpm,
          measures: measuresPerStep,
          durationSeconds: targetDurationSeconds,
        },
      ],
      totalDurationSeconds: targetDurationSeconds,
      targetDurationSeconds,
      lastIntervalShortened: false,
      actualDurationSeconds: targetDurationSeconds,
    };
  }

  // Average BPM is roughly (startBpm + endBpm) / 2
  // Let's estimate how many steps N_steps can fit in targetDurationSeconds.
  // Each step s (from 0 to S-1) has tempo: bpm(s) = startBpm + s * (deltaBpm / S).
  // Duration of step s for `measuresPerStep` full measures:
  // D(s) = measuresPerStep * numerator * (60 / bpm(s))
  // We want sum_{s=0}^{S-1} D(s) ~= targetDurationSeconds.

  const deltaBpm = endBpm - startBpm;
  const beatsPerStepNormal = measuresPerStep * numerator;

  // Let's search for the integer number of intervals S >= 1.
  // For a given S:
  // step_increment = deltaBpm / S.
  // Total duration of S full intervals = sum_{s=0}^{S-1} beatsPerStepNormal * 60 / (startBpm + s * step_increment).
  // We want the plan where S full or partially shortened intervals reach targetDurationSeconds.
  let bestS = 1;
  let minDiff = Infinity;

  // Test S from 1 up to 100
  for (let testS = 1; testS <= 100; testS++) {
    const stepInc = testS > 1 ? deltaBpm / testS : deltaBpm;
    let fullDuration = 0;
    for (let s = 0; s < testS; s++) {
      const stepBpm = startBpm + s * stepInc;
      fullDuration += beatsPerStepNormal * (60 / stepBpm);
    }

    // Check how close fullDuration is or if it can be shortened to targetDurationSeconds
    const diff = Math.abs(fullDuration - targetDurationSeconds);
    if (diff < minDiff) {
      minDiff = diff;
      bestS = testS;
    }
    // If fullDuration has surpassed targetDurationSeconds and testS > 1,
    // this S is a candidate where last interval is shortened
    if (fullDuration >= targetDurationSeconds && testS >= 2) {
      bestS = testS;
      break;
    }
  }

  const S = Math.max(1, bestS);
  const bpmPerStep = deltaBpm / S;

  const steps: StepAccelerationPlan['steps'] = [];
  let accumulatedTime = 0;
  let lastIntervalShortened = false;

  for (let s = 0; s < S; s++) {
    const currentStepBpm = startBpm + s * bpmPerStep;
    const normalStepDuration = beatsPerStepNormal * (60 / currentStepBpm);

    if (s === S - 1) {
      // Last step: check if it needs to be shortened to hit targetDurationSeconds
      const remainingTime = targetDurationSeconds - accumulatedTime;
      // If remaining time is less than normal duration (and > 0), we shorten this step
      if (remainingTime > 0 && remainingTime < normalStepDuration) {
        lastIntervalShortened = true;
        const actualMeasures = (remainingTime / (60 / currentStepBpm)) / numerator;
        steps.push({
          stepIndex: s,
          bpm: currentStepBpm,
          measures: Math.max(0.5, Math.round(actualMeasures * 10) / 10),
          durationSeconds: remainingTime,
        });
        accumulatedTime += remainingTime;
      } else {
        steps.push({
          stepIndex: s,
          bpm: currentStepBpm,
          measures: measuresPerStep,
          durationSeconds: normalStepDuration,
        });
        accumulatedTime += normalStepDuration;
      }
    } else {
      steps.push({
        stepIndex: s,
        bpm: currentStepBpm,
        measures: measuresPerStep,
        durationSeconds: normalStepDuration,
      });
      accumulatedTime += normalStepDuration;
    }
  }

  return {
    totalSteps: S,
    bpmPerStep: Math.round(bpmPerStep * 10) / 10,
    steps,
    totalDurationSeconds: accumulatedTime,
    targetDurationSeconds,
    lastIntervalShortened,
    actualDurationSeconds: Math.round(accumulatedTime * 10) / 10,
  };
}

/**
 * Formats seconds into MM:SS format.
 */
export function formatTime(seconds: number): string {
  const totalSecs = Math.max(0, Math.round(seconds));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export interface AccelerationBarGeometry {
  rangeLeftPct: number;
  rangeWidthPct: number;
  playheadPct: number;
}

/**
 * Computes clamped percentage geometry for the acceleration BPM range bar
 * and live playhead indicator so neither clips or overflows track bounds.
 */
export function computeAccelerationBarGeometry(
  initialBpm: number,
  finalBpm: number,
  currentBpm: number,
  minBpm: number = 30,
  maxBpm: number = 300
): AccelerationBarGeometry {
  const span = Math.max(1, maxBpm - minBpm);
  const toPct = (bpm: number) => Math.min(100, Math.max(0, ((bpm - minBpm) / span) * 100));

  const startPct = toPct(initialBpm);
  const endPct = Math.max(startPct, toPct(finalBpm));
  const rawWidth = endPct - startPct;
  const minWidth = 3;

  const rangeWidthPct = Math.max(minWidth, rawWidth);
  const rangeLeftPct = Math.min(100 - rangeWidthPct, startPct);
  const playheadPct = toPct(currentBpm);

  return {
    rangeLeftPct,
    rangeWidthPct,
    playheadPct,
  };
}
