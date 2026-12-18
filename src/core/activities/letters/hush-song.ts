/**
 * Sleepy Owlet's Hush-Song (PANT-2637, docs/plan/phonics-core.md §4): a
 * phonics sound hunt with no reading at all. Four beats:
 *
 * 1. Wake: the owlet can't sleep, its hush-song lost its notes. One tap on
 *    the owlet starts the hunt.
 * 2. Hunt: three landmarks in the pine woods each hold one sleeping note: the
 *    brook (/b/), the swaying pines (/sh/) and the wooden chime (/ch/). Any
 *    order. The first tap wakes the landmark and it sings its sound; the next
 *    tap frees its note. Rocks and mushrooms are only a friendly boop, never
 *    a miss.
 * 3. Stitch: the three notes fly to the owlet and each plays its sound.
 * 4. Hush: the lullaby, a wing-hug, musical hearts, the star and the
 *    owlet-nest sticker.
 *
 * Plain rules, no Phaser: the view (HushSongView) asks what a tap means.
 */

import type { Mode } from '../../progress';
import type { Tone } from '../../sound';
import { noteFreq } from '../../tune';
import { Activity } from '../rules';

/** The story's four beats, in order. */
export type HushPhase = 'wake' | 'hunt' | 'stitch' | 'hush';
export const HUSH_PHASES: readonly HushPhase[] = ['wake', 'hunt', 'stitch', 'hush'];

/** A landmark's note: asleep (glowing, waiting), singing (heard once) or found (freed). */
export type NoteState = 'asleep' | 'singing' | 'found';

export type LandmarkId = 'brook' | 'pines' | 'chime';

export interface Landmark {
  id: LandmarkId;
  /** The sound it holds, as the letters it is written with (shown only on the freed note, at the end). */
  sound: 'b' | 'sh' | 'ch';
  /** What the guide says when the landmark sings: the sound, stretched or bounced (letters.json). */
  line: string;
  /** Its note in the lullaby (Hz): the three notes are the lullaby's own. */
  note: number;
}

/** The three landmarks, in the order the lullaby sings their notes (low to high). */
export const LANDMARKS: readonly Landmark[] = [
  { id: 'brook', sound: 'b', line: 'letters.phoneme.b.bounce', note: noteFreq(-2) },
  { id: 'pines', sound: 'sh', line: 'letters.phoneme.sh.long', note: noteFreq(0) },
  { id: 'chime', sound: 'ch', line: 'letters.phoneme.ch.bounce', note: noteFreq(3) },
];

/** What a tap did. */
export type HushStep =
  /** The owlet woke and the hunt began. */
  | 'woke'
  /** A sleeping landmark sang its sound; tap again to free the note. */
  | 'hear'
  /** A note was freed. */
  | 'free'
  /** The last note was freed: time to stitch the song. */
  | 'all-found'
  /** A tap on a rock or mushroom: a friendly boop, nothing more. */
  | 'boop'
  /** Nothing to do (wrong beat, or already found). */
  | 'none';

export class HushSong extends Activity {
  phase: HushPhase = 'wake';
  private readonly states = new Map<LandmarkId, NoteState>(LANDMARKS.map((l) => [l.id, 'asleep']));

  constructor(mode: Mode) {
    super(mode);
  }

  stateOf(id: LandmarkId): NoteState {
    return this.states.get(id)!;
  }

  /** The landmarks still waiting to be found. */
  get waiting(): Landmark[] {
    return LANDMARKS.filter((l) => this.stateOf(l.id) !== 'found');
  }

  get foundCount(): number {
    return LANDMARKS.length - this.waiting.length;
  }

  /** Beat 1: a tap on the sleepless owlet starts the hunt. */
  wake(): HushStep {
    if (this.phase !== 'wake') return 'none';
    this.phase = 'hunt';
    return 'woke';
  }

