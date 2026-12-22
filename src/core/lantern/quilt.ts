/**
 * The Patchwork Quilt studio (PANT-2837): the rules for sewing a quilt, without the DOM.
 * Guided Light tiles half-square triangles and groups warm and cool fabrics, Guided Deeper
 * builds a checkerboard, a pinwheel and a mirrored four-quarter quilt, and free play keeps
 * its own quilt and where it is draped.
 */
export const shapes = ['square', 'triangle'] as const;
export type Shape = typeof shapes[number];
export const warm = ['red', 'orange', 'yellow'] as const;
export const cool = ['blue', 'green', 'purple'] as const;
export const fabrics = [...warm, ...cool] as const;
export type Fabric = typeof fabrics[number];
export type Family = 'warm' | 'cool';
export const motifs = ['heart', 'star', 'flower', 'moon'] as const;
export type Motif = typeof motifs[number];
export const drapes = ['bed', 'picnic'] as const;
export type Drape = typeof drapes[number];
/** The quilt is SIDE × SIDE patches. */
export const SIDE = 4;
export const CELLS = SIDE * SIDE;
/** A triangle's turn: which corner its colored half fills (0 top left, 1 top right, 2 bottom right, 3 bottom left). */
export type Turn = 0 | 1 | 2 | 3;

export interface Patch {
  shape: Shape;
  fabric: Fabric;
  /** Triangles only: which corner the fabric fills. */
  turn: Turn;
  /** Triangles only: the other half's fabric, undefined while that half is an empty gap. */
  other?: Fabric;
  motif?: Motif;
}
export type Quilt = (Patch | null)[];

export type Goal =
  | { kind: 'name'; shape: Shape }
  | { kind: 'tile'; cell: number }
  | { kind: 'family'; cell: number; family: Family }
  | { kind: 'fabric'; cell: number; fabric: Fabric }
  | { kind: 'spin'; cell: number; turn: Turn };

export interface Lesson {
  id: 'tiles' | 'families' | 'checker' | 'pinwheel' | 'mirror';
  quilt: () => Quilt;
  goals: Goal[];
}

export function familyOf(fabric: Fabric): Family {
  return (warm as readonly string[]).includes(fabric) ? 'warm' : 'cool';
}

export function empty(): Quilt {
  return Array<Patch | null>(CELLS).fill(null);
}

export const at = (row: number, col: number) => row * SIDE + col;
const square = (fabric: Fabric): Patch => ({ shape: 'square', fabric, turn: 0 });
const triangle = (fabric: Fabric, turn: Turn, other?: Fabric): Patch => (other ? { shape: 'triangle', fabric, turn, other } : { shape: 'triangle', fabric, turn });
const quilt = (fill: (row: number, col: number) => Patch | null): Quilt =>
  Array.from({ length: CELLS }, (_, i) => fill(Math.floor(i / SIDE), i % SIDE));

/** The fabric a tiled triangle's second half takes in the tiles lesson. */
export const TILE_WITH: Fabric = 'yellow';
const TILE_ROW = [at(1, 0), at(1, 1), at(1, 2), at(1, 3)];
const FAMILY_GAPS: [number, Family][] = [[at(0, 0), 'warm'], [at(0, 3), 'cool'], [at(3, 1), 'warm'], [at(3, 2), 'cool']];
const checker = (row: number, col: number): Fabric => ((row + col) % 2 ? 'blue' : 'yellow');
const CHECKER_GAPS = [at(1, 1), at(1, 2), at(2, 1), at(2, 2)];
/** A pinwheel: each blade is the one before it turned a quarter, and none is mirrored. */
export const PINWHEEL: [number, Turn][] = [[at(1, 1), 1], [at(1, 2), 2], [at(2, 2), 3], [at(2, 1), 0]];
const CORNER: Fabric[][] = [['red', 'yellow'], ['green', 'blue']];
const mirrored = (row: number, col: number): Fabric => CORNER[row < 2 ? row : 3 - row][col < 2 ? col : 3 - col];
const MIRROR_GAPS = [at(2, 2), at(2, 3), at(3, 2), at(3, 3)];

