/**
 * Errands: little calm jobs on the home map that are not a friend's story
 * (plan `docs/plan/pentatonic-toys-twilight-secret-trails.md` §4.1, PANT-2651).
 *
 * Like stories (`stories.ts`): pure data and maths, no timer, no fail state; the
 * step a child reached is saved with their progress (`Progress.errands`), and
 * the first finish gives one keepsake sticker for the sticker book's "Stories"
 * page. Replays play the errand again without a second sticker.
 *
 * Points are in the painting's own pixels. `tests/unit/errands.test.ts` checks
 * that every spot is on the errand's tile, every node and line exists, and every
 * tap target is at least 64 px.
 */

import type { Pt, TrailNode } from './homeMap';

/**
 * What moves a step on:
 * - `tapSpot`: the child taps one of the errand's spots of the step's kind.
 * - `tapCritter`: the child taps an ambient critter (`AMBIENT_CREATURES`).
 * - `reachNode`: the guide arrives at a trail junction.
 */
export type ErrandTrigger = 'tapSpot' | 'tapCritter' | 'reachNode';

export const ERRAND_TRIGGERS: readonly ErrandTrigger[] = ['tapSpot', 'tapCritter', 'reachNode'];

export type ErrandId = 'tea-picnic' | 'lantern-shortcut' | 'firefly-lantern';

/** A thing the errand puts on the map. Several spots may share a `kind` (three fireflies, any order). */
export interface ErrandSpot {
  id: string;
  kind: string;
  at: Pt;
  /** Tap target size in screen pixels (at least 64). */
  touch: number;
  /** Texture key for the spot's picture (the scene falls back when it isn't painted yet). */
  art: string;
  /** Hidden until this many steps are done. */
  hiddenUntilStep?: number;
}

export interface ErrandStep {
  trigger: ErrandTrigger;
  /** The spot kind tapped (`tapSpot`) or the critter id (`tapCritter`). */
  spot?: string;
  /** The junction reached (`reachNode`). */
  node?: TrailNode;
  /** The guide's line when the step is done (8 words or fewer). */
  line?: string;
  /** Only counts while the map is in dusk (twilight at or above `ERRAND_DUSK`). */
  needsDusk?: boolean;
}

export interface Errand {
  id: ErrandId;
  /** The world tile the whole errand is played on. */
  tile: { col: number; row: number };
  spots: readonly ErrandSpot[];
  steps: readonly ErrandStep[];
  /** The keepsake sticker earned at the end: a texture key. */
  keepsake: string;
  /** Trail edges the finish opens (secret trails, later errands). */
  unlocksEdges?: readonly (readonly [TrailNode, TrailNode])[];
}

/** How dark the dial must be before dusk errands show (plan §3.4). */
export const ERRAND_DUSK = 0.8;

/** How long the map waits, with nothing tapped, before a hint ring breathes on the next spot. */
export const ERRAND_HINT_MS = 8_000;

/**
 * The Firefly Lantern Walk (plan §3.4): at dusk a hedgehog with an unlit lantern
 * waits on the plaza. Three fireflies bob nearby; each one tapped drifts into
 * the lantern. With the lantern lit, the hedgehog and the guide walk everyone
 * to sleep and the guide says goodnight.
 */
export const FIREFLY_ERRAND: Errand = {
  id: 'firefly-lantern',
  tile: { col: 0, row: 0 },
  spots: [
    { id: 'hedgehog', kind: 'hedgehog', at: { x: 800, y: 575 }, touch: 96, art: 'lantern.critter.hedgehog' },
    { id: 'firefly-a', kind: 'firefly', at: { x: 835, y: 430 }, touch: 72, art: 'lantern.fx.firefly' },
    { id: 'firefly-b', kind: 'firefly', at: { x: 650, y: 630 }, touch: 72, art: 'lantern.fx.firefly' },
    { id: 'firefly-c', kind: 'firefly', at: { x: 905, y: 525 }, touch: 72, art: 'lantern.fx.firefly' },
  ],
  steps: [
    { trigger: 'tapSpot', spot: 'firefly', needsDusk: true },
    { trigger: 'tapSpot', spot: 'firefly', needsDusk: true },
    { trigger: 'tapSpot', spot: 'firefly', needsDusk: true, line: 'lantern.dusk.lit' },
    { trigger: 'tapSpot', spot: 'hedgehog', needsDusk: true, line: 'lantern.dusk.goodnight' },
  ],
  keepsake: 'lantern.sticker.firefly-lantern',
};

/** How bright the hedgehog's lantern is with `stepsDone` steps done: 0.3, 0.6, then fully lit. */
export function lanternGlow(stepsDone: number): number {
  return stepsDone <= 0 ? 0.12 : stepsDone === 1 ? 0.3 : stepsDone === 2 ? 0.6 : 1;
}

/** Every errand, in the order a child meets them. */
export const ERRANDS: readonly Errand[] = [FIREFLY_ERRAND];

export const ERRAND_IDS: readonly string[] = ERRANDS.map((e) => e.id);

/** Every line an errand says, for the line catalog check. */
export const ERRAND_LINES: readonly string[] = ERRANDS.flatMap((e) => e.steps.flatMap((s) => (s.line ? [s.line] : [])));

export function isErrandId(id: string): id is ErrandId {
  return ERRAND_IDS.includes(id);
}

export function findErrand(id: string): Errand | undefined {
  return ERRANDS.find((e) => e.id === id);
}

/** How far a child got in an errand: steps done in the current play, and whether it was ever finished. */
export interface ErrandProgress {
  step: number;
  done: boolean;
}

/** The step waiting for the child, or undefined when this play is finished. */
export function nextErrandStep(errand: Errand, p: ErrandProgress | undefined): ErrandStep | undefined {
  return errand.steps[p?.step ?? 0];
}

/** Whether a tap or arrival moves the waiting step on. `dusk` is the dial's twilight level now. */
export function errandStepDone(step: ErrandStep, event: { trigger: ErrandTrigger; spot?: string; node?: TrailNode; dusk: number }): boolean {
  if (step.needsDusk && event.dusk < ERRAND_DUSK) return false;
  if (event.trigger !== step.trigger) return false;
  if (step.trigger === 'reachNode') return event.node === step.node;
  return event.spot === step.spot;
}

/** The save hook: `id:step` per errand, `:done` once finished, space separated. */
export function errandsMark(all: Record<string, ErrandProgress> | undefined): string {
  return ERRAND_IDS.filter((id) => all?.[id])
    .map((id) => {
      const p = all![id]!;
      return p.done && p.step >= findErrand(id)!.steps.length ? `${id}:done` : `${id}:${p.step}${p.done ? ':done' : ''}`;
    })
    .join(' ');
}
