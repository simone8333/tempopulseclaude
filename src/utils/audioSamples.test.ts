import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUDIO_CONTEXT_OPTIONS,
  SAFETY_LIMITER_CONFIG,
  SOUND_KITS,
  SOUND_VARIANTS,
  ensurePlaybackAudioSession,
  getSoundKey,
  getSampleUrl,
  getSampleLoadOrder,
  clampBpm,
  calculateTapTempoBpm,
} from './audioSamples';

test('getSoundKey and getSampleUrl return canonical keys and versioned URLs', () => {
  assert.equal(getSoundKey('mechanical', false), 'mechanical_normal');
  assert.equal(getSoundKey('korg', true), 'korg_accent');
  assert.equal(getSampleUrl('woodblock_normal'), '/sounds/woodblock_normal.wav?v=7');
});

test('getSampleLoadOrder places the priority kit first without duplicates', () => {
  const order = getSampleLoadOrder('clave');
  assert.equal(order[0], 'clave_normal');
  assert.equal(order[1], 'clave_accent');
  assert.equal(order.length, SOUND_KITS.length * 2);
  assert.equal(new Set(order).size, SOUND_KITS.length * 2);
});

test('clampBpm clamps and rounds cleanly within [30, 300]', () => {
  assert.equal(clampBpm(10), 30);
  assert.equal(clampBpm(450), 300);
  assert.equal(clampBpm(120.6), 121);
  assert.equal(clampBpm(Number.NaN), 30);
});

test('calculateTapTempoBpm averages intervals inside 3s window and drops stale taps', () => {
  const single = calculateTapTempoBpm([1000]);
  assert.equal(single.bpm, null);

  // 500ms intervals -> 120 BPM, stale 0ms tap pruned cleanly
  const steady = calculateTapTempoBpm([0, 4000, 4500, 5000]);
  assert.equal(steady.bpm, 120);
  assert.deepEqual(steady.recentTaps, [4000, 4500, 5000]);
});

test('AudioContext options avoid forced sampleRate and use balanced latencyHint', () => {
  assert.equal(AUDIO_CONTEXT_OPTIONS.latencyHint, 'balanced');
  assert.equal(AUDIO_CONTEXT_OPTIONS.sampleRate, undefined);
  assert.ok(SAFETY_LIMITER_CONFIG.thresholdDb <= -2.0);
  assert.ok(SAFETY_LIMITER_CONFIG.attackSec <= 0.002);
});

test('ensurePlaybackAudioSession sets playback when supported and fails safely otherwise', () => {
  assert.equal(ensurePlaybackAudioSession(undefined), false);
  assert.equal(ensurePlaybackAudioSession({}), false);

  const nav = { audioSession: { type: 'ambient' } };
  assert.equal(ensurePlaybackAudioSession(nav), true);
  assert.equal(nav.audioSession.type, 'playback');

  const throwingNav = {
    get audioSession(): { type?: string } {
      throw new Error('blocked');
    },
  };
  assert.equal(ensurePlaybackAudioSession(throwingNav), false);
});

test('all shipped WAV samples are 16-bit 48kHz PCM with >= 2.4 dB headroom', () => {
  const soundsDir = path.resolve(process.cwd(), 'public/sounds');
  for (const kit of SOUND_KITS) {
    for (const variant of SOUND_VARIANTS) {
      const filePath = path.join(soundsDir, `${kit}_${variant}.wav`);
      const buf = fs.readFileSync(filePath);
      assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
      assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
      assert.equal(buf.readUInt16LE(20), 1, `${kit}_${variant} should be PCM`);
      assert.equal(buf.readUInt32LE(24), 48000, `${kit}_${variant} should be 48kHz`);
      assert.equal(buf.readUInt16LE(34), 16, `${kit}_${variant} should be 16-bit`);
      const channels = buf.readUInt16LE(22);
      assert.equal(channels, kit === 'stick' ? 2 : 1);

      let peak = 0;
      for (let i = 44; i + 1 < buf.length; i += 2) {
        const val = Math.abs(buf.readInt16LE(i)) / 32768;
        if (val > peak) peak = val;
      }
      const peakDb = 20 * Math.log10(peak || 1e-6);
      assert.ok(peakDb <= -2.4, `${kit}_${variant} peak ${peakDb.toFixed(2)} dBFS exceeds -2.4 dBFS`);
    }
  }
});
