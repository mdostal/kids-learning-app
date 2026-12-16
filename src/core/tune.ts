/**
 * The tune engine (Music Pond, PANT-1671): every note, drum and animal sound
 * in the app is built here in code from plain oscillators, so nothing is
 * sampled or copied (README originality rule; docs/sources.md). No Phaser and
 * no audio here: these are the notes, and SoundGate.play turns them into sound
 * (only after the child's first tap, and never while muted).
 *
 * - The xylophone's 8 bars play one major scale, C5 up to C6, in equal
 *   temperament (each semitone is the twelfth root of 2 above the last).
 * - The drum is a short low tone that drops in pitch (a "tom"), the long beat
 *   rings twice as long.
 * - Sound match's animal and thing sounds are short glides and buzzes made up
 *   for this app.
 * - Rhythms are lists of short and long beats; matchRhythm checks a child's
 *   taps by the gaps between them, so a late first tap never counts against them.
 */

import type { Tone } from './sound';

/** Pitch of the note `semitones` above A4 (440 Hz), rounded to 0.01 Hz. */
export function noteFreq(semitones: number): number {
  return Math.round(440 * 2 ** (semitones / 12) * 100) / 100;
}

/** C5 D5 E5 F5 G5 A5 B5 C6, as semitones from A4. */
const MAJOR_FROM_C5 = [3, 5, 7, 8, 10, 12, 14, 15] as const;

/** The 8 xylophone bars' pitches, low to high. */
export const SCALE: readonly number[] = MAJOR_FROM_C5.map(noteFreq);
export const BARS = SCALE.length;

/** One xylophone bar: a bright triangle "tink" that fades. */
export function barNote(bar: number): Tone[] {
  const freq = SCALE[Math.min(BARS - 1, Math.max(0, bar))];
  return [{ freq, ms: 380, wave: 'triangle' }];
}

/** A tune made of bars, with a short rest after each note so they read as separate. */
export function barTune(bars: readonly number[], gapMs = 220): Tone[] {
  return bars.flatMap((b) => [...barNote(b), { freq: 0, ms: gapMs }]);
}

/** A drum hit: a low tone dropping in pitch. Long beats ring longer. */
export function drumHit(long = false): Tone[] {
  return [{ freq: 190, to: 70, ms: long ? 360 : 180, wave: 'triangle' }];
}

/** Beats of a rhythm: 1 is a short beat, 2 a long one (twice as long before the next). */
export type Beat = 1 | 2;

/** A rhythm as drum hits with rests, at `beatMs` per short beat. */
export function rhythmTune(beats: readonly Beat[], beatMs: number): Tone[] {
  return beats.flatMap((b) => {
    const hit = drumHit(b === 2);
    return [...hit, { freq: 0, ms: Math.max(0, b * beatMs - hit[0].ms) }];
  });
}

/** When each beat starts, in ms from the first. */
export function beatTimes(beats: readonly Beat[], beatMs: number): number[] {
  const out: number[] = [];
  let t = 0;
  for (const b of beats) {
    out.push(t);
    t += b * beatMs;
  }
  return out;
}

/**
 * Do the taps copy the rhythm? There must be one tap per beat, and each gap
 * between taps must be within `windowMs` of the rhythm's own gap. The first
 * tap starts the clock, so starting late is fine.
 */
export function matchRhythm(taps: readonly number[], beats: readonly Beat[], beatMs: number, windowMs: number): boolean {
  if (taps.length !== beats.length) return false;
  const want = beatTimes(beats, beatMs);
  for (let i = 1; i < taps.length; i++) {
    const gap = taps[i] - taps[i - 1];
    const wantGap = want[i] - want[i - 1];
    if (Math.abs(gap - wantGap) > windowMs) return false;
  }
  return true;
}

/** How fast the drums go: the grown-up's tempo setting (src/core/progress.ts). */
export type Tempo = 'normal' | 'slow';
export const TEMPOS: readonly Tempo[] = ['normal', 'slow'];

/** Ms per short beat, and how far off a tap may be (plan: wide, ±250 ms, wider when slow). */
export const TEMPO: Record<Tempo, { beatMs: number; windowMs: number }> = {
  normal: { beatMs: 700, windowMs: 250 },
  slow: { beatMs: 1000, windowMs: 350 },
};

/**
 * Things that make a sound in Sound match (CA-06). Each has a picture already
 * in docs/art, a made-up sound built from oscillators, and a caption (the
 * sound written as a word, for children who can read it and for grown-ups;
 * the view also draws the sound's shape for children who can't).
 */
