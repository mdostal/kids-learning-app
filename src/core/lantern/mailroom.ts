/**
 * Postcard & Wax-Seal Mailroom (PANT-2848, docs/plan/mailroom.md): the Village Post Office on
 * the Paper Porch. A child decorates postcards with washes, stickers, stamps and pressed wax
 * seals, then sorts them into friends' wooden cubbies.
 *
 * Guided Light teaches the mail words (stamp, envelope, parcel, seal): match landmark stamps to
 * village places, sort an envelope by colour and a parcel by size, then press a seal. Guided
 * Deeper addresses cards by a friend's first letter and pays exact star postage; free play is
 * the open sandbox. A wrong tap never fails: the lesson cue is said again.
 */

/** Village landmarks, each with its own stamp. */
export const places = ['pond', 'bridge', 'garden', 'tree', 'cabin', 'pier'] as const;
export type Place = (typeof places)[number];

export const bagColors = ['red', 'blue', 'yellow'] as const;
export type BagColor = (typeof bagColors)[number];
export const sizes = ['big', 'small'] as const;
export type Size = (typeof sizes)[number];

/** The friends with a cubby, each with a different first letter. */
export const friends = ['pipkin', 'luma', 'fern', 'nubbin', 'mallow', 'wick'] as const;
export type Friend = (typeof friends)[number];
export const initialOf: Record<Friend, string> = { pipkin: 'P', luma: 'L', fern: 'F', nubbin: 'N', mallow: 'M', wick: 'W' };

export const washes = ['sky', 'rose', 'meadow', 'sun'] as const;
export type Wash = (typeof washes)[number];
export const stickers = ['heart', 'star', 'snowflake', 'mitten', 'bird', 'flower', 'moon', 'gift'] as const;
export type Sticker = (typeof stickers)[number];
export const seals = ['brass', 'red', 'blue'] as const;
export type Seal = (typeof seals)[number];

/** Stickers a postcard holds. */
export const CARD = 6;
/** Delivered cards kept in the cubbies; the oldest goes when a new one comes. */
export const MAIL = 12;
/** Stamp values in Guided Deeper's postage lessons. */
export const STAMP_STARS = [1, 2] as const;

export interface Card {
  wash: Wash;
  stickers: Sticker[];
  stamp?: Place;
  seal?: Seal;
}
export interface Letter {
  to: Friend;
  card: Card;
}

export function blankCard(): Card {
  return { wash: 'sky', stickers: [] };
}

export function copyCard(c: Card): Card {
  const copy: Card = { wash: c.wash, stickers: [...c.stickers] };
  if (c.stamp) copy.stamp = c.stamp;
  if (c.seal) copy.seal = c.seal;
  return copy;
}

/** A blank card that was only given its default wash has nothing on it to send. */
export function isBlank(c: Card): boolean {
  return !c.stickers.length && !c.stamp && !c.seal && c.wash === 'sky';
}

// Lessons ----------------------------------------------------------------------

/**
 * Guided Light: three landmark stamps, one envelope into its colour's bag, one parcel onto its
 * size's shelf, then a wax seal pressed `beats` times. The mail slot sends it all.
 */
export type LightGoal =
  | { kind: 'stamp'; place: Place }
  | { kind: 'bag'; color: BagColor }
  | { kind: 'shelf'; size: Size }
  | { kind: 'seal'; beats: number };
export const LIGHT_GOALS: readonly LightGoal[] = [
  { kind: 'stamp', place: 'pond' },
  { kind: 'stamp', place: 'bridge' },
  { kind: 'stamp', place: 'garden' },
  { kind: 'bag', color: 'blue' },
  { kind: 'shelf', size: 'big' },
  { kind: 'seal', beats: 3 },
];

/** Guided Deeper: address cards by a friend's first letter, and pay exact star postage. */
export type DeepGoal = { kind: 'address'; to: Friend } | { kind: 'postage'; stars: number };
export const DEEP_GOALS: readonly DeepGoal[] = [
  { kind: 'address', to: 'pipkin' },
  { kind: 'address', to: 'luma' },
  { kind: 'postage', stars: 3 },
  { kind: 'address', to: 'fern' },
  { kind: 'postage', stars: 5 },
];

/** Three stamps to choose from: the asked place and two others, with the right one moving around. */
export function stampChoices(place: Place, step: number): Place[] {
  const others = places.filter((p) => p !== place);
  const list = [others[(step * 2) % others.length], others[(step * 2 + 1) % others.length]];
  list.splice(step % 3, 0, place);
  return list;
}

