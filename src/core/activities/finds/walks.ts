/**
 * Learning walks (plan 5.4, CO-09, CO-14 to CO-17, CO-19 and CO-20, story
 * K15): letters, sounds, rhymes, shapes, seasons, lists and maps found while
 * walking the Whisper Woods and Shell Shore. Plain logic, no Phaser.
 *
 * Five of them are collect games (CollectSetup); the scavenger list and the
 * treasure map walk between places, so they have their own small rules.
 */

import type { Mode } from '../../progress';
import { CVC_WORDS, FOUR_WORDS, type Word } from '../letters/words';
import { SIMILAR } from '../letters/first-sound';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import type { CollectSetup, FindSetup } from './collect';
import { pickSpots, type FieldPoint } from './daily';

/** A word with its picture (a docs/art texture key); its spoken line is words.<word>. */
export type Picture = Word;

// ---------------------------------------------------------------------------
// CO-09 Letter leaves: spell the word on the sign by catching its letters in order.

export const LETTER_LEAF_LEVELS = [
  { words: 'cvc', extras: 0, picture: true },
  { words: 'cvc', extras: 2, picture: true },
  // 4-letter words, and the picture only shows once the word is spelled.
  { words: 'four', extras: 2, picture: false },
] as const;

const CONSONANTS = 'bcdfghjklmnprstvwz'.split('');

/** Each leaf's kind is its letter; the sign's slots want the word's letters one by one. */
export function letterLeafSetup(level: number, rng: Rng): CollectSetup<string> & { word: Word; picture: boolean } {
  const l = LETTER_LEAF_LEVELS[level];
  const word = shuffle(rng, l.words === 'cvc' ? CVC_WORDS : FOUR_WORDS)[0];
  const letters = word.word.split('');
  const extras = shuffle(
    rng,
    CONSONANTS.filter((c) => !letters.includes(c)),
  ).slice(0, l.extras);
  return {
    style: 'in-turn',
    bins: letters.map((kind) => ({ kind, need: 1 })),
    finds: [...letters, ...extras].map((kind) => ({ kind })),
    word,
    picture: l.picture,
  };
}

// ---------------------------------------------------------------------------
// CO-14 Shape walk: find things shaped like the shape on the sign.

export const WALK_SHAPES = ['circle', 'square', 'triangle', 'rectangle'] as const;
export type WalkShape = (typeof WALK_SHAPES)[number];
/** The everyday things of each shape (drawn in code; their look is the index). */
export const SHAPE_THINGS: Record<WalkShape, readonly string[]> = {
  circle: ['wheel', 'clock', 'cookie'],
  square: ['window', 'crate', 'cracker'],
  triangle: ['tent', 'slice', 'pennant'],
  rectangle: ['door', 'book', 'brick'],
};

export const SHAPE_WALK_LEVELS = [
  { from: ['circle', 'square'], shapes: 1, need: 3, others: 3 },
  { from: ['triangle', 'rectangle'], shapes: 1, need: 3, others: 3 },
  // Two shapes at once, into two baskets.
  { from: WALK_SHAPES, shapes: 2, need: 3, others: 0 },
] as const;

export function shapeWalkSetup(level: number, rng: Rng): CollectSetup<WalkShape> {
  const l = SHAPE_WALK_LEVELS[level];
  const want = shuffle(rng, l.from as readonly WalkShape[]).slice(0, l.shapes);
  const others = shuffle(
    rng,
    WALK_SHAPES.filter((s) => !want.includes(s)),
  );
  const bins = want.map((kind) => ({ kind, need: l.need }));
  const finds: FindSetup<WalkShape>[] = [
    ...bins.flatMap((b) => shuffle(rng, [0, 1, 2]).slice(0, b.need).map((look) => ({ kind: b.kind, look }))),
    ...Array.from({ length: l.others }, (_, i) => ({ kind: others[i % others.length], look: randInt(rng, 0, 2) })),
  ];
  return { style: l.shapes === 1 ? 'in-turn' : 'sort', bins, finds };
}

// ---------------------------------------------------------------------------
// CO-15 Rhyme basket: only things that rhyme with the basket's word go in.

