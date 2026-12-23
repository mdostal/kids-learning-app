/**
 * The Nature Rubbing Field Journal (PANT-2850): the rules for rubbing finds into a journal,
 * without the DOM. Guided Light names leaf edges and textures and sorts finds by tree,
 * Guided Deeper matches leaf silhouettes to seasons and lays out a page from smallest leaf to
 * biggest, and free play keeps its own journal of crayon rubbings, washes and stamps.
 */
/** Where the journal sign hangs on Leafy Trail: on the big pine left of the felt leaf, above the leaf basket. */
export const JOURNAL_SIGN = { x: 330, y: 215 };
export const finds = ['oak', 'birch', 'pine', 'dogwood', 'pinecone', 'feather', 'bark'] as const;
export type Find = typeof finds[number];
export const words = ['lobed', 'toothed', 'needle', 'smooth', 'rough'] as const;
export type Word = typeof words[number];
export const trees = ['oak', 'birch', 'pine', 'dogwood'] as const;
export type Tree = typeof trees[number];
export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = typeof seasons[number];
export const crayons = ['red', 'orange', 'yellow', 'green', 'blue', 'brown'] as const;
export type Crayon = typeof crayons[number];
export const washes = ['cream', 'sky', 'moss', 'peach'] as const;
export type Wash = typeof washes[number];
export const stamps = ['acorn', 'ladybug', 'mushroom', 'snail'] as const;
export type Stamp = typeof stamps[number];
/** A journal page holds SLOTS rubbings, in COLS columns; the journal holds PAGES pages. */
export const COLS = 4;
export const SLOTS = 8;
export const PAGES = 4;
/** Leaf sizes, smallest to biggest. */
export const SIZES = 4;

/** What each word means: the finds it describes. A leaf's edge, or how a find feels under the crayon. */
export const described: Record<Word, readonly Find[]> = {
  lobed: ['oak'],
  toothed: ['birch'],
  needle: ['pine'],
  smooth: ['dogwood', 'feather'],
  rough: ['bark', 'pinecone'],
};
/** The tree each find fell from; a feather fell from no tree. */
export const treeOf: Partial<Record<Find, Tree>> = { oak: 'oak', birch: 'birch', pine: 'pine', dogwood: 'dogwood', pinecone: 'pine', bark: 'oak' };
/** An oak leaf through the year: a small pale bud, a big green leaf, a red one falling, a dry brown one that clings on all winter. */
export const seasonLeaf: Record<Season, { crayon: Crayon; size: number }> = {
  spring: { crayon: 'yellow', size: 1 },
  summer: { crayon: 'green', size: 3 },
  autumn: { crayon: 'red', size: 3 },
  winter: { crayon: 'brown', size: 2 },
};

export interface Rubbing {
  find: Find;
  crayon: Crayon;
  /** 1 (smallest) to SIZES (biggest). */
  size: number;
  stamp?: Stamp;
}
export type Slots = (Rubbing | null)[];
export interface Page { wash: Wash; slots: Slots }

export type Goal =
  | { kind: 'word'; word: Word }
  | { kind: 'tree'; find: Find }
  | { kind: 'season'; season: Season }
  | { kind: 'size'; slot: number; size: number };

/** A guided lesson: the finds on the tray, and the goals in order. */
export interface Lesson {
  id: 'words' | 'trees' | 'seasons' | 'sizes';
  tray: readonly Rubbing[];
  goals: Goal[];
}

const rub = (find: Find, crayon: Crayon, size = 3): Rubbing => ({ find, crayon, size });
/** The finds the light lessons lay out on the tray. */
const FIELD: readonly Rubbing[] = [rub('oak', 'orange'), rub('birch', 'yellow'), rub('pine', 'green'), rub('dogwood', 'red'), rub('pinecone', 'brown'), rub('feather', 'blue'), rub('bark', 'brown')];
/** The page slots the size lesson fills, left to right along the top row. */
export const SIZE_SLOTS = [0, 1, 2, 3];
/** The size lesson's tray, shuffled so the smallest is never first. */
const SIZE_TRAY = [3, 1, 4, 2].map(size => rub('oak', 'green', size));

