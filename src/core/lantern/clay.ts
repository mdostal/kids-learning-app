/**
 * Clay Pottery Wheel & Glaze Kiln (PANT-2835, docs/plan/clay-hut.md): a lump of clay on a
 * spinning wheel in the Riverbank Clay Hut. A child shapes it (tall, wide, round, flat, or a
 * tiny snail figurine), adds a handle or a spout, paints a glaze, stamps a border round the
 * rim and fires it in the kiln. Fired pieces stand on the display shelf.
 *
 * Guided Light teaches the shape words against silhouette outlines; Guided Deeper teaches glaze
 * colour families and repeating stamp borders; free play is the open sandbox. A wrong tap never
 * fails: it reshapes the clay, and the lesson cue is said again.
 */
/**
 * Whether the Clay Hut's sign stands in Picture Pond. Closed since 12-22: the founder played it ("absolute
 * trash right now") and asked for it to be hidden until its revamp (hands-on shaping, triage t-073). The
 * studio, its lines and a child's saved shelf stay in the code; nothing leads to it while this is false.
 */
export const CLAY_HUT_OPEN = false;

export const forms = ['lump', 'tall', 'wide', 'round', 'flat', 'snail'] as const;
export type Form = (typeof forms)[number];
/** The forms a child can press into the clay (the lump is where every piece starts). */
export const shapers = ['tall', 'wide', 'round', 'flat', 'snail'] as const;
export type Shaper = (typeof shapers)[number];
export const extras = ['handle', 'spout'] as const;
export type Extra = (typeof extras)[number];

export const glazes = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'navy', 'purple', 'pink', 'rainbow'] as const;
export type Glaze = (typeof glazes)[number];
/** Colour families taught in Guided Deeper. Rainbow belongs to every family and none: it is free-play only. */
export const families = { warm: ['red', 'orange', 'yellow', 'pink'], green: ['green', 'teal'], blue: ['blue', 'navy', 'teal', 'purple'] } as const;
export type Family = keyof typeof families;

export const stamps = ['leaf', 'flower', 'shell', 'star'] as const;
export type Stamp = (typeof stamps)[number];
/** Stamp places round the rim. */
export const RIM = 8;
/** Fired pieces kept on the display shelf; the oldest steps off when a new one is fired. */
export const SHELF = 12;

export interface Pot {
  form: Form;
  handle: boolean;
  spout: boolean;
  glaze?: Glaze;
  rim: (Stamp | null)[];
}

export function lump(): Pot {
  return { form: 'lump', handle: false, spout: false, rim: Array.from({ length: RIM }, () => null) };
}

/** What the piece is called, for the silhouette card and the shelf. */
export function potName(p: Pick<Pot, 'form' | 'handle' | 'spout'>): string {
  if (p.form === 'snail') return 'snail';
  if (p.spout) return 'teapot';
  if (p.handle) return p.form === 'flat' ? 'tray' : 'mug';
  return { lump: 'lump', tall: 'vase', wide: 'bowl', round: 'jar', flat: 'plate' }[p.form];
}

/** A figurine has no rim, handle or spout; a plate takes a rim but no spout. */
export function takes(form: Form, extra: Extra | 'rim'): boolean {
  if (form === 'snail' || form === 'lump') return false;
  return !(form === 'flat' && extra === 'spout');
}

// Lessons ----------------------------------------------------------------------

/** One silhouette to match in Guided Light. The cue is the line spoken for it. */
export interface ShapeGoal {
  cue: string;
  form: Shaper;
  handle: boolean;
  spout: boolean;
}

/** Guided Light: one shape word at a time, then the words together. */
export const SHAPE_GOALS: readonly ShapeGoal[] = [
  { cue: 'tall', form: 'tall', handle: false, spout: false },
  { cue: 'wide', form: 'wide', handle: false, spout: false },
  { cue: 'flat', form: 'flat', handle: false, spout: false },
  { cue: 'round', form: 'round', handle: false, spout: false },
  { cue: 'handle', form: 'tall', handle: true, spout: false },
  { cue: 'spout', form: 'round', handle: true, spout: true },
];

/** One pot in Guided Deeper: glaze it from a colour family, then finish its repeating border. */
export interface GlazeGoal {
  cue: string;
  form: Shaper;
  family: Family;
  /** The repeating unit, e.g. leaf, flower. */
  unit: readonly Stamp[];
  /** How many rim places are already stamped when the border starts. */
  given: number;
}

