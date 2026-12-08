/**
 * TempoPulse — a quiet metronome. Washi paper, sumi ink, moss green.
 * One fixed screen, no scrolling, in portrait and landscape; settings live in two sheets.
 * Nothing on screen moves with the beat: you listen to a metronome, you don't watch it.
 * The only thing that moves is the ball on the ramp bar, to show where the ramp is.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dial } from './components/Dial';
import { Digits } from './components/Digits';
import { NoteGlyph, RampIcon, ResetIcon } from './components/icons';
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

  // During a ramp the tempo belongs to the ramp: the dial and TAP wait for Reset.
  const locked = settings.rampOn && rampStarted;
  const shownBpm = rampStarted ? live.bpm : settings.tempo;

  const setTempo = useCallback((tempo: number) => update({ tempo }), [update]);

  const tap = (timeStamp: number) => {
    if (locked) return;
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
        !locked &&
        !(e.target as HTMLElement).closest('[role="slider"]')
      ) {
        e.preventDefault();
        setTempo(settings.tempo + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1));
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
          <div className="tempo" aria-label={`${shownBpm} beats per minute`}>
            <span className="tempo-unit" aria-hidden="true">
              <NoteGlyph value={settings.noteValue} className="tempo-note" />
              <span className="tempo-eq">=</span>
            </span>
            <Digits className="tempo-value" value={shownBpm} />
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
            <div className="ramp">
              <button type="button" className="ramp-open" onClick={() => setSheet('ramp')} aria-label="Ramp settings">
                <span className="ramp-row">
                  <Digits className="ramp-val" value={settings.tempo} />
                  {live.done ? <span className="ramp-time">done</span> : <Digits className="ramp-time" value={formatTime(remaining)} />}
                  <Digits className="ramp-val" value={settings.rampTo} />
                </span>
                <RangeBar start={settings.tempo} end={settings.rampTo} current={live.bpm} showBall={rampStarted} />
              </button>
              <button
                type="button"
                className="icon-btn ramp-reset"
                onClick={resetRamp}
                aria-label="Restart ramp"
                disabled={!rampStarted}
              >
                <ResetIcon />
              </button>
            </div>
          )}
        </section>

        <section className="dial-area">
          <Dial bpm={settings.tempo} playing={playing} locked={locked} onBpmChange={setTempo} onToggle={toggle} />
        </section>
      </div>

      <nav className="bar" aria-label="Controls">
        <button type="button" className="pill" onClick={() => setSheet('time')} aria-label="Time signature">
          {settings.beatsPerBar}/{settings.noteValue}
        </button>
        <button
          type="button"
          className="round"
          aria-pressed={settings.rampOn}
          onClick={() => setSheet('ramp')}
          aria-label="Ramp"
        >
          <RampIcon />
        </button>
        <button
          type="button"
          className="pill tap"
          data-flash={tapFlash}
          disabled={locked}
          onPointerDown={(e) => tap(e.timeStamp)}
          onClick={(e) => {
            if (e.detail === 0) tap(e.timeStamp); // keyboard
          }}
        >
          TAP
        </button>
      </nav>

      <TimeSignatureSheet open={sheet === 'time'} onClose={() => setSheet('none')} settings={settings} update={update} />
      <RampSheet
        open={sheet === 'ramp'}
        onClose={() => setSheet('none')}
        settings={settings}
        update={update}
        plan={plan}
        liveBpm={live.bpm}
        started={rampStarted}
      />
    </div>
  );
}