/** Every picture the rhyme basket uses: the rhyming families first, then words that rhyme with neither. */
export const RHYME_WORDS: readonly Picture[] = [
  { word: 'dog', picture: 'word-dog' },
  { word: 'log', picture: 'word-log' },
  { word: 'bog', picture: 'word-bog' },
  { word: 'frog', picture: 'frog' },
  { word: 'cat', picture: 'word-cat' },
  { word: 'hat', picture: 'word-hat' },
  { word: 'bat', picture: 'critter-bat' },
  { word: 'hen', picture: 'word-hen' },
  { word: 'pen', picture: 'word-pen' },
  { word: 'pig', picture: 'word-pig' },
  { word: 'sun', picture: 'word-sun' },
  { word: 'bug', picture: 'word-bug' },
  { word: 'cup', picture: 'word-cup' },
  { word: 'bus', picture: 'word-bus' },
  { word: 'bee', picture: 'bee' },
];
export const RHYME_FAMILIES = { og: ['dog', 'log', 'bog', 'frog'], at: ['cat', 'hat', 'bat'] } as const;
export type RhymeFamily = keyof typeof RHYME_FAMILIES;
/** A find's kind: the family it rhymes with, or "other". Its look is its index in RHYME_WORDS. */
export type RhymeKind = RhymeFamily | 'other';

export const RHYME_LEVELS = [
  { families: ['og', 'at'], baskets: 1, need: 2, others: 2 },
  { families: ['og'], baskets: 1, need: 3, others: 3 },
  // Two baskets with different rhymes.
  { families: ['og', 'at'], baskets: 2, need: 2, others: 0 },
] as const;

export function rhymeOf(word: string): RhymeKind {
  for (const [family, words] of Object.entries(RHYME_FAMILIES)) if ((words as readonly string[]).includes(word)) return family as RhymeFamily;
  return 'other';
}

export function rhymeSetup(level: number, rng: Rng): CollectSetup<RhymeKind> & { basketWords: string[] } {
  const l = RHYME_LEVELS[level];
  const families = shuffle(rng, l.families as readonly RhymeFamily[]).slice(0, l.baskets);
  const look = (word: string) => RHYME_WORDS.findIndex((w) => w.word === word);
  const basketWords: string[] = [];
  const finds: FindSetup<RhymeKind>[] = [];
  for (const family of families) {
    const [basket, ...rest] = shuffle(rng, RHYME_FAMILIES[family]);
    basketWords.push(basket);
    for (const w of rest.slice(0, l.need)) finds.push({ kind: family, look: look(w) });
  }
  const others = shuffle(
    rng,
    RHYME_WORDS.filter((w) => rhymeOf(w.word) === 'other'),
  ).slice(0, l.others);
  for (const w of others) finds.push({ kind: 'other', look: look(w.word) });
  return { style: l.baskets === 1 ? 'in-turn' : 'sort', bins: families.map((kind) => ({ kind, need: l.need })), finds, basketWords };
}

// ---------------------------------------------------------------------------
// CO-16 Sound hunt: collect the things that start with Nubbin's sound.

/** Sound-hunt words whose picture isn't word-<word>. */
const SOUND_PICTURE: Readonly<Record<string, string>> = { star: 'star', frog: 'frog', bee: 'bee', crab: 'crab', corn: 'corn', tree: 'tree' };

/** Pictures by first sound. Only m, s and f (sounds you can hold) and b, d, p and c (stop sounds) are hunted; the rest only lie around. */
export const SOUND_WORDS: readonly (Picture & { sound: string })[] = [
  ...['mop', 'map', 'milk'].map((word) => ({ word, sound: 'm' })),
  ...['sun', 'star', 'stop'].map((word) => ({ word, sound: 's' })),
  ...['fox', 'fish', 'fly', 'flag', 'frog'].map((word) => ({ word, sound: 'f' })),
  ...['bag', 'bed', 'box', 'bug', 'bus', 'bee'].map((word) => ({ word, sound: 'b' })),
  ...['dog', 'duck', 'drum'].map((word) => ({ word, sound: 'd' })),
  ...['pig', 'pot', 'pan', 'pen', 'pin'].map((word) => ({ word, sound: 'p' })),
  ...['cat', 'cup', 'cake', 'crab', 'corn'].map((word) => ({ word, sound: 'c' })),
  ...['hat', 'hen'].map((word) => ({ word, sound: 'h' })),
  ...['jam', 'log', 'net', 'van', 'web', 'tree', 'truck'].map((word) => ({ word, sound: word[0] })),
].map((w) => ({ ...w, picture: SOUND_PICTURE[w.word] ?? `word-${w.word}` }));