// Saving -------------------------------------------------------------------------

export interface MailroomSave {
  /** Guided lessons finished: 0, 1 (the mail words) or 2 (and addressing and postage). */
  done: number;
  /** Cards delivered to the cubbies, oldest first. */
  mail: Letter[];
}

const isFriend = (v: unknown): v is Friend => friends.includes(v as Friend);

export function parseCard(v: unknown): Card | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const card = blankCard();
  if (washes.includes(o.wash as Wash)) card.wash = o.wash as Wash;
  if (Array.isArray(o.stickers)) card.stickers = o.stickers.filter((s): s is Sticker => stickers.includes(s as Sticker)).slice(0, CARD);
  if (places.includes(o.stamp as Place)) card.stamp = o.stamp as Place;
  if (seals.includes(o.seal as Seal)) card.seal = o.seal as Seal;
  return card;
}

export function parseMailroom(v: unknown): MailroomSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const mail: Letter[] = [];
  if (Array.isArray(o.mail)) {
    for (const l of o.mail.slice(-MAIL)) {
      if (!l || typeof l !== 'object') continue;
      const { to, card } = l as Record<string, unknown>;
      const parsed = parseCard(card);
      if (isFriend(to) && parsed) mail.push({ to, card: parsed });
    }
  }
  if (!done && !mail.length) return undefined;
  return { done, mail };
}

// The game -----------------------------------------------------------------------

/** What a tap did: moved the lesson on, changed the card without a lesson step, or could not apply. */
export type Result = 'good' | 'changed' | 'wrong';

/**
 * Where the lesson stands. Guided Light: stamp, bag, shelf, seal, then send. Guided Deeper:
 * address or postage, then send. Free play is always 'free'.
 */
export type Phase = 'stamp' | 'bag' | 'shelf' | 'seal' | 'address' | 'postage' | 'send' | 'free';

export class Mailroom {
  free: boolean;
  done: number;
  level: number;
  /** Which goal of the level is being worked on. */
  step = 0;
  card: Card;
  mail: Letter[];
  /** Guided Light's seal presses so far. */
  beats = 0;
  /** Guided Deeper's postage stamps on the parcel so far (each 1 or 2 stars). */
  postage: number[] = [];
  /** True when the current lesson was just finished (the caller cheers, then calls next()). */
  finished = false;
  /** The last letter delivered, so its cubby can glow. */
  delivered?: Letter;

  constructor(save?: MailroomSave) {
    this.done = save?.done ?? 0;
    this.free = this.done >= 2;
    this.level = this.done % 2;
    this.mail = save?.mail.map((l) => ({ to: l.to, card: copyCard(l.card) })) ?? [];
    this.card = this.startCard();
  }

  get lightGoal(): LightGoal | undefined {
    return !this.free && this.level === 0 ? LIGHT_GOALS[this.step] : undefined;
  }

  get deepGoal(): DeepGoal | undefined {
    return !this.free && this.level === 1 ? DEEP_GOALS[this.step] : undefined;
  }

  get phase(): Phase {
    if (this.free) return 'free';
    if (this.finished) return 'send';
    const goal = this.level === 0 ? this.lightGoal : this.deepGoal;
    if (!goal) return 'send';
    return goal.kind;
  }

  /** The stars on the parcel so far. */
  get stars(): number {
    return this.postage.reduce((a, b) => a + b, 0);
  }

  /** The three stamps offered in a Guided Light stamp step. */
  get choices(): Place[] {
    const goal = this.lightGoal;
    return goal?.kind === 'stamp' ? stampChoices(goal.place, this.step) : [];
  }

  /** The cue to say now: a key in content/lines/mailroom.json. */
  get cue(): string {
    const goal = this.level === 0 ? this.lightGoal : this.deepGoal;
    switch (this.phase) {
      case 'free': return 'free';
      case 'stamp': return 'stamp-' + (goal as { place: Place }).place;
      case 'bag': return 'bag-' + (goal as { color: BagColor }).color;
      case 'shelf': return 'shelf-' + (goal as { size: Size }).size;
      case 'seal': return this.beats ? 'press' : 'seal';
      case 'address': return 'to-' + (goal as { to: Friend }).to;
      case 'postage': return 'postage-' + (goal as { stars: number }).stars;
      default: return 'send';
    }
  }

  save(): MailroomSave {
    return { done: this.done, mail: this.mail.map((l) => ({ to: l.to, card: copyCard(l.card) })) };
  }

