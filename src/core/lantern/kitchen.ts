/**
 * Cozy Soup & Bento Lunchbox Kitchen (PANT-2838, docs/plan/garden-kitchen.md): the Montessori
 * Garden Kitchen in the Sprout Patch shed. A child washes, slices and packs garden food into a
 * bento box, decorates the rice ball as an animal face, or bubbles a soup, then serves the dish
 * to the lunch table.
 *
 * Guided Light teaches the food groups (root veggie, leafy green, grain, fruit, herb) and a safe,
 * counted prep rhythm; Guided Deeper builds a balanced rainbow box (crunchy, warm, leafy, sweet)
 * and animal-face rice balls; free play is the open sandbox. A wrong tap never fails: the lesson
 * cue is said again.
 */
export const foods = ['carrot', 'sweetpotato', 'bokchoy', 'rice', 'strawberry', 'apple', 'basil', 'mint'] as const;
export type Food = (typeof foods)[number];

export const groups = ['root', 'leafy', 'grain', 'fruit', 'herb'] as const;
export type Group = (typeof groups)[number];
export const groupOf: Record<Food, Group> = {
  carrot: 'root', sweetpotato: 'root', bokchoy: 'leafy', rice: 'grain', strawberry: 'fruit', apple: 'fruit', basil: 'herb', mint: 'herb',
};

/** The four things a balanced box holds in Guided Deeper. A food can have more than one (an apple is crunchy and sweet). */
export const traits = ['crunchy', 'warm', 'leafy', 'sweet'] as const;
export type Trait = (typeof traits)[number];
export const traitFoods: Record<Trait, readonly Food[]> = {
  crunchy: ['carrot', 'apple'],
  warm: ['rice', 'sweetpotato'],
  leafy: ['bokchoy', 'basil', 'mint'],
  sweet: ['strawberry', 'apple'],
};

/**
 * How each food is made ready, with child-safe moves only: slices with a crinkle cutter and a
 * claw hand, greens torn by hand, rice rolled, herb leaves pinched off the stem.
 */
export type Prep = 'slice' | 'tear' | 'roll' | 'pluck';
export const prepOf: Record<Food, Prep> = {
  carrot: 'slice', sweetpotato: 'slice', bokchoy: 'tear', rice: 'roll', strawberry: 'slice', apple: 'slice', basil: 'pluck', mint: 'pluck',
};

/** Face parts for the rice ball. Only one kind of ears at a time. */
export const parts = ['round-ears', 'long-ears', 'pointy-ears', 'eyes', 'nose', 'cheeks', 'whiskers'] as const;
export type Part = (typeof parts)[number];
const ears: readonly Part[] = ['round-ears', 'long-ears', 'pointy-ears'];
export const animals = {
  bear: ['round-ears', 'eyes', 'nose', 'cheeks'],
  bunny: ['long-ears', 'eyes', 'nose', 'whiskers'],
  cat: ['pointy-ears', 'eyes', 'nose', 'whiskers'],
} as const satisfies Record<string, readonly Part[]>;
export type Animal = keyof typeof animals;

export const broths = ['golden', 'miso', 'tomato'] as const;
export type Broth = (typeof broths)[number];

/** Bento places: place 0 is the big rice corner, 1–4 the side dishes. */
export const BOX = 5;
/** Toppings a soup bowl holds. */
export const BOWL = 6;
/** Served dishes kept on the lunch table; the oldest goes when a new one comes. */
export const TABLE = 12;

export interface Bento {
  kind: 'bento';
  box: (Food | null)[];
  /** The rice ball's face (only when place 0 holds rice). */
  face: Part[];
}
export interface Soup {
  kind: 'soup';
  broth: Broth;
  toppings: Food[];
}
export type Dish = Bento | Soup;

export function emptyBox(): Bento {
  return { kind: 'bento', box: Array.from({ length: BOX }, () => null), face: [] };
}

export function emptyBowl(): Soup {
  return { kind: 'soup', broth: 'golden', toppings: [] };
}

export function copyDish(d: Dish): Dish {
  return d.kind === 'bento' ? { kind: 'bento', box: [...d.box], face: [...d.face] } : { ...d, toppings: [...d.toppings] };
}

