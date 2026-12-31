/**
 * Flower Crown & Botanical Bouquet Bar (PANT-2843, docs/plan/bouquet-bar.md): the Montessori
 * conservatory in the Little Letters glass garden room. A child picks stems, leaves, berries and
 * blooms, weaves flower crowns and fills vases, then gives them to village friends, who wear the
 * crowns on their heads.
 *
 * Guided Light teaches the plant parts (stem, leaf, petal, bud, berry) and sorts warm and cool
 * blooms; Guided Deeper weaves repeating crown patterns and a tall-to-short bouquet; free play is
 * the open sandbox. A wrong tap never fails: the lesson cue is said again.
 */
export const colours = ['red', 'orange', 'yellow', 'blue', 'purple'] as const;
export type Colour = (typeof colours)[number];
export type Warmth = 'warm' | 'cool';
export const warmthOf: Record<Colour, Warmth> = { red: 'warm', orange: 'warm', yellow: 'warm', blue: 'cool', purple: 'cool' };

/** What goes in a crown or a vase: three blooms (each in a colour), a leaf and a berry sprig. */
export const kinds = ['daisy', 'rose', 'tulip', 'leaf', 'berry'] as const;
export type Kind = (typeof kinds)[number];
export const blooms: readonly Kind[] = ['daisy', 'rose', 'tulip'];
/** The colour a bloom has in the lessons. */
export const lessonColour: Partial<Record<Kind, Colour>> = { daisy: 'yellow', rose: 'red', tulip: 'purple' };

export interface Piece {
  kind: Kind;
  /** Blooms only. */
  colour?: Colour;
}

export const sizes = ['tall', 'middle', 'short'] as const;
export type Size = (typeof sizes)[number];
export interface Stem extends Piece {
  size: Size;
}

/** The plant parts Guided Light names, in teaching order. */
export const plantParts = ['stem', 'leaf', 'petal', 'bud', 'berry'] as const;
export type PlantPart = (typeof plantParts)[number];

/** The village friends who get the gifts and wear the crowns. */
export const friends = ['nubbin', 'pip', 'puff', 'plum'] as const;
export type Friend = (typeof friends)[number];

/** Places around a crown. */
export const RING = 8;
/** Stems a vase holds. */
export const VASE = 7;
/** Gifts remembered; the oldest goes when a new one comes. */
export const GIFTS = 12;

export interface Crown {
  kind: 'crown';
  ring: Piece[];
}
export interface Bouquet {
  kind: 'bouquet';
  stems: Stem[];
}
export type Made = Crown | Bouquet;
export type Gift = Made & { friend: Friend };

export function piece(kind: Kind, colour?: Colour): Piece {
  return blooms.includes(kind) ? { kind, colour: colour ?? lessonColour[kind] } : { kind };
}

export function copyMade<T extends Made>(m: T): T {
  return (m.kind === 'crown' ? { ...m, ring: m.ring.map((p) => ({ ...p })) } : { ...m, stems: m.stems.map((s) => ({ ...s })) }) as T;
}

export function isEmpty(m: Made): boolean {
  return m.kind === 'crown' ? m.ring.length === 0 : m.stems.length === 0;
}

/** A vase stands its tall stems at the back and short ones in front, whatever order they went in. */
export function rows(b: Bouquet): Record<Size, Stem[]> {
  return { tall: b.stems.filter((s) => s.size === 'tall'), middle: b.stems.filter((s) => s.size === 'middle'), short: b.stems.filter((s) => s.size === 'short') };
}

// Lessons ----------------------------------------------------------------------

/** Guided Light, part two: blooms to sort into the warm and cool baskets. */
export const SORT: readonly Piece[] = [
  { kind: 'rose', colour: 'red' },
  { kind: 'daisy', colour: 'blue' },
  { kind: 'tulip', colour: 'yellow' },
  { kind: 'tulip', colour: 'purple' },
  { kind: 'daisy', colour: 'orange' },
];

/** Guided Deeper: two repeating crowns, then a tall-to-short bouquet. */
export type DeepGoal = { kind: 'ring'; pattern: readonly Kind[] } | { kind: 'arrange' };
export const DEEP_GOALS: readonly DeepGoal[] = [
  { kind: 'ring', pattern: ['daisy', 'leaf'] },
  { kind: 'ring', pattern: ['daisy', 'leaf', 'rose', 'leaf'] },
  { kind: 'arrange' },
];

/** The stems offered for the arranged bouquet, so the tallest is never first in the row. */
export const ARRANGE: readonly Stem[] = [
  { kind: 'tulip', colour: 'purple', size: 'middle' },
  { kind: 'daisy', colour: 'yellow', size: 'short' },
  { kind: 'rose', colour: 'red', size: 'tall' },
];

// Saving -------------------------------------------------------------------------

export interface BouquetSave {
  /** Guided lessons finished: 0, 1 (plant parts and warm and cool) or 2 (and the patterns and sizes). */
  done: number;
  /** Gifts given, oldest first. Each friend wears the last one they got. */
  gifts: Gift[];
}