export const GLAZE_GOALS: readonly GlazeGoal[] = [
  { cue: 'blue', form: 'wide', family: 'blue', unit: ['leaf', 'flower'], given: 4 },
  { cue: 'warm', form: 'round', family: 'warm', unit: ['shell', 'star'], given: 3 },
  { cue: 'green', form: 'tall', family: 'green', unit: ['leaf', 'shell', 'star'], given: 3 },
];

/** The stamp a repeating border wants at rim place `i`. */
export function patternAt(unit: readonly Stamp[], i: number): Stamp {
  return unit[i % unit.length];
}

/** The border of a goal with its given stamps, the rest blank. */
export function givenRim(goal: GlazeGoal): (Stamp | null)[] {
  return Array.from({ length: RIM }, (_, i) => (i < goal.given ? patternAt(goal.unit, i) : null));
}

export function inFamily(glaze: Glaze, family: Family): boolean {
  return (families[family] as readonly Glaze[]).includes(glaze);
}

// Saving -------------------------------------------------------------------------

export interface ClaySave {
  /** Guided goals finished: 0, 1 (the shape words) or 2 (shapes, and the glazes and borders). */
  done: number;
  /** Fired pieces on the display shelf, oldest first. */
  shelf: Pot[];
}

export function parsePot(v: unknown): Pot | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (!forms.includes(o.form as Form)) return undefined;
  const form = o.form as Form;
  const pot = lump();
  pot.form = form;
  pot.handle = o.handle === true && takes(form, 'handle');
  pot.spout = o.spout === true && takes(form, 'spout');
  if (glazes.includes(o.glaze as Glaze)) pot.glaze = o.glaze as Glaze;
  if (Array.isArray(o.rim) && takes(form, 'rim')) {
    o.rim.slice(0, RIM).forEach((s, i) => {
      if (stamps.includes(s as Stamp)) pot.rim[i] = s as Stamp;
    });
  }
  return pot;
}

export function parseClay(v: unknown): ClaySave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const shelf: Pot[] = [];
  if (Array.isArray(o.shelf)) {
    for (const p of o.shelf.slice(-SHELF)) {
      const pot = parsePot(p);
      if (pot) shelf.push(pot);
    }
  }
  if (!done && !shelf.length) return undefined;
  return { done, shelf };
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the clay without matching, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/**
 * Where a Guided Deeper pot stands: glaze it, finish the border, then fire it.
 * Free play and Guided Light only ever shape and fire.
 */
export type Phase = 'shape' | 'glaze' | 'stamp' | 'fire';

export class ClayHut {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  pot: Pot;
  shelf: Pot[];
  /** The fired piece of the last finished goal, glowing out of the kiln. */
  fired?: Pot;

  constructor(save?: ClaySave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.shelf = save?.shelf.map((p) => ({ ...p, rim: [...p.rim] })) ?? [];
    this.pot = this.startPot();
  }

  get shapeGoal(): ShapeGoal | undefined {
    return !this.free && this.level === 0 ? SHAPE_GOALS[this.step] : undefined;
  }

  get glazeGoal(): GlazeGoal | undefined {
    return !this.free && this.level === 1 ? GLAZE_GOALS[this.step] : undefined;
  }

  /** The silhouette to match: the shape goal, or the Deeper pot's own shape. */
  get outline(): Pick<Pot, 'form' | 'handle' | 'spout'> | undefined {
    return this.shapeGoal ?? (this.glazeGoal ? { form: this.glazeGoal.form, handle: false, spout: false } : undefined);
  }

  get phase(): Phase {
    if (this.free) return 'shape';
    if (this.shapeGoal) return this.matches(this.shapeGoal) ? 'fire' : 'shape';
    const goal = this.glazeGoal;
    if (!goal) return 'shape';
    if (!this.pot.glaze || !inFamily(this.pot.glaze, goal.family)) return 'glaze';
    return this.nextBlank() === undefined ? 'fire' : 'stamp';
  }

  /** The rim place the Deeper border is waiting for, and the stamp that goes there. */
  get stampGoal(): { at: number; stamp: Stamp } | undefined {
    const goal = this.glazeGoal;
    if (!goal || this.phase !== 'stamp') return undefined;
    const at = this.nextBlank()!;
    return { at, stamp: patternAt(goal.unit, at) };
  }