export const CONTINUOUS_SOUNDS = ['m', 's', 'f'] as const;
export const STOP_SOUNDS = ['b', 'd', 'p', 'c'] as const;

export const SOUND_HUNT_LEVELS = [
  { from: CONTINUOUS_SOUNDS, sounds: 1, need: 3, others: 3 },
  { from: STOP_SOUNDS, sounds: 1, need: 3, others: 3 },
  // Two sounds into two baskets (never two that are easy to mix up).
  { from: [...CONTINUOUS_SOUNDS, ...STOP_SOUNDS], sounds: 2, need: 3, others: 0 },
] as const;

/** Two first sounds a child could mix up (b and p, m and n ...). */
export function soundsClash(a: string, b: string): boolean {
  return a === b || SIMILAR[a] === b;
}

/** A find's kind is its first sound; its look is its index in SOUND_WORDS. */
export function soundHuntSetup(level: number, rng: Rng): CollectSetup<string> {
  const l = SOUND_HUNT_LEVELS[level];
  const pool = shuffle(rng, l.from as readonly string[]);
  const want = [pool[0]];
  if (l.sounds === 2) want.push(pool.find((s) => !soundsClash(s, want[0])) as string);
  const finds: FindSetup<string>[] = [];
  for (const sound of want) {
    for (const w of shuffle(
      rng,
      SOUND_WORDS.filter((x) => x.sound === sound),
    ).slice(0, l.need))
      finds.push({ kind: sound, look: SOUND_WORDS.indexOf(w) });
  }
  const others = shuffle(
    rng,
    SOUND_WORDS.filter((x) => want.every((s) => !soundsClash(s, x.sound))),
  ).slice(0, l.others);
  for (const w of others) finds.push({ kind: w.sound, look: SOUND_WORDS.indexOf(w) });
  return { style: l.sounds === 1 ? 'in-turn' : 'sort', bins: want.map((kind) => ({ kind, need: l.need })), finds };
}

// ---------------------------------------------------------------------------
// CO-19 Four seasons: put each thing in its season's tree; L3 goes around the year.

export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** What goes with each season (their look is the index). */
export const SEASON_THINGS: Record<Season, readonly string[]> = {
  spring: ['flower', 'kite', 'butterfly'],
  summer: ['bucket', 'shell', 'ice-pop'],
  fall: ['acorn', 'apple', 'orange-leaf'],
  winter: ['snowman', 'sled', 'mitten'],
};

export const SEASON_SORT_LEVELS = [
  { seasons: ['winter', 'summer'], each: 3, year: false },
  { seasons: SEASONS, each: 2, year: false },
  // One thing for each season, picked in order around the year from a season Nubbin names.
  { seasons: SEASONS, each: 1, year: true },
] as const;

/** The seasons in year order, starting from `first`. */
export function yearFrom(first: Season): Season[] {
  const i = SEASONS.indexOf(first);
  return [...SEASONS.slice(i), ...SEASONS.slice(0, i)];
}

export function seasonSetup(level: number, rng: Rng): CollectSetup<Season> & { year: boolean } {
  const l = SEASON_SORT_LEVELS[level];
  const seasons = l.year ? yearFrom(SEASONS[randInt(rng, 0, SEASONS.length - 1)]) : [...l.seasons];
  const bins = seasons.map((kind) => ({ kind, need: l.each }));
  const finds = bins.flatMap((b) => shuffle(rng, [0, 1, 2]).slice(0, b.need).map((look): FindSetup<Season> => ({ kind: b.kind, look })));
  return { style: l.year ? 'in-turn' : 'sort', bins, finds, year: l.year };
}