  /** Tap a landmark stamp: the matching one in a Light stamp step, or onto the card in free play. */
  stamp(place: Place): Result {
    if (this.free) {
      this.card.stamp = this.card.stamp === place ? undefined : place;
      if (!this.card.stamp) delete this.card.stamp;
      return 'changed';
    }
    const goal = this.lightGoal;
    if (this.phase !== 'stamp' || goal?.kind !== 'stamp' || place !== goal.place) return 'wrong';
    this.card.stamp = place;
    this.step++;
    return 'good';
  }

  /** Guided Light: drop the envelope into a mail bag. */
  bag(color: BagColor): Result {
    const goal = this.lightGoal;
    if (this.phase !== 'bag' || goal?.kind !== 'bag' || color !== goal.color) return 'wrong';
    this.step++;
    return 'good';
  }

  /** Guided Light: put the parcel on a shelf. */
  shelf(size: Size): Result {
    const goal = this.lightGoal;
    if (this.phase !== 'shelf' || goal?.kind !== 'shelf' || size !== goal.size) return 'wrong';
    this.step++;
    return 'good';
  }

  /** Press the warm wax seal: a counted press in Guided Light, the chosen colour in free play. */
  seal(color: Seal = 'brass'): Result {
    if (this.free) {
      this.card.seal = color;
      return 'changed';
    }
    const goal = this.lightGoal;
    if (this.phase !== 'seal' || goal?.kind !== 'seal') return 'wrong';
    this.beats++;
    if (this.beats >= goal.beats) {
      this.card.seal = 'brass';
      this.beats = 0;
      this.step++;
    }
    return 'good';
  }

  /** Free play: paint the card with a watercolour wash. */
  wash(wash: Wash): Result {
    if (!this.free) return 'wrong';
    this.card.wash = wash;
    return 'changed';
  }

  /** Free play: add a sticker (a full card says no). */
  sticker(sticker: Sticker): Result {
    if (!this.free || this.card.stickers.length >= CARD) return 'wrong';
    this.card.stickers.push(sticker);
    return 'changed';
  }

  /** Free play: peel the sticker at a place off the card. */
  peel(at: number): Result {
    if (!this.free || at < 0 || at >= this.card.stickers.length) return 'wrong';
    this.card.stickers.splice(at, 1);
    return 'changed';
  }

  /** Guided Deeper: add a 1- or 2-star stamp to the parcel. Too many stars is refused. */
  pay(stars: number): Result {
    const goal = this.deepGoal;
    if (this.phase !== 'postage' || goal?.kind !== 'postage' || !STAMP_STARS.includes(stars as 1 | 2)) return 'wrong';
    if (this.stars + stars > goal.stars) return 'wrong';
    this.postage.push(stars);
    if (this.stars === goal.stars) {
      this.postage = [];
      this.step++;
    }
    return 'good';
  }

  /** Put the card in a friend's cubby: the right first letter in Guided Deeper, any friend in free play. */
  deliver(to: Friend): Result {
    if (this.free) {
      if (isBlank(this.card)) return 'wrong';
      this.post(to);
      this.card = blankCard();
      return 'good';
    }
    const goal = this.deepGoal;
    if (this.phase !== 'address' || goal?.kind !== 'address' || to !== goal.to) return 'wrong';
    this.post(to);
    this.step++;
    this.card = this.startCard();
    return 'good';
  }

  /** Tap the mail slot: a finished lesson's mail goes off. */
  send(): Result {
    if (this.free || this.phase !== 'send' || this.finished) return 'wrong';
    this.finished = true;
    return 'good';
  }

  /** Free play: a fresh blank card (a lesson never loses work). */
  fresh(): boolean {
    if (!this.free) return false;
    this.card = blankCard();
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

  /** Switch between the lessons and free play. The card starts fresh either way. */
  switchMode(): void {
    this.free = !this.free;
    if (!this.free) this.startLevel(this.done % 2);
    else {
      this.finished = false;
      this.beats = 0;
      this.postage = [];
      this.card = blankCard();
    }
  }

  private post(to: Friend): void {
    const letter = { to, card: copyCard(this.card) };
    this.mail.push(letter);
    if (this.mail.length > MAIL) this.mail.splice(0, this.mail.length - MAIL);
    this.delivered = letter;
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.finished = false;
    this.beats = 0;
    this.postage = [];
    this.card = this.startCard();
  }

  /** Guided Deeper hands over a ready card with a stamp to address; everything else starts blank. */
  private startCard(): Card {
    const card = blankCard();
    if (this.deepGoal) {
      card.stamp = places[this.step % places.length];
      card.stickers = ['heart'];
    }
    return card;
  }
}
