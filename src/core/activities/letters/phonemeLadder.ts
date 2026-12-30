/**
 * The phonics skill tree and its adaptive mastery loop (docs/plan/phonics-core.md
 * section 2, PANT-2636). Pure data and rules, no Phaser.
 *
 * Nine units, SATPIN first. A unit is one node of the tree: its sounds, the
 * units it needs first, and the decodable words it opens. Unit 1 is built
 * out with words and pictures; units 2 to 9 are the same shape and open by
 * themselves as soon as the unit before is mastered.
 *
 * Each sound keeps a small record per child (tries, first-try hits, misses in
 * a row, how many sittings it was seen in). From those records a sitting of
 * 5 to 6 prompts is planned: mostly sounds the child already knows (wins),
 * one or two frontier sounds (the stretch), and now and then an old sound
 * for review. Two misses in a row step down to an easy win next, then bring
 * the missed sound back a little later with more help (2 choices, a big
 * mouth card, a stretched sound). Nothing is ever lost and nothing fails.
 */

import type { KeyValueStore } from '../../sound';
import { shuffle, type Rng } from '../rules';

/** A sound the tree teaches: a letter ("s"), a digraph ("sh"), a pattern ("a_e") or a rule ("ge"). */
export interface PhonicsSound {
  id: string;
  /** What is shown on the tile. "a_e" shows as "a-e". */
  grapheme: string;
  /** The mouth card shown while the sound plays (plan section 3, "Mouth cues"). */
  mouth: MouthCue;
}

/** The plush mouth shapes the cards show. */
export type MouthCue = 'smile-teeth' | 'wide-open' | 'tongue-tip' | 'lips-pop' | 'small-smile' | 'tongue-hum' | 'lips-hum' | 'round' | 'back-tongue' | 'lip-bite' | 'tongue-out' | 'lips-push';

export type UnitTier = 'foundation' | 'digraphs' | 'blends' | 'rules';

export interface PhonicsUnit {
  /** "u1" to "u9". */
  id: string;
  unit: number;
  tier: UnitTier;
  /** Sound ids in teaching order (1 to 2 new ones at a time). */
  sounds: readonly string[];
  /** Units that must be mastered first. */
  needs: readonly string[];
  /** Decodable words the unit opens, using only its sounds and earlier ones. */
  words: readonly string[];
  /** Tiny sentences for Story Book on Hard (unit words only). */
  sentences?: readonly string[];
  /** Words whose sounds are not one letter each, split by hand ("cake": c, a_e, k). */
  splits?: Readonly<Record<string, readonly string[]>>;
}

const S = (id: string, mouth: MouthCue, grapheme = id.replace('_', '-')): PhonicsSound => ({ id, grapheme, mouth });

/** Every sound in the tree. */
export const SOUNDS: readonly PhonicsSound[] = [
  // Unit 1: SATPIN.
  S('s', 'smile-teeth'),
  S('a', 'wide-open'),
  S('t', 'tongue-tip'),
  S('p', 'lips-pop'),
  S('i', 'small-smile'),
  S('n', 'tongue-hum'),
  // Unit 2.
  S('m', 'lips-hum'),
  S('d', 'tongue-tip'),
  S('g', 'back-tongue'),
  S('o', 'round'),
  // Unit 3.
  S('c', 'back-tongue'),
  S('k', 'back-tongue'),
  S('ck', 'back-tongue'),
  S('e', 'small-smile'),
  // Unit 4.
  S('u', 'wide-open'),
  S('r', 'round'),
  S('h', 'wide-open'),
  S('b', 'lips-pop'),
  // Unit 5.
  S('f', 'lip-bite'),
  S('l', 'tongue-tip'),
  S('ff', 'lip-bite'),
  S('ll', 'tongue-tip'),
  S('ss', 'smile-teeth'),
  // Unit 6.
  S('j', 'lips-push'),
  S('v', 'lip-bite'),
  S('w', 'round'),
  S('x', 'back-tongue'),
  S('y', 'small-smile'),
  S('z', 'smile-teeth'),
  S('qu', 'round'),
  // Unit 7: digraphs.
  S('sh', 'lips-push'),
  S('ch', 'lips-push'),
  S('th', 'tongue-out'),
  S('ng', 'back-tongue'),
  S('wh', 'round'),
  // Unit 8: blends (two sounds said close together, no vowel between).
  S('st', 'smile-teeth'),
  S('sp', 'smile-teeth'),
  S('sn', 'smile-teeth'),
  S('tr', 'tongue-tip'),
  S('bl', 'lips-pop'),
  S('gr', 'back-tongue'),
  S('fl', 'lip-bite'),
  S('cr', 'back-tongue'),
  // Unit 9: soft g and c, magic e, vowel teams.
  S('ge', 'lips-push'),
  S('ce', 'smile-teeth'),
  S('a_e', 'wide-open'),
  S('i_e', 'wide-open'),
  S('o_e', 'round'),
  S('u_e', 'round'),
  S('ai', 'wide-open'),
  S('ee', 'small-smile'),
  S('oa', 'round'),
  S('oo', 'round'),
];

