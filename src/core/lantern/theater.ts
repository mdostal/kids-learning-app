/**
 * The Shadow Puppet & Storybook Theater (PANT-2841): the rules of the puppet stage, without
 * the DOM. Guided Light names the parts of a story (setting, character, prop), puts story
 * cards in order (beginning, middle, end) and plays with shadow size (closer to the lamp is
 * bigger); Guided Deeper directs two three-beat fables, matching the backdrop to the weather
 * and the prop to the feeling; free play keeps its own stage and one recorded show.
 */
export const backdrops = ['sunny', 'rainy', 'snowy', 'night'] as const;
export type Backdrop = typeof backdrops[number];
export const actors = ['bunny', 'fox', 'bear', 'owl'] as const;
export type Actor = typeof actors[number];
export const props = ['balloon', 'hanky', 'lantern', 'blanket'] as const;
export type Prop = typeof props[number];
export const feelings = ['happy', 'sad', 'scared', 'sleepy'] as const;
export type Feeling = typeof feelings[number];
/** The prop that shows each feeling: a balloon for happy, a hanky for sad, a lantern for scared, a blanket for sleepy. */
export const FEELING_PROP: Record<Feeling, Prop> = { happy: 'balloon', sad: 'hanky', scared: 'lantern', sleepy: 'blanket' };
export const curtains = ['red', 'blue', 'gold'] as const;
export type Curtain = typeof curtains[number];
export const spotlights = ['warm', 'pink', 'blue', 'green'] as const;
export type Spotlight = typeof spotlights[number];
export const effects = ['drum', 'whoosh', 'giggle', 'toot', 'bell'] as const;
export type Effect = typeof effects[number];
export const parts = ['setting', 'character', 'prop'] as const;
export type Part = typeof parts[number];
/** Places on the stage: left, middle, right. */
export const PLACES = 3;
/** Silly voice lines each actor can say. */
export const SILLY = 3;
/** The shadow puppet's steps from the sheet (0) to right by the lamp (NEAR). */
export const NEAR = 3;
/** A recorded show keeps at most this many cues. */
export const MAX_CUES = 40;

export interface Role { actor: Actor; prop?: Prop }
export interface Stage {
  curtain: Curtain;
  open: boolean;
  /** Null while a guided fable waits for its first backdrop. */
  backdrop: Backdrop | null;
  spot: Spotlight;
  cast: (Role | null)[];
}

/** One thing that happens in a recorded show. */
export type Cue =
  | { kind: 'curtain'; open: boolean }
  | { kind: 'drape'; curtain: Curtain }
  | { kind: 'backdrop'; backdrop: Backdrop }
  | { kind: 'spot'; spot: Spotlight }
  | { kind: 'actor'; place: number; actor: Actor | null }
  | { kind: 'prop'; place: number; prop: Prop }
  | { kind: 'effect'; effect: Effect }
  | { kind: 'say'; place: number; line: number }
  | { kind: 'clap' };

export interface Show { start: Stage; cues: Cue[] }

/** Picture cards for the beginning, middle and end of a tiny story. */
export const STORIES: readonly (readonly [string, string, string])[] = [['🌱', '🌿', '🌻'], ['🥚', '🐣', '🐥']];
/** How the story cards lie on the table: card i shows beat SHOWN[i]. */
export const SHOWN = [2, 0, 1] as const;

export interface Beat { weather: Backdrop; feeling: Feeling }
export interface Fable { id: 'pip' | 'bramble'; actor: Actor; beats: [Beat, Beat, Beat] }
/** Original fables: Pip's balloon floats off in the rain and Owl brings it back; Bramble is lost in the snow and finds home at sunrise. */
export const fables: readonly Fable[] = [
  { id: 'pip', actor: 'bunny', beats: [{ weather: 'sunny', feeling: 'happy' }, { weather: 'rainy', feeling: 'sad' }, { weather: 'night', feeling: 'sleepy' }] },
  { id: 'bramble', actor: 'bear', beats: [{ weather: 'snowy', feeling: 'scared' }, { weather: 'night', feeling: 'sad' }, { weather: 'sunny', feeling: 'happy' }] },
];

