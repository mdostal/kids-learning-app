/**
 * The Sky Deck Weather Conductor (PANT-2844): the rules for conducting a gentle sky show,
 * without the DOM. Guided Light names the sky words and shows cause and effect (sun and rain
 * make a rainbow), Guided Deeper conducts the four seasons and matches warm and cool palettes
 * to a mood, and free play keeps its own painted sky.
 */
export const weathers = ['sun', 'cumulus', 'drizzle', 'flurry', 'breeze', 'aurora'] as const;
export type Weather = typeof weathers[number];
/** Weather that is simply on or off; the aurora is its painted ribbons instead. */
export type Toggle = Exclude<Weather, 'aurora'>;
export const toggles = weathers.filter((w): w is Toggle => w !== 'aurora');
export const warmPalettes = ['sunset', 'peach'] as const;
export const coolPalettes = ['sea', 'frost'] as const;
export const palettes = [...warmPalettes, ...coolPalettes] as const;
export type Palette = typeof palettes[number];
export type Mood = 'warm' | 'cool';
export const shapes = ['puff', 'heart', 'bunny'] as const;
export type CloudShape = typeof shapes[number];
export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = typeof seasons[number];
/** The aurora holds at most this many ribbons; a new one lets the oldest fade. */
export const RIBBONS = 3;
/** The sky holds at most this many lantern-sparks; a new one lets the oldest go. */
export const SPARKS = 12;
/** Sparks chime up a pentatonic scale from the bottom of the sky to the top (C D E G A C). */
export const NOTES = [523, 587, 659, 784, 880, 1047] as const;

/** A lantern-spark, placed in percent of the sky (0 left/top to 100 right/bottom). */
export interface Spark { x: number; y: number }

export interface Sky {
  on: Toggle[];
  ribbons: Palette[];
  shape: CloudShape;
  sparks: Spark[];
}

export type Goal =
  | { kind: 'word'; weather: Weather }
  | { kind: 'cause'; weather: Toggle }
  | { kind: 'season'; season: Season; weather: Toggle }
  | { kind: 'mood'; mood: Mood };

export interface Lesson {
  id: 'words' | 'causes' | 'seasons' | 'moods';
  sky: () => Sky;
  goals: Goal[];
}

/** Which weather each season brings in the seasons lesson. */
export const SEASON_WEATHER: Record<Season, Toggle> = { spring: 'drizzle', summer: 'sun', autumn: 'breeze', winter: 'flurry' };

export function moodOf(palette: Palette): Mood {
  return (warmPalettes as readonly string[]).includes(palette) ? 'warm' : 'cool';
}

export function clearSky(): Sky {
  return { on: [], ribbons: [], shape: 'puff', sparks: [] };
}

/** Sun and rain together make a rainbow. */
export function rainbow(sky: Sky): boolean {
  return sky.on.includes('sun') && sky.on.includes('drizzle');
}

/** The note a spark chimes: higher in the sky, higher the note. */
export function noteOf(spark: Spark): number {
  const band = Math.floor(((100 - spark.y) / 100) * NOTES.length);
  return NOTES[Math.min(NOTES.length - 1, Math.max(0, band))];
}

const sky = (on: Toggle[] = []): Sky => ({ ...clearSky(), on });

export const lessons: readonly Lesson[] = [
  {
    id: 'words',
    sky: () => sky(),
    goals: (['cumulus', 'drizzle', 'flurry', 'breeze', 'aurora', 'sun'] as const).map((weather): Goal => ({ kind: 'word', weather })),
  },
  {
    // Rain is already falling: the sun makes a rainbow, a breeze moves the cloud, cold makes snow.
    id: 'causes',
    sky: () => sky(['cumulus', 'drizzle']),
    goals: (['sun', 'breeze', 'flurry'] as const).map((weather): Goal => ({ kind: 'cause', weather })),
  },
  {
    id: 'seasons',
    sky: () => sky(),
    goals: seasons.map((season): Goal => ({ kind: 'season', season, weather: SEASON_WEATHER[season] })),
  },
  {
    id: 'moods',
    sky: () => sky(['cumulus']),
    goals: (['warm', 'cool', 'cool', 'warm'] as const).map((mood): Goal => ({ kind: 'mood', mood })),
  },
];
/** Lessons before this index are Guided Light; finishing them opens free play. */
export const LIGHT = 2;

/** What an action did: nothing, a step, a finished lesson, the end of Light, or the end of every lesson. */
export type Outcome = false | 'ok' | 'lesson' | 'light' | 'all';

export interface WeatherSave { step: number; sky?: Sky }

export class WeatherConductor {
  free = false;
  step = 0;
  private goalAt = 0;
  private guided: Sky;
  private sandbox: Sky;