  /** Beat 2: a tap on a landmark. First it sings, then its note is freed. */
  tap(id: LandmarkId): HushStep {
    if (this.phase !== 'hunt') return 'none';
    const state = this.states.get(id);
    if (state === undefined || state === 'found') return 'none';
    if (state === 'asleep') {
      this.states.set(id, 'singing');
      return 'hear';
    }
    this.states.set(id, 'found');
    const last = this.waiting.length === 0;
    this.right(true, false);
    if (!last) return 'free';
    this.phase = 'stitch';
    return 'all-found';
  }

  /** A tap on anything else in the woods: never a miss, never a hint. */
  decoy(): HushStep {
    return this.phase === 'hunt' ? 'boop' : 'none';
  }

  /** Beat 3 is over (the notes reached the owlet): the hush begins and the star is earned. */
  stitched(): boolean {
    if (this.phase !== 'stitch') return false;
    this.phase = 'hush';
    this.done = true;
    return true;
  }
}

/** A freed note's own little tune: its pitch, softly, twice. */
export function noteStem(l: Landmark): Tone[] {
  return [
    { freq: l.note, ms: 260, wave: 'triangle', vol: 0.7 },
    { freq: 0, ms: 80 },
    { freq: l.note * 2, ms: 360, vol: 0.4 },
  ];
}

/** The brook babbles: quick little drops. */
export const BROOK_SFX: Tone[] = [
  { freq: 620, to: 880, ms: 60, vol: 0.4 },
  { freq: 0, ms: 40 },
  { freq: 700, to: 980, ms: 60, vol: 0.35 },
  { freq: 0, ms: 50 },
  { freq: 560, to: 820, ms: 70, vol: 0.3 },
];

/** The pines sway: a soft breathy rise and fall. */
export const PINES_SFX: Tone[] = [
  { freq: 180, to: 260, ms: 420, wave: 'triangle', vol: 0.3 },
  { freq: 260, to: 170, ms: 520, wave: 'triangle', vol: 0.25 },
];

/** The wooden chime knocks: two hollow tocks. */
export const CHIME_SFX: Tone[] = [
  { freq: 523, ms: 90, wave: 'triangle', vol: 0.6 },
  { freq: 0, ms: 70 },
  { freq: 392, ms: 160, wave: 'triangle', vol: 0.5 },
];

export const LANDMARK_SFX: Readonly<Record<LandmarkId, Tone[]>> = { brook: BROOK_SFX, pines: PINES_SFX, chime: CHIME_SFX };

/** A rock or mushroom: one round, friendly boop (never the "oops" tone). */
export const BOOP: Tone[] = [{ freq: 330, to: 440, ms: 120, wave: 'triangle', vol: 0.45 }];

/** The owlet's wing-hug: a warm slide up. */
export const HUG_SFX: Tone[] = [
  { freq: 262, to: 392, ms: 380, wave: 'triangle', vol: 0.5 },
  { freq: 523, ms: 300, vol: 0.35 },
];

/** A musical heart floats up: a tiny high bell. */
export const HEART_SFX: Tone[] = [{ freq: 1568, to: 1760, ms: 140, vol: 0.3 }];

/**
 * The hush-song lullaby: an original, slow, rocking tune in 3/4 built on the
 * three found notes (G4, A4, C5) and their neighbors, 12 seconds, soft
 * sine and triangle only. Written for this app (README originality rule).
 */
export function lullaby(): Tone[] {
  const beat = 500;
  // [semitones from A4, beats]: 8 bars of 3 beats (24 beats, 12 s): rock up, rock back, settle on a long low C.
  const tune: [number, number][] = [
    [-2, 2], [0, 1], [3, 2], [0, 1],
    [-2, 2], [-5, 1], [-2, 3],
    [3, 2], [0, 1], [-2, 2], [-5, 1],
    [-9, 3], [-9, 3],
  ];
  return tune.flatMap(([s, beats], i) => {
    const ms = beats * beat;
    const last = i === tune.length - 1;
    return [
      { freq: noteFreq(s), ms: ms - 40, wave: i % 3 === 0 ? 'triangle' : 'sine', vol: last ? 0.35 : 0.55 } satisfies Tone,
      { freq: 0, ms: 40 },
    ];
  });
}