/** The animal a face matches, if it is exactly one. */
export function faceAnimal(face: readonly Part[]): Animal | undefined {
  return (Object.keys(animals) as Animal[]).find((a) => animals[a].length === face.length && animals[a].every((p) => face.includes(p)));
}

/** What the dish is called on the lunch table. */
export function dishName(d: Dish): string {
  if (d.kind === 'soup') return d.broth + ' soup';
  const animal = d.box[0] === 'rice' ? faceAnimal(d.face) : undefined;
  return animal ? animal + ' bento' : 'bento';
}

export function isEmpty(d: Dish): boolean {
  return d.kind === 'bento' ? d.box.every((f) => !f) : d.toppings.length === 0;
}

// Lessons ----------------------------------------------------------------------

/** Guided Light: find a food from the group, wash it, then prep it in `beats` counted moves. */
export interface GroupGoal {
  group: Group;
  beats: number;
}
export const GROUP_GOALS: readonly GroupGoal[] = [
  { group: 'root', beats: 3 },
  { group: 'leafy', beats: 2 },
  { group: 'grain', beats: 3 },
  { group: 'fruit', beats: 2 },
  { group: 'herb', beats: 2 },
];

/** Guided Deeper: one balanced rainbow box, then two animal-face rice balls. */
export type DeepGoal = { kind: 'plate' } | { kind: 'face'; animal: Animal };
export const DEEP_GOALS: readonly DeepGoal[] = [{ kind: 'plate' }, { kind: 'face', animal: 'bear' }, { kind: 'face', animal: 'bunny' }];

/** The trait each side place of the rainbow box asks for. */
export const PLATE: readonly Trait[] = ['crunchy', 'warm', 'leafy', 'sweet'];

/** The balanced box handed over for the face lessons. */
const READY_BOX: readonly Food[] = ['rice', 'carrot', 'sweetpotato', 'bokchoy', 'strawberry'];

/** Three foods to choose from in Guided Light: one from the group, and two from other groups. */
export function choicesFor(goal: GroupGoal, step: number): Food[] {
  const right = foods.find((f) => groupOf[f] === goal.group)!;
  const others = foods.filter((f) => groupOf[f] !== goal.group);
  const a = others[(step * 2) % others.length];
  // Two other groups, so the odd ones out never pair up.
  const b = others.find((f) => groupOf[f] !== groupOf[a])!;
  // The right food moves around so the answer is never always first.
  const list = [a, b];
  list.splice(step % 3, 0, right);
  return list;
}

// Saving -------------------------------------------------------------------------

export interface KitchenSave {
  /** Guided lessons finished: 0, 1 (the food groups) or 2 (and the balanced boxes and faces). */
  done: number;
  /** Served dishes on the lunch table, oldest first. */
  table: Dish[];
}

const isFood = (v: unknown): v is Food => foods.includes(v as Food);

export function parseDish(v: unknown): Dish | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (o.kind === 'soup') {
    const soup = emptyBowl();
    if (broths.includes(o.broth as Broth)) soup.broth = o.broth as Broth;
    if (Array.isArray(o.toppings)) soup.toppings = o.toppings.filter(isFood).slice(0, BOWL);
    return soup;
  }
  if (o.kind !== 'bento') return undefined;
  const bento = emptyBox();
  if (Array.isArray(o.box)) o.box.slice(0, BOX).forEach((f, i) => { if (isFood(f)) bento.box[i] = f; });
  if (bento.box[0] === 'rice' && Array.isArray(o.face)) {
    for (const p of o.face) if (parts.includes(p as Part)) wear(bento.face, p as Part);
  }
  return bento;
}

export function parseKitchen(v: unknown): KitchenSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const table: Dish[] = [];
  if (Array.isArray(o.table)) {
    for (const d of o.table.slice(-TABLE)) {
      const dish = parseDish(d);
      if (dish && !isEmpty(dish)) table.push(dish);
    }
  }
  if (!done && !table.length) return undefined;
  return { done, table };
}