export type Goal =
  | { kind: 'part'; part: Part }
  | { kind: 'beat'; story: number; beat: number }
  | { kind: 'shadow'; size: 'big' | 'small' }
  | { kind: 'backdrop'; beat: number; backdrop: Backdrop }
  | { kind: 'prop'; beat: number; place: number; prop: Prop };

export interface Lesson {
  id: 'words' | 'order' | 'shadow' | 'pip' | 'bramble';
  stage: () => Stage;
  goals: Goal[];
}

/** The place a fable's actor stands: the middle. */
export const MIDDLE = 1;

export function bare(): Stage {
  return { curtain: 'red', open: true, backdrop: 'sunny', spot: 'warm', cast: Array<Role | null>(PLACES).fill(null) };
}

const withCast = (backdrop: Backdrop | null, role: Role): Stage => {
  const stage = bare();
  stage.backdrop = backdrop;
  stage.cast[MIDDLE] = role;
  return stage;
};

const fableLesson = (fable: Fable): Lesson => ({
  id: fable.id,
  stage: () => withCast(null, { actor: fable.actor }),
  goals: fable.beats.flatMap((b, beat): Goal[] => [
    { kind: 'backdrop', beat, backdrop: b.weather },
    { kind: 'prop', beat, place: MIDDLE, prop: FEELING_PROP[b.feeling] },
  ]),
});

