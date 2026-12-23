/**
 * Wooden Toymaker & Sled-Carver Bench (PANT-2839, docs/plan/toymaker-bench.md): a carpenter's
 * bench in the Pine Woods. A child snaps wooden parts together (planks, runners, a spinning top,
 * axles, pairs of wheels, pegs, a fin, a sail, wings), paints stripes, sits plushies on the seats
 * and test-rolls the toy down a little wooden ramp. Rolled toys stand on the toy shelf.
 *
 * Guided Light teaches the part names and counts pairs of wheels; Guided Deeper sets gentle
 * engineering goals (balance a sled, make a cart long enough for two plushies, paint matching
 * stripes on both halves); free play is the open sandbox. A wrong tap never fails: it changes
 * the toy or does nothing, and the lesson cue is said again.
 */
export const bodies = ['plank', 'runners', 'top'] as const;
export type Body = (typeof bodies)[number];
export const parts = ['plank', 'runners', 'top', 'axle', 'wheel', 'peg', 'fin', 'sail', 'wings'] as const;
export type Part = (typeof parts)[number];
/** Parts that are on or off: one of each fits a toy. */
export const flags = ['fin', 'sail', 'wings'] as const;
export type Flag = (typeof flags)[number];

export const paints = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'rainbow'] as const;
export type Paint = (typeof paints)[number];
export const sides = ['left', 'right'] as const;
export type Side = (typeof sides)[number];

/** Stripe places across the toy: three on the left half, three on the right, mirrored about the middle. */
export const STRIPES = 6;
/** Planks in the longest train. */
export const MAX_LENGTH = 6;
export const MAX_PEGS = 2;
/** Plushies one side of a seat holds. */
export const MAX_RIDERS = 3;
/** Rolled toys kept on the toy shelf; the oldest steps off when a new one is rolled. */
export const SHELF = 12;

export interface Toy {
  body: Body | null;
  /** Planks joined end to end (a cart is 1, a train is 2 or more). Runners and tops are always 1. */
  length: number;
  axles: number;
  /** Pairs of wheels, one pair on each of the first `pairs` axles. */
  pairs: number;
  pegs: number;
  fin: boolean;
  sail: boolean;
  wings: boolean;
  stripes: (Paint | null)[];
  /** Plushies sitting on the left and right of the seat. */
  riders: [number, number];
}

export function parts0(): Toy {
  return { body: null, length: 0, axles: 0, pairs: 0, pegs: 0, fin: false, sail: false, wings: false, stripes: Array.from({ length: STRIPES }, () => null), riders: [0, 0] };
}

export function copyToy(t: Toy): Toy {
  return { ...t, stripes: [...t.stripes], riders: [t.riders[0], t.riders[1]] };
}

/** Axles a toy has room for: one at each end of every plank join. */
export function maxAxles(t: Pick<Toy, 'body' | 'length'>): number {
  return t.body === 'plank' ? t.length + 1 : 0;
}

/** Whether a part fits a toy with this body. Only a body part fits the bare bench. */
export function takes(body: Body | null, part: Part | 'stripes' | 'riders'): boolean {
  if (part === 'stripes') return body !== null;
  if (!body) return (bodies as readonly string[]).includes(part);
  if (part === 'riders') return body !== 'top';
  if (body === 'top') return part === 'peg';
  if (body === 'runners') return part === 'peg' || (flags as readonly string[]).includes(part);
  return part !== 'runners' && part !== 'top';
}

/** What the toy is called, for the toy button and the shelf. */
export function toyName(t: Pick<Toy, 'body' | 'length' | 'fin' | 'sail' | 'wings'>): string {
  if (!t.body) return 'parts';
  if (t.body === 'top') return 'spinning top';
  if (t.body === 'runners') return t.fin || t.wings ? 'rocket sled' : 'sled';
  if (t.length >= 2) return 'train';
  return t.sail ? 'sail cart' : 'cart';
}

/** The stripe place across the middle from `i`. */
export function mirrorOf(i: number): number {
  return STRIPES - 1 - i;
}

export function balanced(t: Pick<Toy, 'riders'>): boolean {
  return t.riders[0] === t.riders[1];
}

// Lessons ----------------------------------------------------------------------

