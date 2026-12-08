import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUDIO_CONTEXT_OPTIONS,
  SAFETY_LIMITER_CONFIG,
  SAMPLE_GAIN,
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

/** Energy (dB) of the first 100 ms of a 16-bit WAV, channels averaged. */
function attackEnergyDb(file: string): number {
  const buf = fs.readFileSync(file);
  const channels = buf.readUInt16LE(22);
  const rate = buf.readUInt32LE(24);
  const frames = Math.min(Math.floor(rate * 0.1), Math.floor((buf.length - 44) / (2 * channels)));
  let sum = 0;
  for (let f = 0; f < frames; f++) {
    let v = 0;
    for (let c = 0; c < channels; c++) v += buf.readInt16LE(44 + 2 * (f * channels + c)) / 32768;
    v /= channels;
    sum += v * v;
  }
  return 10 * Math.log10(sum + 1e-12);
}

test('after SAMPLE_GAIN, every accent is at least 1 dB louder than its normal beat', () => {
  const soundsDir = path.resolve(process.cwd(), 'public/sounds');
  for (const kit of SOUND_KITS) {
    const db = (variant: 'normal' | 'accent') => {
      const key = getSoundKey(kit, variant === 'accent');
      return attackEnergyDb(path.join(soundsDir, `${key}.wav`)) + 20 * Math.log10(SAMPLE_GAIN[key] ?? 1);
    };
    const diff = db('accent') - db('normal');
    assert.ok(diff >= 1, `${kit}: accent only ${diff.toFixed(1)} dB above normal`);
  }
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
