/**
 * Origami & Paper Boat Folding Bench (PANT-2847, docs/plan/origami-bench.md): the Brookside
 * Pavilion on Hop Dock. A child taps crisp crease lines to fold washi paper into boats, cranes,
 * frogs and crowns, then floats them down the brook.
 *
 * Guided Light teaches the fold shapes (half, corner to corner, triangle, diamond) and sequence
 * order (first, next, last); Guided Deeper folds whole 5-fold figures and races three hull shapes
 * to see which floats fastest; free play is the open sandbox. A wrong tap never fails: the lesson
 * cue is said again.
 */

/**
 * The four fold shapes, named by the crease line drawn on the paper:
 * - half: one line across the middle, edge meets edge (a rectangle)
 * - corner: one line from corner to corner (a big triangle)
 * - triangle: the two top corners fold down to the middle (a pointy hat)
 * - diamond: all four corners fold in to the middle (a diamond)
 */
export const folds = ['half', 'corner', 'triangle', 'diamond'] as const;
export type Fold = (typeof folds)[number];

export const figures = ['boat', 'frog', 'crane', 'crown'] as const;
export type Figure = (typeof figures)[number];

/** Five folds make each figure (a kid-sized take on each model, never more than these four shapes). */
export const RECIPES: Record<Figure, readonly Fold[]> = {
  boat: ['half', 'triangle', 'half', 'diamond', 'triangle'],
  frog: ['corner', 'corner', 'triangle', 'diamond', 'half'],
  crane: ['diamond', 'corner', 'triangle', 'triangle', 'half'],
  crown: ['half', 'half', 'triangle', 'corner', 'diamond'],
};

/** Hull shapes for the brook race, fastest first: a pointy bow cuts through the water, a flat one pushes it. */
export const hulls = ['pointy', 'round', 'flat'] as const;
export type Hull = (typeof hulls)[number];
export const HULL_SPEED: Record<Hull, number> = { pointy: 3, round: 2, flat: 1 };
export const FASTEST: Hull = 'pointy';

/** Washi paper colours and the stamps that decorate them in free play. */
export const papers = ['coral', 'sky', 'leaf', 'sun', 'plum'] as const;
export type Paper = (typeof papers)[number];
export const stamps = ['dot', 'star', 'flower', 'wave', 'heart'] as const;
export type Stamp = (typeof stamps)[number];

/** Stamps one sheet holds. */
export const SHEET = 6;
/** Crafts floating on the brook; the oldest drifts away when a new one comes. */
export const FLEET = 12;

/** A folded figure on the brook. */
export interface Craft {
  figure: Figure;
  paper: Paper;
  stamps: Stamp[];
  /** Boats only: the hull they were folded with. */
  hull?: Hull;
}

export function copyCraft(c: Craft): Craft {
  return { ...c, stamps: [...c.stamps] };
}

/** What a craft does on the brook: boats and crowns float, cranes glide, frogs hop. */
export function moveOf(figure: Figure): 'float' | 'hop' | 'glide' {
  return figure === 'frog' ? 'hop' : figure === 'crane' ? 'glide' : 'float';
}

// Lessons ----------------------------------------------------------------------

/** The pictures in the order lesson: the flat square, then folded in half, then the finished boat. */
export const ORDER = ['square', 'folded', 'boat'] as const;
export type OrderCard = (typeof ORDER)[number];
export const ORDER_WORDS = ['first', 'next', 'last'] as const;

/** Guided Light: four fold shapes (pick the crease, then fold), then put three pictures in order. */
export type LightGoal = { kind: 'fold'; fold: Fold } | { kind: 'order' };
export const LIGHT_GOALS: readonly LightGoal[] = [
  { kind: 'fold', fold: 'half' },
  { kind: 'fold', fold: 'corner' },
  { kind: 'fold', fold: 'triangle' },
  { kind: 'fold', fold: 'diamond' },
  { kind: 'order' },
];

/** Guided Deeper: fold a whole boat and a whole frog, then race the three hulls. */
export type DeepGoal = { kind: 'figure'; figure: Figure } | { kind: 'race' };
export const DEEP_GOALS: readonly DeepGoal[] = [{ kind: 'figure', figure: 'boat' }, { kind: 'figure', figure: 'frog' }, { kind: 'race' }];

/** Three creases to choose from: the right one and two others. The right one moves so it is never always first. */
export function creasesFor(fold: Fold, step: number): Fold[] {
  const others = folds.filter((f) => f !== fold);
  const list = [others[step % 3], others[(step + 1) % 3]];
  list.splice(step % 3, 0, fold);
  return list;
}

/** The order cards shuffled for the lesson (never already in order). */
export const ORDER_SHUFFLED: readonly OrderCard[] = ['boat', 'square', 'folded'];

// Saving -------------------------------------------------------------------------