export const UNITS: readonly PhonicsUnit[] = [
  {
    id: 'u1',
    unit: 1,
    tier: 'foundation',
    sounds: ['s', 'a', 't', 'p', 'i', 'n'],
    needs: [],
    words: ['at', 'sat', 'an', 'ant', 'tap', 'pat', 'sap', 'pan', 'nap', 'it', 'in', 'sit', 'tip', 'pit', 'sip', 'tin', 'pin', 'nip', 'spin'],
    sentences: ['an ant sat', 'tap a pan', 'a pin in a tin'],
  },
  { id: 'u2', unit: 2, tier: 'foundation', sounds: ['m', 'd', 'g', 'o'], needs: ['u1'], words: ['mat', 'map', 'dog', 'dig', 'mop', 'pod', 'nod', 'gap', 'pot'], sentences: ['a dog on a mat', 'dig in a pit'] },
  {
    id: 'u3',
    unit: 3,
    tier: 'foundation',
    sounds: ['c', 'k', 'ck', 'e'],
    needs: ['u2'],
    words: ['cat', 'kit', 'pet', 'neck', 'kick', 'pen', 'net'],
    sentences: ['a cat in a net', 'a pet cat sat'],
    splits: { neck: ['n', 'e', 'ck'], kick: ['k', 'i', 'ck'] },
  },
  { id: 'u4', unit: 4, tier: 'foundation', sounds: ['u', 'r', 'h', 'b'], needs: ['u3'], words: ['sun', 'rug', 'hat', 'bed', 'bus', 'hen', 'rub', 'cup'], sentences: ['a hen in a hat', 'a cup on a rug'] },
  {
    id: 'u5',
    unit: 5,
    tier: 'foundation',
    sounds: ['f', 'l', 'ff', 'll', 'ss'],
    needs: ['u4'],
    words: ['fan', 'log', 'puff', 'bell', 'kiss', 'hill'],
    sentences: ['a dog on a log'],
    splits: { puff: ['p', 'u', 'ff'], bell: ['b', 'e', 'll'], kiss: ['k', 'i', 'ss'], hill: ['h', 'i', 'll'] },
  },
  {
    id: 'u6',
    unit: 6,
    tier: 'foundation',
    sounds: ['j', 'v', 'w', 'x', 'y', 'z', 'qu'],
    needs: ['u5'],
    words: ['jam', 'van', 'web', 'fox', 'yes', 'zip', 'quiz'],
    sentences: ['a fox in a van'],
    splits: { quiz: ['qu', 'i', 'z'] },
  },
  {
    id: 'u7',
    unit: 7,
    tier: 'digraphs',
    sounds: ['sh', 'ch', 'th', 'ng', 'wh'],
    needs: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'],
    words: ['ship', 'chin', 'moth', 'ring', 'whip', 'hush'],
    sentences: ['a big ship'],
    splits: { ship: ['sh', 'i', 'p'], chin: ['ch', 'i', 'n'], moth: ['m', 'o', 'th'], ring: ['r', 'i', 'ng'], whip: ['wh', 'i', 'p'], hush: ['h', 'u', 'sh'] },
  },
  {
    id: 'u8',
    unit: 8,
    tier: 'blends',
    sounds: ['st', 'sp', 'sn', 'tr', 'bl', 'gr', 'fl', 'cr'],
    needs: ['u7'],
    words: ['stop', 'spin', 'snap', 'frog', 'clap', 'grin', 'flag', 'crab', 'trip', 'blob'],
    sentences: ['a frog on a log'],
    // A blend is still two sounds: the slide says each one.
    splits: {
      stop: ['s', 't', 'o', 'p'],
      snap: ['s', 'n', 'a', 'p'],
      frog: ['f', 'r', 'o', 'g'],
      clap: ['c', 'l', 'a', 'p'],
      grin: ['g', 'r', 'i', 'n'],
      flag: ['f', 'l', 'a', 'g'],
      crab: ['c', 'r', 'a', 'b'],
      trip: ['t', 'r', 'i', 'p'],
      blob: ['b', 'l', 'o', 'b'],
    },
  },
  {
    id: 'u9',
    unit: 9,
    tier: 'rules',
    sounds: ['ge', 'ce', 'a_e', 'i_e', 'o_e', 'u_e', 'ai', 'ee', 'oa', 'oo'],
    needs: ['u8'],
    words: ['gem', 'cage', 'page', 'ice', 'cake', 'kite', 'rope', 'cube', 'rain', 'tree', 'boat', 'moon'],
    sentences: ['a cake on a mat', 'a tree on a hill'],
    splits: {
      gem: ['ge', 'm'],
      cage: ['c', 'a_e', 'ge'],
      page: ['p', 'a_e', 'ge'],
      ice: ['i_e', 'ce'],
      cake: ['c', 'a_e', 'k'],
      kite: ['k', 'i_e', 't'],
      rope: ['r', 'o_e', 'p'],
      cube: ['c', 'u_e', 'b'],
      rain: ['r', 'ai', 'n'],
      tree: ['t', 'r', 'ee'],
      boat: ['b', 'oa', 't'],
      moon: ['m', 'oo', 'n'],
    },
  },
];