export const lessons: readonly Lesson[] = [
  {
    id: 'words',
    tray: FIELD,
    goals: words.map(word => ({ kind: 'word', word })),
  },
  {
    id: 'trees',
    tray: FIELD,
    goals: (['oak', 'pine', 'birch', 'pinecone', 'dogwood'] as const).map(find => ({ kind: 'tree', find })),
  },
  {
    id: 'seasons',
    tray: (['summer', 'winter', 'spring', 'autumn'] as const).map(s => rub('oak', seasonLeaf[s].crayon, seasonLeaf[s].size)),
    goals: (['autumn', 'spring', 'winter', 'summer'] as const).map(season => ({ kind: 'season', season })),
  },
  {
    id: 'sizes',
    tray: SIZE_TRAY,
    goals: SIZE_SLOTS.map((slot, i) => ({ kind: 'size', slot, size: i + 1 })),
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** The tray find a goal points at (the find to sort by tree), if it points at one. */
export function goalFind(lesson: Lesson | undefined, goal: Goal | undefined): number | undefined {
  if (!lesson || goal?.kind !== 'tree') return undefined;
  const i = lesson.tray.findIndex(f => f.find === goal.find);
  return i < 0 ? undefined : i;
}

/** Whether a tray find answers a goal: the right word, season or size. Tree goals are answered with a tree, not a find. */
export function answers(goal: Goal, pick: Rubbing): boolean {
  if (goal.kind === 'word') return described[goal.word].includes(pick.find);
  if (goal.kind === 'season') return pick.find === 'oak' && pick.crayon === seasonLeaf[goal.season].crayon && pick.size === seasonLeaf[goal.season].size;
  if (goal.kind === 'size') return pick.size === goal.size;
  return false;
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface JournalSave { step: number; pages?: Page[]; page?: number }

export function blankPage(): Page {
  return { wash: 'cream', slots: Array<Rubbing | null>(SLOTS).fill(null) };
}

export class FieldJournal {
  free = false;
  step = 0;
  /** The free-play page that is open. */
  page = 0;
  private goalAt = 0;
  private taken = new Set<number>();
  /** The guided lesson's page: each right answer is rubbed onto it. */
  private guided: Page;
  private journal: Page[];

  constructor(saved?: JournalSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = blankPage();
    this.journal = readPages(saved?.pages);
    this.page = saved && inRange(saved.page, PAGES) ? saved.page : 0;
  }

  get sheet(): Page { return this.free ? this.journal[this.page] : this.guided; }
  get pages(): readonly Page[] { return this.journal; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }
  /** The tray finds a guided lesson has already rubbed, by tray index. */
  get used(): ReadonlySet<number> { return this.taken; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /** Pick a find from the guided tray. The right one is rubbed onto the page; a wrong one does nothing. */
  pick(index: number): Outcome {
    const goal = this.goal;
    const lesson = this.lesson;
    if (!goal || !lesson || !inRange(index, lesson.tray.length) || this.taken.has(index)) return false;
    const find = lesson.tray[index];
    if (!answers(goal, find)) return false;
    this.taken.add(index);
    this.guided.slots[goal.kind === 'size' ? goal.slot : this.nextSlot()] = { ...find };
    return this.advance();
  }

  /** Name the tree the glowing find fell from. */
  tree(tree: Tree): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'tree' || treeOf[goal.find] !== tree) return false;
    const index = FIELD.findIndex(f => f.find === goal.find);
    this.taken.add(index);
    this.guided.slots[this.nextSlot()] = { ...FIELD[index] };
    return this.advance();
  }

  /** Rub a find onto a free-play page slot in a crayon. A rubbing already there is rubbed over; its stamp stays. */
  rub(slot: number, find: Find, crayon: Crayon, size = 3): Outcome {
    if (!this.free || !inRange(slot, SLOTS) || !inRange(size - 1, SIZES)) return false;
    const was = this.sheet.slots[slot];
    const next: Rubbing = { find, crayon, size };
    if (was?.stamp) next.stamp = was.stamp;
    this.sheet.slots[slot] = next;
    return 'ok';
  }

  /** Stamp a sticker onto a rubbing (free play), or null to peel it off. */
  stamp(slot: number, stamp: Stamp | null): Outcome {
    if (!this.free || !inRange(slot, SLOTS)) return false;
    const rubbing = this.sheet.slots[slot];
    if (!rubbing) return false;
    if (stamp) rubbing.stamp = stamp;
    else delete rubbing.stamp;
    return 'ok';
  }

  /** Brush a watercolor wash over the open page (free play). */
  wash(wash: Wash): Outcome {
    if (!this.free) return false;
    this.sheet.wash = wash;
    return 'ok';
  }

  /** Turn to the next journal page, back to the first after the last (free play). */
  turn(): Outcome {
    if (!this.free) return false;
    this.page = (this.page + 1) % PAGES;
    return 'ok';
  }

  /** A fresh page (free play): the open page is wiped. */
  clear(): void {
    if (this.free) this.journal[this.page] = blankPage();
  }

  save(): JournalSave { return { step: this.step, pages: readPages(this.journal), page: this.page }; }

  private nextSlot(): number {
    const i = this.guided.slots.indexOf(null);
    return i < 0 ? SLOTS - 1 : i;
  }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.taken = new Set();
    this.step = (this.step + 1) % lessons.length;
    this.guided = blankPage();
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

/** One saved rubbing, checked (it comes from localStorage). Also deep-copies a live one. */
function readRubbing(v: unknown): Rubbing | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const find = pick(finds, o.find);
  const crayon = pick(crayons, o.crayon);
  if (!find || !crayon) return null;
  const rubbing: Rubbing = { find, crayon, size: inRange((o.size as number) - 1, SIZES) ? o.size as number : 3 };
  const stamp = pick(stamps, o.stamp);
  if (stamp) rubbing.stamp = stamp;
  return rubbing;
}

/** One saved page, checked and bounded to SLOTS rubbings. */
function readPage(v: unknown): Page {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const slots = Array.isArray(o.slots) ? o.slots : [];
  return { wash: pick(washes, o.wash) ?? 'cream', slots: Array.from({ length: SLOTS }, (_, i) => readRubbing(slots[i])) };
}

/** A saved journal, checked and bounded to PAGES pages. */
export function readPages(v: unknown): Page[] {
  const list = Array.isArray(v) ? v : [];
  return Array.from({ length: PAGES }, (_, i) => readPage(list[i]));
}

const isBlank = (page: Page) => page.wash === 'cream' && !page.slots.some(Boolean);

/** A saved journal studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readJournalSave(v: unknown): JournalSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const pages = readPages(o.pages);
  const page = inRange(o.page, PAGES) ? o.page : 0;
  const save: JournalSave = { step };
  if (!pages.every(isBlank)) save.pages = pages;
  if (page) save.page = page;
  return step || save.pages || save.page ? save : undefined;
}
