/**
 * The Stargazer studio (PANT-2849): the rules for joining stars into constellations,
 * without the DOM. Guided Light counts stars one to ten to join simple shapes (a kite, a
 * crown, a dipper, a bear), Guided Deeper traces letter and shape constellations and
 * learns the moon's phases, and free play keeps its own sky: placed stars, the lines
 * between them, painted nebula clouds and a named sky creature.
 */
export interface Star { x: number; y: number }
/** The sky is SKY_W × SKY_H units; stars sit inside it. */
export const SKY_W = 160;
export const SKY_H = 100;
export const phases = ['crescent', 'half', 'full'] as const;
export type Phase = typeof phases[number];
export const nebulas = ['pink', 'teal', 'violet', 'gold'] as const;
export type NebulaColor = typeof nebulas[number];
export const creatures = ['bear', 'fish', 'dragon', 'bunny', 'owl'] as const;
export type Creature = typeof creatures[number];
export interface Nebula { x: number; y: number; color: NebulaColor }

/** Free play bounds: placed stars, lines and nebulae. */
export const MAX_STARS = 12;
export const MAX_LINES = 40;
export const MAX_NEBULAE = 8;

export type Goal =
  | { kind: 'star'; star: number }
  | { kind: 'moon'; phase: Phase };

export interface Lesson {
  id: 'kite' | 'crown' | 'dipper' | 'bear' | 'letter-m' | 'triangle' | 'letter-z' | 'square' | 'moon';
  /** The lesson's stars: the shape's own stars first, then a few spare ones. */
  stars: Star[];
  goals: Goal[];
}

const s = (x: number, y: number): Star => ({ x, y });
const trace = (...order: number[]): Goal[] => order.map(star => ({ kind: 'star', star }));
/** A few spare stars in the corners, so the sky is not only the shape. */
const SPARE = [s(12, 12), s(148, 88), s(150, 14)];