const SOUND_BY_ID = new Map(SOUNDS.map((s) => [s.id, s]));
const UNIT_BY_ID = new Map(UNITS.map((u) => [u.id, u]));
const UNIT_OF_SOUND = new Map(UNITS.flatMap((u) => u.sounds.map((s) => [s, u] as const)));

export function sound(id: string): PhonicsSound {
  const s = SOUND_BY_ID.get(id);
  if (!s) throw new Error(`Unknown phonics sound "${id}"`);
  return s;
}

export function unitOf(soundId: string): PhonicsUnit {
  const u = UNIT_OF_SOUND.get(soundId);
  if (!u) throw new Error(`Sound "${soundId}" is in no unit`);
  return u;
}

/** A word's sounds, in order: its hand split when it has one, else one letter each. */
export function soundsOf(word: string, unit?: PhonicsUnit): string[] {
  for (const u of unit ? [unit, ...UNITS] : UNITS) {
    const split = u.splits?.[word];
    if (split) return [...split];
  }
  return word.split('');
}

// Mastery records ---------------------------------------------------------------

/** One child's record of one sound. */
export interface SoundStats {
  attempts: number;
  firstTryHits: number;
  /** Right on the first try, in a row. */
  streak: number;
  consecutiveMisses: number;
  /** Sittings this sound was asked in. */
  sessionsSeen: number;
  /** The sitting it was last asked in (to count sittings once each). */
  lastSitting: number;
  /** The last answer was right on the first try. */
  lastHit: boolean;
  /**
   * Sittings in which she showed she knows it: right first time, the first time it was asked that
   * sitting. The reading path's second star counts these (readingPath.ts), not right answers added up
   * for ever.
   */
  knownIn: number;
  /** The sitting last looked at for knownIn (each sitting is looked at once, at the sound's first ask). */
  knownSitting: number;
}

