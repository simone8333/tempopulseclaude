import { useState, useRef, useEffect, useCallback } from 'react';
import { audioEngine, SoundKit } from '../utils/audioEngine';
import { clampBpm } from '../utils/audioSamples';
import {
  getBeatDuration,
  getGradualBpmAtTime,
  computeSteppedAccelerationPlan,
  StepAccelerationPlan,
} from '../utils/tempoCalculator';

export type AccelMode = 'gradual' | 'stepped';

export interface MetronomeState {
  isRunning: boolean;
  isPaused: boolean;
  activeBeat: number; // 0-indexed current beat
  currentMeasure: number; // 1-indexed
  currentBpm: number;
  elapsedTime: number; // seconds
  hasCompleted: boolean;
}

export function useMetronome() {
  // Config state
  const [numerator, setNumerator] = useState<number>(4);
  const [denominator, setDenominator] = useState<number>(4);
  const [beatAccents, setBeatAccents] = useState<boolean[]>([true, false, false, false]);

  const [accelerationEnabled, setAccelerationEnabled] = useState<boolean>(false);
  const [accelMode, setAccelMode] = useState<AccelMode>('gradual');

  const [initialBpm, setInitialBpm] = useState<number>(100);
  const [finalBpm, setFinalBpm] = useState<number>(140);

  // Duration in seconds for acceleration
  const [durationSeconds, setDurationSeconds] = useState<number>(180); // 3 minutes default
  const [measuresPerStep, setMeasuresPerStep] = useState<number>(4);
  const [stopOnComplete, setStopOnComplete] = useState<boolean>(false);

  const [soundKit, setSoundKit] = useState<SoundKit>('mechanical');
  const [volume, setVolume] = useState<number>(0.85);

  // Runtime playback state
  const [playbackState, setPlaybackState] = useState<MetronomeState>({
    isRunning: false,
    isPaused: false,
    activeBeat: -1,
    currentMeasure: 1,
    currentBpm: 100,
    elapsedTime: 0,
    hasCompleted: false,
  });

  // Dynamic values stored in refs to avoid stale closures in audio scheduler
  const initialBpmRef = useRef<number>(initialBpm);
  initialBpmRef.current = initialBpm;

  const finalBpmRef = useRef<number>(finalBpm);
  finalBpmRef.current = finalBpm;

  const accelerationEnabledRef = useRef<boolean>(accelerationEnabled);
  accelerationEnabledRef.current = accelerationEnabled;

  const accelModeRef = useRef<AccelMode>(accelMode);
  accelModeRef.current = accelMode;

  const durationSecondsRef = useRef<number>(durationSeconds);
  durationSecondsRef.current = durationSeconds;

  const soundKitRef = useRef<SoundKit>(soundKit);
  soundKitRef.current = soundKit;

  const beatAccentsRef = useRef<boolean[]>(beatAccents);
  beatAccentsRef.current = beatAccents;

  const numeratorRef = useRef<number>(numerator);
  numeratorRef.current = numerator;

  // Mutable refs for lookahead scheduling
  const isRunningRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const isStartingRef = useRef<boolean>(false);
  const schedulerTimerRef = useRef<number | null>(null);
  const beatTimersRef = useRef<Set<number>>(new Set());

  // Scheduling clock pointers
  const nextBeatTimeRef = useRef<number>(0);
  const totalBeatsPlayedRef = useRef<number>(0);
  const sessionStartTimeRef = useRef<number>(0);

  // Stepped acceleration precomputed plan
  const steppedPlanRef = useRef<StepAccelerationPlan | null>(null);
  const currentStepIndexRef = useRef<number>(0);
  const currentStepMeasureCountRef = useRef<number>(0);

  const clearScheduledTimers = useCallback(() => {
    if (schedulerTimerRef.current !== null) {
      clearInterval(schedulerTimerRef.current);
      schedulerTimerRef.current = null;
    }
    for (const timerId of beatTimersRef.current) {
      clearTimeout(timerId);
    }
    beatTimersRef.current.clear();
  }, []);

  // Pre-fetch raw WAV bytes early & prioritize any newly selected kit
  useEffect(() => {
    audioEngine.preloadRawSamples(soundKit);
    if (audioEngine.getContext()) {
      void audioEngine.ensureKitReady(soundKit);
    }
  }, [soundKit]);

  // Update beatAccents array when numerator changes
  useEffect(() => {
    setBeatAccents((prev) => {
      const next: boolean[] = [];
      for (let i = 0; i < numerator; i++) {
        next.push(i < prev.length ? prev[i] : false);
      }
      return next;
    });
  }, [numerator]);

  // Sync volume with audioEngine
  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  // Keep stepped plan updated
  const computedSteppedPlan = computeSteppedAccelerationPlan(
    initialBpm,
    finalBpm,
    numerator,
    measuresPerStep,
    durationSeconds
  );
  const computedSteppedPlanRef = useRef(computedSteppedPlan);
  computedSteppedPlanRef.current = computedSteppedPlan;

  const toggleBeatAccent = useCallback((index: number) => {
    setBeatAccents((prev) => {
      const copy = [...prev];
      copy[index] = !copy[index];
      return copy;
    });
  }, []);

  const handleInitialBpmChange = useCallback((newVal: number) => {
    const clamped = clampBpm(newVal);
    setInitialBpm(clamped);
    initialBpmRef.current = clamped;

    if (finalBpmRef.current < clamped) {
      setFinalBpm(clamped);
      finalBpmRef.current = clamped;
    }

    // Immediately update playbackState currentBpm if acceleration is off or if stopped/paused
    if (!accelerationEnabledRef.current || !isRunningRef.current || isPausedRef.current) {
      setPlaybackState((p) => (p.currentBpm === clamped ? p : { ...p, currentBpm: clamped }));
    }
  }, []);

  const handleFinalBpmChange = useCallback((newVal: number) => {
    const clamped = clampBpm(newVal, initialBpmRef.current, 300);
    setFinalBpm(clamped);
    finalBpmRef.current = clamped;
  }, []);

  /**
   * Schedules audio beat + synchronized UI highlight timeout (tracked for clean cancellation).
   */
  const scheduleBeat = (beatNumberInMeasure: number, time: number, beatBpm: number, beatIndex: number) => {
    const isAccent = beatAccentsRef.current[beatNumberInMeasure] ?? false;
    audioEngine.playSample(soundKitRef.current, isAccent, time);

    const audioCtx = audioEngine.getContext();
    if (!audioCtx) return;

    const delayMs = Math.max(0, (time - audioCtx.currentTime) * 1000);
    const timerId = window.setTimeout(() => {
      beatTimersRef.current.delete(timerId);
      if (!isRunningRef.current || isPausedRef.current) return;
      const measure = Math.floor(beatIndex / numeratorRef.current) + 1;
      const displayBpm = accelerationEnabledRef.current
        ? Math.round(beatBpm * 10) / 10
        : initialBpmRef.current;

      setPlaybackState((prev) => ({
        ...prev,
        activeBeat: beatNumberInMeasure,
        currentMeasure: measure,
        currentBpm: displayBpm,
      }));
    }, delayMs);

    beatTimersRef.current.add(timerId);
  };

  /**
   * Core Lookahead Scheduler loop.
   * Runs every 25ms, scheduling beats up to 100ms in advance.
   */
  const runScheduler = useCallback(() => {
    const audioCtx = audioEngine.getContext();
    if (!audioCtx || !isRunningRef.current || isPausedRef.current) return;

    const scheduleAheadTime = 0.1; // 100ms lookahead
    const currentTime = audioCtx.currentTime;

    // If returning after background timer throttling left the clock far behind, catch up cleanly
    if (nextBeatTimeRef.current < currentTime - 0.25) {
      nextBeatTimeRef.current = currentTime + 0.02;
    }

    while (nextBeatTimeRef.current < currentTime + scheduleAheadTime) {
      const beatIndex = totalBeatsPlayedRef.current;
      const currentNum = numeratorRef.current;
      const beatInMeasure = beatIndex % currentNum;
      const beatTime = nextBeatTimeRef.current;

      const isAccel = accelerationEnabledRef.current;
      const mode = accelModeRef.current;
      const initBpm = initialBpmRef.current;
      const finBpm = finalBpmRef.current;
      const durSecs = durationSecondsRef.current;

      let beatBpm = initBpm;

      if (!isAccel) {
        beatBpm = initBpm;
      } else if (mode === 'gradual') {
        const elapsedSinceStart = beatTime - sessionStartTimeRef.current;
        beatBpm =
          elapsedSinceStart >= durSecs
            ? finBpm
            : getGradualBpmAtTime(elapsedSinceStart, initBpm, finBpm, durSecs);
      } else if (mode === 'stepped') {
        const plan = steppedPlanRef.current || computedSteppedPlanRef.current;
        const currentStep = plan.steps[currentStepIndexRef.current] || plan.steps[plan.steps.length - 1];
        beatBpm = currentStep.bpm;
      }

      scheduleBeat(beatInMeasure, beatTime, beatBpm, beatIndex);

      // Advance step counter if measure completed in stepped mode
      if (mode === 'stepped' && isAccel && beatInMeasure === currentNum - 1) {
        currentStepMeasureCountRef.current++;
        const plan = steppedPlanRef.current || computedSteppedPlanRef.current;
        const currentStep = plan.steps[currentStepIndexRef.current];
        if (currentStep && currentStepMeasureCountRef.current >= currentStep.measures) {
          if (currentStepIndexRef.current < plan.totalSteps - 1) {
            currentStepIndexRef.current++;
            currentStepMeasureCountRef.current = 0;
          }
        }
      }

      // Calculate interval for the next beat
      const currentBeatDuration = getBeatDuration(beatBpm);
      let nextBeatBpm = beatBpm;
      if (isAccel && mode === 'gradual') {
        const nextTime = beatTime + currentBeatDuration - sessionStartTimeRef.current;
        nextBeatBpm = getGradualBpmAtTime(nextTime, initBpm, finBpm, durSecs);
      } else if (isAccel && mode === 'stepped') {
        const plan = steppedPlanRef.current || computedSteppedPlanRef.current;
        const nextStep = plan.steps[currentStepIndexRef.current] || plan.steps[plan.steps.length - 1];
        nextBeatBpm = nextStep.bpm;
      } else {
        nextBeatBpm = initBpm;
      }

      nextBeatTimeRef.current += getBeatDuration(nextBeatBpm);
      totalBeatsPlayedRef.current++;
    }
  }, []);

  const runSchedulerRef = useRef<() => void>(runScheduler);
  runSchedulerRef.current = runScheduler;

  /**
   * Starts or restarts playback strictly from Beat 1 of measure 1.
   */
  const startSchedulerFromBeatOne = useCallback(async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;

    try {
      const ok = await audioEngine.initAudio(soundKitRef.current);
      if (!ok) return;

      const audioCtx = audioEngine.getContext();
      if (!audioCtx) return;

      clearScheduledTimers();

      isRunningRef.current = true;
      isPausedRef.current = false;
      audioEngine.setActiveSession(true);

      steppedPlanRef.current = computedSteppedPlanRef.current;
      currentStepIndexRef.current = 0;
      currentStepMeasureCountRef.current = 0;

      sessionStartTimeRef.current = audioCtx.currentTime;
      totalBeatsPlayedRef.current = 0;
      nextBeatTimeRef.current = audioCtx.currentTime + 0.04;

      setPlaybackState({
        isRunning: true,
        isPaused: false,
        activeBeat: -1,
        currentMeasure: 1,
        currentBpm: initialBpmRef.current,
        elapsedTime: 0,
        hasCompleted: false,
      });

      // Schedule Beat 1 immediately in the same tick instead of waiting 25ms for first interval
      runSchedulerRef.current();

      schedulerTimerRef.current = window.setInterval(() => {
        runSchedulerRef.current();
      }, 25);
    } finally {
      isStartingRef.current = false;
    }
  }, [clearScheduledTimers]);

  const startMetronome = useCallback(() => startSchedulerFromBeatOne(), [startSchedulerFromBeatOne]);

  const pauseMetronome = useCallback(() => {
    if (!isRunningRef.current || isPausedRef.current) return;
    isPausedRef.current = true;
    audioEngine.setActiveSession(false);
    clearScheduledTimers();
    setPlaybackState((prev) => ({ ...prev, isPaused: true, activeBeat: -1 }));
  }, [clearScheduledTimers]);

  // Resume metronome - ALWAYS restarts from Beat 1 of measure 1
  const resumeMetronome = useCallback(() => startSchedulerFromBeatOne(), [startSchedulerFromBeatOne]);

  const stopMetronome = useCallback(() => {
    isRunningRef.current = false;
    isPausedRef.current = false;
    audioEngine.setActiveSession(false);
    clearScheduledTimers();
    setPlaybackState((prev) => ({
      ...prev,
      isRunning: false,
      isPaused: false,
      activeBeat: -1,
    }));
  }, [clearScheduledTimers]);

  const resetMetronome = useCallback(() => {
    stopMetronome();
    totalBeatsPlayedRef.current = 0;
    currentStepIndexRef.current = 0;
    currentStepMeasureCountRef.current = 0;

    setPlaybackState({
      isRunning: false,
      isPaused: false,
      activeBeat: -1,
      currentMeasure: 1,
      currentBpm: initialBpmRef.current,
      elapsedTime: 0,
      hasCompleted: false,
    });
  }, [stopMetronome]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioEngine.setActiveSession(false);
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  return {
    // Configuration
    numerator,
    setNumerator,
    denominator,
    setDenominator,
    beatAccents,
    toggleBeatAccent,
    accelerationEnabled,
    setAccelerationEnabled,
    accelMode,
    setAccelMode,
    initialBpm,
    handleInitialBpmChange,
    finalBpm,
    handleFinalBpmChange,
    durationSeconds,
    setDurationSeconds,
    measuresPerStep,
    setMeasuresPerStep,
    stopOnComplete,
    setStopOnComplete,
    soundKit,
    setSoundKit,
    volume,
    setVolume,
    computedSteppedPlan,

    // Playback state and actions
    playbackState,
    startMetronome,
    pauseMetronome,
    resumeMetronome,
    resetMetronome,
  };
}
