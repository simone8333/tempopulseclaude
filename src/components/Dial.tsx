import React, { useEffect, useRef } from 'react';
import { clampBpm } from '../utils/ramp';
import { PauseIcon, PlayIcon } from './icons';

const TICKS = 48;
/** One full turn of the ring changes the tempo by this many BPM. */
const BPM_PER_TURN = 60;

/**
 * The rotary dial: drag the ring to change the tempo, tap the centre to play or pause.
 * While a ramp is running the ring is locked: the ramp owns the tempo.
 */
export function Dial({
  bpm,
  playing,
  locked,
  onBpmChange,
  onToggle,
}: {
  bpm: number;
  playing: boolean;
  locked: boolean;
  onBpmChange: (bpm: number) => void;
  onToggle: () => void;
}) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const angleRef = useRef(0);
  const drag = useRef<{ active: boolean; lastAngle: number; acc: number }>({ active: false, lastAngle: 0, acc: bpm });
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const onChangeRef = useRef(onBpmChange);
  onChangeRef.current = onBpmChange;

  const rotate = (deg: number) => {
    angleRef.current = deg;
    if (ringRef.current) ringRef.current.style.transform = `rotate(${deg}deg)`;
  };

  const pointerAngle = (e: React.PointerEvent) => {
    const rect = wheelRef.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (locked || (e.target as HTMLElement).closest('button')) return;
    drag.current = { active: true, lastAngle: pointerAngle(e), acc: bpmRef.current };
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
    d.acc = Math.max(30, Math.min(300, d.acc + (delta / (2 * Math.PI)) * BPM_PER_TURN));
    const rounded = Math.round(d.acc);
    if (rounded !== bpmRef.current) onChangeRef.current(rounded);
  };

  const onPointerUp = () => {
    drag.current.active = false;
  };

  const step = (delta: number) => {
    if (locked) return;
    rotate(angleRef.current + delta * 6);
    onChangeRef.current(clampBpm(bpmRef.current + delta));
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
      data-locked={locked}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="dial-slider"
        role="slider"
        tabIndex={locked ? -1 : 0}
        aria-label="Tempo"
        aria-valuemin={30}
        aria-valuemax={300}
        aria-valuenow={bpm}
        aria-disabled={locked}
        onKeyDown={(e) => {
          const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (d === undefined) return;
          e.preventDefault();
          step(e.shiftKey ? d * 5 : d);
        }}
      />
      <div ref={ringRef} className="dial-ring" aria-hidden="true">
        {Array.from({ length: TICKS }, (_, i) => (
          <span key={i} className={i % 12 === 0 ? 'tick major' : 'tick'} style={{ transform: `rotate(${(i * 360) / TICKS}deg)` }} />
        ))}
        <span className="dial-dot" />
      </div>
      <button type="button" className="play" onClick={onToggle} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <PauseIcon /> : <PlayIcon className="play-icon" />}
      </button>
    </div>
  );
}