export type SoundState = 'locked' | 'frontier' | 'practicing' | 'mastered';

export interface LadderRecord {
  /** Sittings at the Sound Bench so far. */
  sittings: number;
  sounds: Record<string, SoundStats>;
  /** Reading path stars (readingPath.ts): the best count each stone has reached, 0 to 3. Never goes down. */
  path?: Record<string, number>;
  /** Word stones (Blend, Words): the sitting of the last finish with at most one helped answer (a second one, later, is the third star). */
  pathClean?: Record<string, number>;
  /** Word stones: how many times each was played (the Words stone takes its tricky words in turn by this). */
  pathPlays?: Record<string, number>;
}

/**
 * Sounds that sound the same (a tap on one when the other is asked is not a
 * mistake), so a find board never shows two of them together: c k ck are all
 * /k/, ff is /f/, soft ce is /s/, soft ge is /j/, and the long-vowel spellings
 * share their sound (a_e ai, o_e oa, u_e oo).
 */
export const SOUND_ALIKES: readonly (readonly string[])[] = [
  ['c', 'k', 'ck'],
  ['f', 'ff'],
  ['l', 'll'],
  ['s', 'ss', 'ce'],
  ['j', 'ge'],
  ['a_e', 'ai'],
  ['o_e', 'oa'],
  ['u_e', 'oo'],
];

const ALIKE = new Map(SOUND_ALIKES.flatMap((g) => g.map((id) => [id, g] as const)));

/** True when two sounds sound the same (or are the same sound). */
export function soundsAlike(a: string, b: string): boolean {
  return a === b || (ALIKE.get(a)?.includes(b) ?? false);
}

/** First-try hits a sound needs to be mastered, across at least MASTERY_SESSIONS sittings. */
export const MASTERY_HITS = 3;
export const MASTERY_SESSIONS = 2;
/** A unit is mastered (and opens the units that need it) when this share of its sounds is mastered and none is untried. */
export const UNIT_MASTERY = 0.8;
/** Misses in a row that step down to an easy win. */
export const STEP_DOWN_MISSES = 2;
/** Sittings a sound must be shown in before it counts as one she knows (the path's second star). */
export const KNOWN_SITTINGS = 2;

export function freshStats(): SoundStats {
  return { attempts: 0, firstTryHits: 0, streak: 0, consecutiveMisses: 0, sessionsSeen: 0, lastSitting: -1, lastHit: false, knownIn: 0, knownSitting: -1 };
}

/** She has shown she knows this sound: right first time, the first time it was asked, in two different sittings. */
export function isKnown(s: SoundStats | undefined): boolean {
  return !!s && s.knownIn >= KNOWN_SITTINGS;
}

export function freshRecord(): LadderRecord {
  return { sittings: 0, sounds: {} };
}

export function isMastered(s: SoundStats | undefined): boolean {
  return !!s && s.firstTryHits >= MASTERY_HITS && s.sessionsSeen >= MASTERY_SESSIONS && s.lastHit;
}

/** Every sound in the unit at least tried and most of them mastered. */
export function unitMastered(rec: LadderRecord, unit: PhonicsUnit): boolean {
  const stats = unit.sounds.map((id) => rec.sounds[id]);
  if (stats.some((s) => !s || s.attempts === 0)) return false;
  return stats.filter(isMastered).length / stats.length >= UNIT_MASTERY;
}

export function unitUnlocked(rec: LadderRecord, unit: PhonicsUnit): boolean {
  return unit.needs.every((id) => unitMastered(rec, UNIT_BY_ID.get(id)!));
}

export function soundState(rec: LadderRecord, id: string): SoundState {
  if (!unitUnlocked(rec, unitOf(id))) return 'locked';
  const s = rec.sounds[id];
  if (isMastered(s)) return 'mastered';
  return s && s.attempts > 0 ? 'practicing' : 'frontier';
}

/** Units open to this child, in tree order. */
export function openUnits(rec: LadderRecord): PhonicsUnit[] {
  return UNITS.filter((u) => unitUnlocked(rec, u));
}