export const lessons: readonly Lesson[] = [
  { id: 'kite', stars: [s(80, 12), s(108, 42), s(80, 88), s(52, 42), ...SPARE], goals: trace(0, 1, 2, 3, 0) },
  { id: 'crown', stars: [s(30, 70), s(50, 22), s(80, 58), s(110, 22), s(130, 70), ...SPARE], goals: trace(0, 1, 2, 3, 4) },
  {
    id: 'dipper',
    // The handle, then round the bowl and back to where the bowl starts.
    stars: [s(22, 24), s(44, 32), s(64, 44), s(86, 54), s(92, 84), s(130, 86), s(134, 52), s(150, 14), s(12, 88)],
    goals: trace(0, 1, 2, 3, 4, 5, 6, 3),
  },
  {
    id: 'bear',
    // A walking bear: nose, head, back, rump, back leg, belly and front leg.
    stars: [s(18, 40), s(36, 26), s(58, 22), s(84, 24), s(112, 26), s(138, 38), s(136, 82), s(110, 56), s(64, 58), s(48, 86), s(150, 12)],
    goals: trace(0, 1, 2, 3, 4, 5, 6, 5, 7, 8, 9),
  },
  { id: 'letter-m', stars: [s(34, 86), s(46, 16), s(80, 60), s(114, 16), s(126, 86), ...SPARE], goals: trace(0, 1, 2, 3, 4) },
  { id: 'triangle', stars: [s(80, 14), s(126, 84), s(34, 84), ...SPARE], goals: trace(0, 1, 2, 0) },
  { id: 'letter-z', stars: [s(40, 16), s(120, 16), s(40, 84), s(120, 84), ...SPARE], goals: trace(0, 1, 2, 3) },
  { id: 'square', stars: [s(46, 18), s(114, 18), s(114, 84), s(46, 84), ...SPARE], goals: trace(0, 1, 2, 3, 0) },
  // The moon grows night by night: a crescent, then half, then full.
  { id: 'moon', stars: [...SPARE], goals: phases.map(phase => ({ kind: 'moon', phase })) },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 4;

/** The free-play sky's own stars, always there to join. */
export const SKY: readonly Star[] = [
  s(14, 16), s(40, 30), s(66, 12), s(92, 34), s(122, 16), s(146, 40),
  s(24, 62), s(56, 76), s(80, 54), s(108, 82), s(136, 66), s(72, 92),
];

/** How many different stars a lesson joins (what the child counts). */
export function starCount(lesson: Lesson): number {
  return new Set(lesson.goals.flatMap(g => (g.kind === 'star' ? [g.star] : []))).size;
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface Sky { stars: Star[]; lines: [number, number][]; nebulae: Nebula[]; creature?: Creature }
export interface StargazerSave { step: number; sky?: Sky }

export function emptySky(): Sky { return { stars: [], lines: [], nebulae: [] }; }

export class Stargazer {
  free = false;
  step = 0;
  /** In a lesson: how many goals are done. */
  goalAt = 0;
  /** Free play: the star waiting to be joined to the next one tapped. */
  held: number | undefined;
  private sandbox: Sky;

  constructor(saved?: StargazerSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.sandbox = readSky(saved?.sky) ?? emptySky();
  }

  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }
  get sky(): Sky { return this.sandbox; }

  /** Every star on show: the lesson's, or the free sky's own and the placed ones. */
  get stars(): readonly Star[] { return this.free ? [...SKY, ...this.sandbox.stars] : lessons[this.step].stars; }

  /** The lines on show: the lesson's traced path so far, or the free sky's lines. */
  get lines(): [number, number][] {
    if (this.free) return this.sandbox.lines;
    const path = lessons[this.step].goals.slice(0, this.goalAt).flatMap(g => (g.kind === 'star' ? [g.star] : []));
    return path.slice(1).map((star, i) => [path[i], star]);
  }

  /** The traced stars so far in a lesson (each counted once). */
  get counted(): number {
    const lesson = this.lesson;
    if (!lesson) return 0;
    return new Set(lesson.goals.slice(0, this.goalAt).flatMap(g => (g.kind === 'star' ? [g.star] : []))).size;
  }

  /** Switch between the guided lesson and free play. */
  toggle(): void {
    this.free = !this.free;
    this.held = undefined;
  }

  /**
   * Tap a star. In a lesson only the glowing next star joins the line; in free play the
   * first tap holds a star and the next joins it (a tap on the held star lets it go).
   */
  tapStar(i: number): Outcome {
    if (!inRange(i, this.stars.length)) return false;
    if (!this.free) {
      const goal = this.goal;
      if (goal?.kind !== 'star' || goal.star !== i) return false;
      return this.advance();
    }
    if (this.held === undefined) {
      this.held = i;
      return 'ok';
    }
    const from = this.held;
    this.held = undefined;
    if (from === i) return 'ok';
    const lines = this.sandbox.lines;
    if (lines.some(([a, b]) => (a === from && b === i) || (a === i && b === from))) return 'ok';
    if (lines.length >= MAX_LINES) return false;
    lines.push([from, i]);
    return 'ok';
  }

  /** Pick a moon (the moon lesson). */
  moon(phase: Phase): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'moon' || goal.phase !== phase) return false;
    return this.advance();
  }

  /** Place a new star in the free sky; a held star is joined to it. */
  place(x: number, y: number): Outcome {
    if (!this.free || this.sandbox.stars.length >= MAX_STARS) return false;
    this.sandbox.stars.push(s(clamp(x, SKY_W), clamp(y, SKY_H)));
    const at = SKY.length + this.sandbox.stars.length - 1;
    if (this.held !== undefined) return this.tapStar(at);
    return 'ok';
  }

  /** Paint a nebula cloud in the free sky. The oldest fades once the sky is full. */
  paint(x: number, y: number, color: NebulaColor): Outcome {
    if (!this.free) return false;
    const nebulae = this.sandbox.nebulae;
    nebulae.push({ x: clamp(x, SKY_W), y: clamp(y, SKY_H), color });
    if (nebulae.length > MAX_NEBULAE) nebulae.shift();
    return 'ok';
  }

  /** Name the free sky's creature. */
  name(creature: Creature): Outcome {
    if (!this.free) return false;
    this.sandbox.creature = creature;
    return 'ok';
  }

  /** A fresh night (free play): no placed stars, lines, clouds or creature. */
  clear(): void {
    if (!this.free) return;
    this.sandbox = emptySky();
    this.held = undefined;
  }

  save(): StargazerSave { return { step: this.step, sky: readSky(this.sandbox) }; }

  private advance(): Outcome {
    if (++this.goalAt < lessons[this.step].goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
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

function clamp(v: number, max: number): number {
  return Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v)) * 10) / 10 : max / 2;
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

function point(v: unknown): Star | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.x !== 'number' || typeof o.y !== 'number' || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return undefined;
  return s(clamp(o.x, SKY_W), clamp(o.y, SKY_H));
}

/** A saved sky, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readSky(v: unknown): Sky | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const stars = (Array.isArray(o.stars) ? o.stars : []).slice(0, MAX_STARS).map(point).filter((p): p is Star => !!p);
  const total = SKY.length + stars.length;
  const lines: [number, number][] = [];
  for (const l of Array.isArray(o.lines) ? o.lines : []) {
    if (lines.length >= MAX_LINES) break;
    if (!Array.isArray(l) || !inRange(l[0], total) || !inRange(l[1], total) || l[0] === l[1]) continue;
    lines.push([l[0], l[1]]);
  }
  const nebulae: Nebula[] = [];
  for (const n of (Array.isArray(o.nebulae) ? o.nebulae : []).slice(-MAX_NEBULAE)) {
    const at = point(n);
    const color = pick(nebulas, (n as Record<string, unknown> | null)?.color);
    if (at && color) nebulae.push({ ...at, color });
  }
  const sky: Sky = { stars, lines, nebulae };
  const creature = pick(creatures, o.creature);
  if (creature) sky.creature = creature;
  return sky;
}

/** A saved studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readStargazerSave(v: unknown): StargazerSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const sky = readSky(o.sky);
  const save: StargazerSave = { step };
  if (sky && (sky.stars.length || sky.lines.length || sky.nebulae.length || sky.creature)) save.sky = sky;
  return step || save.sky ? save : undefined;
}
