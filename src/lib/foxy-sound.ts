/**
 * Storefront opening jingle bells and festive Santa robot tones.
 * Pure Web Audio synthesis — zero audio files, instant playback.
 */
export type FoxyChirp = "pet" | "pickup" | "land" | "dizzy" | "angry";

/** Tapping Foxy this many times inside the window counts as hitting him. */
export const HIT_TAPS = 3;
export const HIT_WINDOW_MS = 1500;

/** Adds a tap and says whether Foxy was just hit; a hit clears the run so the next tap starts fresh. */
export function registerTap(taps: number[], now: number): { taps: number[]; hit: boolean } {
  const recent = [...taps.filter((t) => now - t < HIT_WINDOW_MS), now];
  return recent.length >= HIT_TAPS ? { taps: [], hit: true } : { taps: recent, hit: false };
}

/** A single bell strike in seconds from start, frequency in Hz, and decay length. */
export type BellNote = { at: number; freq: number; len: number; accent?: number };

/** Opening "tung tung tung tung" Jingle Bells motif (E6-E6-E6, E6-E6-E6, E6-G6-C6-D6-E6). */
export const OPENING_JINGLE_NOTES: readonly BellNote[] = [
  { at: 0.0, freq: 1318.5, len: 0.28, accent: 1.0 },
  { at: 0.16, freq: 1318.5, len: 0.28, accent: 0.92 },
  { at: 0.32, freq: 1318.5, len: 0.42, accent: 1.05 },
  { at: 0.6, freq: 1318.5, len: 0.28, accent: 1.0 },
  { at: 0.76, freq: 1318.5, len: 0.28, accent: 0.92 },
  { at: 0.92, freq: 1318.5, len: 0.42, accent: 1.05 },
  { at: 1.2, freq: 1318.5, len: 0.26, accent: 0.98 },
  { at: 1.35, freq: 1568.0, len: 0.26, accent: 1.05 },
  { at: 1.5, freq: 1046.5, len: 0.28, accent: 0.96 },
  { at: 1.66, freq: 1174.7, len: 0.26, accent: 0.96 },
  { at: 1.81, freq: 1318.5, len: 0.58, accent: 1.1 },
];

/** A squeak bends from `from` up to `peak` and settles on `to`, like a small animal call. */
type Note = { at: number; from: number; peak?: number; to: number; len: number; growl?: boolean };

/** Three short Santa / Jingle Bells + cute robot voice reaction phrases that cycle on touch. */
export const SANTA_PHRASES: ReadonlyArray<{ bells: readonly BellNote[]; voice: readonly Note[] }> = [
  {
    // Jingle Bells "tung-tung-tung" + cute robot "ho-ho!" chirp
    bells: [
      { at: 0.0, freq: 1318.5, len: 0.26, accent: 1.0 },
      { at: 0.15, freq: 1318.5, len: 0.26, accent: 0.95 },
      { at: 0.3, freq: 1318.5, len: 0.4, accent: 1.08 },
    ],
    voice: [
      { at: 0.48, from: 680, peak: 980, to: 760, len: 0.11 },
      { at: 0.62, from: 780, peak: 1160, to: 880, len: 0.13 },
    ],
  },
  {
    // "We Wish You a Merry Christmas" sparkling bell phrase + happy robot beep
    bells: [
      { at: 0.0, freq: 1046.5, len: 0.24, accent: 0.95 },
      { at: 0.15, freq: 1396.9, len: 0.24, accent: 1.05 },
      { at: 0.3, freq: 1396.9, len: 0.18, accent: 0.92 },
      { at: 0.42, freq: 1568.0, len: 0.22, accent: 1.02 },
      { at: 0.56, freq: 1396.9, len: 0.22, accent: 0.96 },
      { at: 0.7, freq: 1318.5, len: 0.24, accent: 0.95 },
      { at: 0.85, freq: 1174.7, len: 0.38, accent: 1.0 },
    ],
    voice: [{ at: 0.98, from: 860, peak: 1420, to: 1180, len: 0.14 }],
  },
  {
    // Jingle Bells turnaround + playful Santa robot trill
    bells: [
      { at: 0.0, freq: 1318.5, len: 0.24, accent: 1.0 },
      { at: 0.14, freq: 1568.0, len: 0.24, accent: 1.06 },
      { at: 0.28, freq: 1046.5, len: 0.24, accent: 0.96 },
      { at: 0.43, freq: 1174.7, len: 0.24, accent: 0.96 },
      { at: 0.57, freq: 1318.5, len: 0.44, accent: 1.08 },
    ],
    voice: [
      { at: 0.72, from: 740, peak: 1240, to: 980, len: 0.11 },
      { at: 0.86, from: 980, peak: 1520, to: 1280, len: 0.14 },
    ],
  },
];

