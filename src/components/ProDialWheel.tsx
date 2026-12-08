import React, { useRef, useState, useEffect } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { clampBpm } from '../utils/audioSamples';

interface ProDialWheelProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onTapTempo: () => void;
  numerator: number;
  denominator: number;
  onOpenTimeSignature: () => void;
  currentBpm: number;
  onBpmChange: (newBpm: number) => void;
}

export const ProDialWheel: React.FC<ProDialWheelProps> = ({
  isPlaying,
  onTogglePlay,
  onReset,
  onTapTempo,
  numerator,
  denominator,
  onOpenTimeSignature,
  currentBpm,
  onBpmChange,
}) => {
  const [tapFlash, setTapFlash] = useState(false);

  const wheelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rotationAngleRef = useRef(0);
  const tapFlashTimerRef = useRef<number | null>(null);

  const isDraggingRef = useRef(false);
  const lastAngleRef = useRef(0);
  const currentBpmRef = useRef(currentBpm);
  currentBpmRef.current = currentBpm;
  const accumulatedBpmRef = useRef<number>(currentBpm);

  if (!isDraggingRef.current) {
    accumulatedBpmRef.current = currentBpm;
  }

  const applyRingRotation = (angleDeg: number) => {
    rotationAngleRef.current = angleDeg;
    if (ringRef.current) {
      ringRef.current.style.transform = `rotate(${angleDeg}deg)`;
    }
  };

  const handleTap = () => {
    if (tapFlashTimerRef.current !== null) {
      clearTimeout(tapFlashTimerRef.current);
    }
    setTapFlash(true);
    tapFlashTimerRef.current = window.setTimeout(() => {
      setTapFlash(false);
      tapFlashTimerRef.current = null;
    }, 140);
    onTapTempo();
  };

  useEffect(() => {
    return () => {
      if (tapFlashTimerRef.current !== null) {
        clearTimeout(tapFlashTimerRef.current);
      }
    };
  }, []);

  // Pointer events for rotary dial touch/drag
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    if (!wheelRef.current) return;

    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);

    isDraggingRef.current = true;
    lastAngleRef.current = angle;
    accumulatedBpmRef.current = currentBpmRef.current;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !wheelRef.current) return;

    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);

    let deltaAngle = angle - lastAngleRef.current;
    if (deltaAngle > Math.PI) deltaAngle -= 2 * Math.PI;
    if (deltaAngle < -Math.PI) deltaAngle += 2 * Math.PI;

    lastAngleRef.current = angle;
    applyRingRotation(rotationAngleRef.current + (deltaAngle * 180) / Math.PI);

    // 1 full turn (2 * PI) = ~75 BPM change
    const bpmChange = (deltaAngle / (2 * Math.PI)) * 75;
    accumulatedBpmRef.current = Math.max(30, Math.min(300, accumulatedBpmRef.current + bpmChange));
    const rounded = Math.round(accumulatedBpmRef.current);
    if (rounded !== currentBpmRef.current) {
      onBpmChange(rounded);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture lost
    }
  };

  const handleDialKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const bigStep = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = bigStep;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -bigStep;
    else if (e.key === 'PageUp') delta = 10;
    else if (e.key === 'PageDown') delta = -10;
    else return;

    e.preventDefault();
    const nextBpm = clampBpm(currentBpmRef.current + delta);
    applyRingRotation(rotationAngleRef.current + delta * 5);
    onBpmChange(nextBpm);
  };

  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 1 : -1;
      const nextBpm = clampBpm(currentBpmRef.current + step);
      applyRingRotation(rotationAngleRef.current + step * 6);
      onBpmChange(nextBpm);
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [onBpmChange]);

  const roundedBpm = Math.round(currentBpm);

  return (
    <div className="metronome-dial-card select-none shrink-0">
      {/* Central Dial: Tactile Japanese ceramic & wood rotary disc */}
      <div
        ref={wheelRef}
        data-testid="rotary-dial-wheel"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="metronome-wheel relative rounded-full bg-white border border-[#e5dfd3] shadow-[0_8px_24px_-6px_rgba(31,30,27,0.08)] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none shrink-0"
      >
        {/* Sibling keyboard-accessible slider ring (kept separate from Play button to avoid nested controls) */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Rotary tempo dial"
          aria-valuemin={30}
          aria-valuemax={300}
          aria-valuenow={roundedBpm}
          aria-valuetext={`${roundedBpm} BPM`}
          onKeyDown={handleDialKeyDown}
          className="absolute inset-0 rounded-full focus-visible:outline-2 focus-visible:outline-[#2e684c] focus-visible:outline-offset-3"
        />

        {/* Rotating Outer Ring with mathematically centered radial ticks */}
        <div
          ref={ringRef}
          aria-hidden="true"
          className="absolute inset-2.5 sm:inset-3 rounded-full border border-dashed border-[#e0dad0] pointer-events-none will-change-transform"
        >
          {Array.from({ length: 16 }).map((_, i) => (
            <div
              key={i}
              className="absolute inset-0 pointer-events-none"
              style={{ transform: `rotate(${i * 22.5}deg)` }}
            >
              <span
                className={`block mx-auto w-[1.5px] rounded-full ${
                  i % 4 === 0 ? 'h-2.5 lg:h-3 bg-[#6b665c]' : 'h-1.5 lg:h-2 bg-[#b5af9f]'
                }`}
              />
            </div>
          ))}

          {/* Clean position indicator pip */}
          <div className="absolute top-1 left-1/2 -ml-1.5 w-3 h-3 rounded-full bg-[#2e684c] border-2 border-white shadow-xs" />
        </div>

        {/* Center Play/Pause Button (label flips between Play & Pause, so omit aria-pressed) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          className={`metronome-play-btn relative z-10 rounded-full bg-[#2e684c] hover:bg-[#25573e] text-white flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer shadow-[0_4px_16px_rgba(46,104,76,0.3)] ${
            isPlaying ? 'ring-6 ring-[#2e684c]/20 scale-102' : 'hover:scale-103'
          }`}
          aria-label={isPlaying ? 'Pause metronome' : 'Play metronome'}
        >
          {isPlaying ? (
            <Pause className="metronome-play-icon text-white fill-current" aria-hidden="true" />
          ) : (
            <Play className="metronome-play-icon text-white fill-current ml-1" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Bottom 3-Button Strip */}
      <div className="metronome-transport-strip flex items-center justify-between w-full px-1 shrink-0 gap-3">
        {/* Left: Time signature quick button */}
        <button
          type="button"
          onClick={onOpenTimeSignature}
          aria-haspopup="dialog"
          className="h-11 min-w-[70px] px-3.5 rounded-xl bg-white hover:bg-[#f6f3ea] active:scale-95 text-[#1f1e1b] font-bold text-sm border border-[#ded8cb] shadow-[0_2px_6px_-2px_rgba(31,30,27,0.05)] flex items-center justify-center transition-all cursor-pointer tabular-nums"
          aria-label={`Time signature ${numerator}/${denominator}`}
        >
          {numerator}/{denominator}
        </button>

        {/* Center: Reset button */}
        <button
          type="button"
          onClick={onReset}
          className="h-11 w-11 rounded-full bg-white hover:bg-[#f6f3ea] active:scale-95 text-[#1f1e1b] border border-[#ded8cb] shadow-[0_2px_6px_-2px_rgba(31,30,27,0.05)] flex items-center justify-center transition-all cursor-pointer"
          aria-label="Reset metronome"
        >
          <RotateCcw className="w-4 h-4 text-[#1f1e1b]" aria-hidden="true" />
        </button>

        {/* Right: TAP button */}
        <button
          type="button"
          onClick={handleTap}
          className={`h-11 min-w-[70px] px-4 rounded-xl font-black text-sm tracking-wider border transition-colors active:scale-95 cursor-pointer shadow-[0_2px_6px_-2px_rgba(31,30,27,0.05)] ${
            tapFlash
              ? 'bg-[#2e684c] text-white border-[#2e684c]'
              : 'bg-white hover:bg-[#f6f3ea] text-[#1f1e1b] border-[#ded8cb]'
          }`}
          aria-label="Tap tempo"
        >
          TAP
        </button>
      </div>
    </div>
  );
};
