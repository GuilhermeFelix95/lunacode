export type NotificationTone = 'done' | 'attention' | 'error';

const TONES: Record<NotificationTone, Array<{ freq: number; delay: number; dur: number }>> = {
  // Warm ascending chime when a response or orchestration finishes.
  done: [
    { freq: 587.33, delay: 0, dur: 0.14 },
    { freq: 880, delay: 0.09, dur: 0.22 },
  ],
  // Crisp two-tone ping when permission or user choice is needed.
  attention: [
    { freq: 783.99, delay: 0, dur: 0.11 },
    { freq: 1046.5, delay: 0.12, dur: 0.18 },
  ],
  // Soft descending tone on failure.
  error: [
    { freq: 440, delay: 0, dur: 0.13 },
    { freq: 349.23, delay: 0.11, dur: 0.2 },
  ],
};

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  sharedCtx ??= new Ctor();
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => undefined);
  }
  return sharedCtx;
}

/** Plays a subtle synthesized Luna chime using Web Audio API (no external audio files). */
export function playNotificationChime(tone: NotificationTone): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const base = ctx.currentTime;
    for (const note of TONES[tone]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, base + note.delay);
      gain.gain.setValueAtTime(0.0001, base + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.08, base + note.delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, base + note.delay + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(base + note.delay);
      osc.stop(base + note.delay + note.dur + 0.02);
    }
  } catch {
    // Ignore audio context restrictions in headless/test environments.
  }
}
