/**
 * The Kite & Wind-Spinner Workshop (PANT-2846): the rules for building and flying kites on
 * Cloud Meadow's Breeze Ridge, without the DOM. Guided Light names the kite shapes, counts
 * tail bows and learns the wind words; Guided Deeper balances the wing panels and weighs the
 * tail so the kite flies steady instead of spinning; free play builds any kite and swoops it
 * across the sky to catch floating bells.
 */
export const shapes = ['diamond', 'box', 'dragon'] as const;
export type Shape = typeof shapes[number];
/** The tissue colours a wing panel can be. */
export const colors = ['red', 'blue', 'yellow', 'green'] as const;
export type Color = typeof colors[number];
export const sides = ['left', 'right'] as const;
export type Side = typeof sides[number];
/** A tail holds up to MAX_BOWS bows; a dragon kite can trail up to MAX_TAILS ribbons. */
export const MAX_BOWS = 6;
export const MAX_TAILS = 3;
/** The tail weight (bows times ribbons) a kite needs so it flies steady instead of spinning. */
export const STEADY = 3;

export interface Kite { shape: Shape; left?: Color; right?: Color; tails: number; bows: number }

/** How a kite flies: steady, tilted to one side (its wings do not match), or spinning (its tail is too light). */
export type Flight = 'steady' | 'tilt' | 'spin';

export function flight(kite: Kite): Flight {
  if (kite.left !== kite.right) return 'tilt';
  return kite.tails * kite.bows >= STEADY ? 'steady' : 'spin';
}

/** The wind words, each a picture on a compare card. */
export const winds = ['breeze', 'gust', 'lift', 'tail'] as const;
export type Wind = typeof winds[number];

export type Goal =
  | { kind: 'shape'; shape: Shape }
  | { kind: 'count'; n: number }
  | { kind: 'word'; word: Wind; pair: [Wind, Wind]; answer: 0 | 1 }
  | { kind: 'panel'; color: Color; start: Kite }
  | { kind: 'weigh'; start: Kite }
  | { kind: 'launch' };

export interface Lesson {
  id: 'shapes' | 'tails' | 'words' | 'balance' | 'steady';
  goals: Goal[];
}

export function plainKite(shape: Shape = 'diamond'): Kite {
  return { shape, tails: 1, bows: 0 };
}