/** The unit the child is working in now: the first open unit not yet mastered (the last open one when all are). */
export function currentUnit(rec: LadderRecord): PhonicsUnit {
  const open = openUnits(rec);
  return open.find((u) => !unitMastered(rec, u)) ?? open[open.length - 1];
}

/**
 * Sounds the child may meet now: every sound of the earlier open units, and
 * the current unit's sounds up to the first one or two not yet tried (they
 * arrive one or two at a time, plan section 2).
 */
export function introducedSounds(rec: LadderRecord): string[] {
  const cur = currentUnit(rec);
  const out: string[] = [];
  for (const u of openUnits(rec)) {
    if (u !== cur) {
      out.push(...u.sounds);
      continue;
    }
    // A brand-new child meets the first two sounds together, so a word can form soon.
    const allowed = u.unit === 1 && u.sounds.every((id) => !rec.sounds[id]?.attempts) ? 2 : 1;
    let fresh = 0;
    for (const id of u.sounds) {
      const tried = (rec.sounds[id]?.attempts ?? 0) > 0;
      if (!tried) {
        if (fresh >= allowed) break;
        fresh++;
      }
      out.push(id);
    }
  }
  return out;
}

/** Record one answer: right on the first try or not. Returns the new stats. */
export function recordAnswer(rec: LadderRecord, id: string, firstTry: boolean): SoundStats {
  const s = (rec.sounds[id] ??= freshStats());
  s.attempts++;
  // The first time a sound is asked in a sitting is the one that tells. A right answer later in the same
  // sitting comes after she has just heard it and seen its letter, and the third of three guesses shows
  // nothing: counting any right-first-time answer let 6 of 100 children who tap at random open the Blend
  // stone in six sittings (3.9% over 2,000 runs); counting the first ask, 1 in 100.
  if (s.knownSitting !== rec.sittings) {
    s.knownSitting = rec.sittings;
    if (firstTry) s.knownIn++;
  }
  if (s.lastSitting !== rec.sittings) {
    s.sessionsSeen++;
    s.lastSitting = rec.sittings;
  }
  s.lastHit = firstTry;
  if (firstTry) {
    s.firstTryHits++;
    s.streak++;
    s.consecutiveMisses = 0;
  } else {
    s.streak = 0;
    s.consecutiveMisses++;
  }
  return { ...s };
}

// Planning a sitting -----------------------------------------------------------

export type PromptKind = 'win' | 'stretch' | 'review' | 'confidence' | 'rescaffold';

export interface Prompt {
  sound: string;
  kind: PromptKind;
  /** Extra help: a 2-choice board, the big mouth card and the stretched sound. */
  scaffold: boolean;
}

/** Prompts in a sitting, and how many of them stretch. */
export const SITTING = { min: 5, max: 6, stretchMin: 1, stretchMax: 2 } as const;
/** One sitting in this many brings back a mastered sound from an earlier unit. */
export const REVIEW_EVERY = 4;

/** How sure we are the child knows a sound (higher = easier win). */
function confidence(s: SoundStats | undefined): number {
  if (!s || s.attempts === 0) return -1;
  return s.firstTryHits / s.attempts + s.streak * 0.1 - s.consecutiveMisses * 0.5;
}

/** Sounds that are an expected win: mastered, or practiced with no recent miss. */
export function winSounds(rec: LadderRecord): string[] {
  return introducedSounds(rec).filter((id) => {
    const s = rec.sounds[id];
    return isMastered(s) || (!!s && s.firstTryHits >= 1 && s.consecutiveMisses === 0);
  });
}

/** Sounds at the edge: introduced but not yet a sure win (new ones first, then shaky ones). */
export function frontierSounds(rec: LadderRecord): string[] {
  const wins = new Set(winSounds(rec));
  const edge = introducedSounds(rec).filter((id) => !wins.has(id));
  const fresh = edge.filter((id) => !rec.sounds[id]?.attempts);
  const shaky = edge.filter((id) => rec.sounds[id]?.attempts).sort((a, b) => confidence(rec.sounds[a]) - confidence(rec.sounds[b]));
  return [...fresh, ...shaky];
}