const isKind = (v: unknown): v is Kind => kinds.includes(v as Kind);
const isColour = (v: unknown): v is Colour => colours.includes(v as Colour);

function parsePiece(v: unknown): Piece | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  return isKind(o.kind) ? piece(o.kind, isColour(o.colour) ? o.colour : undefined) : undefined;
}

export function parseMade(v: unknown): Made | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (o.kind === 'crown') {
    const ring = Array.isArray(o.ring) ? o.ring.map(parsePiece).filter((p): p is Piece => !!p).slice(0, RING) : [];
    return { kind: 'crown', ring };
  }
  if (o.kind !== 'bouquet') return undefined;
  const stems: Stem[] = [];
  if (Array.isArray(o.stems)) {
    for (const s of o.stems.slice(0, VASE)) {
      const p = parsePiece(s);
      const size = (s as Record<string, unknown>).size;
      if (p) stems.push({ ...p, size: sizes.includes(size as Size) ? (size as Size) : 'middle' });
    }
  }
  return { kind: 'bouquet', stems };
}

export function parseGift(v: unknown): Gift | undefined {
  const made = parseMade(v);
  const friend = (v as Record<string, unknown> | undefined)?.friend;
  if (!made || isEmpty(made) || !friends.includes(friend as Friend)) return undefined;
  return { ...made, friend: friend as Friend };
}

export function parseBouquet(v: unknown): BouquetSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const gifts: Gift[] = [];
  if (Array.isArray(o.gifts)) {
    for (const g of o.gifts.slice(-GIFTS)) {
      const gift = parseGift(g);
      if (gift) gifts.push(gift);
    }
  }
  if (!done && !gifts.length) return undefined;
  return { done, gifts };
}

