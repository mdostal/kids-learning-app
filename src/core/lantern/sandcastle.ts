/**
 * The Sandcastle & Driftwood Beach Architect (PANT-2845): the rules for building on the sand,
 * without the DOM. Guided Light compares tall and short, wide and narrow, heavy and light, and
 * names the coastal treasures; Guided Deeper builds a stepped tower (wide base, narrow spire)
 * and a matching shell-mosaic arch; free play keeps its own sand kingdom.
 */
export const sizes = ['wide', 'middle', 'narrow'] as const;
export type Size = typeof sizes[number];
/** The coastal treasures: scallop and conch are shell windows, kelp a garland, driftwood a flag. */
export const treasures = ['scallop', 'conch', 'kelp', 'driftwood'] as const;
export type Treasure = typeof treasures[number];
/** What can sit on a block of sand: a treasure that is not a flag, or a crab door. */
export const decos = ['scallop', 'conch', 'kelp', 'crab'] as const;
export type Deco = typeof decos[number];
/** The beach has COLS spots, each a tower up to LEVELS blocks high. */
export const COLS = 6;
export const LEVELS = 4;

export interface Block { size: Size; deco?: Deco }
export interface Tower { blocks: Block[]; flag?: boolean }
export type Beach = Tower[];

/** Something shown on a compare card. */
export type Thing =
  | { kind: 'tower'; height: number }
  | { kind: 'bucket'; size: 'wide' | 'narrow' }
  | { kind: 'load'; what: 'sand' | 'kelp' };
export const words = ['tall', 'short', 'wide', 'narrow', 'heavy', 'light'] as const;
export type Word = typeof words[number];

export type Goal =
  | { kind: 'compare'; word: Word; pair: [Thing, Thing]; answer: 0 | 1 }
  | { kind: 'treasure'; treasure: Treasure }
  | { kind: 'stack'; col: number; size: Size }
  | { kind: 'deco'; col: number; level: number; deco: Deco };

export interface Lesson {
  id: 'compare' | 'treasures' | 'stepped' | 'arch';
  beach: () => Beach;
  goals: Goal[];
}

export function emptyBeach(): Beach {
  return Array.from({ length: COLS }, () => ({ blocks: [] }));
}

const tall: Thing = { kind: 'tower', height: 3 };
const short: Thing = { kind: 'tower', height: 1 };
const wideBucket: Thing = { kind: 'bucket', size: 'wide' };
const narrowBucket: Thing = { kind: 'bucket', size: 'narrow' };
const sand: Thing = { kind: 'load', what: 'sand' };
const kelp: Thing = { kind: 'load', what: 'kelp' };

/** The stepped tower goes up in the middle of the beach. */
export const STEP_COL = 2;
/** The arch: a gate tower on each side; the left one's shells are the pattern to copy. */
export const ARCH_LEFT = 1;
export const ARCH_RIGHT = 4;
export const ARCH_SHELLS: Deco[] = ['scallop', 'conch', 'scallop'];
const plain = (size: Size): Block => ({ size });

