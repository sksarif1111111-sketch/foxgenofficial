/** Foxy's tiny synthesised voice: no audio files, nothing loaded until the visitor first touches the page. */
export type FoxyChirp = "hello" | "talk" | "pickup" | "land" | "dizzy";

type Note = { at: number; from: number; to: number; len: number };
const TUNES: Record<FoxyChirp, Note[]> = {
  // "toon toon toon toon": four rising blips.
  hello: [{ at: 0, from: 880, to: 990, len: 0.09 }, { at: 0.11, from: 1047, to: 1175, len: 0.09 }, { at: 0.22, from: 1319, to: 1480, len: 0.09 }, { at: 0.33, from: 1568, to: 1760, len: 0.13 }],
  talk: [{ at: 0, from: 1047, to: 1245, len: 0.07 }, { at: 0.09, from: 1319, to: 1175, len: 0.08 }],
  pickup: [{ at: 0, from: 700, to: 1500, len: 0.16 }],
  land: [{ at: 0, from: 520, to: 300, len: 0.1 }, { at: 0.1, from: 660, to: 880, len: 0.08 }],
  dizzy: [{ at: 0, from: 1200, to: 800, len: 0.12 }, { at: 0.14, from: 1100, to: 700, len: 0.12 }, { at: 0.28, from: 1000, to: 600, len: 0.14 }],
};
const VOLUME = 0.05;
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
  for (const note of TUNES[kind]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = start + note.at;
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.from, t);
    osc.frequency.exponentialRampToValueAtTime(note.to, t + note.len);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(VOLUME, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + note.len + 0.02);
  }
}