export interface OrigamiSave {
  /** Guided lessons finished: 0, 1 (fold shapes and order) or 2 (and whole figures and the hull race). */
  done: number;
  /** Crafts on the brook, oldest first. */
  fleet: Craft[];
}

export function parseCraft(v: unknown): Craft | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (!figures.includes(o.figure as Figure)) return undefined;
  const craft: Craft = {
    figure: o.figure as Figure,
    paper: papers.includes(o.paper as Paper) ? (o.paper as Paper) : 'coral',
    stamps: Array.isArray(o.stamps) ? (o.stamps.filter((s) => stamps.includes(s as Stamp)) as Stamp[]).slice(0, SHEET) : [],
  };
  if (craft.figure === 'boat' && hulls.includes(o.hull as Hull)) craft.hull = o.hull as Hull;
  return craft;
}

export function parseOrigami(v: unknown): OrigamiSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const fleet: Craft[] = [];
  if (Array.isArray(o.fleet)) {
    for (const c of o.fleet.slice(-FLEET)) {
      const craft = parseCraft(c);
      if (craft) fleet.push(craft);
    }
  }
  if (!done && !fleet.length) return undefined;
  return { done, fleet };
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the paper without a lesson step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/**
 * Where the lesson stands.
 * Guided Light: crease (pick the line), fold (tap the paper), order (tap the pictures), then float.
 * Guided Deeper: crease five times, float the figure; race three hulls, then guess the fastest.
 * Free play is always 'free'.
 */
export type Phase = 'crease' | 'fold' | 'order' | 'race' | 'fastest' | 'float' | 'free';

export class OrigamiBench {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  /** Folds made on the current sheet. */
  folded: Fold[] = [];
  /** Guided Light: the crease picked and waiting to be folded. */
  crease?: Fold;
  /** Guided Light's order lesson: the pictures put down so far. */
  order: OrderCard[] = [];
  /** Guided Deeper's race: hulls floated so far. */
  raced: Hull[] = [];
  /** The sheet being worked on, and the figure it becomes in free play. */
  paper: Paper = 'coral';
  stamps: Stamp[] = [];
  figure: Figure = 'boat';
  hull: Hull = 'pointy';
  fleet: Craft[];
  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  finished = false;
  /** The last craft launched, so the brook can make it glow. */
  launched?: Craft;

  constructor(save?: OrigamiSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.fleet = save?.fleet.map(copyCraft) ?? [];
  }

  get lightGoal(): LightGoal | undefined {
    return !this.free && this.level === 0 ? LIGHT_GOALS[this.step] : undefined;
  }

  get deepGoal(): DeepGoal | undefined {
    return !this.free && this.level === 1 ? DEEP_GOALS[this.step] : undefined;
  }

  /** The fold the lesson wants now. */
  get wantFold(): Fold | undefined {
    const phase = this.phase;
    if (phase !== 'crease' && phase !== 'fold') return undefined;
    const light = this.lightGoal;
    if (light?.kind === 'fold') return light.fold;
    const deep = this.deepGoal;
    return deep?.kind === 'figure' ? RECIPES[deep.figure][this.folded.length] : undefined;
  }

  /** The figure being folded in Guided Deeper (or chosen in free play). */
  get target(): Figure | undefined {
    if (this.free) return this.figure;
    const deep = this.deepGoal;
    return deep?.kind === 'figure' ? deep.figure : undefined;
  }

  get phase(): Phase {
    if (this.free) return 'free';
    if (this.finished) return 'float';
    const light = this.lightGoal;
    if (light) {
      if (light.kind === 'order') return this.order.length < ORDER.length ? 'order' : 'float';
      return this.crease ? 'fold' : 'crease';
    }
    const deep = this.deepGoal;
    if (!deep) return 'float';
    if (deep.kind === 'race') return this.raced.length < hulls.length ? 'race' : 'fastest';
    return this.folded.length < RECIPES[deep.figure].length ? 'crease' : 'float';
  }

  /** The three creases offered in a crease phase. */
  get creases(): Fold[] {
    const want = this.wantFold;
    return want && this.phase === 'crease' ? creasesFor(want, this.step + this.folded.length) : [];
  }

  /** The hull the race wants floated next (they go in order so every one is seen). */
  get wantHull(): Hull | undefined {
    return this.phase === 'race' ? hulls[this.raced.length] : undefined;
  }

  /** The cue to say now: a key in content/lines/origami.json. */
  get cue(): string {
    const phase = this.phase;
    switch (phase) {
      case 'free': return 'free';
      case 'crease': {
        const deep = this.deepGoal;
        if (deep?.kind === 'figure' && !this.folded.length) return deep.figure;
        return (deep ? 'step-' : '') + this.wantFold!;
      }
      case 'fold': return 'fold';
      case 'order': return ORDER_WORDS[this.order.length];
      case 'race': return 'race-' + this.wantHull!;
      case 'fastest': return 'fastest';
      default: return 'float';
    }
  }