/** Guided Light, one toy at a time: either name each part as it is asked for, or count pairs of wheels. */
export interface LightGoal {
  /** The toy being made, for its first cue. */
  name: string;
  /** Parts asked for by name, in order. */
  steps?: readonly Part[];
  /** Pairs of wheels to count on. */
  pairs?: number;
  /** Planks already on the bench for a counting goal. */
  length?: number;
}

export const LIGHT_GOALS: readonly LightGoal[] = [
  { name: 'cart', steps: ['plank', 'axle', 'wheel', 'peg'] },
  { name: 'sled', steps: ['runners', 'peg', 'fin'] },
  { name: 'cart', pairs: 2, length: 1 },
  { name: 'train', pairs: 3, length: 2 },
];

/** The parts a naming step shows: the asked one and two others, always in the same order on the rack. */
export function offerFor(want: Part): Part[] {
  const named: Part[] = ['plank', 'axle', 'wheel', 'peg', 'fin', 'runners'];
  const i = named.indexOf(want);
  const pick = [want, named[(i + 1) % named.length], named[(i + 3) % named.length]];
  return parts.filter((p) => pick.includes(p));
}

/** Guided Deeper: a gentle engineering goal on a toy that is already started. */
export type DeeperKind = 'balance' | 'fit' | 'mirror';
export interface DeeperGoal {
  cue: string;
  kind: DeeperKind;
  start: Toy;
}

function started(p: Partial<Toy>): Toy {
  return { ...parts0(), ...p };
}

export const DEEPER_GOALS: readonly DeeperGoal[] = [
  { cue: 'balance', kind: 'balance', start: started({ body: 'runners', length: 1, pegs: 1, riders: [2, 0] }) },
  { cue: 'fit', kind: 'fit', start: started({ body: 'plank', length: 1, axles: 1, pairs: 1, pegs: 1 }) },
  { cue: 'mirror', kind: 'mirror', start: started({ body: 'top', length: 1, stripes: ['red', 'yellow', 'blue', null, null, null] }) },
  { cue: 'mirror2', kind: 'mirror', start: started({ body: 'plank', length: 2, axles: 2, pairs: 2, stripes: ['pink', 'green', 'purple', null, null, null] }) },
];

// Saving -------------------------------------------------------------------------

export interface ToymakerSave {
  /** Guided lessons finished: 0, 1 (part names and pairs) or 2 (and the engineering goals). */
  done: number;
  /** Rolled toys on the toy shelf, oldest first. */
  shelf: Toy[];
}

function count(v: unknown, lo: number, hi: number): number {
  return typeof v === 'number' && Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : lo;
}

export function parseToy(v: unknown): Toy | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (!bodies.includes(o.body as Body)) return undefined;
  const t = parts0();
  t.body = o.body as Body;
  t.length = t.body === 'plank' ? count(o.length, 1, MAX_LENGTH) : 1;
  t.axles = count(o.axles, 0, maxAxles(t));
  t.pairs = count(o.pairs, 0, t.axles);
  t.pegs = takes(t.body, 'peg') ? count(o.pegs, 0, MAX_PEGS) : 0;
  for (const f of flags) t[f] = o[f] === true && takes(t.body, f);
  if (Array.isArray(o.stripes)) {
    o.stripes.slice(0, STRIPES).forEach((s, i) => {
      if (paints.includes(s as Paint)) t.stripes[i] = s as Paint;
    });
  }
  if (Array.isArray(o.riders) && takes(t.body, 'riders')) t.riders = [count(o.riders[0], 0, MAX_RIDERS), count(o.riders[1], 0, MAX_RIDERS)];
  return t;
}

export function parseToymaker(v: unknown): ToymakerSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const shelf: Toy[] = [];
  if (Array.isArray(o.shelf)) {
    for (const s of o.shelf.slice(-SHELF)) {
      const toy = parseToy(s);
      if (toy) shelf.push(toy);
    }
  }
  if (!done && !shelf.length) return undefined;
  return { done, shelf };
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the toy without finishing a step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

export class ToyBench {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  /** Which part of a naming goal is asked for next. */
  part = 0;
  toy: Toy;
  shelf: Toy[];
  /** The last toy rolled down the ramp. */
  rolled?: Toy;