/** Put a part on a face: a second kind of ears takes the place of the first, and a part is never there twice. */
function wear(face: Part[], part: Part): void {
  if (face.includes(part)) return;
  if (ears.includes(part)) {
    const old = face.findIndex((p) => ears.includes(p));
    if (old >= 0) face.splice(old, 1);
  }
  face.push(part);
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the dish without a lesson step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/**
 * Where the lesson stands. Guided Light: pick, wash, prep, pack (five times), then serve.
 * Guided Deeper: fill the rainbow box or dress the face, then serve. Free play is always 'free'.
 */
export type Phase = 'pick' | 'wash' | 'prep' | 'pack' | 'fill' | 'face' | 'serve' | 'free';

export class Kitchen {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  dish: Dish;
  table: Dish[];
  /** Guided Light: the food on the cutting board, whether it is washed, and the prep moves made. */
  board?: Food;
  washed = false;
  beats = 0;
  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  finished = false;
  /** The last dish served, so the table can make it glow. */
  served?: Dish;

  constructor(save?: KitchenSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.table = save?.table.map(copyDish) ?? [];
    this.dish = this.startDish();
  }

  get groupGoal(): GroupGoal | undefined {
    return !this.free && this.level === 0 ? GROUP_GOALS[this.step] : undefined;
  }

  get deepGoal(): DeepGoal | undefined {
    return !this.free && this.level === 1 ? DEEP_GOALS[this.step] : undefined;
  }

  get bento(): Bento | undefined {
    return this.dish.kind === 'bento' ? this.dish : undefined;
  }

  get phase(): Phase {
    if (this.free) return 'free';
    if (this.finished) return 'serve';
    if (this.level === 0) {
      if (!this.groupGoal) return 'serve';
      if (!this.board) return 'pick';
      if (!this.washed) return 'wash';
      return this.beats < this.groupGoal.beats ? 'prep' : 'pack';
    }
    const goal = this.deepGoal;
    if (!goal) return 'serve';
    if (goal.kind === 'plate') return this.plateGap() === undefined ? 'serve' : 'fill';
    return this.facePart() === undefined ? 'serve' : 'face';
  }

  /** The rainbow-box trait wanted now, and the place it goes. */
  get wantTrait(): { at: number; trait: Trait } | undefined {
    if (this.phase !== 'fill') return undefined;
    const at = this.plateGap()!;
    return { at, trait: PLATE[at - 1] };
  }

  /** The face part wanted now. */
  get wantPart(): Part | undefined {
    return this.phase === 'face' ? this.facePart() : undefined;
  }

  /** The three foods offered in Guided Light's pick phase. */
  get choices(): Food[] {
    const goal = this.groupGoal;
    return goal && this.phase === 'pick' ? choicesFor(goal, this.step) : [];
  }

  /** The cue to say now: a key in content/lines/kitchen.json. */
  get cue(): string {
    const phase = this.phase;
    switch (phase) {
      case 'free': return this.dish.kind === 'soup' ? 'soup' : 'free';
      case 'pick': return this.groupGoal!.group;
      case 'wash': return 'wash';
      case 'prep': return prepOf[this.board!];
      case 'pack': return 'pack';
      case 'fill': return 'want-' + this.wantTrait!.trait;
      case 'face': {
        const goal = this.deepGoal as { animal: Animal };
        return this.bento!.face.length ? this.wantPart! : goal.animal;
      }
      default: return 'serve';
    }
  }

  save(): KitchenSave {
    return { done: this.done, table: this.table.map(copyDish) };
  }

  /** Tap a food: pick it for the board (Light), fill the box (Deeper), or add it to the dish (free play). */
  add(food: Food): Result {
    const phase = this.phase;
    if (phase === 'pick') {
      if (groupOf[food] !== this.groupGoal!.group) return 'wrong';
      this.board = food;
      return 'good';
    }
    if (phase === 'fill') {
      const want = this.wantTrait!;
      if (!traitFoods[want.trait].includes(food)) return 'wrong';
      this.bento!.box[want.at] = food;
      return 'good';
    }
    if (phase !== 'free') return 'wrong';
    if (this.dish.kind === 'soup') {
      if (this.dish.toppings.length >= BOWL) return 'wrong';
      this.dish.toppings.push(food);
      return 'changed';
    }
    const at = this.dish.box.indexOf(null);
    if (at < 0) return 'wrong';
    this.dish.box[at] = food;
    return 'changed';
  }

  /** Rinse the food under the tap. In free play it is just a splash. */
  wash(): Result {
    if (this.free) return 'changed';
    if (this.phase !== 'wash') return 'wrong';
    this.washed = true;
    return 'good';
  }

  /** One counted prep move (a slice, a tear, a roll, a pinch). */
  prep(): Result {
    if (this.free) return 'changed';
    if (this.phase !== 'prep') return 'wrong';
    this.beats++;
    return 'good';
  }

  /** Guided Light: the prepped food goes in the box (rice in the rice corner). */
  pack(): Result {
    if (this.phase !== 'pack') return 'wrong';
    const box = this.bento!.box;
    const at = this.board === 'rice' && !box[0] ? 0 : box.indexOf(null, 1);
    box[at < 0 ? box.indexOf(null) : at] = this.board!;
    this.board = undefined;
    this.washed = false;
    this.beats = 0;
    this.step++;
    return 'good';
  }

  /** Free play: tap a box place to take its food out (the rice ball takes its face with it). */
  takeOut(at: number): Result {
    const bento = this.bento;
    if (!this.free || !bento || at < 0 || at >= BOX || !bento.box[at]) return 'wrong';
    bento.box[at] = null;
    if (at === 0) bento.face = [];
    return 'changed';
  }

  /** Put a face part on the rice ball. Free play: a part already on comes off. */
  decorate(part: Part): Result {
    const bento = this.bento;
    if (!bento || bento.box[0] !== 'rice') return 'wrong';
    if (!this.free) {
      if (this.phase !== 'face' || part !== this.wantPart) return 'wrong';
      bento.face.push(part);
      return 'good';
    }
    if (bento.face.includes(part)) bento.face.splice(bento.face.indexOf(part), 1);
    else wear(bento.face, part);
    return 'changed';
  }

  /** Free play soup: pick the broth. */
  pour(broth: Broth): Result {
    if (!this.free || this.dish.kind !== 'soup') return 'wrong';
    this.dish.broth = broth;
    return 'changed';
  }

  /** Free play soup: stir it so it bubbles (it needs something in it). */
  stir(): Result {
    return this.free && this.dish.kind === 'soup' && this.dish.toppings.length ? 'changed' : 'wrong';
  }

  /** Serve the dish to the lunch table: a lesson moves on, and a fresh dish starts. */
  serve(): Result {
    if (isEmpty(this.dish) || (!this.free && this.phase !== 'serve') || this.finished) return 'wrong';
    const dish = copyDish(this.dish);
    this.table.push(dish);
    if (this.table.length > TABLE) this.table.splice(0, this.table.length - TABLE);
    this.served = dish;
    if (this.free) this.dish = this.dish.kind === 'soup' ? emptyBowl() : emptyBox();
    else if (this.level === 0) this.finished = true;
    else {
      this.step++;
      if (this.step >= DEEP_GOALS.length) this.finished = true;
      else this.dish = this.startDish();
    }
    return 'good';
  }

  /** Free play: swap between the bento box and the soup bowl (each starts fresh). */
  switchDish(): boolean {
    if (!this.free) return false;
    this.dish = this.dish.kind === 'bento' ? emptyBowl() : emptyBox();
    return true;
  }

  /** Free play: tip the dish out and start again (a lesson never loses work). */
  empty(): boolean {
    if (!this.free) return false;
    this.dish = this.dish.kind === 'soup' ? emptyBowl() : emptyBox();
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

  /** Switch between the lessons and free play. The dish starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else {
      this.clearBoard();
      this.finished = false;
      this.dish = emptyBox();
    }
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.finished = false;
    this.clearBoard();
    this.dish = this.startDish();
  }

  private clearBoard(): void {
    this.board = undefined;
    this.washed = false;
    this.beats = 0;
  }

  /** Guided Deeper hands over a box with its rice (plate) or a ready balanced box (faces); everything else starts empty. */
  private startDish(): Dish {
    const box = emptyBox();
    const goal = this.deepGoal;
    if (goal?.kind === 'plate') box.box[0] = 'rice';
    else if (goal) box.box = [...READY_BOX];
    return box;
  }

  private plateGap(): number | undefined {
    const i = this.bento?.box.indexOf(null, 1) ?? -1;
    return i < 0 ? undefined : i;
  }

  private facePart(): Part | undefined {
    const goal = this.deepGoal;
    if (goal?.kind !== 'face') return undefined;
    return animals[goal.animal][this.bento!.face.length];
  }
}