  save(): OrigamiSave {
    return { done: this.done, fleet: this.fleet.map(copyCraft) };
  }

  /** Tap a crease line. Light: it waits to be folded. Deeper: the fold is made at once. Free play: a fold on the sheet. */
  pickCrease(fold: Fold): Result {
    if (this.free) {
      if (this.folded.length >= RECIPES[this.figure].length) return 'wrong';
      this.folded.push(fold);
      return 'changed';
    }
    if (this.phase !== 'crease') return 'wrong';
    if (fold !== this.wantFold) return 'wrong';
    if (this.lightGoal) this.crease = fold;
    else this.folded.push(fold);
    return 'good';
  }

  /** Guided Light: tap the paper to fold along the picked crease, and the next shape comes. */
  foldPaper(): Result {
    if (this.phase !== 'fold') return 'wrong';
    this.folded.push(this.crease!);
    this.crease = undefined;
    this.step++;
    this.folded = [];
    return 'good';
  }

  /** Guided Light's order lesson: put the picture that comes first, next, then last. */
  place(card: OrderCard): Result {
    if (this.phase !== 'order' || this.order.includes(card)) return 'wrong';
    if (ORDER[this.order.length] !== card) return 'wrong';
    this.order.push(card);
    return 'good';
  }

  /** Guided Deeper's race: float one hull down the brook. */
  race(hull: Hull): Result {
    if (this.phase !== 'race' || hull !== this.wantHull) return 'wrong';
    this.raced.push(hull);
    return 'good';
  }

  /** Guided Deeper's race: which hull went fastest? */
  guess(hull: Hull): Result {
    if (this.phase !== 'fastest' || hull !== FASTEST) return 'wrong';
    this.step++;
    this.raced = [];
    if (this.step >= DEEP_GOALS.length) this.finished = true;
    return 'good';
  }

  /** Free play: pick the paper colour. */
  pickPaper(paper: Paper): Result {
    if (!this.free) return 'wrong';
    this.paper = paper;
    return 'changed';
  }

  /** Free play: stamp the washi sheet (up to six stamps). */
  stamp(stamp: Stamp): Result {
    if (!this.free || this.stamps.length >= SHEET) return 'wrong';
    this.stamps.push(stamp);
    return 'changed';
  }

  /** Free play: pick what to fold. The folds start again. */
  pickFigure(figure: Figure): Result {
    if (!this.free) return 'wrong';
    this.figure = figure;
    this.folded = [];
    return 'changed';
  }

  /** Free play: pick the boat's hull. */
  pickHull(hull: Hull): Result {
    if (!this.free) return 'wrong';
    this.hull = hull;
    return 'changed';
  }

  /** Free play: one tap folds the whole figure (the steps are the lesson, play is for making a fleet). */
  foldAll(): Result {
    if (!this.free) return 'wrong';
    this.folded = [...RECIPES[this.figure]];
    return 'changed';
  }

  /** Is the sheet a finished figure, ready for the brook? */
  get ready(): boolean {
    const target = this.target;
    return !!target && this.folded.length >= RECIPES[target].length;
  }

  /**
   * Float the craft down the brook. Lessons: Light's last float closes the lesson, Deeper's figures
   * float before the next goal. Free play: any finished figure joins the fleet.
   */
  launch(): Result {
    if (this.finished) return 'wrong';
    if (this.free) {
      if (!this.ready) return 'wrong';
      this.addToFleet({ figure: this.figure, paper: this.paper, stamps: [...this.stamps], hull: this.figure === 'boat' ? this.hull : undefined });
      this.folded = [];
      this.stamps = [];
      return 'good';
    }
    if (this.phase !== 'float') return 'wrong';
    const light = this.lightGoal;
    if (light?.kind === 'order') {
      this.addToFleet({ figure: 'boat', paper: this.paper, stamps: [] });
      this.finished = true;
      return 'good';
    }
    const deep = this.deepGoal;
    if (deep?.kind !== 'figure') return 'wrong';
    this.addToFleet({ figure: deep.figure, paper: deep.figure === 'frog' ? 'leaf' : 'sky', stamps: [], hull: deep.figure === 'boat' ? 'pointy' : undefined });
    this.folded = [];
    this.step++;
    return 'good';
  }

  /** Free play: a fresh sheet (a lesson never loses work). */
  fresh(): boolean {
    if (!this.free) return false;
    this.folded = [];
    this.stamps = [];
    return true;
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

  /** Switch between the lessons and free play. The sheet starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else {
      this.clearSheet();
      this.finished = false;
    }
  }

  private addToFleet(craft: Craft): void {
    this.fleet.push(craft);
    if (this.fleet.length > FLEET) this.fleet.splice(0, this.fleet.length - FLEET);
    this.launched = craft;
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.finished = false;
    this.clearSheet();
  }

  private clearSheet(): void {
    this.folded = [];
    this.crease = undefined;
    this.order = [];
    this.raced = [];
    this.stamps = [];
  }
}
