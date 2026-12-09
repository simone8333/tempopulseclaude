import React, { useEffect, useRef } from 'react';
import { PauseIcon, PlayIcon, StopIcon } from './icons';

const TICKS = 24;
/** One full turn of the ring changes the tempo by this many BPM. */
const BPM_PER_TURN = 60;

/**
 * The rotary dial: turning it makes the tempo faster or slower, always. It reports whole-BPM
 * steps (+1, −1…); the app decides what moves (the tempo, or the whole ramp).
 * The centre button plays and stops (or pauses, when a ramp can resume).
 */
export function Dial({
  bpm,
  playing,
  canResume,
  onNudge,
  onToggle,
}: {
  bpm: number;
  playing: boolean;
  /** With a ramp, the centre button pauses and Play resumes; without, it stops. */
  canResume: boolean;
  onNudge: (delta: number) => void;
  onToggle: () => void;
}) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const angleRef = useRef(0);
  const drag = useRef({ active: false, lastAngle: 0, acc: 0 });
  const onNudgeRef = useRef(onNudge);
  onNudgeRef.current = onNudge;

  const rotate = (deg: number) => {
    angleRef.current = deg;
    if (ringRef.current) ringRef.current.style.transform = `rotate(${deg}deg)`;
  };

  const pointerAngle = (e: React.PointerEvent) => {
    const rect = wheelRef.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { active: true, lastAngle: pointerAngle(e), acc: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active) return;
    const angle = pointerAngle(e);
    let delta = angle - d.lastAngle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    d.lastAngle = angle;
    rotate(angleRef.current + (delta * 180) / Math.PI);
    d.acc += (delta / (2 * Math.PI)) * BPM_PER_TURN;
    const whole = Math.trunc(d.acc);
    if (whole !== 0) {
      d.acc -= whole;
      onNudgeRef.current(whole);
    }
  };

  const onPointerUp = () => {
    drag.current.active = false;
  };

  const step = (delta: number) => {
    rotate(angleRef.current + delta * 6);
    onNudgeRef.current(delta);
  };

  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      step(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  return (
    <div
      ref={wheelRef}
      className="dial"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="dial-slider"
        role="slider"
        tabIndex={0}
        aria-label="Tempo"
        aria-valuemin={30}
        aria-valuemax={300}
        aria-valuenow={bpm}
        onKeyDown={(e) => {
          const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (d === undefined) return;
          e.preventDefault();
          step(e.shiftKey ? d * 5 : d);
        }}
      />
      <div ref={ringRef} className="dial-ring" aria-hidden="true">
        {Array.from({ length: TICKS }, (_, i) => (
          <span
            key={i}
            className={i % 6 === 0 ? 'tick major' : 'tick'}
            style={{ transform: `rotate(${(i * 360) / TICKS}deg)` }}
          />
        ))}
      </div>
      <button
        type="button"
        className="play"
        onClick={onToggle}
        aria-label={playing ? (canResume ? 'Pause' : 'Stop') : 'Play'}
      >
        {playing ? canResume ? <PauseIcon /> : <StopIcon /> : <PlayIcon />}
      </button>
    </div>
  );
}
