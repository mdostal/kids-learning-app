/**
 * The Music Box & Forest Band Jam Studio at the Chime Bridge Pavilion (PANT-2833).
 *
 * A wooden music-box drum turns through 8 steps with two rows: a melody row of
 * chime pins (scale degrees 0..7 of the toys' pentatonic `PENTA`) and a rhythm
 * row of drum and maraca beats. Every pin is pentatonic, so any song a child
 * makes sounds harmonious.
 *
 * - Guided Light: high or low, fast or slow, and the names xylophone, bell,
 *   flute and drum. Finishing it opens free play.
 * - Guided Deeper: echo three 4-note melodies shown as pins, then lay a drum
 *   on each marked beat under a melody.
 * - Free play: a song of its own (never touched by the lessons), saved per child.
 *
 * A wrong answer is never refused loudly: the rules only say no, and the
 * dialog repeats the cue. Pure data and rules (no DOM, no audio).
 */

import type { Tone } from '../sound';
import { drumHit } from '../tune';
import { toyFreq, toyNote } from './foleyToys';

export const STEPS = 8;
export const DEGREES = 8;
export const melodyVoices = ['xylophone', 'bell', 'kalimba', 'flute'] as const;
export type MelodyVoice = typeof melodyVoices[number];
export const beatVoices = ['drum', 'maracas'] as const;
export type BeatVoice = typeof beatVoices[number];
export type Instrument = MelodyVoice | BeatVoice;
export const instruments: readonly Instrument[] = [...melodyVoices, ...beatVoices];
export const tempos = ['slow', 'fast'] as const;
export type Tempo = typeof tempos[number];
/** Milliseconds per drum step; calm mode plays a quarter slower. */
export const STEP_MS: Record<Tempo, number> = { slow: 560, fast: 300 };

export type Choice = 'high' | 'low' | Tempo | Instrument;
export type Lesson =
  | { kind: 'pitch'; answer: 'high' | 'low' }
  | { kind: 'tempo'; answer: Tempo }
  | { kind: 'name'; answer: Instrument }
  | { kind: 'echo'; melody: readonly number[] }
  | { kind: 'layer'; melody: readonly (number | null)[]; beats: readonly number[] };

export const LIGHT: readonly Lesson[] = [
  { kind: 'pitch', answer: 'high' },
  { kind: 'pitch', answer: 'low' },
  { kind: 'tempo', answer: 'fast' },
  { kind: 'tempo', answer: 'slow' },
  { kind: 'name', answer: 'xylophone' },
  { kind: 'name', answer: 'bell' },
  { kind: 'name', answer: 'flute' },
  { kind: 'name', answer: 'drum' },
];
export const DEEPER: readonly Lesson[] = [
  { kind: 'echo', melody: [0, 2, 4, 2] },
  { kind: 'echo', melody: [4, 3, 2, 0] },
  { kind: 'echo', melody: [0, 4, 7, 4] },
  { kind: 'layer', melody: [0, null, 2, 4, 5, null, 4, 2], beats: [0, 2, 4, 6] },
];
export const LESSONS: readonly Lesson[] = [...LIGHT, ...DEEPER];

export interface Song {
  melody: (number | null)[];
  beats: (BeatVoice | null)[];
  voice: MelodyVoice;
  tempo: Tempo;
}

export interface JamSave {
  /** The next guided lesson (an index into LESSONS). */
  step: number;
  /** The free-play song. */
  song: Song;
}

export function emptySong(): Song {
  return { melody: Array(STEPS).fill(null), beats: Array(STEPS).fill(null), voice: 'xylophone', tempo: 'slow' };
}

export function isMelodyVoice(v: unknown): v is MelodyVoice {
  return melodyVoices.some(m => m === v);
}

export function isBeatVoice(v: unknown): v is BeatVoice {
  return beatVoices.some(b => b === v);
}

