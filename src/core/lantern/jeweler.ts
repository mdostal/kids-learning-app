/**
 * The Charm Jeweler (PANT-2840): the rules for stringing bracelets and necklaces, without the DOM.
 * Guided Light names the beads and copies AB and ABB bead patterns, Guided Deeper mirrors a
 * necklace round a hero charm and counts beads to fit a wrist, and free play strings any beads
 * on any cord and wraps the finished piece as a gift for a friend.
 */
export const beads = ['pearl', 'cube', 'star', 'bell'] as const;
export const charms = ['shell', 'heart'] as const;
/** Everything that can go on a cord: the four beads and the two hero charms. */
export const pieces = [...beads, ...charms] as const;
export type Piece = typeof pieces[number];
/** The rack: every piece, and the clasp that closes the cord. */
export type Part = Piece | 'clasp';
export const cords = ['red', 'orange', 'yellow', 'blue', 'green', 'purple'] as const;
export type Cord = typeof cords[number];
/** The longest cord in free play. */
export const MAX = 12;
/** Wrapped gifts on the shelf, at most this many. */
export const GIFTS = 5;
/** The friends the gifts go to, in turn. */
export const friends = ['wick', 'glim', 'pipkin', 'bramble', 'ember'] as const;
export type Friend = typeof friends[number];

export interface Strand {
  cord: Cord;
  beads: Piece[];
  /** Closed with the clasp, ready to wear or wrap. */
  closed: boolean;
}

export interface Gift { strand: Strand; to: Friend }

export type Goal =
  | { kind: 'name'; part: Part }
  /** String this piece next: copying the pattern card, or mirroring the other side of the charm. */
  | { kind: 'string'; piece: Piece }
  /** Close the cord with the clasp. */
  | { kind: 'clasp' }
  /** String this many beads, any kind, then close the cord. */
  | { kind: 'count'; n: number };

export interface Lesson {
  id: 'names' | 'ab' | 'abb' | 'mirror' | 'wrist';
  strand: () => Strand;
  /** The pattern card to copy, when there is one. */
  pattern?: Piece[];
  goals: Goal[];
}

export function bare(cord: Cord = 'blue'): Strand {
  return { cord, beads: [], closed: false };
}

const AB: Piece[] = ['pearl', 'cube', 'pearl', 'cube'];
const ABB: Piece[] = ['star', 'bell', 'bell', 'star', 'bell', 'bell'];
/** The mirror necklace: three beads, the shell, then the same three backwards. */
const LEFT: Piece[] = ['pearl', 'star', 'cube'];
export const WRIST = 5;
/** Where the hero charm sits on the mirror necklace. */
export const CENTER = LEFT.length;

const copy = (pattern: Piece[]): Goal[] => [...pattern.map((piece): Goal => ({ kind: 'string', piece })), { kind: 'clasp' }];

