/**
 * The Lantern Craft workshop (PANT-2836): the rules for making paper lanterns, without the DOM.
 * Guided Light names the paper-cut shapes and unfolds folded halves (fold symmetry), Guided
 * Deeper tints warm and cool lanterns and finishes a repeating cut-out border, and free play
 * keeps its own lantern and the lanterns hung on the village posts.
 */
export const shapes = ['circle', 'triangle', 'star', 'crescent'] as const;
export type Shape = typeof shapes[number];
export const warm = ['red', 'orange', 'yellow'] as const;
export const cool = ['blue', 'green', 'purple'] as const;
export const colors = [...warm, ...cool] as const;
export type Color = typeof colors[number];
export type Harmony = 'warm' | 'cool';
export const PANELS = 4;
export const BORDER = 6;
export const POSTS = 5;

export interface Lantern {
  /** Each panel's paper tint, undefined while the paper is plain. */
  tints: (Color | null)[];
  /** The shape cut out of each panel, null for none. */
  cuts: (Shape | null)[];
  /** The cut-out border round the top, BORDER slots. */
  border: (Shape | null)[];
  tassel?: Color;
}

export type Goal =
  | { kind: 'shape'; shape: Shape }
  | { kind: 'fold'; shape: Shape }
  | { kind: 'tint'; panel: number; harmony: Harmony }
  | { kind: 'border'; slot: number; shape: Shape };

export interface Lesson {
  id: 'shapes' | 'fold' | 'warm' | 'cool' | 'border';
  lantern: () => Lantern;
  goals: Goal[];
}

export function harmonyOf(color: Color): Harmony {
  return (warm as readonly string[]).includes(color) ? 'warm' : 'cool';
}

export function plain(): Lantern {
  return {
    tints: Array<Color | null>(PANELS).fill(null),
    cuts: Array<Shape | null>(PANELS).fill(null),
    border: Array<Shape | null>(BORDER).fill(null),
  };
}

const tintGoals = (harmony: Harmony): Goal[] => Array.from({ length: PANELS }, (_, panel) => ({ kind: 'tint', panel, harmony }));
const RIBBON: Shape[] = ['star', 'circle', 'star', 'circle', 'star', 'circle'];