function readSong(v: unknown): Song | undefined {
  if (!v || typeof v !== 'object') return;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.melody) || !Array.isArray(o.beats)) return;
  const song = emptySong();
  for (let i = 0; i < STEPS; i++) {
    const d = o.melody[i];
    if (Number.isInteger(d) && (d as number) >= 0 && (d as number) < DEGREES) song.melody[i] = d as number;
    const b = o.beats[i];
    if (isBeatVoice(b)) song.beats[i] = b;
  }
  if (isMelodyVoice(o.voice)) song.voice = o.voice;
  if (o.tempo === 'fast') song.tempo = 'fast';
  return song;
}

/** A saved jam, checked and bounded; undefined for anything unknown or empty. */
export function readJam(v: unknown): JamSave | undefined {
  if (!v || typeof v !== 'object') return;
  const o = v as Record<string, unknown>;
  const step = Number.isInteger(o.step) && (o.step as number) > 0 && (o.step as number) < LESSONS.length ? o.step as number : 0;
  const song = readSong(o.song) ?? emptySong();
  const blank = JSON.stringify(song) === JSON.stringify(emptySong());
  if (!step && blank) return;
  return { step, song };
}

export class BandJam {
  free = false;
  step = 0;
  /** Pins matched so far in the current echo. */
  echoed = 0;
  /** The guided layer lesson's rhythm row (kept apart from the free-play song). */
  layered: (BeatVoice | null)[] = Array(STEPS).fill(null);
  song: Song = emptySong();

  constructor(save?: JamSave) {
    if (!save) return;
    this.step = save.step;
    this.song = readSong(save.song) ?? emptySong();
  }

  get lesson(): Lesson | undefined {
    return this.free ? undefined : LESSONS[this.step];
  }

  get stage(): 'light' | 'deeper' | 'free' {
    return this.free ? 'free' : this.step < LIGHT.length ? 'light' : 'deeper';
  }

  /** The pin degree the current echo wants next. */
  get echoNext(): number | undefined {
    const l = this.lesson;
    return l?.kind === 'echo' ? l.melody[this.echoed] : undefined;
  }

  /** What the drum shows: the lesson's tune while guided, the child's song in free play. */
  get shown(): Song {
    const l = this.lesson;
    if (l?.kind === 'echo') return { ...emptySong(), melody: [...l.melody, ...Array(STEPS - l.melody.length).fill(null)] };
    if (l?.kind === 'layer') return { ...emptySong(), melody: [...l.melody], beats: [...this.layered] };
    return l ? { ...emptySong(), voice: this.song.voice } : this.song;
  }

  /** Answer a Light question. True when right; the lesson moves on. */
  answer(choice: Choice): boolean {
    const l = this.lesson;
    if (!l || (l.kind !== 'pitch' && l.kind !== 'tempo' && l.kind !== 'name') || l.answer !== choice) return false;
    this.next();
    return true;
  }

  /** A chime pin tapped during an echo. True when it is the next note. */
  pin(degree: number): boolean {
    if (this.echoNext !== degree) return false;
    this.echoed++;
    const l = this.lesson;
    if (l?.kind === 'echo' && this.echoed >= l.melody.length) this.next();
    return true;
  }

  /** A beat laid on a rhythm step: the layer lesson wants a drum on each marked beat. */
  layBeat(at: number, voice: BeatVoice): boolean {
    const l = this.lesson;
    if (this.free) return this.setBeat(at, voice);
    if (l?.kind !== 'layer' || voice !== 'drum' || !l.beats.includes(at) || this.layered[at]) return false;
    this.layered[at] = 'drum';
    if (l.beats.every(b => this.layered[b])) this.next();
    return true;
  }

  /** The rhythm steps the layer lesson still wants a drum on. */
  get beatsWanted(): number[] {
    const l = this.lesson;
    return l?.kind === 'layer' ? l.beats.filter(b => !this.layered[b]) : [];
  }

