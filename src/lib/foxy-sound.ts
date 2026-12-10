/** Foxy's tiny synthesised voice: soft squeaks only when the visitor touches him. No audio files. */
export type FoxyChirp = "pet" | "pickup" | "land" | "dizzy" | "angry";

/** Tapping Foxy this many times inside the window counts as hitting him. */
export const HIT_TAPS = 3;
export const HIT_WINDOW_MS = 1500;

/** Adds a tap and says whether Foxy was just hit; a hit clears the run so the next tap starts fresh. */
export function registerTap(taps: number[], now: number): { taps: number[]; hit: boolean } {
  const recent = [...taps.filter((t) => now - t < HIT_WINDOW_MS), now];
  return recent.length >= HIT_TAPS ? { taps: [], hit: true } : { taps: recent, hit: false };
}

/** A squeak bends from `from` up to `peak` and settles on `to`, like a small animal call. */
type Note = { at: number; from: number; peak?: number; to: number; len: number; growl?: boolean };
const TUNES: Record<FoxyChirp, Note[]> = {
  // "mi-ew": two tiny squeaks.
  pet: [{ at: 0, from: 950, peak: 1500, to: 1200, len: 0.1 }, { at: 0.12, from: 1150, peak: 1850, to: 1350, len: 0.13 }],
  // "wee!"
  pickup: [{ at: 0, from: 760, peak: 1750, to: 1500, len: 0.2 }],
  // "boop"
  land: [{ at: 0, from: 640, to: 400, len: 0.08 }, { at: 0.09, from: 820, peak: 1100, to: 960, len: 0.09 }],
  dizzy: [{ at: 0, from: 1250, peak: 1400, to: 850, len: 0.13 }, { at: 0.15, from: 1100, peak: 1250, to: 740, len: 0.13 }, { at: 0.3, from: 950, peak: 1080, to: 620, len: 0.16 }],
  // "grr grr, hmph!"
  angry: [{ at: 0, from: 300, peak: 370, to: 220, len: 0.15, growl: true }, { at: 0.18, from: 290, peak: 350, to: 200, len: 0.19, growl: true }, { at: 0.43, from: 640, to: 430, len: 0.11 }],
};
const VOLUME = 0.028;
let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap or click, so call this from one. */
export function unlockFoxySound(): void {
  if (typeof window === "undefined") return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function foxyChirp(kind: FoxyChirp): void {
  const audio = ctx;
  if (!audio) return;
  // Right after the first tap the browser may still be waking the audio up.
  if (audio.state === "running") play(audio, kind);
  else void audio.resume().then(() => play(audio, kind)).catch(() => undefined);
}

function play(ctx: AudioContext, kind: FoxyChirp): void {
  const start = ctx.currentTime + 0.01;
  // A slightly different pitch every time keeps the voice alive.
  const pitch = 0.94 + Math.random() * 0.14;
  for (const note of TUNES[kind]) {
    const osc = ctx.createOscillator();
    const soften = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const t = start + note.at;
    osc.type = note.growl ? "sawtooth" : "triangle";
    soften.type = "lowpass";
    soften.frequency.value = note.growl ? 900 : 2800;
    osc.frequency.setValueAtTime(note.from * pitch, t);
    if (note.peak) osc.frequency.exponentialRampToValueAtTime(note.peak * pitch, t + note.len * 0.35);
    osc.frequency.exponentialRampToValueAtTime(note.to * pitch, t + note.len);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(VOLUME, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.len);
    osc.connect(soften).connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + note.len + 0.02);
  }
}