  constructor(save?: ToymakerSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.shelf = save?.shelf.map(copyToy) ?? [];
    this.toy = this.startToy();
  }

  get lightGoal(): LightGoal | undefined {
    return !this.free && this.level === 0 ? LIGHT_GOALS[this.step] : undefined;
  }

  get deeperGoal(): DeeperGoal | undefined {
    return !this.free && this.level === 1 ? DEEPER_GOALS[this.step] : undefined;
  }

  /** The part a naming step asks for. */
  get wantPart(): Part | undefined {
    return this.lightGoal?.steps?.[this.part];
  }

  /** The parts the rack offers in a naming step. */
  get offer(): Part[] | undefined {
    const want = this.wantPart;
    return want ? offerFor(want) : undefined;
  }

  /** The stripe place a mirror goal is waiting for, and the paint that matches it. */
  get stripeGoal(): { at: number; paint: Paint } | undefined {
    if (this.deeperGoal?.kind !== 'mirror') return undefined;
    const at = this.toy.stripes.findIndex((s, i) => i >= STRIPES / 2 && s === null);
    if (at < 0) return undefined;
    return { at, paint: this.toy.stripes[mirrorOf(at)]! };
  }

  /** True when the toy is ready for its test roll down the ramp. */
  get ready(): boolean {
    if (this.free) return this.toy.body !== null;
    const light = this.lightGoal;
    if (light) return light.steps ? this.part >= light.steps.length : this.toy.pairs === light.pairs;
    const deeper = this.deeperGoal;
    if (!deeper) return false;
    const t = this.toy;
    if (deeper.kind === 'balance') return balanced(t);
    if (deeper.kind === 'fit') return t.length >= 2 && t.pairs >= 2;
    return !this.stripeGoal;
  }

  /** The cue to say now. */
  get cue(): string {
    if (this.free) return 'free';
    // A finished lesson is cheered until next() moves on.
    if (this.finished) return this.level === 0 ? 'light' : 'deeper';
    const light = this.lightGoal;
    if (light?.pairs) {
      // Counting goals count the pairs out loud as they go on: two wheels in each pair.
      const t = this.toy;
      if (this.ready) return 'counted' + t.pairs;
      if (t.axles > t.pairs) return 'wheel';
      return t.pairs ? 'count' + t.pairs : 'pairs' + light.pairs;
    }
    if (this.ready) return 'roll';
    if (light?.steps) return light.steps[this.part];
    const deeper = this.deeperGoal!;
    if (deeper.kind === 'fit') return this.toy.length < 2 ? 'fit' : 'fitwheels';
    return deeper.cue;
  }

  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  get finished(): boolean {
    const goals = this.level === 0 ? LIGHT_GOALS : DEEPER_GOALS;
    return !this.free && this.step >= goals.length;
  }

  save(): ToymakerSave {
    return { done: this.done, shelf: this.shelf.map(copyToy) };
  }

  /** Snap a part onto the toy (or, for a flag part in free play, take it off again). */
  add(part: Part): Result {
    if (!this.free) return this.addInLesson(part);
    if (!snap(this.toy, part, true)) return 'wrong';
    return 'changed';
  }

  /** Paint a stripe place: in free play `at` picks the place (or the next blank one), and painting a place twice clears it. */
  paint(paint: Paint, at?: number): Result {
    const t = this.toy;
    if (!takes(t.body, 'stripes')) return 'wrong';
    if (!this.free) {
      const want = this.stripeGoal;
      if (!want || paint !== want.paint || (at !== undefined && at !== want.at)) return 'wrong';
      t.stripes[want.at] = paint;
      return this.stripeGoal ? 'changed' : 'good';
    }
    const place = at ?? t.stripes.indexOf(null);
    if (place < 0 || place >= STRIPES) return 'wrong';
    t.stripes[place] = t.stripes[place] === paint ? null : paint;
    return 'changed';
  }

  /** Sit one more plushie on a side of the seat; a full side empties again. Only free play and the balance goal use the seat. */
  seat(side: Side): Result {
    const t = this.toy;
    const deeper = this.deeperGoal;
    if (!takes(t.body, 'riders') || (!this.free && deeper?.kind !== 'balance')) return 'wrong';
    const i = sides.indexOf(side);
    t.riders[i] = t.riders[i] >= MAX_RIDERS ? 0 : t.riders[i] + 1;
    return !this.free && balanced(t) ? 'good' : 'changed';
  }