export function nextSantaPhrase(index: number): number {
  return ((index % SANTA_PHRASES.length) + SANTA_PHRASES.length) % SANTA_PHRASES.length;
}

const TUNES: Record<Exclude<FoxyChirp, "pet">, Note[]> = {
  // "wee!"
  pickup: [{ at: 0, from: 760, peak: 1750, to: 1500, len: 0.2 }],
  // "boop"
  land: [{ at: 0, from: 640, to: 400, len: 0.08 }, { at: 0.09, from: 820, peak: 1100, to: 960, len: 0.09 }],
  dizzy: [{ at: 0, from: 1250, peak: 1400, to: 850, len: 0.13 }, { at: 0.15, from: 1100, peak: 1250, to: 740, len: 0.13 }, { at: 0.3, from: 950, peak: 1080, to: 620, len: 0.16 }],
  // "grr grr, hmph!"
  angry: [{ at: 0, from: 300, peak: 370, to: 220, len: 0.15, growl: true }, { at: 0.18, from: 290, peak: 350, to: 200, len: 0.19, growl: true }, { at: 0.43, from: 640, to: 430, len: 0.11 }],
};

const VOICE_VOLUME = 0.065;
const BELL_VOLUME = 0.09;
let ctx: AudioContext | null = null;
let phraseIndex = 0;
let openingPlayed = false;
let noiseBuffer: AudioBuffer | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new AudioContext();
    return ctx;
  } catch {
    ctx = null;
    return null;
  }
}

function getNoiseBuffer(audio: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === audio.sampleRate) return noiseBuffer;
  const len = Math.floor(audio.sampleRate * 0.08);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
  noiseBuffer = buf;
  return buf;
}

function playBellStrike(audio: AudioContext, start: number, note: BellNote, scale = 1): void {
  const t = start + note.at;
  const amp = BELL_VOLUME * (note.accent ?? 1) * scale;
  // Metallic bell partials (fundamental + bright overtones) give the crisp "tung-tung" sleigh bell ring.
  const partials: ReadonlyArray<[number, number, number]> = [
    [1, 1.0, note.len],
    [2.0, 0.38, note.len * 0.72],
    [2.756, 0.24, note.len * 0.5],
    [4.07, 0.1, note.len * 0.32],
  ];
  for (const [ratio, weight, decay] of partials) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq * ratio, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp * weight, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }
  // Tiny high-passed shimmer burst for the sleigh-bell jingle rattle.
  const src = audio.createBufferSource();
  const hp = audio.createBiquadFilter();
  const ng = audio.createGain();
  src.buffer = getNoiseBuffer(audio);
  hp.type = "bandpass";
  hp.frequency.value = 7200;
  hp.Q.value = 2.4;
  ng.gain.setValueAtTime(amp * 0.42, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
  src.connect(hp).connect(ng).connect(audio.destination);
  src.start(t);
}

function playVoiceNotes(audio: AudioContext, start: number, notes: readonly Note[], pitch: number): void {
  for (const note of notes) {
    const osc = audio.createOscillator();
    const soften = audio.createBiquadFilter();
    const gain = audio.createGain();
    const t = start + note.at;
    osc.type = note.growl ? "sawtooth" : "triangle";
    soften.type = "lowpass";
    soften.frequency.value = note.growl ? 900 : 3000;
    osc.frequency.setValueAtTime(note.from * pitch, t);
    if (note.peak) osc.frequency.exponentialRampToValueAtTime(note.peak * pitch, t + note.len * 0.35);
    osc.frequency.exponentialRampToValueAtTime(note.to * pitch, t + note.len);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(VOICE_VOLUME, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.len);
    osc.connect(soften).connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + note.len + 0.02);
  }
}

function withRunningAudio(fn: (audio: AudioContext) => void): boolean {
  const audio = ensureContext();
  if (!audio) return false;
  if (audio.state === "running") {
    fn(audio);
    return true;
  }
  void audio.resume().then(() => {
    if (audio.state === "running") fn(audio);
  }).catch(() => undefined);
  return false;
}