export const SOUND_THINGS = {
  cat: {
    caption: 'Mew!',
    tones: [{ freq: 520, to: 820, ms: 220, wave: 'triangle' }, { freq: 820, to: 480, ms: 300, wave: 'triangle' }],
  },
  dog: {
    caption: 'Woof woof!',
    tones: [{ freq: 330, to: 190, ms: 150, wave: 'square', vol: 0.5 }, { freq: 0, ms: 120 }, { freq: 330, to: 190, ms: 150, wave: 'square', vol: 0.5 }],
  },
  duck: {
    caption: 'Quack!',
    tones: [{ freq: 560, to: 380, ms: 170, wave: 'sawtooth', vol: 0.45 }, { freq: 0, ms: 90 }, { freq: 560, to: 380, ms: 170, wave: 'sawtooth', vol: 0.45 }],
  },
  pig: {
    caption: 'Oink oink!',
    tones: [{ freq: 240, to: 180, ms: 140, wave: 'sawtooth', vol: 0.5 }, { freq: 0, ms: 80 }, { freq: 260, to: 170, ms: 160, wave: 'sawtooth', vol: 0.5 }],
  },
  hen: {
    caption: 'Cluck cluck!',
    tones: [{ freq: 700, to: 500, ms: 80, wave: 'square', vol: 0.4 }, { freq: 0, ms: 70 }, { freq: 700, to: 500, ms: 80, wave: 'square', vol: 0.4 }, { freq: 0, ms: 70 }, { freq: 900, to: 600, ms: 160, wave: 'square', vol: 0.4 }],
  },
  frog: {
    caption: 'Ribbit!',
    tones: [{ freq: 200, to: 150, ms: 90, wave: 'square', vol: 0.5 }, { freq: 0, ms: 40 }, { freq: 230, to: 160, ms: 140, wave: 'square', vol: 0.5 }],
  },
  bird: {
    caption: 'Tweet tweet!',
    tones: [{ freq: 2100, to: 2700, ms: 90 }, { freq: 0, ms: 60 }, { freq: 2100, to: 2900, ms: 90 }, { freq: 0, ms: 60 }, { freq: 2300, to: 3000, ms: 120 }],
  },
  bee: {
    caption: 'Bzzz!',
    tones: [{ freq: 210, to: 240, ms: 300, wave: 'sawtooth', vol: 0.35 }, { freq: 240, to: 200, ms: 300, wave: 'sawtooth', vol: 0.35 }],
  },
  owl: {
    caption: 'Hoo hoo!',
    tones: [{ freq: 390, to: 360, ms: 260 }, { freq: 0, ms: 140 }, { freq: 390, to: 340, ms: 420 }],
  },
  train: {
    caption: 'Toot toot!',
    tones: [{ freq: 466, ms: 220, wave: 'square', vol: 0.4 }, { freq: 0, ms: 90 }, { freq: 466, ms: 380, wave: 'square', vol: 0.4 }],
  },
} as const satisfies Record<string, { caption: string; tones: readonly Tone[] }>;

export type SoundThing = keyof typeof SOUND_THINGS;
export const SOUND_IDS = Object.keys(SOUND_THINGS) as SoundThing[];

/** How long a list of notes lasts, in ms. */
export function tuneMs(tones: readonly Tone[]): number {
  return tones.reduce((t, n) => t + n.ms, 0);
}

/**
 * The shape of a sound for its picture caption: each note's start and end
 * pitch as 0 (low) to 1 (high) on a log scale, with its share of the time.
 * Rests are gaps. Band A captions draw this as a line (no reading needed).
 */
export function soundShape(tones: readonly Tone[]): { from: number; to: number; start: number; end: number }[] {
  const total = tuneMs(tones) || 1;
  const lo = Math.log2(150);
  const hi = Math.log2(3200);
  const y = (f: number) => Math.min(1, Math.max(0, (Math.log2(f) - lo) / (hi - lo)));
  const out: { from: number; to: number; start: number; end: number }[] = [];
  let t = 0;
  for (const n of tones) {
    if (n.freq > 0) out.push({ from: y(n.freq), to: y(n.to ?? n.freq), start: t / total, end: (t + n.ms) / total });
    t += n.ms;
  }
  return out;
}

/** Breathing buddy (CA-08): how long each half of a breath takes, slow and even. */
export const BREATH = { inMs: 3500, outMs: 4500 } as const;
/** How many breaths a grown-up can pick (plan 5.6: 3, 5 or 10). */
export const BREATH_COUNTS = [3, 5, 10] as const;
export type BreathCount = (typeof BREATH_COUNTS)[number];

/**
 * C major pentatonic C5 D5 E5 G5 A5 C6 D6 E6, as semitones from A4: the
 * musical toys on the home map (PANT-2650 plan §2.1). No semitone steps and
 * no tritone, so any notes a child hits together sound pleasant. The Music
 * Pond keeps its major SCALE, because it teaches tunes.
 */
const PENTA_FROM_C5 = [3, 5, 7, 10, 12, 15, 17, 19] as const;

/** Shift of the toys' scale in semitones, to sit in the key of the home track (docs/decisions.md). */
export const TOY_ROOT_SHIFT = 0;

/** The toys' 8 pentatonic pitches, low to high (scale degrees 0 to 7). */
export const PENTA: readonly number[] = PENTA_FROM_C5.map((s) => noteFreq(s + TOY_ROOT_SHIFT));