export const lessons: readonly Lesson[] = [
  {
    id: 'shapes',
    goals: shapes.map((shape): Goal => ({ kind: 'shape', shape })),
  },
  {
    id: 'tails',
    // Each count starts on a bare tail, so the child counts every bow from one.
    goals: [2, 4, 3].map((n): Goal => ({ kind: 'count', n })),
  },
  {
    id: 'words',
    // The right answer swaps sides, so a child cannot win by always tapping one side.
    goals: [
      { kind: 'word', word: 'breeze', pair: ['breeze', 'gust'], answer: 0 },
      { kind: 'word', word: 'gust', pair: ['breeze', 'gust'], answer: 1 },
      { kind: 'word', word: 'lift', pair: ['tail', 'lift'], answer: 1 },
      { kind: 'word', word: 'tail', pair: ['tail', 'lift'], answer: 0 },
    ],
  },
  {
    id: 'balance',
    // The left wing is painted; the right one glows until it matches. The tail is already heavy enough.
    goals: [
      { kind: 'panel', color: 'red', start: { shape: 'diamond', left: 'red', tails: 1, bows: STEADY } },
      { kind: 'panel', color: 'blue', start: { shape: 'box', left: 'blue', tails: 1, bows: STEADY } },
      { kind: 'launch' },
    ],
  },
  {
    id: 'steady',
    // Matching wings, but a bare tail: it spins until the tail has STEADY bows.
    goals: [
      { kind: 'weigh', start: { shape: 'dragon', left: 'green', right: 'green', tails: 1, bows: 0 } },
      { kind: 'launch' },
    ],
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 3;

/** The sky free play swoops across: SKY_COLS by SKY_ROWS cells, numbered row by row. */
export const SKY_COLS = 5;
export const SKY_ROWS = 3;
export const SKY_START = 7;
/** Each round floats three bells in these cells; catching them all brings the next round. */
export const BELL_ROUNDS: readonly (readonly number[])[] = [[1, 9, 12], [3, 5, 13], [0, 8, 14], [2, 6, 11]];

/** What an action did: nothing, a step inside the goal, a finished goal, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'more' | 'ok' | 'lesson' | 'light' | 'all';

export interface KiteSave { step: number; kite?: Kite; round?: number }

export class KiteStudio {
  free = false;
  step = 0;
  /** Free play's sky: the cell the kite is in, the bell round and the bells already rung. */
  at = SKY_START;
  round = 0;
  rung: number[] = [];
  private goalAt = 0;
  private guided: Kite;
  private sandbox: Kite;

  constructor(saved?: KiteSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = this.startKite();
    this.sandbox = readKite(saved?.kite) ?? plainKite();
    this.round = saved && inRange(saved.round, BELL_ROUNDS.length) ? saved.round : 0;
  }

  get kite(): Kite { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }
  /** The bells still floating in this round. */
  get bells(): number[] { return BELL_ROUNDS[this.round].filter(c => !this.rung.includes(c)); }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /** Pick a kite shape. In the shapes lesson only the asked-for one counts. */
  shape(shape: Shape): Outcome {
    if (this.free) {
      this.sandbox.shape = shape;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'shape' || goal.shape !== shape) return false;
    this.guided.shape = shape;
    return this.advance();
  }

  /** Tap a wind-word card. */
  choose(side: 0 | 1): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'word' || goal.answer !== side) return false;
    return this.advance();
  }

  /**
   * Paint a wing panel. In a lesson the colour goes straight onto the glowing right wing, so a
   * little child never has to aim twice; only the colour that matches the left wing goes on.
   */
  paint(color: Color, side?: Side): Outcome {
    if (this.free) {
      if (!side) return false;
      this.sandbox[side] = color;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'panel' || goal.color !== color || (side !== undefined && side !== 'right')) return false;
    this.guided.right = color;
    return this.advance();
  }

  /** Tie one more bow on the tail. Counting finishes on the asked-for number; weighing on a steady kite. */
  bow(): Outcome {
    const kite = this.kite;
    if (this.free) {
      if (kite.bows >= MAX_BOWS) return false;
      kite.bows++;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind === 'count') {
      kite.bows++;
      return kite.bows >= goal.n ? this.advance() : 'more';
    }
    if (goal?.kind === 'weigh') {
      kite.bows++;
      return flight(kite) === 'steady' ? this.advance() : 'more';
    }
    return false;
  }

  /** Untie a bow (free play). */
  snip(): Outcome {
    if (!this.free || this.sandbox.bows <= 0) return false;
    this.sandbox.bows--;
    return 'ok';
  }

  /** Add a ribbon tail, back to one after MAX_TAILS (free play: wild multi-tail dragons). */
  ribbon(): Outcome {
    if (!this.free) return false;
    this.sandbox.tails = this.sandbox.tails >= MAX_TAILS ? 1 : this.sandbox.tails + 1;
    return 'ok';
  }

  /**
   * Launch the kite into the gusts. In a lesson it counts once the kite flies steady (it always
   * does by then). In free play any kite flies, spinning or not: there is no failing.
   */
  launch(): Outcome {
    if (this.free) {
      this.at = SKY_START;
      return 'ok';
    }
    if (this.goal?.kind !== 'launch' || flight(this.guided) !== 'steady') return false;
    return this.advance();
  }

  /**
   * Swoop the flying kite to a sky cell (free play). 'more' when it rings a bell, 'lesson' when
   * that was the round's last bell and a new round floats up.
   */
  swoop(cell: number): Outcome {
    if (!this.free || !inRange(cell, SKY_COLS * SKY_ROWS)) return false;
    this.at = cell;
    if (!this.bells.includes(cell)) return 'ok';
    this.rung.push(cell);
    if (this.bells.length) return 'more';
    this.round = (this.round + 1) % BELL_ROUNDS.length;
    this.rung = [];
    return 'lesson';
  }

  /** A fresh sheet of tissue (free play): a plain diamond kite. */
  fresh(): void {
    if (this.free) this.sandbox = plainKite();
  }

  save(): KiteSave {
    const save: KiteSave = { step: this.step, kite: readKite(this.sandbox) };
    if (this.round) save.round = this.round;
    return save;
  }

  /** The kite a goal starts from: its own, or a plain one for shapes and counting. */
  private startKite(): Kite {
    const goal = lessons[this.step].goals[this.goalAt];
    if (goal.kind === 'panel' || goal.kind === 'weigh') return { ...goal.start };
    if (goal.kind === 'launch') return this.guided;
    return plainKite(this.guided?.shape);
  }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) {
      this.guided = this.startKite();
      return 'ok';
    }
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = this.startKite();
    if (this.step === LIGHT) {
      this.free = true;
      return 'light';
    }
    if (this.step === 0) {
      this.free = true;
      return 'all';
    }
    return 'lesson';
  }
}

function inRange(i: unknown, n: number): i is number {
  return Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

/** A saved kite, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readKite(v: unknown): Kite | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const shape = pick(shapes, o.shape);
  if (!shape) return undefined;
  const kite: Kite = {
    shape,
    tails: inRange(o.tails, MAX_TAILS + 1) && o.tails > 0 ? o.tails : 1,
    bows: inRange(o.bows, MAX_BOWS + 1) ? o.bows : 0,
  };
  const left = pick(colors, o.left);
  const right = pick(colors, o.right);
  if (left) kite.left = left;
  if (right) kite.right = right;
  return kite;
}

/** A saved studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readKiteSave(v: unknown): KiteSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const save: KiteSave = { step };
  const kite = readKite(o.kite);
  // A plain, bare diamond is the blank sheet: not worth keeping.
  if (kite && (kite.shape !== 'diamond' || kite.left || kite.right || kite.bows || kite.tails > 1)) save.kite = kite;
  if (inRange(o.round, BELL_ROUNDS.length) && o.round) save.round = o.round;
  return step || save.kite || save.round ? save : undefined;
}