/** Browsers only allow sound after a tap or click, so call this from one. */
export function unlockFoxySound(): void {
  const audio = ensureContext();
  if (audio && audio.state === "suspended") void audio.resume().catch(() => undefined);
}

/** Plays the festive "tung tung tung tung" Jingle Bells opening chime once per page load. */
export function playOpeningJingle(): boolean {
  if (openingPlayed) return false;
  const audio = ensureContext();
  if (!audio || audio.state !== "running") return false;
  openingPlayed = true;
  const start = audio.currentTime + 0.02;
  for (const note of OPENING_JINGLE_NOTES) playBellStrike(audio, start, note, 1.0);
  return true;
}

/**
 * Attempts to play the opening Jingle Bells immediately when the storefront loads.
 * If the browser blocks autoplay before a user gesture, plays automatically on the very first tap/key
 * (unless that first tap was directly on a robot, which plays its own Santa chime instead).
 */
export function armOpeningJingle(): () => void {
  if (typeof window === "undefined" || openingPlayed) return () => undefined;
  const audio = ensureContext();
  if (audio?.state === "running") {
    playOpeningJingle();
    return () => undefined;
  }
  const trigger = (event: Event) => {
    cleanup();
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-robot-sound="true"]')) {
      openingPlayed = true;
      return;
    }
    if (openingPlayed) return;
    openingPlayed = true;
    withRunningAudio((running) => {
      const start = running.currentTime + 0.02;
      for (const note of OPENING_JINGLE_NOTES) playBellStrike(running, start, note, 1.0);
    });
  };
  const cleanup = () => {
    window.removeEventListener("pointerdown", trigger, true);
    window.removeEventListener("keydown", trigger, true);
  };
  window.addEventListener("pointerdown", trigger, { capture: true, passive: true });
  window.addEventListener("keydown", trigger, { capture: true });
  // Also try resuming right away for browsers that already permit autoplay.
  if (audio && audio.state === "suspended") {
    void audio.resume().then(() => {
      if (audio.state === "running" && !openingPlayed) {
        cleanup();
        playOpeningJingle();
      }
    }).catch(() => undefined);
  }
  return cleanup;
}

function playSantaRobot(audio: AudioContext, pitchOffset: number): void {
  const idx = nextSantaPhrase(phraseIndex);
  phraseIndex = idx + 1;
  const phrase = SANTA_PHRASES[idx] ?? SANTA_PHRASES[0]!;
  const start = audio.currentTime + 0.01;
  const pitch = pitchOffset + Math.random() * 0.08;
  for (const bell of phrase.bells) playBellStrike(audio, start, bell, 0.9);
  playVoiceNotes(audio, start, phrase.voice, pitch);
}

export function foxyChirp(kind: FoxyChirp): void {
  openingPlayed = true;
  withRunningAudio((audio) => play(audio, kind));
}

/** Festive Santa / Jingle Bells + cute robot voice reaction when the Home hero robot is tapped. */
export function heroRobotChime(): void {
  openingPlayed = true;
  withRunningAudio((audio) => playSantaRobot(audio, 0.92));
}

/** Test-only helper to reset module state between unit tests. */
export function resetSoundStateForTest(): void {
  openingPlayed = false;
  phraseIndex = 0;
}

function play(audio: AudioContext, kind: FoxyChirp): void {
  if (kind === "pet") {
    playSantaRobot(audio, 0.98);
    return;
  }
  const start = audio.currentTime + 0.01;
  const pitch = 0.94 + Math.random() * 0.14;
  if (kind === "pickup") {
    playBellStrike(audio, start, { at: 0, freq: 1318.5, len: 0.24, accent: 0.8 }, 0.85);
    playBellStrike(audio, start, { at: 0.09, freq: 1568.0, len: 0.28, accent: 0.85 }, 0.85);
  } else if (kind === "land") {
    playBellStrike(audio, start, { at: 0, freq: 1174.7, len: 0.24, accent: 0.7 }, 0.8);
  } else if (kind === "angry") {
    playBellStrike(audio, start, { at: 0, freq: 523.25, len: 0.22, accent: 0.65 }, 0.75);
  }
  playVoiceNotes(audio, start, TUNES[kind], pitch);
}