  /** Take the toy apart (free play only: a lesson never loses work). */
  takeApart(): boolean {
    if (!this.free) return false;
    this.toy = parts0();
    return true;
  }

  /** Test-roll the toy down the ramp: it goes on the shelf, the bench clears, and a lesson moves on. A cart with no wheels cannot roll. */
  roll(): Result {
    const t = this.toy;
    if (!this.ready || (t.body === 'plank' && t.pairs === 0)) return 'wrong';
    const toy = copyToy(t);
    this.shelf.push(toy);
    if (this.shelf.length > SHELF) this.shelf.splice(0, this.shelf.length - SHELF);
    this.rolled = toy;
    if (!this.free) {
      this.step++;
      this.part = 0;
    }
    this.toy = this.finished ? parts0() : this.startToy();
    return 'good';
  }

  /** After a finished lesson: count it, then the next lesson, or free play after both. */
  next(): void {
    if (!this.finished) return;
    this.done = Math.max(this.done, this.level + 1);
    if (this.level === 0) this.startLevel(1);
    else {
      this.free = true;
      this.startLevel(0);
    }
  }

  /** Switch between the lessons and free play. The bench starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else this.toy = parts0();
  }

  private addInLesson(part: Part): Result {
    const light = this.lightGoal;
    if (light?.steps) {
      if (part !== this.wantPart || !snap(this.toy, part, false)) return 'wrong';
      this.part++;
      return 'good';
    }
    if (light) {
      // Counting pairs: only axles and wheels, and never more pairs than asked for.
      const t = this.toy;
      if (part === 'axle' && t.axles >= light.pairs!) return 'wrong';
      if ((part !== 'axle' && part !== 'wheel') || !snap(t, part, false)) return 'wrong';
      return this.ready ? 'good' : 'changed';
    }
    const deeper = this.deeperGoal;
    if (deeper?.kind !== 'fit' || !['plank', 'axle', 'wheel'].includes(part) || this.ready) return 'wrong';
    if (!snap(this.toy, part, false)) return 'wrong';
    return this.ready ? 'good' : 'changed';
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.part = 0;
    this.toy = this.startToy();
  }

  /** A counting goal starts with its planks on the bench; Deeper starts from its own toy; everything else from bare parts. */
  private startToy(): Toy {
    const deeper = this.deeperGoal;
    if (deeper) return copyToy(deeper.start);
    const light = this.lightGoal;
    const t = parts0();
    if (light?.length) {
      t.body = 'plank';
      t.length = light.length;
    }
    return t;
  }
}

/**
 * Snap a part onto a toy, if it fits. A body part on the bare bench starts the toy; another plank
 * makes a train longer; a wheel goes on the next bare axle. In free play a different body swaps
 * the toy's base and drops the parts it cannot hold, and a flag part already on comes off again.
 */
function snap(t: Toy, part: Part, free: boolean): boolean {
  if ((bodies as readonly string[]).includes(part)) {
    const body = part as Body;
    if (t.body === 'plank' && body === 'plank') {
      if (t.length >= MAX_LENGTH) return false;
      t.length++;
      return true;
    }
    if (t.body && !free) return false;
    if (t.body === body) return false;
    t.body = body;
    t.length = 1;
    t.axles = Math.min(t.axles, maxAxles(t));
    t.pairs = Math.min(t.pairs, t.axles);
    if (!takes(body, 'peg')) t.pegs = 0;
    for (const f of flags) if (!takes(body, f)) t[f] = false;
    if (!takes(body, 'riders')) t.riders = [0, 0];
    return true;
  }
  if (!takes(t.body, part)) return false;
  if (part === 'axle') {
    if (t.axles >= maxAxles(t)) return false;
    t.axles++;
    return true;
  }
  if (part === 'wheel') {
    if (t.pairs >= t.axles) return false;
    t.pairs++;
    return true;
  }
  if (part === 'peg') {
    if (t.pegs >= MAX_PEGS) return false;
    t.pegs++;
    return true;
  }
  const flag = part as Flag;
  if (t[flag] && !free) return false;
  t[flag] = !t[flag];
  return true;
}