export const lessons: readonly Lesson[] = [
  {
    id: 'compare',
    beach: emptyBeach,
    // The right answer swaps sides, so a child cannot win by always tapping one side.
    goals: [
      { kind: 'compare', word: 'tall', pair: [short, tall], answer: 1 },
      { kind: 'compare', word: 'short', pair: [short, tall], answer: 0 },
      { kind: 'compare', word: 'wide', pair: [wideBucket, narrowBucket], answer: 0 },
      { kind: 'compare', word: 'narrow', pair: [wideBucket, narrowBucket], answer: 1 },
      { kind: 'compare', word: 'heavy', pair: [kelp, sand], answer: 1 },
      { kind: 'compare', word: 'light', pair: [sand, kelp], answer: 1 },
    ],
  },
  {
    id: 'treasures',
    beach: emptyBeach,
    goals: treasures.map((treasure): Goal => ({ kind: 'treasure', treasure })),
  },
  {
    id: 'stepped',
    beach: emptyBeach,
    goals: sizes.map((size): Goal => ({ kind: 'stack', col: STEP_COL, size })),
  },
  {
    id: 'arch',
    beach: () => {
      const beach = emptyBeach();
      beach[ARCH_LEFT].blocks = ARCH_SHELLS.map(deco => ({ size: 'middle', deco }));
      beach[ARCH_RIGHT].blocks = ARCH_SHELLS.map(() => plain('middle'));
      return beach;
    },
    goals: ARCH_SHELLS.map((deco, level): Goal => ({ kind: 'deco', col: ARCH_RIGHT, level, deco })),
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** How wide a block is, narrowest 1. */
export const width = (size: Size) => 3 - sizes.indexOf(size);

/** A tower stands when no block is wider than the one under it. */
export function stable(tower: Tower): boolean {
  return tower.blocks.every((block, i) => i === 0 || width(block.size) <= width(tower.blocks[i - 1].size));
}

/** The tower a goal points at, if it points at one. */
export function goalCol(goal: Goal | undefined): number | undefined {
  return goal?.kind === 'stack' || goal?.kind === 'deco' ? goal.col : undefined;
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface SandSave { step: number; beach?: Beach; moat?: boolean }

export class SandcastleStudio {
  free = false;
  step = 0;
  /** Free play: a moat runs in front of the castle, with a driftwood bridge. */
  moat = false;
  private goalAt = 0;
  private guided: Beach;
  private sandbox: Beach;

  constructor(saved?: SandSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = lessons[this.step].beach();
    this.sandbox = readBeach(saved?.beach) ?? emptyBeach();
    this.moat = saved?.moat === true;
  }

  get beach(): Beach { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /** Tap one of the two compare cards. */
  choose(side: 0 | 1): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'compare' || goal.answer !== side) return false;
    return this.advance();
  }

  /** Tap a treasure in the rack. In the treasures lesson it names one. */
  treasure(treasure: Treasure): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'treasure' || goal.treasure !== treasure) return false;
    return this.advance();
  }

  /**
   * Pack a bucket of sand onto a tower. In a lesson the block goes straight onto the glowing
   * tower, so a little child never has to aim twice; only the right size goes on.
   */
  pack(size: Size, col?: number): Outcome {
    if (this.free) {
      if (col === undefined || !inRange(col, COLS)) return false;
      const tower = this.sandbox[col];
      if (tower.blocks.length >= LEVELS) return false;
      tower.blocks.push(plain(size));
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'stack' || goal.size !== size || (col !== undefined && col !== goal.col)) return false;
    this.guided[goal.col].blocks.push(plain(size));
    return this.advance();
  }

  /**
   * Press a shell, kelp or crab door into a tower's top block (free play), or into the glowing
   * block of the arch lesson. Driftwood plants a flag on top instead.
   */
  decorate(item: Deco | 'driftwood', col?: number): Outcome {
    if (this.free) {
      if (col === undefined || !inRange(col, COLS)) return false;
      const tower = this.sandbox[col];
      const top = tower.blocks.at(-1);
      if (!top) return false;
      if (item === 'driftwood') tower.flag = !tower.flag;
      // A crab door goes in at the bottom, where a crab can walk in.
      else if (item === 'crab') tower.blocks[0].deco = 'crab';
      else top.deco = item;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'deco' || goal.deco !== item || (col !== undefined && col !== goal.col)) return false;
    this.guided[goal.col].blocks[goal.level].deco = item;
    return this.advance();
  }

  /** Scoop the top block off a tower (free play), flag and all if it was the last. */
  scoop(col: number): Outcome {
    if (!this.free || !inRange(col, COLS)) return false;
    const tower = this.sandbox[col];
    if (!tower.blocks.pop()) return false;
    if (!tower.blocks.length) delete tower.flag;
    return 'ok';
  }

  /** Carve or fill the moat (free play). */
  carve(): Outcome {
    if (!this.free) return false;
    this.moat = !this.moat;
    return 'ok';
  }

  /** The gentle tide rolls in (free play) and smooths the sand flat for a new kingdom. */
  tide(): void {
    if (!this.free) return;
    this.sandbox = emptyBeach();
    this.moat = false;
  }

  save(): SandSave {
    const save: SandSave = { step: this.step, beach: readBeach(this.sandbox) };
    if (this.moat) save.moat = true;
    return save;
  }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].beach();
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

/** One saved tower, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
function readTower(v: unknown): Tower {
  const tower: Tower = { blocks: [] };
  if (!v || typeof v !== 'object') return tower;
  const o = v as Record<string, unknown>;
  for (const b of Array.isArray(o.blocks) ? o.blocks : []) {
    if (tower.blocks.length >= LEVELS) break;
    const size = b && typeof b === 'object' ? pick(sizes, (b as Record<string, unknown>).size) : undefined;
    if (!size) continue;
    const block: Block = { size };
    const deco = pick(decos, (b as Record<string, unknown>).deco);
    if (deco) block.deco = deco;
    tower.blocks.push(block);
  }
  if (o.flag === true && tower.blocks.length) tower.flag = true;
  return tower;
}

/** A saved beach, checked and bounded to COLS towers. */
export function readBeach(v: unknown): Beach | undefined {
  if (!Array.isArray(v)) return undefined;
  return Array.from({ length: COLS }, (_, i) => readTower(v[i]));
}

/** A saved studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readSandSave(v: unknown): SandSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const beach = readBeach(o.beach);
  const save: SandSave = { step };
  if (beach?.some(t => t.blocks.length)) save.beach = beach;
  if (o.moat === true) save.moat = true;
  return step || save.beach || save.moat ? save : undefined;
}