  /** The cue to say now. */
  get cue(): string {
    if (this.free) return 'free';
    const phase = this.phase;
    if (phase === 'fire') return 'kiln';
    if (this.shapeGoal) return this.shapeGoal.cue;
    return phase === 'stamp' ? (this.glazeGoal!.unit.length === 3 ? 'border3' : 'border') : this.glazeGoal!.cue;
  }

  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  get finished(): boolean {
    const goals = this.level === 0 ? SHAPE_GOALS : GLAZE_GOALS;
    return !this.free && this.step >= goals.length;
  }

  save(): ClaySave {
    return { done: this.done, shelf: this.shelf.map((p) => ({ ...p, rim: [...p.rim] })) };
  }

  /** Press the clay into a form. In a lesson only Guided Light reshapes; the Deeper pot is already thrown. */
  shape(form: Shaper): Result {
    if (this.glazeGoal) return 'wrong';
    this.pot.form = form;
    if (!takes(form, 'handle')) this.pot.handle = false;
    if (!takes(form, 'spout')) this.pot.spout = false;
    if (!takes(form, 'rim')) this.pot.rim.fill(null);
    return this.judgeShape();
  }

  /** Add (or take off) a handle or spout. */
  toggle(extra: Extra): Result {
    if (this.glazeGoal || !takes(this.pot.form, extra)) return 'wrong';
    this.pot[extra] = !this.pot[extra];
    return this.judgeShape();
  }

  /** Squish the clay back into a lump (free play only: a lesson never loses work). */
  squish(): boolean {
    if (!this.free) return false;
    this.pot = lump();
    return true;
  }

  paint(glaze: Glaze): Result {
    const goal = this.glazeGoal;
    if (this.shapeGoal || this.pot.form === 'lump') return 'wrong';
    if (!goal) {
      this.pot.glaze = glaze;
      return 'changed';
    }
    // Any colour of the family is right; once the family is right the glaze stays put.
    if (this.phase !== 'glaze') return 'wrong';
    if (glaze === 'rainbow' || !inFamily(glaze, goal.family)) return 'wrong';
    this.pot.glaze = glaze;
    return 'good';
  }

  /** Stamp the rim. In free play `at` picks the place (or the next blank one); stamping a place twice clears it. */
  stamp(stamp: Stamp, at?: number): Result {
    if (!takes(this.pot.form, 'rim') || this.shapeGoal) return 'wrong';
    const want = this.stampGoal;
    if (this.glazeGoal) {
      if (!want || stamp !== want.stamp || (at !== undefined && at !== want.at)) return 'wrong';
      this.pot.rim[want.at] = stamp;
      return 'good';
    }
    const place = at ?? this.nextBlank();
    if (place === undefined || place < 0 || place >= RIM) return 'wrong';
    this.pot.rim[place] = this.pot.rim[place] === stamp ? null : stamp;
    return 'changed';
  }

  /** Fire the piece: it goes on the shelf, the wheel gets a fresh lump, and a lesson moves on. */
  fire(): Result {
    if (this.pot.form === 'lump' || (!this.free && this.phase !== 'fire')) return 'wrong';
    const pot = { ...this.pot, rim: [...this.pot.rim] };
    this.shelf.push(pot);
    if (this.shelf.length > SHELF) this.shelf.splice(0, this.shelf.length - SHELF);
    this.fired = pot;
    if (!this.free) this.step++;
    this.pot = this.finished ? lump() : this.startPot();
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

  /** Switch between the lessons and free play. The piece on the wheel starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else this.pot = lump();
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.pot = this.startPot();
  }

  /** Guided Deeper hands over a thrown, unglazed pot with the start of its border; everything else starts as a lump. */
  private startPot(): Pot {
    const pot = lump();
    const goal = this.glazeGoal;
    if (goal) {
      pot.form = goal.form;
      pot.rim = givenRim(goal);
    }
    return pot;
  }

  private matches(goal: ShapeGoal): boolean {
    return this.pot.form === goal.form && this.pot.handle === goal.handle && this.pot.spout === goal.spout;
  }

  private judgeShape(): Result {
    const goal = this.shapeGoal;
    return goal && this.matches(goal) ? 'good' : 'changed';
  }

  private nextBlank(): number | undefined {
    const i = this.pot.rim.indexOf(null);
    return i < 0 ? undefined : i;
  }
}
