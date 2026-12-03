/**
 * The walk-and-collect rules (plan section 4), shared by every collection
 * activity: items lie around a field, the child taps one, Nubbin walks over
 * and it goes into a basket. A picture checklist (the bins) shows what is left.
 *
 * Two styles:
 * - **in turn**: the bins fill one after another. Only an item of the current
 *   bin's kind is right; anything else stays where it is and gets a hint
 *   (never into the basket). A bin that is full takes no more.
 * - **sort**: tap any item to pick it up, then tap the basket it belongs in.
 *   The wrong basket gets a hint and Nubbin keeps holding the item.
 *
 * An item can be worth more than one (a pair of pinecones counts two).
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, type Outcome, type Rng } from '../rules';
import { pickSpots, type FieldPoint } from './daily';

export type CollectStyle = 'in-turn' | 'sort';

export interface FindSetup<K extends string> {
  kind: K;
  /** How much it counts (default 1). */
  value?: number;
  /** Partly hidden behind something (it is drawn peeking out). */
  peek?: boolean;
  /** Which picture of its kind to draw (an apple or a banana are both fruit). */
  look?: number;
  /** A fixed place in the field (all finds or none; the tide pools place their own creatures). */
  at?: FieldPoint;
}

export interface Find<K extends string> {
  id: number;
  kind: K;
  value: number;
  peek: boolean;
  look: number;
  at: FieldPoint;
}

export interface Bin<K extends string> {
  kind: K;
  need: number;
  got: number;
}

export interface CollectSetup<K extends string> {
  style: CollectStyle;
  finds: FindSetup<K>[];
  bins: { kind: K; need: number }[];
}

export class CollectGame<K extends string> extends Activity {
  readonly style: CollectStyle;
  readonly finds: Find<K>[];
  readonly bins: Bin<K>[];
  /** In turn: the bin being filled now. */
  binIndex = 0;
  /** Sort: the item Nubbin is holding. */
  held: Find<K> | null = null;
  private readonly taken = new Set<number>();

  /** `rng` places the items (pass today's dailyRng so the spots change each day). */
  constructor(mode: Mode, setup: CollectSetup<K>, rng: Rng) {
    super(mode);
    this.style = setup.style;
    this.bins = setup.bins.map((b) => ({ ...b, got: 0 }));
    for (const b of this.bins) {
      const supply = setup.finds.filter((f) => f.kind === b.kind).reduce((n, f) => n + (f.value ?? 1), 0);
      if (supply < b.need) throw new Error(`not enough ${b.kind} to fill its bin (${supply} < ${b.need})`);
    }
    const placed = setup.finds.every((f) => f.at);
    const spots = placed ? setup.finds.map((f) => f.at as FieldPoint) : pickSpots(rng, setup.finds.length);
    this.finds = setup.finds.map((f, id) => ({ id, kind: f.kind, value: f.value ?? 1, peek: f.peek ?? false, look: f.look ?? 0, at: spots[id] }));
  }

  /** In turn: the bin being filled now (undefined once all are full). */
  get bin(): Bin<K> | undefined {
    return this.style === 'in-turn' ? this.bins[this.binIndex] : undefined;
  }

  isTaken(id: number): boolean {
    return this.taken.has(id);
  }

  /** Items still lying in the field. */
  get left(): Find<K>[] {
    return this.finds.filter((f) => !this.taken.has(f.id) && f !== this.held);
  }

  /**
   * In turn: the child tapped an item. Right puts it in the current bin;
   * a bin that fills ends the round, the last bin the activity.
   */
  collect(id: number): Outcome {
    const f = this.finds[id];
    const bin = this.bin;
    if (this.done || this.style !== 'in-turn' || !f || !bin || this.taken.has(id)) return IGNORED;
    if (f.kind !== bin.kind || bin.got + f.value > bin.need) return this.wrong();
    this.taken.add(id);
    bin.got += f.value;
    const full = bin.got >= bin.need;
    if (full) this.binIndex++;
    return this.right(full, this.binIndex >= this.bins.length);
  }

  /** Sort: pick an item up (a held one goes back to its spot). Returns false if it can't be picked. */
  pick(id: number): boolean {
    const f = this.finds[id];
    if (this.done || this.style !== 'sort' || !f || this.taken.has(id)) return false;
    this.held = f;
    return true;
  }

  /** Sort: drop the held item in a bin. The right bin keeps it; the wrong one gets a hint and Nubbin keeps holding it. */
  drop(binIndex: number): Outcome {
    const f = this.held;
    const bin = this.bins[binIndex];
    if (this.done || this.style !== 'sort' || !f || !bin) return IGNORED;
    if (f.kind !== bin.kind || bin.got >= bin.need) return this.wrong();
    this.held = null;
    this.taken.add(f.id);
    bin.got += f.value;
    const full = bin.got >= bin.need;
    return this.right(full, this.bins.every((b) => b.got >= b.need));
  }

  /** Which bin wants this kind (sort), or -1. */
  binFor(kind: K): number {
    return this.bins.findIndex((b) => b.kind === kind && b.got < b.need);
  }

  /**
   * What "show me" points at: an item to tap next or, while holding one,
   * the bin it goes in. Undefined when nothing is left to do.
   */
  next(): { find: Find<K> } | { bin: number } | undefined {
    if (this.done) return undefined;
    if (this.style === 'sort') {
      if (this.held) return { bin: this.binFor(this.held.kind) };
      const f = this.left.find((x) => this.binFor(x.kind) >= 0);
      return f && { find: f };
    }
    const bin = this.bin;
    const f = bin && this.left.find((x) => x.kind === bin.kind && bin.got + x.value <= bin.need);
    return f && { find: f };
  }
}
