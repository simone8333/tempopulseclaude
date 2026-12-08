/**
 * High-Fidelity Percussion Audio Engine for Metronome
 *
 * Dual-layer acoustic delivery with prioritized pre-fetching & mobile lifecycle recovery:
 * 1. Primary Layer: Authentic sampled 16-bit 48kHz PCM WAV files (/sounds/*.wav):
 *    - 'mechanical': Real vintage Wittner mechanical metronome (escapement tock + bronze chime bell)
 *    - 'korg': Classic 90s Korg pocket metronome (crisp electronic piezo click + high beep accent)
 *    - 'woodblock': Real slotted temple block with hollow cavity resonance
 *    - 'stick': Drummer hickory cross-stick rim-click (phone micro-speaker optimized)
 *    - 'clave': Real Cuban rosewood cylinder resonance
 *
 * 2. Instant Zero-Latency Fallback Layer:
 *    - Physical modal synthesis kept in memory separately so offline/first-millisecond playback never drops.
 *
 * Engineered for Mobile & Web Audio reliability:
 * - Configures iOS AudioSession ('playback') so Safari uses the media playback pipeline.
 * - Uses 'balanced' latencyHint without forcing sampleRate to match native 48kHz hardware clocks.
 * - Routes through a transparent safety limiter (DynamicsCompressorNode) to prevent iOS micro-speaker & Bluetooth clipping.
 * - Pre-fetches raw WAV ArrayBuffers before user interaction, prioritizing the active kit.
 * - Slices raw buffers before decodeAudioData so re-decoding after context recovery never fails.
 * - Deduplicates in-flight context creation, fetches, and decodes across rapid interactions.
 * - Recovers seamlessly across iOS interruptions, route changes, lock screen, tab switching, and bfcache restores.
 * - Recreates the AudioContext on the next Play after the app was in the background: on iOS home-screen
 *   apps a resumed context can stay silent (WebKit bug 291892), a fresh one does not.
 * - Keeps track of scheduled clicks so Pause silences the ones already queued.
 */

import {
  AUDIO_CONTEXT_OPTIONS,
  SAFETY_LIMITER_CONFIG,
  SAMPLE_GAIN,
  SOUND_KITS,
  SoundKit,
  SoundKey,
  ensurePlaybackAudioSession,
  getSampleLoadOrder,
  getSampleUrl,
  getSoundKey,
} from './audioSamples';

export type { SoundKit } from './audioSamples';

