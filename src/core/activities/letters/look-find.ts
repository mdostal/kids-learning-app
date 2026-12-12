/**
 * SP-24 Look and find (Sprout Patch): one busy painted meadow holds many
 * small things. Nubbin names one ("Can you find the ladybug?"); the child
 * taps it, it pops and joins the picture checklist in the corner. A wrong
 * tap is a gentle hint, never a loss. No timer.
 *
 * L1: four things, each said again on a wrong tap. L2: six things, voice
 * only. L3: eight things, including things that look alike (two bugs, two
 * clouds). Never the same thing asked twice in a row.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { levelFor } from './words';

/** One findable thing: its name (spoken as words.<name>) and its picture (a docs/art texture key). */
export interface LookThing {
  name: string;
  picture: string;
}

/** Everything the meadow can hold. The two bugs and the two clouds are L3's look-alikes. */
export const LOOK_THINGS: readonly LookThing[] = [
  { name: 'ladybug', picture: 'ladybug' },
  { name: 'bee', picture: 'bee' },
  { name: 'butterfly', picture: 'butterfly' },
  { name: 'snail', picture: 'snail' },
  { name: 'flower', picture: 'flower' },
  { name: 'leaf', picture: 'leaf' },
  { name: 'kite', picture: 'kite' },
  { name: 'cloud', picture: 'look-cloud' },
  { name: 'rain-cloud', picture: 'look-rain-cloud' },
];

/** Things that look alike: asking for one always puts its partner in the meadow too (L3). */
export const LOOK_ALIKE_THINGS: Readonly<Record<string, string>> = {
  ladybug: 'bee',
  bee: 'ladybug',
  cloud: 'rain-cloud',
  'rain-cloud': 'cloud',
};

/** One thing in the meadow: what it is, where it lies, and whether it is found. */
export interface LookFind {
  id: number;
  thing: LookThing;
  found: boolean;
}

export class LookFindGame extends Activity {
  readonly config: ReturnType<typeof levelFor<'look-find'>>;
  /** Everything in the meadow, in the order shown. */
  readonly finds: LookFind[];
  /** The asks, in order: indexes into finds, never the same one twice in a row. */
  readonly asks: number[];
  ask = 0;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('look-find', mode, level));
    const pool = shuffle(rng, LOOK_THINGS);
    const picked: LookThing[] = [];
    if (c.lookAlikes) {
      // One bug pair and the cloud pair, so look-alikes really show up.
      for (const first of ['ladybug', 'cloud']) {
        const a = LOOK_THINGS.find((t) => t.name === first)!;
        const b = LOOK_THINGS.find((t) => t.name === LOOK_ALIKE_THINGS[first])!;
        picked.push(a, b);
      }
    }
    const partners = new Set(Object.keys(LOOK_ALIKE_THINGS));
    for (const t of pool) {
      if (picked.length >= c.things) break;
      // Without look-alikes, only one of each pair is in the meadow, so no two things look alike.
      if (!c.lookAlikes && partners.has(t.name) && picked.some((p) => LOOK_ALIKE_THINGS[p.name] === t.name)) continue;
      if (!picked.includes(t)) picked.push(t);
    }
    this.finds = shuffle(rng, picked)
      .slice(0, c.things)
      .map((thing, id) => ({ id, thing, found: false }));
    // Every thing is asked for once; shuffled, so no order is ever the same,
    // and no thing can be asked twice in a row (each appears once).
    this.asks = shuffle(
      rng,
      this.finds.map((f) => f.id),
    );
  }

  /** The thing Nubbin is asking for right now (undefined once all are found). */
  get wanted(): LookFind | undefined {
    const id = this.asks[this.ask];
    return id === undefined ? undefined : this.finds[id];
  }

  /** How many things are found so far (the checklist). */
  get foundCount(): number {
    return this.finds.filter((f) => f.found).length;
  }

  /** A tap on thing `id`: right when it is the one asked for; anything else is a hint. */
  tap(id: number): Outcome {
    const f = this.finds[id];
    const want = this.wanted;
    if (this.done || !f || !want || f.found) return IGNORED;
    if (f !== want) return this.wrong();
    f.found = true;
    this.ask++;
    const done = this.ask >= this.asks.length;
    return this.right(done, done);
  }
}