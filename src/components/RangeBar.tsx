import React from 'react';
import { rangeGeometry } from '../utils/ramp';

/**
 * The START→END bar on the 30–300 BPM scale. While a ramp runs, the ball slides along it
 * and shows the tempo you are at.
 */
export function RangeBar({ start, end, current, showBall }: { start: number; end: number; current: number; showBall: boolean }) {
  const g = rangeGeometry(start, end, current);
  return (
    <div className="range" aria-hidden="true">
      <div className="range-track">
        <span className="range-seg" style={{ left: `${g.left}%`, width: `${g.width}%` }} />
      </div>
      {showBall && <span className="range-ball" style={{ left: `clamp(6px, ${g.ball}%, calc(100% - 6px))` }} />}
    </div>
  );
}
