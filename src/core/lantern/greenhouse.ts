/**
 * The Garden Greenhouse & Pollinator Patch (PANT-2834): the rules, without the DOM.
 *
 * Three terracotta pots stand on a sunny shelf in the Sprout Patch potting shed.
 *
 * - Guided Light: grow one plant from seed to bloom by counting water drops and
 *   sunbeams, learning the words seed, sprout, stem, bud and bloom, then find
 *   each stage by name. Finishing it opens free play.
 * - Guided Deeper: a pollinator asks for its flower. Put the pot in the sun or the
 *   shade, keep its soil wet or dry, and the flower blooms and the visitor comes.
 * - Free play: plant any seed (rainbow giant sunflowers and glowing moonflowers
 *   too), water it, give it sun, paint the pots. Kept apart from the lessons and
 *   saved per child.
 *
 * A wrong answer is never refused loudly: the rules only say no and the dialog
 * repeats the cue.
 */

export const stages = ['seed', 'sprout', 'stem', 'bud', 'bloom'] as const;
export type Stage = typeof stages[number];
export const plants = ['sunflower', 'bluebell', 'lily', 'rainbow', 'moonflower'] as const;
export type Plant = typeof plants[number];
export const visitors = ['bumblebee', 'blue-butterfly', 'orange-butterfly', 'moth'] as const;
export type Visitor = typeof visitors[number];
export type Light = 'sun' | 'shade';
export type Soil = 'wet' | 'dry';
export const paints = ['clay', 'pink', 'blue', 'yellow', 'green'] as const;
export type Paint = typeof paints[number];
export const patterns = ['plain', 'dots', 'stripes', 'hearts'] as const;
export type Pattern = typeof patterns[number];
export const POTS = 3;

/** What each flower needs, and who it brings. */
export const needs: Record<Plant, { light: Light; soil: Soil; visitor: Visitor }> = {
  sunflower: { light: 'sun', soil: 'dry', visitor: 'bumblebee' },
  bluebell: { light: 'shade', soil: 'wet', visitor: 'blue-butterfly' },
  lily: { light: 'sun', soil: 'wet', visitor: 'orange-butterfly' },
  rainbow: { light: 'sun', soil: 'dry', visitor: 'bumblebee' },
  moonflower: { light: 'shade', soil: 'dry', visitor: 'moth' },
};

export type Tool = 'seed' | 'water' | 'sun';
export type Lesson =
  /** Tap the tool `count` times; the plant grows to `grows`. */
  | { kind: 'grow'; tool: Tool; count: number; grows: Stage }
  /** Find the named stage among the stage cards. */
  | { kind: 'name'; answer: Stage }
  /** Put the visitor's flower in its light and soil. */
  | { kind: 'needs'; plant: Plant };

export const LIGHT: readonly Lesson[] = [
  { kind: 'grow', tool: 'seed', count: 1, grows: 'seed' },
  { kind: 'grow', tool: 'water', count: 3, grows: 'sprout' },
  { kind: 'grow', tool: 'sun', count: 2, grows: 'stem' },
  { kind: 'grow', tool: 'water', count: 2, grows: 'bud' },
  { kind: 'grow', tool: 'sun', count: 4, grows: 'bloom' },
  { kind: 'name', answer: 'sprout' },
  { kind: 'name', answer: 'bud' },
  { kind: 'name', answer: 'seed' },
];
export const DEEPER: readonly Lesson[] = [
  { kind: 'needs', plant: 'sunflower' },
  { kind: 'needs', plant: 'bluebell' },
  { kind: 'needs', plant: 'lily' },
];
export const LESSONS: readonly Lesson[] = [...LIGHT, ...DEEPER];

export interface Pot {
  plant?: Plant;
  /** Index into `stages`; -1 for an empty pot. */
  stage: number;
  paint: Paint;
  pattern: Pattern;
}

export interface GreenhouseSave {
  /** The next guided lesson (an index into LESSONS). */
  step: number;
  /** The free-play shelf. */
  pots: Pot[];
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export function emptyPot(): Pot {
  return { stage: -1, paint: 'clay', pattern: 'plain' };
}

function emptyShelf(): Pot[] {
  return Array.from({ length: POTS }, emptyPot);
}

/** The stage a pot shows, if anything is planted. */
export function stageOf(pot: Pot): Stage | undefined {
  return pot.plant ? stages[pot.stage] : undefined;
}

/** The visitor a pot brings: only a flower in bloom brings one. */
export function visitorOf(pot: Pot): Visitor | undefined {
  return pot.plant && pot.stage === stages.length - 1 ? needs[pot.plant].visitor : undefined;
}

export class Greenhouse {
  free = false;
  step = 0;
  /** Taps counted so far in the current grow lesson. */
  counted = 0;
  /** The light and soil chosen so far in the current needs lesson. */
  light?: Light;
  soil?: Soil;
  /** The lesson pot (kept apart from the free-play shelf). */
  guided: Pot = emptyPot();
  shelf: Pot[] = emptyShelf();

  constructor(save?: GreenhouseSave) {
    const saved = readGreenhouse(save);
    if (!saved) return;
    this.step = saved.step;
    this.shelf = saved.pots;
    this.setUp();
  }

  get lesson(): Lesson | undefined {
    return this.free ? undefined : LESSONS[this.step];
  }

  get stage(): 'light' | 'deeper' | 'free' {
    return this.free ? 'free' : this.step < LIGHT.length ? 'light' : 'deeper';
  }

