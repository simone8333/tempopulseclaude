import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, applySettingsPatch } from './useSettings';

const steady = { ...DEFAULT_SETTINGS, tempo: 100, rampTo: 140, rampOn: false };

test('a faster steady tempo pushes END along (END never below START)', () => {
  assert.equal(applySettingsPatch(steady, { tempo: 150 }).rampTo, 150);
  assert.equal(applySettingsPatch(steady, { tempo: 120 }).rampTo, 140);
});

test('turning the ramp on with END at START gives it the default width', () => {
  const tapped = applySettingsPatch(steady, { tempo: 150 });
  const on = applySettingsPatch(tapped, { rampOn: true });
  assert.deepEqual([on.tempo, on.rampTo], [150, 190]);
  // Near the top it stops at 300.
  const high = applySettingsPatch(applySettingsPatch(steady, { tempo: 290 }), { rampOn: true });
  assert.equal(high.rampTo, 300);
});

test('turning the ramp on keeps a real END, and an END set on purpose', () => {
  assert.equal(applySettingsPatch(steady, { rampOn: true }).rampTo, 140);
  const flat = applySettingsPatch({ ...steady, tempo: 150, rampTo: 150 }, { rampOn: true, rampTo: 150 });
  assert.equal(flat.rampTo, 150);
});