  constructor(saved?: WeatherSave) {
    this.step = saved && inRange(saved.step, lessons.length) ? saved.step : 0;
    this.guided = lessons[this.step].sky();
    this.sandbox = readSky(saved?.sky) ?? clearSky();
  }

  get sky(): Sky { return this.free ? this.sandbox : this.guided; }
  get lesson(): Lesson | undefined { return this.free ? undefined : lessons[this.step]; }
  get goal(): Goal | undefined { return this.lesson?.goals[this.goalAt]; }

  /** Switch between the guided lesson and free play. */
  toggle(): void { this.free = !this.free; }

  /**
   * Tap a weather. In a lesson it answers the cue (a wrong one does nothing); in free play
   * it turns that weather on or off, and the aurora paints or fades its ribbons.
   */
  weather(w: Weather): Outcome {
    if (this.free) {
      if (w === 'aurora') this.sandbox.ribbons = this.sandbox.ribbons.length ? [] : ['sea'];
      else flip(this.sandbox, w);
      return 'ok';
    }
    const goal = this.goal;
    if (!goal || goal.kind === 'mood' || goal.weather !== w) return false;
    if (goal.kind === 'season') this.guided = sky([goal.weather]);
    else if (w === 'aurora') this.guided.ribbons = ['sea', 'frost'];
    else if (!this.guided.on.includes(w)) this.guided.on.push(w);
    return this.advance();
  }

  /** Paint an aurora ribbon. In the moods lesson the palette must suit the mood. */
  paint(p: Palette): Outcome {
    if (this.free) {
      this.sandbox.ribbons = [...this.sandbox.ribbons, p].slice(-RIBBONS);
      return 'ok';
    }
    const goal = this.goal;
    if (goal?.kind !== 'mood' || moodOf(p) !== goal.mood) return false;
    this.guided.ribbons = [p];
    return this.advance();
  }

  /** Shape the cloud (free play); the cloud comes out if it was hiding. */
  shape(s: CloudShape): Outcome {
    if (!this.free) return false;
    this.sandbox.shape = s;
    if (!this.sandbox.on.includes('cumulus')) this.sandbox.on.push('cumulus');
    return 'ok';
  }

  /** Hang a lantern-spark in the sky (free play). Gives back the note it chimes, or false. */
  spark(x: number, y: number): number | false {
    if (!this.free || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const spark = { x: clamp(x), y: clamp(y) };
    this.sandbox.sparks = [...this.sandbox.sparks, spark].slice(-SPARKS);
    return noteOf(spark);
  }

  /** A fresh, clear sky (free play). */
  clear(): void {
    if (this.free) this.sandbox = clearSky();
  }

  save(): WeatherSave { return { step: this.step, sky: readSky(this.sandbox) }; }

  private advance(): Outcome {
    const lesson = lessons[this.step];
    if (++this.goalAt < lesson.goals.length) return 'ok';
    this.goalAt = 0;
    this.step = (this.step + 1) % lessons.length;
    this.guided = lessons[this.step].sky();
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

function flip(s: Sky, w: Toggle): void {
  s.on = s.on.includes(w) ? s.on.filter(x => x !== w) : [...s.on, w];
}

function clamp(v: number): number {
  return Math.round(Math.min(100, Math.max(0, v)));
}

function inRange(i: unknown, n: number): i is number {
  return Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
}

function pick<T extends string>(list: readonly T[], v: unknown): T | undefined {
  return list.find(x => x === v);
}

/** A saved sky, checked and bounded (it comes from localStorage). Also deep-copies a live one. */
export function readSky(v: unknown): Sky | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const list = (a: unknown) => (Array.isArray(a) ? a : []);
  const on = toggles.filter(w => list(o.on).includes(w));
  const ribbons = list(o.ribbons).map(p => pick(palettes, p)).filter((p): p is Palette => !!p).slice(-RIBBONS);
  const sparks = list(o.sparks)
    .filter((s): s is Spark => !!s && typeof s === 'object' && Number.isFinite((s as Spark).x) && Number.isFinite((s as Spark).y))
    .map(s => ({ x: clamp(s.x), y: clamp(s.y) }))
    .slice(-SPARKS);
  return { on, ribbons, shape: pick(shapes, o.shape) ?? 'puff', sparks };
}

function blank(s: Sky): boolean {
  return !s.on.length && !s.ribbons.length && !s.sparks.length && s.shape === 'puff';
}

/** A saved conductor, checked and bounded. Undefined when there is nothing worth keeping. */
export function readWeatherSave(v: unknown): WeatherSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const step = inRange(o.step, lessons.length) ? o.step : 0;
  const s = readSky(o.sky);
  const save: WeatherSave = { step };
  if (s && !blank(s)) save.sky = s;
  return step || save.sky ? save : undefined;
}