/** The easiest sound to win with right now (a confidence builder), other than `not`. */
export function easiestSound(rec: LadderRecord, not?: string): string | undefined {
  const pool = introducedSounds(rec).filter((id) => id !== not);
  return [...pool].sort((a, b) => confidence(rec.sounds[b]) - confidence(rec.sounds[a]))[0];
}

/**
 * A sitting's prompts: 3 to 4 expected wins with 1 to 2 stretch prompts
 * spread among them (never first, so a sitting opens on a win), and every
 * REVIEW_EVERY-th sitting one mastered sound from an earlier unit.
 */
export function planSitting(rec: LadderRecord, rng: Rng): Prompt[] {
  const size = rng() < 0.5 ? SITTING.min : SITTING.max;
  const frontier = frontierSounds(rec);
  const wins = shuffle(rng, winSounds(rec));
  const cur = currentUnit(rec);
  const review = UNITS.filter((u) => u.unit < cur.unit && unitUnlocked(rec, u))
    .flatMap((u) => u.sounds)
    .filter((id) => isMastered(rec.sounds[id]));

  const stretchCount = Math.min(frontier.length, wins.length === 0 ? size : rng() < 0.5 ? SITTING.stretchMin : SITTING.stretchMax);
  const stretch: Prompt[] = frontier.slice(0, stretchCount).map((sound) => ({ sound, kind: 'stretch', scaffold: (rec.sounds[sound]?.consecutiveMisses ?? 0) > 0 }));
  const others: Prompt[] = [];
  if (rec.sittings > 0 && rec.sittings % REVIEW_EVERY === 0 && review.length > 0) {
    others.push({ sound: shuffle(rng, review)[0], kind: 'review', scaffold: false });
  }
  // Fill the rest with wins, cycling (never the same sound twice in a row is handled below).
  const pool = wins.length > 0 ? wins : frontier;
  for (let i = 0; others.length + stretch.length < size && pool.length > 0; i++) {
    others.push({ sound: pool[i % pool.length], kind: wins.length > 0 ? 'win' : 'stretch', scaffold: false });
  }
  // Spread the stretch prompts among the wins, never first unless there is nothing else.
  const out = [...others];
  stretch.forEach((p, i) => {
    const slot = out.length === 0 ? 0 : Math.min(out.length, 1 + Math.floor(((i + 1) * out.length) / (stretch.length + 1)));
    out.splice(slot, 0, p);
  });
  return noRepeats(out);
}

/** Swap neighbours so the same sound is never asked twice in a row (when it can be helped). */
export function noRepeats(ps: Prompt[]): Prompt[] {
  for (let i = 1; i < ps.length; i++) {
    if (ps[i].sound !== ps[i - 1].sound) continue;
    const j = ps.findIndex((p, k) => k > i && p.sound !== ps[i].sound && (k + 1 >= ps.length || ps[k + 1].sound !== ps[i].sound));
    if (j > 0) [ps[i], ps[j]] = [ps[j], ps[i]];
  }
  return ps;
}

/**
 * One sitting played live: hands out prompts and reacts to answers. Two
 * misses in a row on a sound put an easy win next, then the missed sound
 * again, scaffolded, two prompts later.
 *
 * A sitting asks a fixed number of rounds: as many as were planned, whatever is missed. The easy
 * win and the helped ask take the place of rounds still to come; they never add any. (Before, each
 * step down added two rounds, so a child who missed once in every round never reached the end:
 * 0 of 400 made-up sittings, games deep dive audit.)
 */
export class PhonicsSitting {
  private readonly queue: Prompt[];
  private asked = 0;
  /** Rounds this sitting asks, fixed when it is planned. */
  readonly size: number;

  constructor(
    readonly rec: LadderRecord,
    rng: Rng,
    plan?: Prompt[],
  ) {
    this.queue = plan ?? planSitting(rec, rng);
    this.size = this.queue.length;
  }