export class MetronomeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private safetyLimiter: DynamicsCompressorNode | null = null;

  private rawBuffers: Partial<Record<SoundKey, ArrayBuffer>> = {};
  private wavBuffers: Partial<Record<SoundKey, AudioBuffer>> = {};
  private fallbackBuffers: Partial<Record<SoundKey, AudioBuffer>> = {};

  private rawFetchPromises = new Map<SoundKey, Promise<ArrayBuffer | null>>();
  private decodePromises = new Map<SoundKey, Promise<AudioBuffer | null>>();
  private initPromise: Promise<boolean> | null = null;
  private backgroundPreloadStarted = false;
  private hasUnlockedHardware = false;
  private lifecycleBound = false;
  private activeSessionRequested = false;

  private isMuted = false;
  private volume = 1;

  /** Clicks queued on the audio clock and not yet finished. */
  private scheduled = new Set<{ source: AudioBufferSourceNode; startAt: number }>();
  /** The page went to the background since the context was last (re)started. */
  private wasHidden = false;

  /**
   * Pre-fetches raw WAV bytes without requiring an AudioContext.
   * Prioritizes the requested kit first so the initial beat/preview is ready immediately.
   */
  public preloadRawSamples(priorityKit: SoundKit = 'mechanical'): void {
    const priorityKeys: SoundKey[] = [
      getSoundKey(priorityKit, false),
      getSoundKey(priorityKit, true),
    ];

    void Promise.allSettled(priorityKeys.map((key) => this.fetchRawSample(key))).then(() => {
      if (this.ctx) {
        void Promise.allSettled(priorityKeys.map((key) => this.decodeSample(key)));
      }
      if (!this.backgroundPreloadStarted) {
        this.backgroundPreloadStarted = true;
        this.scheduleIdlePreload(priorityKit);
      }
    });
  }

  private scheduleIdlePreload(priorityKit: SoundKit): void {
    const remainingKeys = getSampleLoadOrder(priorityKit).slice(2);
    const run = () => {
      void this.preloadSequence(remainingKeys);
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 1200 });
    } else if (typeof globalThis !== 'undefined') {
      setTimeout(run, 150);
    }
  }

  private async preloadSequence(keys: SoundKey[]): Promise<void> {
    // Load two samples per kit together to minimize mobile network contention
    for (let i = 0; i < keys.length; i += 2) {
      const batch = keys.slice(i, i + 2);
      await Promise.allSettled(batch.map((key) => this.fetchRawSample(key)));
      if (this.ctx) {
        await Promise.allSettled(batch.map((key) => this.decodeSample(key)));
      }
    }
  }

  /**
   * Marks whether a metronome playback session is currently active so
   * visibility/interruption recovery knows whether to auto-resume context.
   */
  public setActiveSession(active: boolean): void {
    this.activeSessionRequested = active;
  }

  /**
   * Initializes or resumes the AudioContext on user gesture and ensures the
   * priority kit's WAV samples are decoded before returning.
   */
  public async initAudio(priorityKit: SoundKit = 'mechanical'): Promise<boolean> {
    if (!this.initPromise) {
      this.initPromise = this.performInit(priorityKit).finally(() => {
        this.initPromise = null;
      });
    } else {
      // Ensure requested priority kit is still prioritized if switched concurrently
      void this.ensureKitReady(priorityKit);
    }

    const ok = await this.initPromise;
    await this.ensureKitReady(priorityKit);
    return ok;
  }

  private async performInit(priorityKit: SoundKit): Promise<boolean> {
    ensurePlaybackAudioSession();

    // Called from a user gesture: after a trip to the background, start from a fresh context.
    if (this.ctx && this.wasHidden && !this.activeSessionRequested) {
      await this.resetContext();
    }
    this.wasHidden = false;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) return false;

      try {
        this.ctx = new AudioCtx(AUDIO_CONTEXT_OPTIONS);
      } catch {
        this.ctx = new AudioCtx();
      }

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);

      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(SAFETY_LIMITER_CONFIG.thresholdDb, this.ctx.currentTime);
        limiter.knee.setValueAtTime(SAFETY_LIMITER_CONFIG.kneeDb, this.ctx.currentTime);
        limiter.ratio.setValueAtTime(SAFETY_LIMITER_CONFIG.ratio, this.ctx.currentTime);
        limiter.attack.setValueAtTime(SAFETY_LIMITER_CONFIG.attackSec, this.ctx.currentTime);
        limiter.release.setValueAtTime(SAFETY_LIMITER_CONFIG.releaseSec, this.ctx.currentTime);
        this.masterGain.connect(limiter);
        limiter.connect(this.ctx.destination);
        this.safetyLimiter = limiter;
      } else {
        this.masterGain.connect(this.ctx.destination);
      }

      this.bindContextStateListener(this.ctx);
    }

    this.bindLifecycleListeners();

    if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
      try {
        ensurePlaybackAudioSession();
        await this.ctx.resume();
      } catch {
        // Handled on subsequent user gesture
      }
    }

    if (!this.hasUnlockedHardware && this.ctx.state === 'running') {
      this.unlockAudioHardware();
    }

    if (Object.keys(this.fallbackBuffers).length === 0) {
      this.generateFallbackSamples();
    }

    await this.ensureKitReady(priorityKit);
    this.preloadRawSamples(priorityKit);

    return this.ctx.state === 'running';
  }

  private unlockAudioHardware(): void {
    if (!this.ctx) return;
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      this.hasUnlockedHardware = true;
    } catch {
      // Non-fatal
    }
  }

  private bindContextStateListener(ctx: AudioContext): void {
    ctx.onstatechange = () => {
      if (
        this.activeSessionRequested &&
        (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
      ) {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          ensurePlaybackAudioSession();
          void ctx.resume().catch(() => {});
        }
      }
    };
  }

  private bindLifecycleListeners(): void {
    if (this.lifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }
    this.lifecycleBound = true;

    const handleReturnToForeground = () => {
      if (!this.ctx) return;
      if (
        document.visibilityState === 'visible' &&
        this.activeSessionRequested &&
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
      ) {
        ensurePlaybackAudioSession();
        void this.ctx.resume().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.wasHidden = true;
      } else {
        handleReturnToForeground();
      }
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        handleReturnToForeground();
      }
    });

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.addEventListener === 'function'
    ) {
      try {
        navigator.mediaDevices.addEventListener('devicechange', () => {
          if (this.activeSessionRequested) {
            ensurePlaybackAudioSession();
            if (
              this.ctx &&
              (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
            ) {
              void this.ctx.resume().catch(() => {});
            }
          }
        });
      } catch {
        // Ignore on browsers restricting devicechange listeners
      }
    }
  }

  /**
   * Ensures both normal and accent samples for a kit are fetched and decoded.
   */
  public async ensureKitReady(kit: SoundKit): Promise<void> {
    if (!this.ctx) {
      this.preloadRawSamples(kit);
      return;
    }

    const keys: SoundKey[] = [getSoundKey(kit, false), getSoundKey(kit, true)];
    await Promise.allSettled(
      keys.map(async (key) => {
        if (this.wavBuffers[key]) return;
        await this.decodeSample(key);
      })
    );
  }

  private fetchRawSample(key: SoundKey): Promise<ArrayBuffer | null> {
    const existingRaw = this.rawBuffers[key];
    if (existingRaw) {
      return Promise.resolve(existingRaw);
    }

    const inFlight = this.rawFetchPromises.get(key);
    if (inFlight) {
      return inFlight;
    }

    const promise = (async () => {
      try {
        const resp = await fetch(getSampleUrl(key), {
          cache: 'default',
          credentials: 'same-origin',
        });
        if (!resp.ok) return null;
        const arrayBuf = await resp.arrayBuffer();
        if (arrayBuf.byteLength > 0) {
          this.rawBuffers[key] = arrayBuf;
          return arrayBuf;
        }
        return null;
      } catch {
        return null;
      } finally {
        this.rawFetchPromises.delete(key);
      }
    })();

    this.rawFetchPromises.set(key, promise);
    return promise;
  }

  private decodeSample(key: SoundKey): Promise<AudioBuffer | null> {
    if (!this.ctx) return Promise.resolve(null);
    const alreadyDecoded = this.wavBuffers[key];
    if (alreadyDecoded) return Promise.resolve(alreadyDecoded);

    const inFlight = this.decodePromises.get(key);
    if (inFlight) return inFlight;

    const promise = (async () => {
      try {
        const raw = await this.fetchRawSample(key);
        if (!raw || !this.ctx) return null;
        // Slice before decodeAudioData because decoding detaches the input ArrayBuffer
        const copy = raw.slice(0);
        const decoded = await this.decodeAudioBufferCompat(this.ctx, copy);
        this.wavBuffers[key] = decoded;
        return decoded;
      } catch {
        return null;
      } finally {
        this.decodePromises.delete(key);
      }
    })();

    this.decodePromises.set(key, promise);
    return promise;
  }

  private decodeAudioBufferCompat(ctx: AudioContext, buf: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise((resolve, reject) => {
      try {
        const result = ctx.decodeAudioData(buf, resolve, reject);
        if (result && typeof result.then === 'function') {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public hasLoadedKit(kit: SoundKit): boolean {
    const normal = getSoundKey(kit, false);
    const accent = getSoundKey(kit, true);
    return Boolean(this.wavBuffers[normal] && this.wavBuffers[accent]);
  }

  public getLoadedKitCount(): number {
    return SOUND_KITS.filter((kit) => this.hasLoadedKit(kit)).length;
  }

  /**
   * Generates lightweight in-memory modal synthesis buffers strictly as offline/error fallback.
   */
  private generateFallbackSamples(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;

    this.fallbackBuffers['mechanical_normal'] = this.synthesizeMechanical(sampleRate, false);
    this.fallbackBuffers['mechanical_accent'] = this.synthesizeMechanical(sampleRate, true);

    this.fallbackBuffers['korg_normal'] = this.synthesizeKorg(sampleRate, false);
    this.fallbackBuffers['korg_accent'] = this.synthesizeKorg(sampleRate, true);

    this.fallbackBuffers['woodblock_normal'] = this.synthesizeWoodblock(sampleRate, 480, false);
    this.fallbackBuffers['woodblock_accent'] = this.synthesizeWoodblock(sampleRate, 680, true);

    this.fallbackBuffers['stick_normal'] = this.synthesizeStick(sampleRate, 960, false);
    this.fallbackBuffers['stick_accent'] = this.synthesizeStick(sampleRate, 1220, true);

    this.fallbackBuffers['clave_normal'] = this.synthesizeClave(sampleRate, 2150, false);
    this.fallbackBuffers['clave_accent'] = this.synthesizeClave(sampleRate, 2450, true);
  }

  private synthesizeMechanical(sampleRate: number, isAccent: boolean): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const duration = isAccent ? 0.22 : 0.085;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const attack = t < 0.0012 ? Math.sin((t / 0.0012) * Math.PI * 0.5) ** 2 : 1.0;
      const fadeStart = duration - 0.015;
      const release = t > fadeStart ? Math.sin(((duration - t) / 0.015) * Math.PI * 0.5) ** 2 : 1.0;

      const escapement =
        t < 0.004
          ? Math.sin((t / 0.004) * Math.PI) *
            (Math.sin(2 * Math.PI * 3400 * t) * 0.4 + Math.sin(2 * Math.PI * 5200 * t) * 0.3)
          : 0;

      const woodF1 = isAccent ? 440 : 410;
      const woodF2 = isAccent ? 680 : 620;
      const woodF3 = isAccent ? 1120 : 1050;

      const woodBody =
        Math.sin(2 * Math.PI * woodF1 * t) * Math.exp(-48 * t) * 0.75 +
        Math.sin(2 * Math.PI * woodF2 * t) * Math.exp(-65 * t) * 0.45 +
        Math.sin(2 * Math.PI * woodF3 * t) * Math.exp(-95 * t) * 0.25;

      let sound = escapement + woodBody;

      if (isAccent) {
        const bellF0 = 2780;
        const bellF1 = bellF0 * 1.58;
        const bellF2 = bellF0 * 2.76;
        const bellRing =
          Math.sin(2 * Math.PI * bellF0 * t) * Math.exp(-18 * t) * 0.85 +
          Math.sin(2 * Math.PI * bellF1 * t) * Math.exp(-24 * t) * 0.35 +
          Math.sin(2 * Math.PI * bellF2 * t) * Math.exp(-38 * t) * 0.15;

        sound = sound * 0.55 + bellRing * 0.65;
      }

      data[i] = Math.tanh(sound) * attack * release * (isAccent ? 0.74 : 0.66);
    }

    return buffer;
  }

  private synthesizeKorg(sampleRate: number, isAccent: boolean): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const duration = isAccent ? 0.048 : 0.035;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const freq = isAccent ? 2080 : 1380;
    const decayRate = isAccent ? 45 : 65;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const attack = t < 0.0006 ? Math.sin((t / 0.0006) * Math.PI * 0.5) ** 2 : 1.0;
      const fadeStart = duration - 0.005;
      const release = t > fadeStart ? Math.sin(((duration - t) / 0.005) * Math.PI * 0.5) ** 2 : 1.0;

      const phase = 2 * Math.PI * freq * t;
      const f1 = Math.sin(phase);
      const f2 = Math.sin(phase * 2) * 0.14;

      const piezo = Math.tanh((f1 + f2) * 1.1) * Math.exp(-decayRate * t);
      data[i] = piezo * attack * release * (isAccent ? 0.74 : 0.7);
    }

    return buffer;
  }

  private synthesizeWoodblock(sampleRate: number, f0: number, isAccent: boolean): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const duration = isAccent ? 0.085 : 0.07;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const fBody = isAccent ? 420 : 340;
    const fOver = f0 * 2.15;
    const decay0 = isAccent ? 35 : 42;
    const decayBody = isAccent ? 45 : 55;
    const decayOver = 85;
    const contactTime = 0.0016;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const attack = t < contactTime ? Math.sin((t / contactTime) * Math.PI * 0.5) ** 2 : 1.0;
      const fadeStart = duration - 0.015;
      const release = t > fadeStart ? Math.sin(((duration - t) / 0.015) * Math.PI * 0.5) ** 2 : 1.0;

      const impact = t < contactTime ? Math.sin((t / contactTime) * Math.PI) * (isAccent ? 0.22 : 0.16) : 0;
      const mode0 = Math.sin(2 * Math.PI * f0 * t) * Math.exp(-decay0 * t);
      const body = Math.sin(2 * Math.PI * fBody * t) * Math.exp(-decayBody * t) * (isAccent ? 0.35 : 0.44);
      const over = Math.sin(2 * Math.PI * fOver * t) * Math.exp(-decayOver * t) * (isAccent ? 0.14 : 0.08);

      const raw = (mode0 + body + over + impact) * attack * release;
      const targetGain = isAccent ? 0.74 : 0.5;
      data[i] = Math.tanh(raw * 1.08) * targetGain;
    }

    return buffer;
  }

  private synthesizeStick(sampleRate: number, f0: number, isAccent: boolean): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const duration = isAccent ? 0.088 : 0.072;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const fBody = isAccent ? 760 : 640;
    const fOver = isAccent ? 1780 : 1460;
    const decay0 = isAccent ? 36 : 42;
    const decayBody = isAccent ? 45 : 52;
    const decayOver = 92;
    const contactTime = 0.0014;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const attack = t < contactTime ? Math.sin((t / contactTime) * Math.PI * 0.5) ** 2 : 1.0;
      const fadeStart = duration - 0.015;
      const release = t > fadeStart ? Math.sin(((duration - t) / 0.015) * Math.PI * 0.5) ** 2 : 1.0;

      const impact = t < contactTime ? Math.sin((t / contactTime) * Math.PI) * (isAccent ? 0.25 : 0.18) : 0;
      const mode0 = Math.sin(2 * Math.PI * f0 * t) * Math.exp(-decay0 * t);
      const body = Math.sin(2 * Math.PI * fBody * t) * Math.exp(-decayBody * t) * (isAccent ? 0.38 : 0.45);
      const over = Math.sin(2 * Math.PI * fOver * t) * Math.exp(-decayOver * t) * (isAccent ? 0.12 : 0.07);

      const raw = (mode0 + body + over + impact) * attack * release;
      const targetGain = isAccent ? 0.74 : 0.52;
      data[i] = Math.tanh(raw * 1.05) * targetGain;
    }

    return buffer;
  }

  private synthesizeClave(sampleRate: number, f0: number, isAccent: boolean): AudioBuffer {
    if (!this.ctx) throw new Error('No AudioContext');
    const duration = isAccent ? 0.08 : 0.065;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const fAir = 580;
    const fOver = f0 * 2.72;
    const decay0 = isAccent ? 32 : 40;
    const decayAir = 55;
    const decayOver = 110;
    const contactTime = 0.0012;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const attack = t < contactTime ? Math.sin((t / contactTime) * Math.PI * 0.5) ** 2 : 1.0;
      const fadeStart = duration - 0.015;
      const release = t > fadeStart ? Math.sin(((duration - t) / 0.015) * Math.PI * 0.5) ** 2 : 1.0;

      const mode0 = Math.sin(2 * Math.PI * f0 * t) * Math.exp(-decay0 * t);
      const palmAir = Math.sin(2 * Math.PI * fAir * t) * Math.exp(-decayAir * t) * (isAccent ? 0.22 : 0.28);
      const over = Math.sin(2 * Math.PI * fOver * t) * Math.exp(-decayOver * t) * (isAccent ? 0.09 : 0.05);

      const raw = (mode0 + palmAir + over) * attack * release;
      const targetGain = isAccent ? 0.74 : 0.7;
      data[i] = Math.tanh(raw * 1.04) * targetGain;
    }

    return buffer;
  }

  /**
   * Schedules a sample to be played at the exact Web Audio timestamp `time`.
   * Always prefers authentic studio WAV buffers over offline synthesis fallback.
   */
  public playSample(kit: SoundKit, isAccent: boolean, time: number): void {
    if (!this.ctx || this.isMuted || !this.masterGain) return;
    if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
      ensurePlaybackAudioSession();
      void this.ctx.resume().catch(() => {});
    }

    const key = getSoundKey(kit, isAccent);
    const buffer = this.wavBuffers[key] ?? this.fallbackBuffers[key];
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const gain = SAMPLE_GAIN[key] ?? 1;
    let trim: GainNode | null = null;
    if (gain !== 1) {
      trim = this.ctx.createGain();
      trim.gain.value = gain;
      source.connect(trim);
      trim.connect(this.masterGain);
    } else {
      source.connect(this.masterGain);
    }

    const safeTime = Math.max(time, this.ctx.currentTime);
    const entry = { source, startAt: safeTime };
    this.scheduled.add(entry);
    source.onended = () => {
      this.scheduled.delete(entry);
      try {
        source.disconnect();
        trim?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };
    source.start(safeTime);
  }

  /** Silences every click scheduled to start after `time` (used by Pause and Reset). */
  public cancelScheduledAfter(time: number): void {
    for (const entry of this.scheduled) {
      if (entry.startAt > time) {
        try {
          entry.source.stop();
        } catch {
          // Already stopped
        }
        this.scheduled.delete(entry);
      }
    }
  }

  /** Drops the current AudioContext; the next initAudio() builds a new one. Raw WAV bytes are kept. */
  private async resetContext(): Promise<void> {
    const old = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.safetyLimiter = null;
    this.wavBuffers = {};
    this.fallbackBuffers = {};
    this.decodePromises.clear();
    this.scheduled.clear();
    this.hasUnlockedHardware = false;
    if (old) {
      old.onstatechange = null;
      await old.close().catch(() => {});
    }
  }

  /**
   * Preview a sample immediately on user interaction, ensuring that kit's WAV is ready.
   */
  public async preview(kit: SoundKit, isAccent: boolean): Promise<void> {
    const ok = await this.initAudio(kit);
    if (!ok || !this.ctx) return;
    await this.ensureKitReady(kit);
    this.playSample(kit, isAccent, this.ctx.currentTime);
  }
}

export const audioEngine = new MetronomeAudioEngine();