export const lessons: readonly Lesson[] = [
  { id: 'names', strand: () => bare(), goals: (['pearl', 'cube', 'star', 'bell', 'clasp'] as const).map(part => ({ kind: 'name', part })) },
  { id: 'ab', strand: () => bare('red'), pattern: AB, goals: copy(AB) },
  { id: 'abb', strand: () => bare('green'), pattern: ABB, goals: copy(ABB) },
  {
    id: 'mirror',
    strand: () => ({ cord: 'purple', beads: [...LEFT, 'shell'], closed: false }),
    goals: [...[...LEFT].reverse().map((piece): Goal => ({ kind: 'string', piece })), { kind: 'clasp' }],
  },
  { id: 'wrist', strand: () => bare('orange'), goals: [{ kind: 'count', n: WRIST }] },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 3;

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface JewelerSave { step: number; strand?: Strand; gifts?: Gift[] }

export class Jeweler {
  free = false;
  step = 0;
  /** Wrapped gifts on the shelf, newest last, at most GIFTS (free play only). */
  gifts: Gift[];
  private goalAt = 0;
  private guided: Strand;
  private sandbox: Strand;

  constructor(saved?: JewelerSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = lessons[this.step].strand();
    this.sandbox = readStrand(saved?.strand) ?? bare();
    this.gifts = readGifts(saved?.gifts);
  }

  get strand(): Strand { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }
  /** How many of the lesson's goals are done. */
  get at(): number { return this.goalAt; }
  /** The friend the next gift goes to. */
  get nextFriend(): Friend { return friends[this.gifts.length % friends.length]; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /** Tap a piece on the rack: in a lesson it answers the goal, in free play it goes on the cord. */
  pick(piece: Piece): Outcome {
    if (this.free) {
      if (this.sandbox.closed || this.sandbox.beads.length >= MAX) return false;
      this.sandbox.beads.push(piece);
      return 'ok';
    }
    const goal = this.goal;
    if (!goal) return false;
    if (goal.kind === 'name') return goal.part === piece ? this.advance() : false;
    if (goal.kind === 'string') {
      if (goal.piece !== piece) return false;
      this.guided.beads.push(piece);
      return this.advance();
    }
    // Counting takes any bead, but not past the wrist and not a hero charm.
    if (goal.kind === 'count' && (beads as readonly string[]).includes(piece) && this.guided.beads.length < goal.n) {
      this.guided.beads.push(piece);
      return 'ok';
    }
    return false;
  }

  /** Tap the clasp: it closes the cord when the lesson's beads are all on. */
  clasp(): Outcome {
    if (this.free) {
      if (this.sandbox.closed || !this.sandbox.beads.length) return false;
      this.sandbox.closed = true;
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind === 'name') return goal.part === 'clasp' ? this.advance() : false;
    if (goal?.kind === 'clasp' || (goal?.kind === 'count' && this.guided.beads.length === goal.n)) {
      this.guided.closed = true;
      return this.advance();
    }
    return false;
  }

  /** Take the last bead off (free play), or open the clasp again. */
  undo(): Outcome {
    if (!this.free) return false;
    if (this.sandbox.closed) this.sandbox.closed = false;
    else if (!this.sandbox.beads.pop()) return false;
    return 'ok';
  }

  /** Change the cord's color (free play). */
  cord(cord: Cord): Outcome {
    if (!this.free) return false;
    this.sandbox.cord = cord;
    return 'ok';
  }

  /** Wrap the closed free-play piece for the next friend and start a fresh cord; a full shelf lets the oldest go. */
  wrap(): Outcome {
    if (!this.free || !this.sandbox.closed) return false;
    this.gifts = [...this.gifts, { strand: readStrand(this.sandbox)!, to: this.nextFriend }].slice(-GIFTS);
    this.sandbox = bare(this.sandbox.cord);
    return 'ok';
  }

  /** A fresh cord on the table (free play); the gifts stay. */
  clear(): void {
    if (this.free) this.sandbox = bare(this.sandbox.cord);
  }

  save(): JewelerSave {
    return { step: this.step, strand: readStrand(this.sandbox), gifts: this.gifts.map(g => ({ strand: readStrand(g.strand)!, to: g.to })) };
  }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].strand();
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

/** A saved strand, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readStrand(v: unknown): Strand | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const list = (Array.isArray(o.beads) ? o.beads : []).map(b => pick(pieces, b)).filter((b): b is Piece => !!b).slice(0, MAX);
  return { cord: pick(cords, o.cord) ?? 'blue', beads: list, closed: o.closed === true && list.length > 0 };
}

function readGifts(v: unknown): Gift[] {
  return (Array.isArray(v) ? v : []).flatMap((g): Gift[] => {
    const o = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
    const strand = readStrand(o.strand);
    const to = pick(friends, o.to);
    return strand?.closed && to ? [{ strand, to }] : [];
  }).slice(-GIFTS);
}

/** A saved jeweler's bench, checked and bounded. Undefined when there is nothing worth keeping. */
export function readJeweler(v: unknown): JewelerSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = typeof o.step === 'number' && inRange(o.step, lessons.length) ? o.step : 0;
  const strand = readStrand(o.strand);
  const gifts = readGifts(o.gifts);
  const save: JewelerSave = { step };
  if (strand && (strand.beads.length || strand.cord !== 'blue')) save.strand = strand;
  if (gifts.length) save.gifts = gifts;
  return step || save.strand || save.gifts ? save : undefined;
}