export const lessons: readonly Lesson[] = [
  {
    id: 'words',
    stage: () => withCast('sunny', { actor: 'bunny', prop: 'balloon' }),
    goals: parts.map(part => ({ kind: 'part', part })),
  },
  {
    id: 'order',
    stage: bare,
    goals: STORIES.flatMap((_, story) => [0, 1, 2].map((beat): Goal => ({ kind: 'beat', story, beat }))),
  },
  {
    id: 'shadow',
    stage: () => ({ ...bare(), backdrop: 'night' }),
    goals: [{ kind: 'shadow', size: 'big' }, { kind: 'shadow', size: 'small' }],
  },
  ...fables.map(fableLesson),
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 3;

/** How big the shadow is with the puppet `near` steps from the sheet: closer to the lamp is bigger. */
export function shadowScale(near: number): number {
  return 1 + near * 0.5;
}

/** The fable a goal belongs to, if any. */
export function fableOf(lesson: Lesson | undefined): Fable | undefined {
  return fables.find(f => f.id === lesson?.id);
}

/** A stage after one cue. Never changes the stage it is given. */
export function apply(stage: Stage, cue: Cue): Stage {
  const next = copyStage(stage);
  if (cue.kind === 'curtain') next.open = cue.open;
  else if (cue.kind === 'drape') next.curtain = cue.curtain;
  else if (cue.kind === 'backdrop') next.backdrop = cue.backdrop;
  else if (cue.kind === 'spot') next.spot = cue.spot;
  else if (cue.kind === 'actor') next.cast[cue.place] = cue.actor ? { actor: cue.actor } : null;
  else if (cue.kind === 'prop') {
    const role = next.cast[cue.place];
    if (role) role.prop = cue.prop;
  }
  return next;
}

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface TheaterSave { step: number; stage?: Stage; show?: Show }

export class TheaterStudio {
  free = false;
  step = 0;
  /** The shadow puppet's steps from the sheet. */
  near = 1;
  /** Beats of the current story card lesson already laid in order. */
  laid: number[] = [];
  recording = false;
  show?: Show;
  private goalAt = 0;
  /** The last silly line each place said. */
  private said: number[] = [];
  private guided: Stage;
  private sandbox: Stage;

  constructor(saved?: TheaterSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = lessons[this.step].stage();
    this.sandbox = readStage(saved?.stage) ?? bare();
    this.show = readShow(saved?.show);
  }

  get stage(): Stage { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }

  /** Switch between the guided lesson and free play. Leaving free play stops recording. */
  toggle(): void {
    this.free = !this.free;
    this.recording = false;
  }

  /** Tap a part of the stage: the backdrop (setting), an actor (character) or an actor's prop. */
  tapPart(part: Part, place = MIDDLE): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'part' || goal.part !== part) return false;
    const role = this.guided.cast[place];
    if (part !== 'setting' && (!role || (part === 'prop' && !role.prop))) return false;
    return this.advance();
  }

  /** Tap story card i (as it lies on the table). Only the next beat in order counts. */
  card(i: number): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'beat' || !inRange(i, SHOWN.length) || SHOWN[i] !== goal.beat) return false;
    this.laid = goal.beat === 2 ? [] : [...this.laid, goal.beat];
    return this.advance();
  }

  /** Slide the shadow puppet one step toward the lamp (+1) or the sheet (-1). */
  slide(by: 1 | -1): Outcome {
    const goal = this.goal;
    if (goal?.kind !== 'shadow') return false;
    const near = Math.max(0, Math.min(NEAR, this.near + by));
    if (near === this.near) return false;
    this.near = near;
    return near === (goal.size === 'big' ? NEAR : 0) ? this.advance() : 'ok';
  }

  /** Choose a backdrop: in a fable it must match the beat's weather; in free play it changes the stage. */
  backdrop(backdrop: Backdrop): Outcome {
    if (this.free) return this.cue({ kind: 'backdrop', backdrop });
    const goal = this.goal;
    if (goal?.kind !== 'backdrop' || goal.backdrop !== backdrop) return false;
    this.guided.backdrop = backdrop;
    return this.advance();
  }

  /**
   * Choose a prop. In a fable it goes straight to the actor if it shows the feeling, so a
   * little child never has to aim twice; in free play it goes to the actor at `place`.
   */
  prop(prop: Prop, place = MIDDLE): Outcome {
    if (this.free) return inRange(place, PLACES) && this.sandbox.cast[place] ? this.cue({ kind: 'prop', place, prop }) : false;
    const goal = this.goal;
    if (goal?.kind !== 'prop' || goal.prop !== prop) return false;
    const role = this.guided.cast[goal.place];
    if (role) role.prop = prop;
    return this.advance();
  }

  /** Put an actor in a place, or null to take it off (free play). */
  cast(place: number, actor: Actor | null): Outcome {
    if (!this.free || !inRange(place, PLACES)) return false;
    if (!actor && !this.sandbox.cast[place]) return false;
    return this.cue({ kind: 'actor', place, actor });
  }

  /** Pull the curtains open or closed (free play). */
  pull(): Outcome { return this.free ? this.cue({ kind: 'curtain', open: !this.sandbox.open }) : false; }
  /** Hang the next velvet curtain color (free play). */
  drape(): Outcome { return this.free ? this.cue({ kind: 'drape', curtain: after(curtains, this.sandbox.curtain) }) : false; }
  /** Turn the spotlight to its next color (free play). */
  light(): Outcome { return this.free ? this.cue({ kind: 'spot', spot: after(spotlights, this.sandbox.spot) }) : false; }
  effect(effect: Effect): Outcome { return this.free ? this.cue({ kind: 'effect', effect }) : false; }
  clap(): Outcome { return this.free ? this.cue({ kind: 'clap' }) : false; }

  /** The silly line an actor says when tapped in free play: each tap says the next one. Undefined for an empty place. */
  silly(place: number): number | undefined {
    if (!this.free || !inRange(place, PLACES) || !this.sandbox.cast[place]) return undefined;
    const line = this.said[place] = ((this.said[place] ?? -1) + 1) % SILLY;
    this.cue({ kind: 'say', place, line });
    return line;
  }

  /** Start recording a new show from the stage as it is, or stop. Free play only. */
  record(): boolean {
    if (!this.free) return false;
    if (this.recording) this.recording = false;
    else {
      this.show = { start: copyStage(this.sandbox), cues: [] };
      this.recording = true;
    }
    return true;
  }

  /** The recorded show as frames: the stage after each cue, and the cue to play with it. */
  frames(): { stage: Stage; cue: Cue }[] {
    if (!this.show) return [];
    let stage = this.show.start;
    return this.show.cues.map(cue => ({ stage: (stage = apply(stage, cue)), cue }));
  }

  /** A fresh stage (free play). The recorded show is kept. */
  clear(): void {
    if (!this.free) return;
    this.sandbox = bare();
    this.recording = false;
  }

  save(): TheaterSave {
    const save: TheaterSave = { step: this.step, stage: copyStage(this.sandbox) };
    if (this.show) save.show = readShow(this.show);
    return save;
  }

  private cue(cue: Cue): Outcome {
    this.sandbox = apply(this.sandbox, cue);
    if (this.recording && this.show) {
      this.show.cues.push(cue);
      if (this.show.cues.length >= MAX_CUES) this.recording = false;
    }
    return 'ok';
  }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.near = 1;
    this.laid = [];
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].stage();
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

