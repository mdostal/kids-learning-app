/**
 * The Plushie Salon (PANT-2832): the rules for grooming a plush friend, without the DOM.
 * Guided Light teaches the grooming words and AB nail patterns, Guided Deeper serves
 * friends' requests (mirror paws, a bow to match the scarf, count five nails per paw),
 * and free play keeps its own look so switching modes never solves a lesson.
 */
export const colors = ['pink', 'blue', 'yellow', 'purple', 'green'] as const;
export type Color = typeof colors[number];
export const arts = ['solid', 'dots', 'stars', 'stripes'] as const;
export type Art = typeof arts[number];
/** The grooming words, in the order the first lesson teaches them. */
export const tools = ['comb', 'braid', 'curl', 'polish', 'clip'] as const;
export type Tool = typeof tools[number];
/** Free-play extras that are not lesson words. */
export const extras = ['fluff', 'glitter', 'sticker'] as const;
export type Extra = typeof extras[number];
export const styles = ['fluffy', 'combed', 'braid', 'curl'] as const;
export type Style = typeof styles[number];
export const friends = ['pip', 'puff', 'plum'] as const;
export type Friend = typeof friends[number];
export const NAILS = 5;
export const MAX_TUFTS = 5;
export const STICKERS = 3;

export interface Nail { color: Color; art: Art }
export interface Look {
  friend: Friend;
  style: Style;
  /** Extra yarn tufts on top, 0 to MAX_TUFTS. */
  tufts: number;
  bow?: Color;
  scarf?: Color;
  /** Which cheek sticker (1 to STICKERS), 0 for none. */
  cheeks: number;
  glitter: boolean;
  shine: boolean;
  /** Left and right paw, NAILS nails each, from the screen's left. */
  paws: [(Nail | null)[], (Nail | null)[]];
}

export type Goal =
  | { kind: 'tool'; tool: Tool }
  | { kind: 'nail'; paw: 0 | 1; nail: number; color: Color }
  | { kind: 'bow'; color: Color }
  | { kind: 'count'; paw: 0 | 1; nail: number };

export interface Request {
  id: 'words' | 'pattern' | 'mirror' | 'bow' | 'count';
  look: () => Look;
  goals: Goal[];
}

function bare(friend: Friend = 'pip'): Look {
  return {
    friend, style: 'fluffy', tufts: 0, cheeks: 0, glitter: false, shine: false,
    paws: [Array<Nail | null>(NAILS).fill(null), Array<Nail | null>(NAILS).fill(null)],
  };
}
const solid = (color: Color): Nail => ({ color, art: 'solid' });
const painted = (...list: (Color | null)[]) => list.map(c => c && solid(c));
const MIRROR: Color[] = ['blue', 'pink', 'yellow', 'pink', 'blue'];

export const requests: readonly Request[] = [
  {
    id: 'words',
    look: () => ({ ...bare('pip'), paws: [painted(...Array<Color>(NAILS).fill('pink')), painted(...Array<Color>(NAILS).fill('pink'))] }),
    goals: tools.map(tool => ({ kind: 'tool', tool })),
  },
  {
    id: 'pattern',
    look: () => ({ ...bare('puff'), paws: [painted('pink', 'blue', 'pink', 'blue', null), painted('yellow', 'purple', null, 'purple', null)] }),
    goals: [
      { kind: 'nail', paw: 0, nail: 4, color: 'pink' },
      { kind: 'nail', paw: 1, nail: 2, color: 'yellow' },
      { kind: 'nail', paw: 1, nail: 4, color: 'yellow' },
    ],
  },
  {
    id: 'mirror',
    look: () => ({ ...bare('plum'), paws: [painted(...MIRROR), painted(null, null, null, null, null)] }),
    // The right paw mirrors the left: its first nail matches the left paw's last.
    goals: MIRROR.map((_, i) => ({ kind: 'nail', paw: 1, nail: i, color: MIRROR[NAILS - 1 - i] })),
  },
  {
    id: 'bow',
    look: () => ({ ...bare('pip'), scarf: 'purple' }),
    goals: [{ kind: 'bow', color: 'purple' }],
  },
  {
    id: 'count',
    look: () => ({ ...bare('puff'), scarf: 'green' }),
    goals: ([0, 1] as const).flatMap(paw => Array.from({ length: NAILS }, (_, nail) => ({ kind: 'count' as const, paw, nail }))),
  },
];
/** Requests before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** What an action did: nothing, a step, a finished request, the end of Light, or the end of every request. */
export type Outcome = false | 'ok' | 'request' | 'light' | 'all';

export interface SalonSave { step: number; look?: Look }

export class Salon {
  free = false;
  step = 0;
  private goalAt = 0;
  private guided: Look;
  private sandbox: Look;

  constructor(saved?: SalonSave) {
    this.step = saved && saved.step > 0 && saved.step < requests.length ? saved.step : 0;
    this.guided = requests[this.step].look();
    this.sandbox = saved?.look ? readLook(saved.look) ?? bare() : bare();
  }