export const lessons: readonly Lesson[] = [
  {
    id: 'tiles',
    quilt: () => quilt((row, col) => (row === 1 ? triangle('purple', ([0, 1, 2, 3] as const)[col]) : null)),
    goals: [{ kind: 'name', shape: 'square' }, { kind: 'name', shape: 'triangle' }, ...TILE_ROW.map((cell): Goal => ({ kind: 'tile', cell }))],
  },
  {
    id: 'families',
    quilt: () => quilt((row, col) => (FAMILY_GAPS.some(([cell]) => cell === at(row, col)) ? null : square(col < 2 ? warm[(row + col) % 3] : cool[(row + col) % 3]))),
    goals: FAMILY_GAPS.map(([cell, family]) => ({ kind: 'family', cell, family })),
  },
  {
    id: 'checker',
    quilt: () => quilt((row, col) => (CHECKER_GAPS.includes(at(row, col)) ? null : square(checker(row, col)))),
    goals: CHECKER_GAPS.map(cell => ({ kind: 'fabric', cell, fabric: checker(Math.floor(cell / SIDE), cell % SIDE) })),
  },
  {
    id: 'pinwheel',
    // Every blade starts a half turn out, so each needs two taps and none starts finished.
    quilt: () => quilt((row, col) => {
      const blade = PINWHEEL.find(([cell]) => cell === at(row, col));
      return blade ? triangle('red', ((blade[1] + 2) % 4) as Turn, 'yellow') : square(row % 3 && col % 3 ? 'yellow' : 'green');
    }),
    goals: PINWHEEL.map(([cell, turn]) => ({ kind: 'spin', cell, turn })),
  },
  {
    id: 'mirror',
    quilt: () => quilt((row, col) => (MIRROR_GAPS.includes(at(row, col)) ? null : square(mirrored(row, col)))),
    goals: MIRROR_GAPS.map(cell => ({ kind: 'fabric', cell, fabric: mirrored(Math.floor(cell / SIDE), cell % SIDE) })),
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** The patch a goal points at, if it points at one. */
export function goalCell(goal: Goal | undefined): number | undefined {
  return goal && goal.kind !== 'name' ? goal.cell : undefined;
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface QuiltSave { step: number; quilt?: Quilt; drape?: Drape }

export class QuiltStudio {
  free = false;
  step = 0;
  drape: Drape = 'bed';
  private goalAt = 0;
  private guided: Quilt;
  private sandbox: Quilt;

  constructor(saved?: QuiltSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = lessons[this.step].quilt();
    this.sandbox = readQuilt(saved?.quilt) ?? empty();
    this.drape = pick(drapes, saved?.drape) ?? 'bed';
  }

  get quilt(): Quilt { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /** Choose a shape. In a lesson it names a shape, or lays a triangle in the glowing patch's empty half. */
  shape(shape: Shape): Outcome {
    const goal = this.goal;
    if (goal?.kind === 'name' && goal.shape === shape) return this.advance();
    if (goal?.kind !== 'tile' || shape !== 'triangle') return false;
    const patch = this.guided[goal.cell];
    if (patch) patch.other = TILE_WITH;
    return this.advance();
  }

  /** Choose a fabric. In a lesson it goes straight to the glowing patch, so a little child never has to aim twice. */
  fabric(fabric: Fabric): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'family' && goal?.kind !== 'fabric') return false;
    if (goal.kind === 'family' ? familyOf(fabric) !== goal.family : goal.fabric !== fabric) return false;
    this.guided[goal.cell] = square(fabric);
    return this.advance();
  }

  /**
   * Tap a patch. In a lesson the glowing pinwheel blade turns a quarter; in free play a
   * triangle turns, or a held fabric fills its empty half.
   */
  spin(cell: number): Outcome {
    if (!inRange(cell, CELLS)) return false;
    const patch = this.quilt[cell];
    if (patch?.shape !== 'triangle') return false;
    if (this.free) {
      patch.turn = ((patch.turn + 1) % 4) as Turn;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'spin' || goal.cell !== cell) return false;
    patch.turn = ((patch.turn + 1) % 4) as Turn;
    return patch.turn === goal.turn ? this.advance() : 'ok';
  }

  /**
   * Lay a patch (free play). A triangle on a triangle with an empty half fills that half
   * (two triangles make a square); a triangle on a full triangle turns it.
   */
  lay(cell: number, shape: Shape, fabric: Fabric): Outcome {
    if (!this.free || !inRange(cell, CELLS)) return false;
    const was = this.sandbox[cell];
    if (shape === 'triangle' && was?.shape === 'triangle') {
      if (!was.other) was.other = fabric;
      else was.turn = ((was.turn + 1) % 4) as Turn;
      return 'ok';
    }
    this.sandbox[cell] = shape === 'square' ? square(fabric) : triangle(fabric, 0);
    if (was?.motif) this.sandbox[cell]!.motif = was.motif;
    return 'ok';
  }

  /** Sew an embroidered patch onto a fabric patch (free play), or null to unpick it. */
  sew(cell: number, motif: Motif | null): Outcome {
    if (!this.free || !inRange(cell, CELLS)) return false;
    const patch = this.sandbox[cell];
    if (!patch) return false;
    if (motif) patch.motif = motif;
    else delete patch.motif;
    return 'ok';
  }

  /** Take the patch off (free play). */
  unpick(cell: number): Outcome {
    if (!this.free || !inRange(cell, CELLS)) return false;
    this.sandbox[cell] = null;
    return 'ok';
  }

  /** Drape the free-play quilt over the bed or the picnic glade. */
  drapeOn(where: Drape): Outcome {
    if (!this.free) return false;
    this.drape = where;
    return 'ok';
  }

  /** Fresh fabric (free play): an empty quilt. */
  clear(): void {
    if (this.free) this.sandbox = empty();
  }

  save(): QuiltSave { return { step: this.step, quilt: readQuilt(this.sandbox), drape: this.drape }; }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].quilt();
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

/** One saved patch, checked (it comes from localStorage). Also deep-copies a live one. */
function readPatch(v: unknown): Patch | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const shape = pick(shapes, o.shape);
  const fabric = pick(fabrics, o.fabric);
  if (!shape || !fabric) return null;
  const patch: Patch = { shape, fabric, turn: shape === 'triangle' && inRange(o.turn, 4) ? o.turn as Turn : 0 };
  const other = shape === 'triangle' ? pick(fabrics, o.other) : undefined;
  if (other) patch.other = other;
  const motif = pick(motifs, o.motif);
  if (motif) patch.motif = motif;
  return patch;
}

/** A saved quilt, checked and bounded to CELLS patches. */
export function readQuilt(v: unknown): Quilt | undefined {
  if (!Array.isArray(v)) return undefined;
  return Array.from({ length: CELLS }, (_, i) => readPatch(v[i]));
}

/** A saved studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readQuiltSave(v: unknown): QuiltSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const quilt = readQuilt(o.quilt);
  const drape = pick(drapes, o.drape);
  const save: QuiltSave = { step };
  if (quilt?.some(Boolean)) save.quilt = quilt;
  if (drape && drape !== 'bed') save.drape = drape;
  return step || save.quilt || save.drape ? save : undefined;
}