// ---------------------------------------------------------------------------
// CO-17 Scavenger hunt: tick off a picture list by spotting each thing, place by place.

export const HUNT_PLACES = ['trail', 'glen', 'bay', 'rocks'] as const;
export type HuntPlace = (typeof HUNT_PLACES)[number];
/** What can be spotted in each place (each one's texture key is its name). */
export const PLACE_THINGS: Record<HuntPlace, readonly string[]> = {
  trail: ['acorn', 'pinecone', 'mushroom', 'feather', 'berries'],
  glen: ['flower', 'ladybug', 'butterfly', 'clover', 'dandelion'],
  bay: ['shell', 'sea-glass', 'pebble', 'bucket', 'kite'],
  rocks: ['starfish', 'crab', 'snail', 'bird', 'fish-net'],
};

export const SCAVENGER_LEVELS = [
  { places: 1, wanted: [4], listAlways: true },
  { places: 2, wanted: [2, 2], listAlways: true },
  // Six things across all four places; the list shows at the start and when tapped.
  { places: 4, wanted: [2, 2, 1, 1], listAlways: false },
] as const;

export interface HuntThing {
  id: number;
  place: HuntPlace;
  item: string;
  wanted: boolean;
  at: FieldPoint;
}

export class ScavengerHunt extends Activity {
  readonly places: HuntPlace[];
  readonly things: HuntThing[];
  readonly listAlways: boolean;
  /** The place on screen now. */
  place: HuntPlace;
  private readonly found = new Set<number>();

  constructor(mode: Mode, level: number, rng: Rng, spotRng: Rng = rng) {
    super(mode);
    const l = SCAVENGER_LEVELS[level];
    this.listAlways = l.listAlways;
    this.places = shuffle(rng, HUNT_PLACES).slice(0, l.places);
    const counts = shuffle(rng, l.wanted);
    this.things = [];
    this.places.forEach((place, p) => {
      const items = PLACE_THINGS[place];
      const wanted = new Set(shuffle(rng, items).slice(0, counts[p]));
      const spots = pickSpots(spotRng, items.length);
      for (const [i, item] of items.entries()) this.things.push({ id: this.things.length, place, item, wanted: wanted.has(item), at: spots[i] });
    });
    this.place = this.places[0];
  }

  /** The picture list, in the order it is drawn. */
  get list(): HuntThing[] {
    return this.things.filter((t) => t.wanted);
  }

  isFound(id: number): boolean {
    return this.found.has(id);
  }

  /** Walk to another place. False if it isn't part of this hunt or is where we are. */
  go(place: HuntPlace): boolean {
    if (this.done || place === this.place || !this.places.includes(place)) return false;
    this.place = place;
    return true;
  }

  /** Tap a thing in the place on screen: a thing on the list is ticked off, anything else gets a hint. */
  tap(id: number): Outcome {
    const t = this.things[id];
    if (this.done || !t || t.place !== this.place || this.found.has(id)) return IGNORED;
    if (!t.wanted) return this.wrong();
    this.found.add(id);
    return this.right(true, this.list.every((w) => this.found.has(w.id)));
  }

  /** What "show me" points at: a thing on the list here, or the place to walk to next. */
  next(): { thing: HuntThing } | { place: HuntPlace } | undefined {
    if (this.done) return undefined;
    const left = this.list.filter((t) => !this.found.has(t.id));
    const here = left.find((t) => t.place === this.place);
    if (here) return { thing: here };
    return left[0] && { place: left[0].place };
  }
}

// ---------------------------------------------------------------------------
// CO-20 Treasure map: read the map (or listen), walk to the landmark and dig.

export const MAP_PLACES = ['bay', 'rocks'] as const;
export type MapPlace = (typeof MAP_PLACES)[number];
/** The big landmarks on each screen, in LANDMARK_SPOTS order. */
export const LANDMARKS: Record<MapPlace, readonly string[]> = {
  bay: ['boat', 'bucket', 'kite', 'flag'],
  rocks: ['dock', 'pool', 'crab', 'starfish'],
};
/** Where the landmarks stand in the field (design pixels). */
export const LANDMARK_SPOTS: readonly FieldPoint[] = [
  { x: 230, y: 400 },
  { x: 590, y: 400 },
  { x: 350, y: 640 },
  { x: 710, y: 640 },
];
/**
 * A mound as drawn: this wide and tall round its spot, and the little pile of
 * dug sand beside the hole once it is dug. Every mound, dug or not, lies
 * inside the field, with room between it and the next one.
 */
