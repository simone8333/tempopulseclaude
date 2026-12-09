/**
 * TempoPulse — a quiet metronome. Washi paper, sumi ink, moss green.
 * One fixed screen, no scrolling, in portrait and landscape; settings live in two sheets.
 * Nothing on screen moves with the beat: you listen to a metronome, you don't watch it.
 * The only thing that moves is the ball on the ramp bar, to show where the ramp is.
 *
 * One meaning per control:
 * - the big number is the tempo you hear (or will hear when you press Play);
 * - the dial makes it faster or slower; with a ramp it moves the whole ramp, even while playing;
 * - TAP sets the tempo; with a ramp its place goes to Restart (a tapped tempo has no meaning there);
 * - centre button: Stop without a ramp; Pause with a ramp, and Play resumes where it was.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dial } from './components/Dial';
import { Digits } from './components/Digits';
import { NoteGlyph, RampIcon, ResetIcon } from './components/icons';
import { MAX_BPM, MIN_BPM } from './utils/ramp';
import { RangeBar } from './components/RangeBar';
import { RampSheet, TimeSignatureSheet } from './components/Sheets';
import { useMetronome } from './hooks/useMetronome';
import { useSettings } from './hooks/useSettings';
import type { SoundKit } from './utils/audioSamples';
import { calculateTapTempoBpm, formatTime } from './utils/ramp';

const KITS: { id: SoundKit; label: string }[] = [
  { id: 'mechanical', label: 'Mech' },
  { id: 'korg', label: 'Korg' },
  { id: 'woodblock', label: 'Wood' },
  { id: 'stick', label: 'Stick' },
  { id: 'clave', label: 'Clave' },
];

export default function App() {
  const [settings, update] = useSettings();
  const { playing, live, rampTotal, plan, rampStarted, toggle, resetRamp, preview } = useMetronome(settings);
  const [sheet, setSheet] = useState<'none' | 'time' | 'ramp'>('none');
  const [tapFlash, setTapFlash] = useState(false);
  const taps = useRef<number[]>([]);

  const shownBpm = rampStarted ? live.bpm : settings.tempo;

  const setTempo = useCallback((tempo: number) => update({ tempo }), [update]);

  /** Faster/slower. With a ramp, START and END move together so the ramp keeps its shape. */
  const nudge = useCallback(
    (delta: number) =>
      update((s) => {
        if (!s.rampOn) return { tempo: s.tempo + delta };
        const d = Math.max(MIN_BPM - s.tempo, Math.min(MAX_BPM - s.rampTo, delta));
        return d === 0 ? {} : { tempo: s.tempo + d, rampTo: s.rampTo + d };
      }),
    [update]
  );

  const tap = (timeStamp: number) => {
    if (settings.rampOn) return;
    setTapFlash(true);
    window.setTimeout(() => setTapFlash(false), 120);
    const { bpm, recentTaps } = calculateTapTempoBpm([...taps.current, timeStamp]);
    taps.current = recentTaps;
    if (bpm !== null) setTempo(bpm);
  };

  const changeKit = (kit: SoundKit) => {
    update({ kit });
    preview(kit, true);
  };

  const toggleAccent = (i: number) => {
    const accent = !settings.accents[i];
    update((s) => ({ accents: s.accents.map((a, j) => (j === i ? accent : a)) }));
    preview(settings.kit, accent);
  };

  // Keyboard: space plays, arrows nudge the tempo, T taps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet !== 'none' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.key === 't' || e.key === 'T') {
        tap(e.timeStamp);
      } else if (
        (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
        !(e.target as HTMLElement).closest('[role="slider"]')
      ) {
        e.preventDefault();
        nudge((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const remaining = Math.max(0, rampTotal * (1 - live.progress));

  return (
    <div className="app">
      <nav className="kits" aria-label="Sound">
        {KITS.map((k) => (
          <button
            key={k.id}
            type="button"
            className="kit"
            aria-pressed={settings.kit === k.id}
            onClick={() => changeKit(k.id)}
          >
            {k.label}
          </button>
        ))}
      </nav>

      <div className="main">
        <section className="display">
          <div className="tempo">
            <span className="tempo-unit" aria-hidden="true">
              <NoteGlyph value={settings.noteValue} className="tempo-note" />
              <span className="tempo-eq">=</span>
            </span>
            <Digits className="tempo-value" value={shownBpm} />
            <span className="visually-hidden"> beats per minute</span>
          </div>

          <div className="beats" role="group" aria-label="Accents">
            {settings.accents.map((accent, i) => (
              <button
                key={i}
                type="button"
                className="beat"
                aria-pressed={accent}
                aria-label={`Beat ${i + 1}`}
                onClick={() => toggleAccent(i)}
              >
                <span />
              </button>
            ))}
          </div>

          {settings.rampOn && (
            <button
              type="button"
              className="ramp"
              onClick={() => setSheet('ramp')}
              aria-haspopup="dialog"
              aria-label="Ramp settings"
            >
              <span className="ramp-row">
                <Digits className="ramp-val" value={settings.tempo} />
                {live.done ? (
                  <span className="ramp-time">done</span>
                ) : (
                  <Digits className="ramp-time" value={formatTime(remaining)} />
                )}
                <Digits className="ramp-val" value={settings.rampTo} />
              </span>
              <RangeBar
                start={settings.tempo}
                end={settings.rampTo}
                current={live.bpm}
                showBall={rampStarted && !live.done}
              />
            </button>
          )}
        </section>

        <section className="dial-area">
          <Dial bpm={shownBpm} playing={playing} canResume={settings.rampOn} onNudge={nudge} onToggle={toggle} />
        </section>
      </div>

      <nav className="bar" aria-label="Controls">
        <button
          type="button"
          className="pill"
          onClick={() => setSheet('time')}
          aria-haspopup="dialog"
          aria-label={`Time signature ${settings.beatsPerBar}/${settings.noteValue}`}
        >
          {settings.beatsPerBar}/{settings.noteValue}
        </button>
        <button
          type="button"
          className="round"
          data-on={settings.rampOn}
          onClick={() => setSheet('ramp')}
          aria-haspopup="dialog"
          aria-label={settings.rampOn ? 'Ramp, on' : 'Ramp, off'}
        >
          <RampIcon />
        </button>
        {settings.rampOn ? (
          <button
            type="button"
            className="pill"
            onClick={resetRamp}
            disabled={!rampStarted}
            aria-label="Restart ramp"
          >
            <ResetIcon className="pill-icon" />
          </button>
        ) : (
          <button
            type="button"
            className="pill tap"
            data-flash={tapFlash}
            onPointerDown={(e) => tap(e.timeStamp)}
            onClick={(e) => {
              if (e.detail === 0) tap(e.timeStamp); // keyboard
            }}
          >
            TAP
          </button>
        )}
      </nav>

      <TimeSignatureSheet open={sheet === 'time'} onClose={() => setSheet('none')} settings={settings} update={update} />
      <RampSheet
        open={sheet === 'ramp'}
        onClose={() => setSheet('none')}
        settings={settings}
        update={update}
        plan={plan}
        liveBpm={live.bpm}
        started={rampStarted && !live.done}
      />
    </div>
  );
}