function after<T>(list: readonly T[], v: T): T {
  return list[(list.indexOf(v) + 1) % list.length];
}

function inRange(i: unknown, n: number): i is number {
  return Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

function copyStage(s: Stage): Stage {
  return { ...s, cast: s.cast.map(r => (r ? { ...r } : null)) };
}

function readRole(v: unknown): Role | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const actor = pick(actors, o.actor);
  if (!actor) return null;
  const prop = pick(props, o.prop);
  return prop ? { actor, prop } : { actor };
}

/** A saved stage, checked (it comes from localStorage). Also deep-copies a live one. */
export function readStage(v: unknown): Stage | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const cast = Array.isArray(o.cast) ? o.cast : [];
  return {
    curtain: pick(curtains, o.curtain) ?? 'red',
    open: o.open !== false,
    backdrop: pick(backdrops, o.backdrop) ?? 'sunny',
    spot: pick(spotlights, o.spot) ?? 'warm',
    cast: Array.from({ length: PLACES }, (_, i) => readRole(cast[i])),
  };
}

function readCue(v: unknown): Cue | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  switch (o.kind) {
    case 'curtain': return typeof o.open === 'boolean' ? { kind: 'curtain', open: o.open } : undefined;
    case 'drape': { const curtain = pick(curtains, o.curtain); return curtain && { kind: 'drape', curtain }; }
    case 'backdrop': { const backdrop = pick(backdrops, o.backdrop); return backdrop && { kind: 'backdrop', backdrop }; }
    case 'spot': { const spot = pick(spotlights, o.spot); return spot && { kind: 'spot', spot }; }
    case 'actor': {
      if (!inRange(o.place, PLACES)) return undefined;
      const actor = o.actor === null ? null : pick(actors, o.actor);
      return actor === undefined ? undefined : { kind: 'actor', place: o.place, actor };
    }
    case 'prop': { const prop = pick(props, o.prop); return prop && inRange(o.place, PLACES) ? { kind: 'prop', place: o.place, prop } : undefined; }
    case 'effect': { const effect = pick(effects, o.effect); return effect && { kind: 'effect', effect }; }
    case 'say': return inRange(o.place, PLACES) && inRange(o.line, SILLY) ? { kind: 'say', place: o.place, line: o.line } : undefined;
    case 'clap': return { kind: 'clap' };
    default: return undefined;
  }
}

/** A saved show, checked and bounded to MAX_CUES cues. */
export function readShow(v: unknown): Show | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const start = readStage(o.start);
  if (!start || !Array.isArray(o.cues)) return undefined;
  const cues = o.cues.slice(0, MAX_CUES).map(readCue).filter((c): c is Cue => !!c);
  return { start, cues };
}

const isBare = (s: Stage) => JSON.stringify(s) === JSON.stringify(bare());

/** A saved studio, checked and bounded. Undefined when there is nothing worth keeping. */
export function readTheater(v: unknown): TheaterSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const stage = readStage(o.stage);
  const show = readShow(o.show);
  const save: TheaterSave = { step };
  if (stage && !isBare(stage)) save.stage = stage;
  if (show?.cues.length) save.show = show;
  return step || save.stage || save.show ? save : undefined;
}