export const lessons: readonly Lesson[] = [
  { id: 'shapes', lantern: plain, goals: shapes.map(shape => ({ kind: 'shape', shape })) },
  // The halves come in a different order from the names, so the child looks rather than remembers.
  { id: 'fold', lantern: plain, goals: (['star', 'circle', 'crescent', 'triangle'] as const).map(shape => ({ kind: 'fold', shape })) },
  { id: 'warm', lantern: () => ({ ...plain(), cuts: ['circle', 'star', 'circle', 'star'] }), goals: tintGoals('warm') },
  { id: 'cool', lantern: () => ({ ...plain(), cuts: ['crescent', 'star', 'crescent', 'star'] }), goals: tintGoals('cool') },
  {
    id: 'border',
    lantern: () => ({ ...plain(), tints: ['orange', 'yellow', 'orange', 'yellow'], border: [...RIBBON.slice(0, 4), null, null] }),
    goals: [4, 5].map(slot => ({ kind: 'border', slot, shape: RIBBON[slot] })),
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface CraftSave { step: number; lantern?: Lantern; hung?: Lantern[] }

export class LanternCraft {
  free = false;
  step = 0;
  /** Lanterns hanging on the village posts, at most POSTS (free play only). */
  hung: Lantern[];
  private goalAt = 0;
  private guided: Lantern;
  private sandbox: Lantern;

  constructor(saved?: CraftSave) {
    this.step = saved && saved.step > 0 && saved.step < lessons.length ? saved.step : 0;
    this.guided = lessons[this.step].lantern();
    this.sandbox = readLantern(saved?.lantern) ?? plain();
    this.hung = (saved?.hung ?? []).map(readLantern).filter((l): l is Lantern => !!l).slice(0, POSTS);
  }

  get lantern(): Lantern { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /**
   * Choose a shape punch. In a lesson it answers a shape or fold goal, or stamps the glowing
   * border slot; in free play the UI keeps it to cut with.
   */
  shape(shape: Shape): Outcome {
    const goal = this.goal;
    if (!goal || goal.kind === 'tint' || goal.shape !== shape) return false;
    if (goal.kind === 'border') this.guided.border[goal.slot] = shape;
    return this.advance();
  }

  /** Choose a paper tint. In a lesson it goes straight to the glowing panel, so a little child never has to aim twice. */
  tint(color: Color): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'tint' || harmonyOf(color) !== goal.harmony) return false;
    this.guided.tints[goal.panel] = color;
    return this.advance();
  }

  /** Tint one panel. In a lesson only the glowing panel takes paper. */
  paint(panel: number, color: Color): Outcome {
    if (!inRange(panel, PANELS)) return false;
    if (this.free) {
      this.sandbox.tints[panel] = color;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'tint' || goal.panel !== panel) return false;
    return this.tint(color);
  }

  /** Cut a shape out of one panel (free play), or null to patch it. */
  cut(panel: number, shape: Shape | null): Outcome {
    if (!this.free || !inRange(panel, PANELS)) return false;
    this.sandbox.cuts[panel] = shape;
    return 'ok';
  }

  /** Stamp a border slot. In a lesson only the glowing slot takes the right shape. */
  stamp(slot: number, shape: Shape): Outcome {
    if (!inRange(slot, BORDER)) return false;
    if (this.free) {
      this.sandbox.border[slot] = shape;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'border' || goal.slot !== slot) return false;
    return this.shape(shape);
  }

  /** Tie a tassel on (free play). */
  tassel(color: Color): Outcome {
    if (!this.free) return false;
    this.sandbox.tassel = color;
    return 'ok';
  }

  /** Hang the free-play lantern on the next post and start a fresh one; a full row lets the oldest go. */
  hang(): Outcome {
    if (!this.free) return false;
    this.hung = [...this.hung, readLantern(this.sandbox)!].slice(-POSTS);
    this.sandbox = plain();
    return 'ok';
  }

  /** A fresh sheet of paper on the table (free play); the hung lanterns stay. */
  clear(): void {
    if (this.free) this.sandbox = plain();
  }

  save(): CraftSave { return { step: this.step, lantern: readLantern(this.sandbox), hung: this.hung.map(l => readLantern(l)!) }; }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].lantern();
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

function inRange(i: number, n: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < n;
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

function row<T extends string>(list: readonly T[], v: unknown, n: number): (T | null)[] {
  const from = Array.isArray(v) ? v : [];
  return Array.from({ length: n }, (_, i) => pick(list, from[i]) ?? null);
}

/** A saved lantern, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readLantern(v: unknown): Lantern | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const lantern: Lantern = { tints: row(colors, o.tints, PANELS), cuts: row(shapes, o.cuts, PANELS), border: row(shapes, o.border, BORDER) };
  const tassel = pick(colors, o.tassel);
  if (tassel) lantern.tassel = tassel;
  return lantern;
}

function blank(l: Lantern): boolean {
  return !l.tassel && [...l.tints, ...l.cuts, ...l.border].every(x => x === null);
}

/** A saved workshop, checked and bounded. Undefined when there is nothing worth keeping. */
export function readCraft(v: unknown): CraftSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = typeof o.step === 'number' && inRange(o.step, lessons.length) ? o.step : 0;
  const lantern = readLantern(o.lantern);
  const hung = (Array.isArray(o.hung) ? o.hung : []).map(readLantern).filter((l): l is Lantern => !!l).slice(0, POSTS);
  const save: CraftSave = { step };
  if (lantern && !blank(lantern)) save.lantern = lantern;
  if (hung.length) save.hung = hung;
  return step || save.lantern || save.hung ? save : undefined;
}
