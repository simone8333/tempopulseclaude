export type SoundKit = 'mechanical' | 'korg' | 'woodblock' | 'stick' | 'clave';
export type SoundVariant = 'normal' | 'accent';
export type SoundKey = `${SoundKit}_${SoundVariant}`;

export const SOUND_KITS: readonly SoundKit[] = [
  'mechanical',
  'korg',
  'woodblock',
  'stick',
  'clave',
];

export const SOUND_VARIANTS: readonly SoundVariant[] = ['normal', 'accent'];

export const SAMPLE_CACHE_VERSION = 'v=7';

/**
 * Per-sample gain. Measured on the WAV files (energy of the first 100 ms):
 * on Stick, Clave and Wood the accent was not louder than the normal beat
 * (+0.1, −0.4 and −1.6 dB), so the normal beat is lowered by 3 dB.
 */
export const SAMPLE_GAIN: Partial<Record<SoundKey, number>> = {
  stick_normal: 0.7,
  clave_normal: 0.7,
  woodblock_normal: 0.7,
};

export const AUDIO_CONTEXT_OPTIONS: AudioContextOptions = {
  latencyHint: 'balanced',
};

export const SAFETY_LIMITER_CONFIG = {
  thresholdDb: -2.0,
  kneeDb: 2.0,
  ratio: 12,
  attackSec: 0.001,
  releaseSec: 0.06,
} as const;

interface NavigatorWithAudioSession {
  audioSession?: {
    type?: string;
  };
}

/**
 * Configures iOS Safari's Audio Session to 'playback' when supported so Web Audio
 * uses the high-priority media pipeline (bypassing ambient ducking & mute switch).
 */
export function ensurePlaybackAudioSession(
  nav: NavigatorWithAudioSession | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as NavigatorWithAudioSession)
    : undefined
): boolean {
  try {
    if (!nav || !('audioSession' in nav) || !nav.audioSession) {
      return false;
    }
    if (nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
    return nav.audioSession.type === 'playback';
  } catch {
    return false;
  }
}

export function getSoundKey(kit: SoundKit, isAccent: boolean): SoundKey {
  return `${kit}_${isAccent ? 'accent' : 'normal'}`;
}

export function getSampleUrl(key: SoundKey): string {
  return `/sounds/${key}.wav?${SAMPLE_CACHE_VERSION}`;
}

/**
 * Orders sample keys so the active/priority kit is fetched and decoded first
 * (normal beat then accent beat), followed by the remaining kits.
 */
export function getSampleLoadOrder(priorityKit: SoundKit = 'mechanical'): SoundKey[] {
  const orderedKits: SoundKit[] = [
    priorityKit,
    ...SOUND_KITS.filter((kit) => kit !== priorityKit),
  ];

  const keys: SoundKey[] = [];
  for (const kit of orderedKits) {
    for (const variant of SOUND_VARIANTS) {
      keys.push(`${kit}_${variant}`);
    }
  }
  return keys;
}

export function clampBpm(bpm: number, min: number = 30, max: number = 300): number {
  if (!Number.isFinite(bpm)) return min;
  return Math.max(min, Math.min(max, Math.round(bpm)));
}

/**
 * Calculates averaged BPM from an array of tap timestamps (in milliseconds).
 * Keeps only taps within the last `windowMs` window.
 */
export function calculateTapTempoBpm(
  taps: number[],
  windowMs: number = 3000
): { bpm: number | null; recentTaps: number[] } {
  if (taps.length === 0) {
    return { bpm: null, recentTaps: [] };
  }
  const latest = taps[taps.length - 1];
  const recentTaps = taps.filter((t) => latest - t < windowMs);
  if (recentTaps.length < 2) {
    return { bpm: null, recentTaps };
  }

  let totalInterval = 0;
  for (let i = 1; i < recentTaps.length; i++) {
    totalInterval += recentTaps[i] - recentTaps[i - 1];
  }
  const avgInterval = totalInterval / (recentTaps.length - 1);
  if (avgInterval <= 0) {
    return { bpm: null, recentTaps };
  }
  return {
    bpm: clampBpm(60000 / avgInterval),
    recentTaps,
  };
}