  /** The pots the shelf shows: the lesson pot while guided, the child's shelf in free play. */
  get shown(): Pot[] {
    return this.free ? this.shelf : [this.guided];
  }

  /** Taps the current grow lesson still wants. */
  get left(): number {
    const l = this.lesson;
    return l?.kind === 'grow' ? l.count - this.counted : 0;
  }

  /** Switch between the guided lesson and free play. */
  toggle(): void {
    this.free = !this.free;
  }

  /**
   * A tool used on a pot. In a lesson only the asked-for tool counts, on the lesson pot;
   * in free play a seed plants the chosen flower and water or sun grows it a stage.
   */
  use(tool: Tool, pot = 0, plant: Plant = 'sunflower'): Outcome {
    if (this.free) return this.tend(tool, pot, plant);
    const l = this.lesson;
    if (l?.kind !== 'grow' || l.tool !== tool || pot !== 0) return false;
    if (++this.counted < l.count) return 'ok';
    this.guided.stage = stages.indexOf(l.grows);
    return this.next();
  }

  /** A stage card tapped in a name lesson. */
  name(stage: Stage): Outcome {
    const l = this.lesson;
    if (l?.kind !== 'name' || l.answer !== stage) return false;
    return this.next();
  }

  /** Sun or shade for the lesson pot: the flower's own light, asked first. */
  place(light: Light): Outcome {
    const l = this.lesson;
    if (l?.kind !== 'needs' || needs[l.plant].light !== light) return false;
    this.light = light;
    return 'ok';
  }

  /** Wet or dry soil for the lesson pot, once the pot is in its light. */
  water(soil: Soil): Outcome {
    const l = this.lesson;
    if (l?.kind !== 'needs' || !this.light || needs[l.plant].soil !== soil) return false;
    this.soil = soil;
    return this.bloom();
  }

  /** Free play: paint a pot the next color, or with `pattern` its next pattern. */
  paint(pot: number, pattern = false): boolean {
    const p = this.free ? this.shelf[pot] : undefined;
    if (!p) return false;
    if (pattern) p.pattern = patterns[(patterns.indexOf(p.pattern) + 1) % patterns.length];
    else p.paint = paints[(paints.indexOf(p.paint) + 1) % paints.length];
    return true;
  }

  /** Free play: empty every pot, keeping their paint. */
  clear(): void {
    if (this.free) this.shelf = this.shelf.map(p => ({ ...emptyPot(), paint: p.paint, pattern: p.pattern }));
  }

  save(): GreenhouseSave {
    return { step: this.step, pots: this.shelf.map(p => ({ ...p })) };
  }

  private tend(tool: Tool, at: number, plant: Plant): Outcome {
    const pot = this.shelf[at];
    if (!pot) return false;
    if (tool === 'seed') {
      // A fresh seed replaces whatever grew there, so a child can always start again.
      pot.plant = plant;
      pot.stage = 0;
      return 'ok';
    }
    if (!pot.plant || pot.stage >= stages.length - 1) return false;
    pot.stage++;
    return 'ok';
  }

  private bloom(): Outcome {
    this.guided.stage = stages.length - 1;
    return this.next();
  }

  /** On to the next lesson. Light done opens free play; Deeper done opens it again and starts Deeper over. */
  private next(): Outcome {
    this.step++;
    let out: Outcome = 'lesson';
    if (this.step === LIGHT.length) {
      this.free = true;
      out = 'light';
    }
    if (this.step >= LESSONS.length) {
      this.step = LIGHT.length;
      this.free = true;
      out = 'all';
    }
    this.setUp();
    return out;
  }

  /** The lesson pot for the current lesson: Light keeps one sunflower growing; Deeper plants the visitor's flower. */
  private setUp(): void {
    this.counted = 0;
    this.light = this.soil = undefined;
    const l = LESSONS[this.step];
    if (l.kind === 'needs') this.guided = { ...emptyPot(), plant: l.plant, stage: stages.indexOf('bud') };
    else if (l.kind === 'grow') {
      const before = stages.indexOf(l.grows) - 1;
      this.guided = before < 0 ? emptyPot() : { ...emptyPot(), plant: 'sunflower', stage: before };
    } else this.guided = { ...emptyPot(), plant: 'sunflower', stage: stages.length - 1 };
  }
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

function readPot(v: unknown): Pot {
  const pot = emptyPot();
  if (!v || typeof v !== 'object') return pot;
  const o = v as Record<string, unknown>;
  pot.paint = pick(paints, o.paint) ?? 'clay';
  pot.pattern = pick(patterns, o.pattern) ?? 'plain';
  const plant = pick(plants, o.plant);
  if (plant && Number.isInteger(o.stage) && (o.stage as number) >= 0 && (o.stage as number) < stages.length) {
    pot.plant = plant;
    pot.stage = o.stage as number;
  }
  return pot;
}

/** A saved greenhouse, checked and bounded (it comes from localStorage); undefined when there is nothing worth keeping. */
export function readGreenhouse(v: unknown): GreenhouseSave | undefined {
  if (!v || typeof v !== 'object') return;
  const o = v as Record<string, unknown>;
  const step = Number.isInteger(o.step) && (o.step as number) > 0 && (o.step as number) < LESSONS.length ? o.step as number : 0;
  const list = Array.isArray(o.pots) ? o.pots : [];
  const pots = Array.from({ length: POTS }, (_, i) => readPot(list[i]));
  const blank = JSON.stringify(pots) === JSON.stringify(emptyShelf());
  if (!step && blank) return;
  return { step, pots };
}
