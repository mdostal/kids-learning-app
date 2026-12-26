/*
 * Guess sweep drivers: Counting Cove and the Shape Shop (src/core/activities/numbers).
 * Each names the rule's answers in the order the view lays them out, and passes a tap to the rule.
 */

import { CountTap, FlyAway, HopIn, MatchAmount, MoreOrLess, SEATS, TenFrame } from '../../../src/core/activities/numbers/games';
import { HungryFish, MakeTen, MissingNumber, NumberLine, OrderNumbers, QuickLook, SkipCount } from '../../../src/core/activities/numbers/sense';
import { Balance, Coins, Measure, Patterns, ShapeHunt, ShapeSort, ShopChange, weightOf } from '../../../src/core/activities/numbers/shop';
import { answer, row, seat, type Driver, type Pick } from '../types';

/** The level tables of content/numbers/levels.json count from 1. */
const lv = (level: number) => level + 1;

export const countTap: Driver = {
  open(level, mode, rng) {
    const g = new CountTap(mode, rng, lv(level));
    // Counting the crabs is free (a crab counts once, none is wrong); the number buttons are the answers.
    return seat(() => g.done, () => row(g.current!.choices, g.current!.n, (k) => g.answer(k)));
  },
};

export const matchAmount: Driver = {
  open(level, mode, rng) {
    const g = new MatchAmount(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // She carries the next flag on the sand to one of the buckets.
      const r = g.current!;
      const flag = g.nextFlag!;
      // A bucket that has its flag takes no other.
      const full = r.flags.filter((f) => g.isPlaced(f)).map((f) => g.bucketFor(f));
      const open = r.amounts.map((_, bucket) => bucket).filter((bucket) => !full.includes(bucket));
      return row(open, g.bucketFor(flag), (bucket) => g.place(flag, bucket));
    });
  },
};

export const tenFrame: Driver = {
  open(level, mode, rng) {
    const g = new TenFrame(mode, rng, lv(level));
    return seat(() => g.done, () => {
      const r = g.current!;
      if (r.task === 'fill') return row(r.choices, r.answer, (k) => g.answer(k));
      // Make: she seats some passengers and taps the sail. An answer is how many sit when she does.
      return Array.from({ length: SEATS }, (_, i) => i + 1).map((n) => ({
        right: n === r.answer,
        tap: () => {
          while (g.seated < n) g.seat();
          while (g.seated > n) g.unseat();
          return answer(g.go());
        },
      }));
    });
  },
};

const hop = (Game: typeof HopIn | typeof FlyAway): Driver => ({
  open(level, mode, rng) {
    const g = new Game(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.choices, g.current!.story.answer, (k) => g.answer(k)));
  },
});
export const hopIn = hop(HopIn);
export const flyAway = hop(FlyAway);

export const moreOrLess: Driver = {
  open(level, mode, rng) {
    const g = new MoreOrLess(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.choices, g.current!.answer, (c) => g.answer(c)));
  },
};

export const quickLook: Driver = {
  open(level, mode, rng) {
    const g = new QuickLook(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.choices, g.current!.n, (k) => g.answer(k)));
  },
};

export const makeTen: Driver = {
  open(level, mode, rng) {
    const g = new MakeTen(mode, rng, lv(level));
    return seat(() => g.done, () => {
      const r = g.current!;
      if (r.task === 'numbers') return row(r.choices, r.need, (k) => g.answer(k));
      // Drag: the round ends the moment the balance is level, so no apple is ever one too many.
      return [{ right: true, tap: () => answer(g.add()) }];
    });
  },
};

export const numberLine: Driver = {
  open(level, mode, rng) {
    const g = new NumberLine(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.planks, g.landing, (p) => g.answer(p)));
  },
};

export const missingNumber: Driver = {
  open(level, mode, rng) {
    const g = new MissingNumber(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // She carries a buoy to a gap in the run: every buoy still on the water, to every open gap.
      const r = g.current!;
      const open = r.gaps.filter((gap) => !g.isFilled(gap));
      const used = r.gaps.filter((gap) => g.isFilled(gap)).map((gap) => r.run[gap]);
      const picks: Pick[] = [];
      for (const n of r.buoys) {
        if (used.includes(n)) continue;
        for (const gap of open) picks.push({ right: r.run[gap] === n, tap: () => answer(g.place(n, gap)) });
      }
      return picks;
    });
  },
};

export const hungryFish: Driver = {
  open(level, mode, rng) {
    const g = new HungryFish(mode, rng, lv(level));
    return seat(() => g.done, () => row(['left', 'right'] as const, g.current!.answer, (side) => g.answer(side)));
  },
};

export const orderNumbers: Driver = {
  open(level, mode, rng) {
    const g = new OrderNumbers(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.balls.filter((n) => !g.isPlaced(n)), g.next!, (n) => g.place(n)));
  },
};

export const skipCount: Driver = {
  open(level, mode, rng) {
    const g = new SkipCount(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.stones.filter((n) => !g.isCrossed(n)), g.next!, (n) => g.tap(n)));
  },
};

export const shapeHunt: Driver = {
  open(level, mode, rng) {
    const g = new ShapeHunt(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.items.map((_, i) => i), g.answer, (i) => g.tap(i)));
  },
};

export const shapeSort: Driver = {
  open(level, mode, rng) {
    const g = new ShapeSort(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // She carries the next block to one of the bins.
      const block = g.next!;
      return row(g.current!.bins.map((_, k) => k), g.binOf(block), (k) => g.drop(block, k));
    });
  },
};

export const patterns: Driver = {
  open(level, mode, rng) {
    const g = new Patterns(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.choices, g.answer!, (b) => g.pick(b)));
  },
};

export const coins: Driver = {
  open(level, mode, rng) {
    const g = new Coins(mode, rng, lv(level));
    // Any coin that does not go over the price is taken; only one that goes over is wrong.
    return seat(() => g.done, () => row(g.config.coins, (v) => v <= g.left, (v) => g.pay(v)));
  },
};

export const shopChange: Driver = {
  open(level, mode, rng) {
    const g = new ShopChange(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.choices, g.answer!, (k) => g.answerWith(k)));
  },
};

export const measure: Driver = {
  open(level, mode, rng) {
    const g = new Measure(mode, rng, lv(level));
    return seat(() => g.done, () => {
      const r = g.current!;
      if (r.task === 'blocks') {
        // Laying the blocks along the ribbon is free; then she says how many.
        while (!g.covered) g.addBlock();
        return row(r.choices, r.lengths[0], (k) => g.count(k));
      }
      // Order: a plant already picked is no longer an answer.
      const rank = [...r.lengths].sort((a, b) => a - b);
      const left = r.lengths.map((_, i) => i).filter((i) => r.task !== 'order' || rank.indexOf(r.lengths[i]) >= g.placed);
      return row(left, g.answer, (i) => g.tap(i));
    });
  },
};

export const balance: Driver = {
  open(level, mode, rng) {
    const g = new Balance(mode, rng, lv(level));
    return seat(() => g.done, () => {
      const r = g.current!;
      if (r.task === 'weights') return row(r.choices, g.answer, (k) => g.weigh(k));
      // Order: a thing already set on the shelf is no longer an answer.
      const w = r.things.map(weightOf);
      const rank = [...w].sort((a, b) => a - b);
      const left = r.things.map((_, n) => n).filter((n) => r.task !== 'order' || rank.indexOf(w[n]) >= g.placed);
      return row(left, g.answer, (n) => g.tap(n));
    });
  },
};
