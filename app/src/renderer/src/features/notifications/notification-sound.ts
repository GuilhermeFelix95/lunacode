export type NotificationTone = 'done' | 'attention' | 'error';

interface ToneNote {
  freq: number;
  delay: number;
  dur: number;
}

const PEAK_GAIN = 0.55;
const HARMONIC_GAIN = 0.2;

const TONES: Record<NotificationTone, ToneNote[]> = {
  // Bright three-note ascending Luna chime when a response or orchestration finishes.
  done: [
    { freq: 587.33, delay: 0, dur: 0.16 },
    { freq: 880, delay: 0.1, dur: 0.18 },
    { freq: 1174.66, delay: 0.2, dur: 0.32 },
  ],
  // Crisp attention chime when permission or user choice is needed.
  attention: [
    { freq: 783.99, delay: 0, dur: 0.14 },
    { freq: 1046.5, delay: 0.12, dur: 0.16 },
    { freq: 1318.51, delay: 0.24, dur: 0.28 },
  ],
  // Clear descending two-tone alert on failure.
  error: [
    { freq: 493.88, delay: 0, dur: 0.16 },
    { freq: 349.23, delay: 0.14, dur: 0.28 },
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

function scheduleVoice(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freq: number,
  start: number,
  dur: number,
  peak: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Plays a loud synthesized Luna chime using Web Audio API (no external audio files). */
export function playNotificationChime(tone: NotificationTone): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-6, ctx.currentTime);
    limiter.ratio.setValueAtTime(8, ctx.currentTime);
    limiter.connect(ctx.destination);

    const base = ctx.currentTime;
    for (const note of TONES[tone]) {
      const start = base + note.delay;
      scheduleVoice(ctx, limiter, 'triangle', note.freq, start, note.dur, PEAK_GAIN);
      scheduleVoice(ctx, limiter, 'sine', note.freq * 2, start, note.dur * 0.85, HARMONIC_GAIN);
    }
  } catch {
    // Ignore audio context restrictions in headless/test environments.
  }
}
