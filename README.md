# TempoPulse

A quiet metronome for practice: tempo ramps (continuous or in steps), accents, five real sounds.
One fixed screen in portrait and landscape, light and dark, works offline. Built for phones,
iPhone and Android alike.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # tempo math and sample checks
npm run build    # static site in dist/
```

## Put it online

`dist/` is a static site: any static host works. On Vercel: import the repository, keep the
detected Vite settings, deploy. Offline mode and "keep the screen on" need HTTPS, which every
static host provides.

On the phone, open the link and add it to the home screen: it then starts like an app and works
without a connection.

## Controls

Each control has one meaning, with or without a ramp.

- **Big number**: the tempo you hear, or the one you will hear when you press Play.
- **Dial**: faster or slower. With a ramp it moves the whole ramp, start and end together, also
  while playing: the ramp goes on from where it is.
- **Centre button**: Play and Stop. With a ramp it pauses instead, and Play resumes from the bar
  where you paused.
- **Bottom right**: TAP without a ramp. With a ramp, Restart: back to the start of the ramp.
  To start a ramp from a tapped tempo, tap first, then turn the ramp on.
- **Ramp strip**: opens the ramp settings (start, end, duration, gradual or steps, hold or stop).

Nothing moves with the beat: a metronome is for the ears.

## How it works

- **Timing.** Clicks are queued on the Web Audio clock 200 ms ahead, with sample-accurate start
  times. The interface only reads the clock; nothing in React decides when a click sounds.
- **Ramps** (`src/utils/ramp.ts`). Continuous: the tempo rises linearly and each beat lasts exactly
  the time the rising tempo gives it. Steps: whole-number tempos evenly spaced from *from* to *to*,
  each held for N bars, sized to fit the chosen duration. Both end exactly on *to*, then hold it or
  stop at the end of the bar.
- **iPhone.** The audio session is set to `playback`, so clicks play with the silent switch on.
  The screen stays on while playing (Wake Lock: Safari 16.4+, home-screen apps iOS 18.4+).
  After a trip to the background the next Play starts a fresh audio context, which avoids a WebKit
  bug that can leave a resumed one silent. A web app cannot keep playing with the screen locked.
- **Offline.** `vite.config.ts` generates `sw.js` at build time; it precaches the app, the font
  and the ten samples.

## Layout of the code

```
src/
  App.tsx                 screen layout and controls
  components/             Dial, sheets (ramp, time signature), small controls, icons
  hooks/useMetronome.ts   scheduler: plays, pauses, runs the ramp
  hooks/useSettings.ts    settings, remembered between visits
  utils/audioEngine.ts    Web Audio: samples, fallback synthesis, iOS recovery
  utils/audioSamples.ts   sound kits, per-sample gain, audio session
  utils/ramp.ts           tempo math (tested)
  utils/wakeLock.ts       keep the screen on while playing
public/sounds/            the five kits, 48 kHz WAV, normal + accent
```
