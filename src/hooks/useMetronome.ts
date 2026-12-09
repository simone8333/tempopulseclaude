import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../utils/audioEngine';
import type { SoundKit } from '../utils/audioSamples';
import { computeStepPlan, continuousBeatInterval, continuousBpmAt } from '../utils/ramp';
import { keepScreenOn } from '../utils/wakeLock';
import type { Settings } from './useSettings';

/** How far ahead clicks are queued on the audio clock. Survives ~200 ms browser hiccups. */
const LOOKAHEAD_SEC = 0.2;
const TICK_MS = 25;
const UI_MS = 100;

interface ScheduledBeat {
  time: number;
  bpm: number;
  /** START when the beat was queued: if the dial moves the ramp, the display shifts by the difference. */
  from: number;
  rampTime: number;
  stepIndex: number;
  barInStep: number;
}

export interface LiveState {
  /** Tempo of the beat sounding now (or where the ramp will resume). */
  bpm: number;
  /** Ramp progress 0..1. */
  progress: number;
  /** Ramp finished with "stop". */
  done: boolean;
}

/**
 * Plays the metronome. All timing lives on the Web Audio clock: a short timer queues the
 * clicks LOOKAHEAD_SEC ahead with sample-accurate start times; React only reads the result.
 */
export function useMetronome(settings: Settings) {
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState<LiveState>({ bpm: settings.tempo, progress: 0, done: false });

  // Steps: the step count is fitted to the duration while the ramp is idle. Once it runs, the
  // dial only shifts every step by the same BPM, so the ramp keeps its shape.
  const fitFrom = useRef(settings.tempo);
  if (!playing && live.progress === 0) fitFrom.current = settings.tempo;
  const fit = fitFrom.current;
  const plan = useMemo(
    () =>
      computeStepPlan(
        settings.tempo,
        settings.rampTo,
        settings.beatsPerBar,
        settings.barsPerStep,
        settings.rampDuration,
        fit
      ),
    [settings.tempo, settings.rampTo, settings.beatsPerBar, settings.barsPerStep, settings.rampDuration, fit]
  );
  const planRef = useRef(plan);
  planRef.current = plan;

  const rampTotal = settings.rampMode === 'steps' ? plan.totalSeconds : settings.rampDuration;
  const rampTotalRef = useRef(rampTotal);
  rampTotalRef.current = rampTotal;

  const run = useRef({
    playing: false,
    starting: false,
    nextTime: 0,
    beatInBar: 0,
    // Ramp position of the next beat
    rampTime: 0,
    stepIndex: 0,
    barInStep: 0,
    ended: false,
    endAt: 0,
    done: false,
    log: [] as ScheduledBeat[],
    timer: 0,
    uiTimer: 0,
  });

  const clearTimers = () => {
    const r = run.current;
    window.clearInterval(r.timer);
    window.clearInterval(r.uiTimer);
    r.timer = 0;
    r.uiTimer = 0;
  };

  /** Queues every beat that falls inside the lookahead window. */
  const tick = useCallback(() => {
    const ctx = audioEngine.getContext();
    const r = run.current;
    if (!ctx || !r.playing || r.ended) return;
    const s = settingsRef.current;

    // Back from a long stall (tab in background): skip ahead instead of firing a burst of late clicks.
    if (r.nextTime < ctx.currentTime - 0.25) r.nextTime = ctx.currentTime + 0.05;

    while (r.nextTime < ctx.currentTime + LOOKAHEAD_SEC) {
      let bpm: number;
      let interval: number;

      if (!s.rampOn) {
        bpm = s.tempo;
        interval = 60 / bpm;
      } else if (s.rampMode === 'continuous') {
        if (r.beatInBar === 0 && s.rampEnd === 'stop' && r.rampTime >= s.rampDuration - 1e-6) {
          r.ended = true;
          r.endAt = r.nextTime;
          break;
        }
        bpm = continuousBpmAt(r.rampTime, s.tempo, s.rampTo, s.rampDuration);
        interval = continuousBeatInterval(r.rampTime, s.tempo, s.rampTo, s.rampDuration);
      } else {
        const steps = planRef.current.bpms;
        if (r.stepIndex >= steps.length) {
          if (s.rampEnd === 'stop') {
            r.ended = true;
            r.endAt = r.nextTime;
            break;
          }
          r.stepIndex = steps.length - 1; // hold the last step
        }
        bpm = steps[r.stepIndex];
        interval = 60 / bpm;
      }

      audioEngine.playSample(s.kit, s.accents[r.beatInBar] ?? false, r.nextTime);
      r.log.push({
        time: r.nextTime,
        bpm,
        from: s.tempo,
        rampTime: r.rampTime,
        stepIndex: r.stepIndex,
        barInStep: r.barInStep,
      });

      r.nextTime += interval;
      if (s.rampOn) r.rampTime += interval;
      r.beatInBar += 1;
      if (r.beatInBar >= s.beatsPerBar) {
        r.beatInBar = 0;
        if (s.rampOn && s.rampMode === 'steps') {
          r.barInStep += 1;
          if (r.barInStep >= s.barsPerStep) {
            r.barInStep = 0;
            r.stepIndex += 1;
          }
        }
      }
    }
  }, []);

  const finish = useCallback(() => {
    const r = run.current;
    clearTimers();
    r.playing = false;
    r.done = true;
    audioEngine.setActiveSession(false);
    keepScreenOn(false);
    setPlaying(false);
  }, []);

  /** Mirrors the audio clock into React state, ~10 times a second. */
  const uiTick = useCallback(() => {
    const ctx = audioEngine.getContext();
    const r = run.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    while (r.log.length > 1 && r.log[1].time <= now) r.log.shift();
    const current = r.log[0] && r.log[0].time <= now ? r.log[0] : null;
    const s = settingsRef.current;

    if (r.ended && now >= r.endAt) {
      // Ramp over with "Stop": back to the start, ready for the next Play.
      finish();
      resetPosition();
      r.done = true;
      setLive({ bpm: s.tempo, progress: 0, done: true });
      return;
    }
    if (!current) return;
    const bpm = Math.round(current.bpm + s.tempo - current.from);
    const progress = s.rampOn ? Math.min(1, current.rampTime / Math.max(1e-6, rampTotalRef.current)) : 0;
    setLive((prev) =>
      prev.bpm === bpm && Math.abs(prev.progress - progress) < 0.002 && !prev.done
        ? prev
        : { bpm, progress, done: false }
    );
  }, [finish]);

  const resetPosition = () => {
    const r = run.current;
    r.rampTime = 0;
    r.stepIndex = 0;
    r.barInStep = 0;
    r.ended = false;
    r.done = false;
  };

  const start = useCallback(async () => {
    const r = run.current;
    if (r.starting || r.playing) return;
    r.starting = true;
    try {
      const ok = await audioEngine.initAudio(settingsRef.current.kit);
      const ctx = audioEngine.getContext();
      if (!ok || !ctx) return;
      if (r.done) resetPosition();
      r.ended = false;
      r.playing = true;
      r.beatInBar = 0;
      r.log = [];
      r.nextTime = ctx.currentTime + 0.05;
      audioEngine.setActiveSession(true);
      keepScreenOn(true);
      setPlaying(true);
      setLive((prev) => ({ ...prev, done: false }));
      tick();
      r.timer = window.setInterval(tick, TICK_MS);
      r.uiTimer = window.setInterval(uiTick, UI_MS);
    } finally {
      r.starting = false;
    }
  }, [tick, uiTick]);

  const pause = useCallback(() => {
    const r = run.current;
    if (!r.playing) return;
    const now = audioEngine.getCurrentTime();
    clearTimers();
    r.playing = false;
    audioEngine.cancelScheduledAfter(now);

    // Resume from the start of the bar that was sounding, at the ramp position of its last beat.
    let resumeFrom: ScheduledBeat | undefined;
    for (const beat of r.log) if (beat.time <= now) resumeFrom = beat;
    resumeFrom ??= r.log[0];
    if (resumeFrom) {
      r.rampTime = resumeFrom.rampTime;
      r.stepIndex = resumeFrom.stepIndex;
      r.barInStep = resumeFrom.barInStep;
      const bpm = Math.round(resumeFrom.bpm + settingsRef.current.tempo - resumeFrom.from);
      setLive((prev) => ({ ...prev, bpm }));
    }
    r.ended = false;
    r.log = [];
    audioEngine.setActiveSession(false);
    keepScreenOn(false);
    setPlaying(false);
  }, []);

  const toggle = useCallback(() => {
    if (run.current.playing) pause();
    else void start();
  }, [pause, start]);

  /** Back to the start of the ramp. If playing, restarts at once from a downbeat. */
  const resetRamp = useCallback(() => {
    const r = run.current;
    resetPosition();
    if (r.playing) {
      const now = audioEngine.getCurrentTime();
      audioEngine.cancelScheduledAfter(now);
      r.log = r.log.filter((b) => b.time <= now);
      r.beatInBar = 0;
      r.nextTime = now + 0.05;
      tick();
    }
    setLive({ bpm: settingsRef.current.tempo, progress: 0, done: false });
  }, [tick]);

  // The dial moves the whole ramp (START and END together): the ramp goes on from where it is,
  // the tempo just shifts. While playing, the UI tick shows it; when stopped, shift it here.
  const prevTempo = useRef(settings.tempo);
  useEffect(() => {
    const delta = settings.tempo - prevTempo.current;
    prevTempo.current = settings.tempo;
    if (delta !== 0 && settings.rampOn && !run.current.playing) {
      setLive((prev) => ({ ...prev, bpm: prev.bpm + delta }));
    }
  }, [settings.tempo, settings.rampOn]);

  // Changing the ramp itself (its width, time, mode…) or turning it on/off starts it over.
  const s = settings;
  const rampKey = s.rampOn
    ? [s.rampTo - s.tempo, s.rampDuration, s.rampMode, s.barsPerStep, s.rampMode === 'steps' ? s.beatsPerBar : 0].join()
    : 'off';
  const firstRampKey = useRef(true);
  useEffect(() => {
    if (firstRampKey.current) {
      firstRampKey.current = false;
      return;
    }
    resetRamp();
  }, [rampKey, resetRamp]);

  // Keep the sound kit's samples decoded and ready.
  useEffect(() => {
    audioEngine.preloadRawSamples(settings.kit);
    if (audioEngine.getContext()) void audioEngine.ensureKitReady(settings.kit);
  }, [settings.kit]);

  useEffect(
    () => () => {
      clearTimers();
      audioEngine.setActiveSession(false);
      keepScreenOn(false);
    },
    []
  );

  const preview = useCallback((kit: SoundKit, accent: boolean) => {
    if (!run.current.playing) void audioEngine.preview(kit, accent);
  }, []);

  /** Where the ramp stands: not started, running/paused in the middle, or finished. */
  const rampStarted = settings.rampOn && (playing || live.progress > 0 || live.done);

  return { playing, live, rampTotal, plan, rampStarted, toggle, resetRamp, preview };
}