/** What each friend is wearing or holding now: their last gift. */
export function wornBy(gifts: readonly Gift[]): Partial<Record<Friend, Gift>> {
  const worn: Partial<Record<Friend, Gift>> = {};
  for (const g of gifts) worn[g.friend] = g;
  return worn;
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the work without a lesson step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/**
 * Where the lesson stands. Guided Light: name the parts, sort the blooms, then give the bouquet.
 * Guided Deeper: weave each crown or arrange the vase, then give it. Free play is always 'free'.
 */
export type Phase = 'part' | 'sort' | 'ring' | 'arrange' | 'give' | 'done' | 'free';

export class FlowerBar {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on (Light: the parts, then the blooms to sort). */
  step = 0;
  made: Made;
  gifts: Gift[];
  /** Free play: the colour and size the next bloom gets. */
  colour: Colour = 'red';
  size: Size = 'middle';
  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  finished = false;
  /** The last gift given, so its friend can glow. */
  given?: Gift;

  constructor(save?: BouquetSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.gifts = save?.gifts.map(copyMade) ?? [];
    this.made = this.startMade();
  }

  get deepGoal(): DeepGoal | undefined {
    return !this.free && this.level === 1 ? DEEP_GOALS[this.step] : undefined;
  }

  get crown(): Crown | undefined {
    return this.made.kind === 'crown' ? this.made : undefined;
  }

  get bouquet(): Bouquet | undefined {
    return this.made.kind === 'bouquet' ? this.made : undefined;
  }

  get phase(): Phase {
    if (this.free) return 'free';
    if (this.finished) return 'done';
    if (this.level === 0) {
      if (this.step < plantParts.length) return 'part';
      return this.step < plantParts.length + SORT.length ? 'sort' : 'give';
    }
    const goal = this.deepGoal;
    if (!goal) return 'done';
    if (goal.kind === 'ring') return this.crown!.ring.length < RING ? 'ring' : 'give';
    return this.bouquet!.stems.length < sizes.length ? 'arrange' : 'give';
  }

  /** The plant part to find now. */
  get wantPart(): PlantPart | undefined {
    return this.phase === 'part' ? plantParts[this.step] : undefined;
  }

  /** The bloom waiting to be sorted. */
  get toSort(): Piece | undefined {
    return this.phase === 'sort' ? SORT[this.step - plantParts.length] : undefined;
  }

  /** What comes next in the crown's pattern. */
  get wantKind(): Kind | undefined {
    const goal = this.deepGoal;
    if (this.phase !== 'ring' || goal?.kind !== 'ring') return undefined;
    return goal.pattern[this.crown!.ring.length % goal.pattern.length];
  }

  /** The stem size the vase wants next: the tallest at the back first. */
  get wantSize(): Size | undefined {
    return this.phase === 'arrange' ? sizes[this.bouquet!.stems.length] : undefined;
  }

  /** The arranged-bouquet stems still on the bench. */
  get bench(): Stem[] {
    const placed = this.bouquet?.stems ?? [];
    return this.phase === 'arrange' ? ARRANGE.filter((s) => !placed.some((p) => p.size === s.size)) : [];
  }

  /** The cue to say now: a key in content/lines/bouquet.json. */
  get cue(): string {
    switch (this.phase) {
      case 'free': return this.made.kind === 'crown' ? 'free' : 'vase';
      case 'part': return this.wantPart!;
      case 'sort': return this.step === plantParts.length ? 'sort' : 'sort-' + this.toSort!.colour;
      case 'ring': {
        const goal = this.deepGoal as { pattern: readonly Kind[] };
        return this.crown!.ring.length === goal.pattern.length ? 'ring-' + this.step : 'next';
      }
      case 'arrange': return this.wantSize!;
      case 'give': return this.made.kind === 'crown' ? 'give-crown' : 'give';
      default: return 'give';
    }
  }

  save(): BouquetSave {
    return { done: this.done, gifts: this.gifts.map(copyMade) };
  }

  /** Guided Light: tap a part of the plant. */
  touch(part: PlantPart): Result {
    if (this.phase !== 'part' || part !== this.wantPart) return 'wrong';
    this.step++;
    return 'good';
  }

  /** Guided Light: put the waiting bloom in the warm or the cool basket. It joins the bouquet. */
  sort(basket: Warmth): Result {
    const bloom = this.toSort;
    if (!bloom || warmthOf[bloom.colour!] !== basket) return 'wrong';
    this.bouquet!.stems.push({ ...bloom, size: 'middle' });
    this.step++;
    return 'good';
  }

  /** Tap a kind: the next crown place (Deeper), or add it to the crown or vase (free play). */
  add(kind: Kind): Result {
    const phase = this.phase;
    if (phase === 'ring') {
      if (kind !== this.wantKind) return 'wrong';
      this.crown!.ring.push(piece(kind));
      return 'good';
    }
    if (phase !== 'free') return 'wrong';
    const p = piece(kind, this.colour);
    if (this.made.kind === 'crown') {
      if (this.made.ring.length >= RING) return 'wrong';
      this.made.ring.push(p);
    } else {
      if (this.made.stems.length >= VASE) return 'wrong';
      this.made.stems.push({ ...p, size: this.size });
    }
    return 'changed';
  }

  /** Guided Deeper: stand a bench stem in the vase, tallest at the back first. */
  place(size: Size): Result {
    if (this.phase !== 'arrange' || size !== this.wantSize) return 'wrong';
    this.bouquet!.stems.push({ ...ARRANGE.find((s) => s.size === size)! });
    return 'good';
  }

  /** Free play: the colour of the next bloom. */
  pick(colour: Colour): Result {
    if (!this.free) return 'wrong';
    this.colour = colour;
    return 'changed';
  }

  /** Free play: the size of the next stem in the vase. */
  measure(size: Size): Result {
    if (!this.free || this.made.kind !== 'bouquet') return 'wrong';
    this.size = size;
    return 'changed';
  }

  /** Free play: tap a crown place or a stem to take it out. */
  takeOut(at: number): Result {
    if (!this.free) return 'wrong';
    const list: Piece[] = this.made.kind === 'crown' ? this.made.ring : this.made.stems;
    if (at < 0 || at >= list.length) return 'wrong';
    list.splice(at, 1);
    return 'changed';
  }

  /** Give the crown or vase to a friend: a lesson moves on, and fresh work starts. */
  give(friend: Friend): Result {
    if (!friends.includes(friend) || isEmpty(this.made) || (!this.free && this.phase !== 'give')) return 'wrong';
    const gift: Gift = { ...copyMade(this.made), friend };
    this.gifts.push(gift);
    if (this.gifts.length > GIFTS) this.gifts.splice(0, this.gifts.length - GIFTS);
    this.given = gift;
    if (this.free) this.made = this.made.kind === 'crown' ? emptyCrown() : emptyVase();
    else if (this.level === 0) this.finished = true;
    else {
      this.step++;
      if (this.step >= DEEP_GOALS.length) this.finished = true;
      else this.made = this.startMade();
    }
    return 'good';
  }

  /** Free play: swap between the crown and the vase (each starts fresh). */
  switchMade(): boolean {
    if (!this.free) return false;
    this.made = this.made.kind === 'crown' ? emptyVase() : emptyCrown();
    return true;
  }

  /** Free play: clear the work and start again (a lesson never loses work). */
  empty(): boolean {
    if (!this.free) return false;
    this.made = this.made.kind === 'crown' ? emptyCrown() : emptyVase();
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

  /** Switch between the lessons and free play. The work starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else {
      this.finished = false;
      this.made = emptyCrown();
    }
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.finished = false;
    this.made = this.startMade();
  }

  /** Guided Deeper hands over each crown with one round of its pattern woven in; everything else starts empty. */
  private startMade(): Made {
    if (this.free) return emptyCrown();
    if (this.level === 0) return emptyVase();
    const goal = this.deepGoal!;
    if (goal.kind === 'arrange') return emptyVase();
    return { kind: 'crown', ring: goal.pattern.map((k) => piece(k)) };
  }
}

export function emptyCrown(): Crown {
  return { kind: 'crown', ring: [] };
}

export function emptyVase(): Bouquet {
  return { kind: 'bouquet', stems: [] };
}