export const MOUND_SIZE = { w: 96, h: 44, pile: { dx: 28, dy: -14, w: 40, h: 22 } } as const;
/** A mound sits this far left or right of its landmark, a little lower. */
export const MOUND_DX = 105;
export const MOUND_DY = 55;
export type Side = 'left' | 'right';

export const TREASURE_LEVELS = [
  // The map shows an X next to one landmark on this screen.
  { steps: 1, sides: false, map: true },
  // Two steps ("go to the boat, then the dock"); the second may be on the other screen.
  { steps: 2, sides: false, map: true },
  // Spoken steps with left and right (and a hand picture), no map.
  { steps: 2, sides: true, map: false },
] as const;

export interface Mound {
  id: number;
  place: MapPlace;
  landmark: string;
  side: Side;
  at: FieldPoint;
}

export interface MapStep {
  place: MapPlace;
  landmark: string;
  side: Side;
}

export function moundAt(landmarkIndex: number, side: Side): FieldPoint {
  const l = LANDMARK_SPOTS[landmarkIndex];
  return { x: l.x + (side === 'left' ? -MOUND_DX : MOUND_DX), y: l.y + MOUND_DY };
}

export class TreasureHunt extends Activity {
  readonly mounds: Mound[] = [];
  readonly steps: MapStep[];
  readonly sides: boolean;
  readonly map: boolean;
  /** Which step is next. */
  step = 0;
  place: MapPlace = 'bay';
  private readonly dug = new Set<number>();

  constructor(mode: Mode, level: number, rng: Rng) {
    super(mode);
    const l = TREASURE_LEVELS[level];
    this.sides = l.sides;
    this.map = l.map;
    // Without sides one mound sits by each landmark (on a random side); with sides, one on each side.
    for (const place of MAP_PLACES) {
      LANDMARKS[place].forEach((landmark, i) => {
        const sides: Side[] = l.sides ? ['left', 'right'] : [rng() < 0.5 ? 'left' : 'right'];
        for (const side of sides) this.mounds.push({ id: this.mounds.length, place, landmark, side, at: moundAt(i, side) });
      });
    }
    const first = shuffle(
      rng,
      this.mounds.filter((m) => m.place === this.place),
    )[0];
    this.steps = [first];
    if (l.steps === 2) {
      const second = shuffle(
        rng,
        this.mounds.filter((m) => m.landmark !== first.landmark),
      )[0];
      this.steps.push(second);
    }
    this.steps = this.steps.map(({ place, landmark, side }) => ({ place, landmark, side }));
  }

  get current(): MapStep | undefined {
    return this.steps[this.step];
  }

  isDug(id: number): boolean {
    return this.dug.has(id);
  }

  go(place: MapPlace): boolean {
    if (this.done || place === this.place || !MAP_PLACES.includes(place)) return false;
    this.place = place;
    return true;
  }

  private isStep(m: Mound, s: MapStep | undefined): boolean {
    return !!s && m.place === s.place && m.landmark === s.landmark && m.side === s.side;
  }

  /** Dig a mound on this screen: the step's mound is right (the last one opens the chest); any other gets a hint. */
  dig(id: number): Outcome {
    const m = this.mounds[id];
    if (this.done || !m || m.place !== this.place || this.dug.has(id)) return IGNORED;
    if (!this.isStep(m, this.current)) return this.wrong();
    this.dug.add(id);
    this.step++;
    return this.right(true, this.step >= this.steps.length);
  }

  /** What "show me" points at: the mound to dig, or the screen to walk to. */
  next(): { mound: Mound } | { place: MapPlace } | undefined {
    const s = this.current;
    if (this.done || !s) return undefined;
    if (s.place !== this.place) return { place: s.place };
    return { mound: this.mounds.find((m) => this.isStep(m, s)) as Mound };
  }
}
