import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBeatDuration,
  getMeasureDuration,
  getGradualBpmAtTime,
  getGradualBeatTimestamp,
  computeSteppedAccelerationPlan,
  formatTime,
  computeAccelerationBarGeometry,
} from './tempoCalculator';

test('getBeatDuration calculates accurate interval for BPM', () => {
  assert.equal(getBeatDuration(60), 1.0);
  assert.equal(getBeatDuration(120), 0.5);
  assert.equal(getBeatDuration(240), 0.25);
});

test('getMeasureDuration scales with numerator', () => {
  // 4 beats at 120 bpm = 2.0s
  assert.equal(getMeasureDuration(120, 4), 2.0);
  // 6 beats at 120 bpm = 3.0s
  assert.equal(getMeasureDuration(120, 6), 3.0);
});

test('getGradualBpmAtTime smoothly interpolates BPM across duration', () => {
  const startBpm = 100;
  const endBpm = 140;
  const duration = 60; // 60 seconds

  assert.equal(getGradualBpmAtTime(0, startBpm, endBpm, duration), 100);
  assert.equal(getGradualBpmAtTime(30, startBpm, endBpm, duration), 120);
  assert.equal(getGradualBpmAtTime(60, startBpm, endBpm, duration), 140);
  // Clamping
  assert.equal(getGradualBpmAtTime(90, startBpm, endBpm, duration), 140);
});

test('getGradualBeatTimestamp computes accurate physical beat timestamps', () => {
  // At constant 60 BPM, beat k happens at k seconds
  assert.equal(getGradualBeatTimestamp(0, 60, 60, 10), 0);
  assert.equal(getGradualBeatTimestamp(1, 60, 60, 10), 1);
  assert.equal(getGradualBeatTimestamp(5, 60, 60, 10), 5);

  // Accelerating from 60 to 120 BPM over 10s
  const t1 = getGradualBeatTimestamp(1, 60, 120, 10);
  assert.ok(t1 > 0 && t1 < 1.0, 'First beat arrives sooner than 1.0s due to acceleration');
});

test('computeSteppedAccelerationPlan creates coherent step sequence', () => {
  // Start 100, End 140, 4/4, every 4 measures, target 60s
  const plan = computeSteppedAccelerationPlan(100, 140, 4, 4, 60);
  assert.ok(plan.totalSteps >= 1, 'Has at least one step');
  assert.ok(plan.bpmPerStep > 0, 'BPM increases each step');
  assert.equal(plan.steps[0].bpm, 100, 'First step starts at startBpm');
  assert.ok(Math.abs(plan.actualDurationSeconds - 60) < 5, 'Total duration is reasonably close to target');
});

test('formatTime formats seconds properly', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(600), '10:00');
});

test('computeAccelerationBarGeometry clamps range and playhead inside [0, 100]', () => {
  const mid = computeAccelerationBarGeometry(73, 261, 165, 30, 300);
  assert.ok(mid.rangeLeftPct > 15 && mid.rangeLeftPct < 17);
  assert.ok(mid.rangeWidthPct > 69 && mid.rangeWidthPct < 71);
  assert.equal(mid.playheadPct, 50);

  // Equal BPM at upper bound still stays within 100%
  const maxEdge = computeAccelerationBarGeometry(300, 300, 350, 30, 300);
  assert.equal(maxEdge.rangeWidthPct, 3);
  assert.equal(maxEdge.rangeLeftPct, 97);
  assert.equal(maxEdge.playheadPct, 100);

  // Lower bound clamping
  const minEdge = computeAccelerationBarGeometry(30, 30, 10, 30, 300);
  assert.equal(minEdge.rangeLeftPct, 0);
  assert.equal(minEdge.rangeWidthPct, 3);
  assert.equal(minEdge.playheadPct, 0);
});
