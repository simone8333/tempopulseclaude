/**
 * Keeps the screen on while the metronome plays (Screen Wake Lock API).
 * Supported by Chrome on Android and by Safari 16.4+; in iOS home-screen apps from iOS 18.4.
 * The system drops the lock when the page is hidden, so it is taken again on return.
 */

let sentinel: WakeLockSentinel | null = null;
let wanted = false;
let listening = false;

async function acquire(): Promise<void> {
  if (sentinel || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  if (document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wanted) {
      await lock.release();
      return;
    }
    sentinel = lock;
    lock.addEventListener('release', () => {
      if (sentinel === lock) sentinel = null;
    });
  } catch {
    // Refused (low battery mode, unsupported context): the metronome still works.
  }
}

export function keepScreenOn(on: boolean): void {
  wanted = on;
  if (!listening && typeof document !== 'undefined') {
    listening = true;
    document.addEventListener('visibilitychange', () => {
      if (wanted && document.visibilityState === 'visible') void acquire();
    });
  }
  if (on) {
    void acquire();
  } else if (sentinel) {
    const lock = sentinel;
    sentinel = null;
    void lock.release().catch(() => {});
  }
}