  get look(): Look { return this.free ? this.sandbox : this.guided; }
  get request(): Request | undefined { return this.free ? undefined : requests[this.step]; }
  get goal(): Goal | undefined { return this.request?.goals[this.goalAt]; }

  /** Switch between the guided request and free play. */
  toggle(): void { this.free = !this.free; }

  /** Use a grooming tool or a free-play extra; the clip uses `color` for its bow. */
  use(tool: Tool | Extra, color: Color = 'pink'): Outcome {
    const goal = this.goal;
    if (!this.free) {
      if (goal?.kind === 'tool' && goal.tool === tool) return this.apply(tool, color) && this.advance();
      if (goal?.kind === 'bow' && tool === 'clip' && color === goal.color) return this.pick(color);
      return false;
    }
    return this.apply(tool, color) && 'ok';
  }

  /**
   * Pick a color. In a lesson it goes straight to the glowing nail or bow, so a little
   * child never has to aim twice; in free play the UI keeps it to paint with.
   */
  pick(color: Color): Outcome {
    const goal = this.goal;
    if (!goal || goal.kind === 'tool') return false;
    if (goal.kind === 'bow') {
      if (color !== goal.color) return false;
      this.guided.bow = color;
      return this.advance();
    }
    if (goal.kind === 'nail' && color !== goal.color) return false;
    this.guided.paws[goal.paw][goal.nail] = solid(color);
    return this.advance();
  }

  /** Paint one nail. In a lesson only the glowing nail takes paint. */
  paint(paw: 0 | 1, nail: number, color: Color, art: Art = 'solid'): Outcome {
    if (!Number.isInteger(nail) || nail < 0 || nail >= NAILS || (paw !== 0 && paw !== 1)) return false;
    if (this.free) {
      this.sandbox.paws[paw][nail] = { color, art };
      return 'ok';
    }
    const goal = this.goal;
    if ((goal?.kind !== 'nail' && goal?.kind !== 'count') || goal.paw !== paw || goal.nail !== nail) return false;
    return this.pick(color);
  }

  /** A fresh free-play friend; the next friend in line gets the chair. */
  clear(): void {
    if (!this.free) return;
    const next = friends[(friends.indexOf(this.sandbox.friend) + 1) % friends.length];
    this.sandbox = bare(next);
  }

  save(): SalonSave { return { step: this.step, look: readLook(this.sandbox) }; }

  private apply(tool: Tool | Extra, color: Color): boolean {
    const look = this.look;
    if (tool === 'comb') look.style = 'combed';
    else if (tool === 'braid' || tool === 'curl') look.style = tool;
    else if (tool === 'polish') look.shine = true;
    else if (tool === 'clip') look.bow = color;
    else if (tool === 'fluff') {
      look.style = 'fluffy';
      look.tufts = look.tufts % MAX_TUFTS + 1;
    } else if (tool === 'glitter') look.glitter = !look.glitter;
    else look.cheeks = look.cheeks % STICKERS + 1;
    return true;
  }

  private advance(): Outcome {
    const request = requests[this.step];
    if (++this.goalAt < request.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % requests.length;
    this.guided = requests[this.step].look();
    if (this.step === LIGHT) {
      this.free = true;
      return 'light';
    }
    if (this.step === 0) {
      this.free = true;
      return 'all';
    }
    return 'request';
  }
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

function readNail(v: unknown): Nail | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const color = pick(colors, o.color);
  const art = pick(arts, o.art);
  return color && art ? { color, art } : null;
}

function readPaw(v: unknown): (Nail | null)[] {
  const list = Array.isArray(v) ? v : [];
  return Array.from({ length: NAILS }, (_, i) => readNail(list[i]));
}

function bounded(v: unknown, max: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
}

/** A saved look, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readLook(v: unknown): Look | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const friend = pick(friends, o.friend);
  if (!friend) return undefined;
  const paws = Array.isArray(o.paws) ? o.paws : [];
  const look: Look = {
    friend,
    style: pick(styles, o.style) ?? 'fluffy',
    tufts: bounded(o.tufts, MAX_TUFTS),
    cheeks: bounded(o.cheeks, STICKERS),
    glitter: o.glitter === true,
    shine: o.shine === true,
    paws: [readPaw(paws[0]), readPaw(paws[1])],
  };
  const bow = pick(colors, o.bow);
  if (bow) look.bow = bow;
  const scarf = pick(colors, o.scarf);
  if (scarf) look.scarf = scarf;
  return look;
}

/** A saved salon, checked and bounded. Undefined when there is nothing worth keeping. */
export function readSalon(v: unknown): SalonSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = bounded(o.step, requests.length - 1);
  const look = readLook(o.look);
  if (!step && !look) return undefined;
  return look ? { step, look } : { step };
}
