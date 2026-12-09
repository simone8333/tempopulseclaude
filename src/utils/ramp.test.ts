import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beatDuration,
  calculateTapTempoBpm,
  clampBpm,
  computeStepPlan,
  continuousBeatInterval,
  continuousBpmAt,
  formatTime,
  rangeGeometry,
} from './ramp';

test('beatDuration', () => {
  assert.equal(beatDuration(60), 1);
  assert.equal(beatDuration(120), 0.5);
});

test('clampBpm clamps and rounds within [30, 300]', () => {
  assert.equal(clampBpm(10), 30);
  assert.equal(clampBpm(450), 300);
  assert.equal(clampBpm(120.6), 121);
  assert.equal(clampBpm(Number.NaN), 30);
});

test('continuousBpmAt interpolates and then holds the final tempo', () => {
  assert.equal(continuousBpmAt(0, 100, 140, 60), 100);
  assert.equal(continuousBpmAt(30, 100, 140, 60), 120);
  assert.equal(continuousBpmAt(60, 100, 140, 60), 140);
  assert.equal(continuousBpmAt(90, 100, 140, 60), 140);
});

/** Plays a continuous ramp beat by beat, like the scheduler does. */
function simulateContinuous(from: number, to: number, T: number, extraSeconds = 0) {
  const beats: { at: number; interval: number }[] = [];
  let t = 0;
  while (t < T + extraSeconds) {
    const interval = continuousBeatInterval(t, from, to, T);
    beats.push({ at: t, interval });
    t += interval;
  }
  return beats;
}

test('continuous ramp: beat count matches the area under the tempo curve', () => {
  for (const [from, to, T] of [[100, 140, 15], [60, 120, 300], [73, 261, 180], [30, 300, 60]]) {
    const beats = simulateContinuous(from, to, T);
    const expected = (((from + to) / 2) * T) / 60;
    assert.ok(Math.abs(beats.length - expected) <= 1, `${from}->${to} in ${T}s: ${beats.length} vs ${expected}`);
  }
});

test('continuous ramp lands exactly on the final tempo and holds it', () => {
  const beats = simulateContinuous(100, 140, 15, 5);
  const last = beats[beats.length - 1];
  assert.ok(Math.abs(60 / last.interval - 140) < 1e-9);
  const first = beats[0];
  // The first beat is a hair shorter than 60/100 because the tempo is already rising.
  assert.ok(first.interval < 0.6 && first.interval > 0.59);
});

test('continuous ramp with no change behaves like a steady tempo', () => {
  assert.equal(continuousBeatInterval(5, 120, 120, 60), 0.5);
});

test('step plan always starts on FROM and ends on TO with whole-number steps', () => {
  const cases: [number, number, number, number, number][] = [
    [100, 140, 4, 4, 180],
    [60, 120, 4, 8, 300],
    [73, 261, 4, 4, 180],
    [100, 140, 4, 1, 60],
    [100, 140, 3, 2, 120],
    [120, 125, 4, 1, 600],
  ];
  for (const [from, to, beats, bars, T] of cases) {
    const plan = computeStepPlan(from, to, beats, bars, T);
    const label = `${from}->${to}, ${beats}/x, every ${bars} bars, ${T}s`;
    assert.equal(plan.bpms[0], from, label);
    assert.equal(plan.bpms[plan.bpms.length - 1], to, label);
    for (let i = 1; i < plan.bpms.length; i++) {
      assert.ok(Number.isInteger(plan.bpms[i]), label);
      assert.ok(plan.bpms[i] > plan.bpms[i - 1], label);
    }
    // Closest achievable total: within one step of the target, unless capped at 1 BPM per step.
    const longestStep = Math.max(...plan.stepSeconds);
    const capped = plan.bpms.length === to - from + 1;
    assert.ok(capped || Math.abs(plan.totalSeconds - T) <= longestStep, `${label}: ${plan.totalSeconds}s`);
  }
});

test('step plan: 100 -> 140 every 4 bars in 3 minutes', () => {
  const plan = computeStepPlan(100, 140, 4, 4, 180);
  assert.equal(plan.bpms.at(-1), 140);
  assert.ok(Math.abs(plan.totalSeconds - 180) < 8);
});

test('step plan with FROM equal to TO is a single step', () => {
  const plan = computeStepPlan(120, 120, 4, 4, 60);
  assert.deepEqual(plan.bpms, [120]);
});

test('rangeGeometry keeps segment and ball inside the 30–300 track', () => {
  const mid = rangeGeometry(73, 261, 165);
  assert.ok(mid.left > 15 && mid.left < 17);
  assert.ok(mid.width > 69 && mid.width < 71);
  assert.equal(mid.ball, 50);
  const top = rangeGeometry(300, 300, 350);
  assert.equal(top.width, 3);
  assert.equal(top.left, 97);
  assert.equal(top.ball, 100);
  const bottom = rangeGeometry(30, 30, 10);
  assert.equal(bottom.left, 0);
  assert.equal(bottom.ball, 0);
});

test('formatTime', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(600), '10:00');
});

test('tap tempo averages taps inside a 3 s window', () => {
  assert.equal(calculateTapTempoBpm([1000]).bpm, null);
  const steady = calculateTapTempoBpm([0, 4000, 4500, 5000]);
  assert.equal(steady.bpm, 120);
  assert.deepEqual(steady.recentTaps, [4000, 4500, 5000]);
});

test('steps: a shifted ramp keeps its step count and shifts every step by the same BPM', () => {
  const base = computeStepPlan(100, 140, 4, 4, 180);
  const moved = computeStepPlan(113, 153, 4, 4, 180, 100);
  assert.equal(moved.bpms.length, base.bpms.length);
  assert.deepEqual(moved.bpms, base.bpms.map((b) => b + 13));
  // Re-fitted from scratch, faster bars would need more steps to fill the same time.
  assert.ok(computeStepPlan(113, 153, 4, 4, 180).bpms.length >= base.bpms.length);
});