  /** Free play: put a pin on a melody step; the same pin again takes it off. */
  setNote(at: number, degree: number): boolean {
    if (!this.free || at < 0 || at >= STEPS || degree < 0 || degree >= DEGREES) return false;
    this.song.melody[at] = this.song.melody[at] === degree ? null : degree;
    return true;
  }

  /** Free play: put a beat on a rhythm step; the same beat again takes it off. */
  setBeat(at: number, voice: BeatVoice): boolean {
    if (!this.free || at < 0 || at >= STEPS) return false;
    this.song.beats[at] = this.song.beats[at] === voice ? null : voice;
    return true;
  }

  clear() {
    if (this.free) this.song = { ...emptySong(), voice: this.song.voice, tempo: this.song.tempo };
  }

  get save(): JamSave {
    return { step: this.step, song: { ...this.song, melody: [...this.song.melody], beats: [...this.song.beats] } };
  }

  /** On to the next lesson. Light done opens free play; Deeper done opens it again and starts Deeper over. */
  private next() {
    this.step++;
    this.echoed = 0;
    this.layered = Array(STEPS).fill(null);
    if (this.step === LIGHT.length) this.free = true;
    if (this.step >= LESSONS.length) {
      this.step = LIGHT.length;
      this.free = true;
    }
  }
}

/** How long one step lasts (ms). */
export function stepMs(tempo: Tempo, calm = false): number {
  return Math.round(STEP_MS[tempo] * (calm ? 1.25 : 1));
}

/**
 * One instrument sound as lists to play in the same frame (they overlap).
 * Every tone is built from plain oscillators (README originality rule).
 */
export function instrumentTones(inst: Instrument, degree = 0, calm = false): Tone[][] {
  const k = calm ? 0.6 : 1;
  const f = toyFreq(degree);
  switch (inst) {
    case 'xylophone': {
      const n = toyNote('marimba', degree, [], { calm });
      return [n.body, n.partial].filter(t => t.length);
    }
    case 'bell': {
      const n = toyNote('celesta', degree, [], { calm });
      return [n.body, n.partial];
    }
    case 'kalimba':
      return [[{ freq: f, ms: 340, wave: 'triangle', vol: 0.5 * k }], [{ freq: f * 3, ms: 60, wave: 'sine', vol: 0.08 * k }]];
    case 'flute':
      // The humming plushie: a long soft sine that leans up into the note.
      return [[{ freq: f * 0.98, to: f, ms: 620, wave: 'sine', vol: 0.4 * k }]];
    case 'drum':
      return [drumHit().map(t => ({ ...t, vol: 0.9 * k }))];
    case 'maracas':
      return [[
        { freq: 3400, to: 2900, ms: 45, wave: 'triangle', vol: 0.12 * k },
        { freq: 0, ms: 35 },
        { freq: 3600, to: 3000, ms: 45, wave: 'triangle', vol: 0.1 * k },
      ]];
  }
}

/** What sounds on one drum step: the pin on the song's melody voice, and the beat. */
export function stepTones(song: Song, at: number, calm = false): Tone[][] {
  const out: Tone[][] = [];
  const d = song.melody[at % STEPS];
  if (d !== null && d !== undefined) out.push(...instrumentTones(song.voice, d, calm));
  const b = song.beats[at % STEPS];
  if (b) out.push(...instrumentTones(b, 0, calm));
  return out;
}

/** A tune of pins `gapMs` apart on one voice, as one list (a lesson's demonstration). */
export function pinTune(voice: MelodyVoice, degrees: readonly number[], gapMs: number, calm = false): Tone[] {
  return degrees.flatMap(d => {
    const body = instrumentTones(voice, d, calm)[0].map(t => ({ ...t, ms: Math.min(t.ms, gapMs) }));
    const rest = gapMs - body.reduce((n, t) => n + t.ms, 0);
    return rest > 0 ? [...body, { freq: 0, ms: rest }] : body;
  });
}