  get remaining(): number {
    return this.queue.length;
  }

  get done(): boolean {
    return this.queue.length === 0;
  }

  /** The prompt being asked now. */
  get current(): Prompt | undefined {
    return this.queue[0];
  }

  /** Prompts asked so far (answered). */
  get count(): number {
    return this.asked;
  }

  /**
   * The child answered the current prompt. `misses` is how many wrong taps
   * came before the right one (0 = first try). Each miss counts towards the
   * step-down; the right tap ends the prompt.
   */
  answer(misses: number): Prompt | undefined {
    const p = this.queue.shift();
    if (!p) return undefined;
    this.asked++;
    // A right tap after a miss is not a first-try hit, so only the misses are recorded then.
    for (let i = 0; i < misses; i++) recordAnswer(this.rec, p.sound, false);
    const firstTry = misses === 0;
    if (firstTry) recordAnswer(this.rec, p.sound, true);
    const misRun = this.rec.sounds[p.sound]?.consecutiveMisses ?? 0;
    if (!firstTry && misRun >= STEP_DOWN_MISSES) this.stepDown(p.sound);
    return p;
  }

  /**
   * An easy win next, then the missed sound again with more help, in the place of rounds that were
   * still to come. What makes room, in this order: a later ask of the missed sound (the helped one
   * stands in for it), then a sure sound from the end of the plan (the easy win stands in for it),
   * then whatever is last. With one round left it is the easy win alone, so the sitting ends on a
   * success; the missed sound keeps its miss and is asked with help when the next sitting is planned.
   */
  private stepDown(missed: string): void {
    const room = this.size - this.asked;
    if (room <= 0) return;
    const easy = easiestSound(this.rec, missed);
    const help: Prompt = { sound: missed, kind: 'rescaffold', scaffold: true };
    const next: Prompt[] = [...this.queue];
    if (easy) next.unshift({ sound: easy, kind: 'confidence', scaffold: false });
    next.splice(Math.min(next.length, easy ? 2 : 1), 0, help);
    const first = easy ? 1 : 0;
    const dropLast = (fits: (p: Prompt) => boolean): boolean => {
      for (let i = next.length - 1; i >= first; i--) {
        if (next[i] === help || !fits(next[i])) continue;
        next.splice(i, 1);
        return true;
      }
      return false;
    };
    const filler = (p: Prompt) => p.kind === 'win' || p.kind === 'confidence' || p.kind === 'review';
    while (next.length > room) {
      if (dropLast((p) => p.sound === missed) || dropLast(filler) || dropLast(() => true)) continue;
      // Only the easy win and the helped ask are left, and there is room for one.
      next.splice(next.indexOf(help), 1);
    }
    this.queue.length = 0;
    this.queue.push(...next);
  }
}

// Decodable words ---------------------------------------------------------------

/** Words the child can read now: every sound in them introduced. Words of the current unit first. */
export function readableWords(rec: LadderRecord): string[] {
  const known = new Set(introducedSounds(rec));
  const cur = currentUnit(rec);
  const words = [...cur.words, ...openUnits(rec).filter((u) => u !== cur).flatMap((u) => u.words)];
  return [...new Set(words)].filter((w) => soundsOf(w).every((s) => known.has(s)));
}

/** Sentences the child can read now (current unit and before), each word readable. */
export function readableSentences(rec: LadderRecord): string[] {
  const words = new Set(readableWords(rec));
  words.add('a');
  return openUnits(rec)
    .flatMap((u) => u.sentences ?? [])
    .filter((s) => s.split(' ').every((w) => words.has(w)));
}

// Saving ------------------------------------------------------------------------

export const LADDER_KEY = 'kla.phonics';

