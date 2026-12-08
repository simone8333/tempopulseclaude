/**
 * TempoPulse - Minimalist Drum Metronome
 * Japanese Minimalist & Pure Drawing Aesthetic
 * Fine Sumi ink lines, natural washi paper, deep moss green, and tactile calm order
 */

import React, { useRef, useState } from 'react';
import { useMetronome } from './hooks/useMetronome';
import { Header } from './components/Header';
import { ProDisplay } from './components/ProDisplay';
import { ProDialWheel } from './components/ProDialWheel';
import { ProTempoBar } from './components/ProTempoBar';
import { AccelerationSection } from './components/AccelerationSection';
import { TimeSignatureSheet } from './components/TimeSignatureSheet';
import { audioEngine, SoundKit } from './utils/audioEngine';
import { calculateTapTempoBpm } from './utils/audioSamples';

export default function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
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
    soundKit,
    setSoundKit,
    playbackState,
    startMetronome,
    pauseMetronome,
    resumeMetronome,
    resetMetronome,
  } = useMetronome();

  // Tap tempo calculation
  const tapTimesRef = useRef<number[]>([]);
  const handleTapTempo = () => {
    const now = Date.now();
    const { bpm, recentTaps } = calculateTapTempoBpm([...tapTimesRef.current, now]);
    tapTimesRef.current = recentTaps;
    if (bpm !== null) {
      handleInitialBpmChange(bpm);
    }
  };

  const handlePreviewSound = (isAccent: boolean) => {
    void audioEngine.preview(soundKit, isAccent);
  };

  const handleSoundKitChange = (kit: SoundKit) => {
    setSoundKit(kit);
    if (!playbackState.isRunning || playbackState.isPaused) {
      void audioEngine.preview(kit, true);
    }
  };

  const handleTogglePlay = () => {
    if (!playbackState.isRunning) {
      startMetronome();
    } else if (playbackState.isPaused) {
      resumeMetronome();
    } else {
      pauseMetronome();
    }
  };

  const currentBpm = playbackState.isRunning ? playbackState.currentBpm : initialBpm;
  const isPlaying = playbackState.isRunning && !playbackState.isPaused;

  return (
    <div className="min-h-dvh w-full flex flex-col font-sans select-none overflow-y-auto bg-[#f6f3eb] text-[#1f1e1b]">
      <main className="metronome-main relative w-full mx-auto min-h-dvh flex-1 flex flex-col px-3.5 sm:px-4 pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.65rem,env(safe-area-inset-bottom))] min-w-0">
        {/* 1. Header with Brand & Sound Selector (Mechanical / Korg / Wood / Stick / Clave) */}
        <Header
          soundKit={soundKit}
          onSoundKitChange={handleSoundKitChange}
        />

        {/* Responsive Workspace: single-column on mobile portrait, 2-column studio grid on iPad landscape & desktop */}
        <div className="metronome-grid">
          <div className="metronome-left-col">
            {/* 2. Top Display (BPM, TS, Subdivision, Rectangular Beat Bars without numbers) */}
            <ProDisplay
              currentBpm={currentBpm}
              numerator={numerator}
              denominator={denominator}
              beatAccents={beatAccents}
              onToggleAccent={toggleBeatAccent}
              onPreviewSound={handlePreviewSound}
              activeBeat={playbackState.activeBeat}
              isPlaying={isPlaying}
              drawerOpen={drawerOpen}
              onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
            />

            {/* 3. Acceleration Section */}
            <AccelerationSection
              accelerationEnabled={accelerationEnabled}
              onToggleAcceleration={setAccelerationEnabled}
              accelMode={accelMode}
              onAccelModeChange={setAccelMode}
              durationSeconds={durationSeconds}
              onDurationSecondsChange={setDurationSeconds}
              measuresPerStep={measuresPerStep}
              onMeasuresPerStepChange={setMeasuresPerStep}
              initialBpm={initialBpm}
              onInitialBpmChange={handleInitialBpmChange}
              finalBpm={finalBpm}
              onFinalBpmChange={handleFinalBpmChange}
              isPlaying={playbackState.isRunning}
              currentBpm={playbackState.currentBpm}
            />

            {/* 4. Constant Tempo Slider (Shown when acceleration is off) */}
            {!accelerationEnabled && (
              <ProTempoBar
                initialBpm={initialBpm}
                onInitialBpmChange={handleInitialBpmChange}
                currentBpm={currentBpm}
              />
            )}
          </div>

          <div className="metronome-right-col">
            {/* 5. Central Balanced Dial Wheel with Play Button, 4/4, Reset, and TAP */}
            <ProDialWheel
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              onReset={resetMetronome}
              onTapTempo={handleTapTempo}
              numerator={numerator}
              denominator={denominator}
              onOpenTimeSignature={() => setDrawerOpen(true)}
              currentBpm={currentBpm}
              onBpmChange={handleInitialBpmChange}
            />
          </div>
        </div>

        {/* 6. Time Signature Settings Modal (Clean minimal tool) */}
        <TimeSignatureSheet
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          numerator={numerator}
          denominator={denominator}
          onNumeratorChange={setNumerator}
          onDenominatorChange={setDenominator}
        />
      </main>
    </div>
  );
}
