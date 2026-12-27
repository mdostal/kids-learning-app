/**
 * The train table's small sounds (train table redo, stories tt-05 and tt-06; design discussion 3.6): laying,
 * lifting, turning, flipping, the nothing-here tick, the broom, Undo and all of the ride are made here by code, as
 * short lists of notes. No file is downloaded for them. The same thing always makes the same sound.
 *
 * Every sound of the table goes through the game's guard against stacked notes (`VoiceBudget`): a
 * sound struck again within a few hundredths of a second, or a fifth sound while four still ring,
 * is dropped. So a finger that draws a line across eight squares is a run of clacks, not a roar.
 */
import { VoiceBudget } from '../../core/lantern/foleyToys';
import { Tones, type Tone } from '../../core/sound';

export const TABLE_TONES = {
  /** A wooden piece set down: a short clack. */
  lay: [{ freq: 392, ms: 22, wave: 'triangle', vol: 0.9 }, { freq: 196, ms: 60, wave: 'triangle', to: 147, vol: 0.8 }],
  /** A piece lifted: a soft pop going up. */
  lift: [{ freq: 420, ms: 70, to: 840, vol: 0.8 }],
  /** A quarter turn: two quick ticks, the second higher. */
  turn: [{ freq: 520, ms: 35, wave: 'triangle', vol: 0.7 }, { freq: 0, ms: 25 }, { freq: 700, ms: 45, wave: 'triangle', vol: 0.7 }],
  /** A switch thrown: click, clack. */
  flip: [{ freq: 880, ms: 30, wave: 'square', vol: 0.35 }, { freq: 0, ms: 30 }, { freq: 590, ms: 55, wave: 'square', vol: 0.35 }],
  /** Nothing here for that: one dull tick. */
  tick: [{ freq: 240, ms: 40, wave: 'triangle', vol: 0.5 }],
  /** The broom: three soft sweeps. */
  broom: [
    { freq: 900, ms: 110, wave: 'sawtooth', to: 300, vol: 0.18 },
    { freq: 0, ms: 50 },
    { freq: 1000, ms: 110, wave: 'sawtooth', to: 320, vol: 0.18 },
    { freq: 0, ms: 50 },
    { freq: 1100, ms: 140, wave: 'sawtooth', to: 280, vol: 0.18 },
  ],
  /** Undo: the last thing comes back, two notes going down. */
  undo: [{ freq: 660, ms: 60, vol: 0.7 }, { freq: 440, ms: 90, vol: 0.7 }],
  /** GO: two chuffs, the second longer, as an engine takes up the weight. */
  chuff: [
    { freq: 190, ms: 70, wave: 'sawtooth', to: 90, vol: 0.3 },
    { freq: 0, ms: 70 },
    { freq: 210, ms: 110, wave: 'sawtooth', to: 95, vol: 0.3 },
  ],
  /** The wheels over the join between two pieces: one soft click for each square. */
  click: [{ freq: 620, ms: 18, wave: 'triangle', to: 480, vol: 0.28 }],
  /** The train comes to a stop: two falling tones. */
  stop: [{ freq: 523, ms: 110, wave: 'triangle', vol: 0.55 }, { freq: 392, ms: 180, wave: 'triangle', vol: 0.5 }],
  /** The end of the track: one soft knock on wood. */
  knock: [{ freq: 175, ms: 80, wave: 'triangle', to: 120, vol: 0.9 }],
  /** Over the plank deck or a bridge: a low rumble. */
  rumble: [
    { freq: 98, ms: 60, wave: 'triangle', to: 82, vol: 0.7 },
    { freq: 110, ms: 60, wave: 'triangle', to: 88, vol: 0.6 },
    { freq: 98, ms: 60, wave: 'triangle', to: 82, vol: 0.6 },
    { freq: 110, ms: 80, wave: 'triangle', to: 80, vol: 0.5 },
  ],
  /** Under the arch or through the tunnel: a soft whoosh. */
  whoosh: [{ freq: 260, ms: 150, wave: 'triangle', to: 520, vol: 0.35 }, { freq: 520, ms: 170, wave: 'triangle', to: 230, vol: 0.3 }],
  /** At a cottage or a stop: the station bell, twice. */
  bell: [{ freq: 1175, ms: 130, vol: 0.45 }, { freq: 0, ms: 50 }, { freq: 1175, ms: 240, vol: 0.4 }],
  // The game's own sounds the table already used.
  toot: Tones.toot,
  chime: Tones.chime,
  door: Tones.door,
  oops: Tones.oops,
  giggle: Tones.giggle,
  out: Tones.tap,
} satisfies Record<string, readonly Tone[]>;

export type TableSound = keyof typeof TABLE_TONES;

/** How many of the table's sounds may ring at once. */
const VOICES = 4;

/**
 * The table's way to make a sound: `play('lay')`. It answers whether the sound was played; a sound
 * the guard dropped, or one made while the sound is off, answers false.
 */
export function tableSounds(sound: { play(tones: readonly Tone[]): boolean }): (name: TableSound) => boolean {
  const guard = new VoiceBudget(VOICES, () => Date.now());
  return (name) => {
    const tones: readonly Tone[] = TABLE_TONES[name];
    const ms = tones.reduce((sum, t) => sum + t.ms, 0);
    return guard.tryStart(name, ms) && sound.play(tones);
  };
}