interface SavedLadders {
  v: 1;
  children: Record<string, LadderRecord>;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

function parseStats(v: unknown): SoundStats | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const s: SoundStats = {
    attempts: num(o.attempts),
    firstTryHits: num(o.firstTryHits),
    streak: num(o.streak),
    consecutiveMisses: num(o.consecutiveMisses),
    sessionsSeen: num(o.sessionsSeen),
    lastSitting: typeof o.lastSitting === 'number' && Number.isFinite(o.lastSitting) ? Math.floor(o.lastSitting) : -1,
    lastHit: o.lastHit === true,
    knownIn: num(o.knownIn),
    knownSitting: typeof o.knownSitting === 'number' && Number.isFinite(o.knownSitting) ? Math.floor(o.knownSitting) : -1,
  };
  s.firstTryHits = Math.min(s.firstTryHits, s.attempts);
  // A record saved before knownIn was kept (up to 1.1.2): what the path gave her then, she keeps. Two
  // right-first-time answers were a stone's second star, so they count as two sittings here.
  if (typeof o.knownIn !== 'number') s.knownIn = Math.min(KNOWN_SITTINGS, s.firstTryHits);
  return s;
}

/** Read the saved records; anything broken loads as a fresh start. */
export function parseLadders(raw: string | null): SavedLadders {
  const out: SavedLadders = { v: 1, children: {} };
  if (!raw) return out;
  try {
    const d = JSON.parse(raw) as { children?: unknown };
    if (!d || typeof d.children !== 'object' || !d.children) return out;
    for (const [child, r] of Object.entries(d.children as Record<string, unknown>)) {
      if (!r || typeof r !== 'object') continue;
      const rr = r as { sittings?: unknown; sounds?: unknown; path?: unknown; pathClean?: unknown; pathPlays?: unknown };
      const rec: LadderRecord = { sittings: num(rr.sittings), sounds: {} };
      for (const [id, st] of Object.entries((rr.sounds as Record<string, unknown>) ?? {})) {
        const s = SOUND_BY_ID.has(id) ? parseStats(st) : null;
        if (s) rec.sounds[id] = s;
      }
      // Path stars: a stone id (readingPath.ts keeps only ids it knows) and 0 to 3 stars.
      if (rr.path && typeof rr.path === 'object') {
        const path: Record<string, number> = {};
        for (const [id, n] of Object.entries(rr.path as Record<string, unknown>)) {
          if (/^u\d-[a-z_-]+$/.test(id)) path[id] = Math.min(3, num(n));
        }
        rec.path = path;
      }
      // Word stones: a sitting number (pathClean) and a play count (pathPlays) per stone id.
      const perStone = (v: unknown): Record<string, number> | undefined => {
        if (!v || typeof v !== 'object') return undefined;
        const out: Record<string, number> = {};
        for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
          if (/^u\d-[a-z_-]+$/.test(id) && typeof n === 'number' && Number.isFinite(n) && n >= 0) out[id] = Math.floor(n);
        }
        return out;
      };
      const clean = perStone(rr.pathClean);
      if (clean) rec.pathClean = clean;
      const plays = perStone(rr.pathPlays);
      if (plays) rec.pathPlays = plays;
      out.children[child] = rec;
    }
  } catch {
    return out;
  }
  return out;
}

/** Each child's ladder, kept on this device only (like Progress). */
export class LadderStore {
  constructor(private readonly store: KeyValueStore | null) {}

  private read(): SavedLadders {
    try {
      return parseLadders(this.store?.getItem(LADDER_KEY) ?? null);
    } catch {
      return parseLadders(null);
    }
  }

  load(child: string): LadderRecord {
    return this.read().children[child] ?? freshRecord();
  }

  save(child: string, rec: LadderRecord): void {
    const all = this.read();
    all.children[child] = rec;
    try {
      this.store?.setItem(LADDER_KEY, JSON.stringify(all));
    } catch {
      // A full or blocked store only means the ladder starts over next time.
    }
  }

  /** Drop one child's ladder (the grown-up's "reset progress", or removing the child). */
  forget(child: string): void {
    const all = this.read();
    if (!(child in all.children)) return;
    delete all.children[child];
    try {
      this.store?.setItem(LADDER_KEY, JSON.stringify(all));
    } catch {
      // A full or blocked store keeps the old ladder; nothing else is lost.
    }
  }
}
