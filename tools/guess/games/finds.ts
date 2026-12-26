/*
 * Guess sweep drivers: the walks, where she finds things lying about a field
 * (src/core/activities/finds). Every find has its place on the field, so the child who always taps
 * one place taps the find nearest to it.
 */

import { CollectGame, type CollectSetup } from '../../../src/core/activities/finds/collect';
import { cornForEach as cornSetup, dreidelLetters as lettersSetup, geltHunt as geltSetup, harvestWalk as harvestSetup, ornamentHunt as ornamentSetup, wreathWalk as wreathSetup } from '../../../src/core/activities/finds/holiday';
import { huntSetup, MostPool, poolCounts, shellSetup, tideSetup, TIDE_POOLS } from '../../../src/core/activities/finds/shore';
import { letterLeafSetup, rhymeSetup, ScavengerHunt, seasonSetup, shapeWalkSetup, soundHuntSetup, TreasureHunt } from '../../../src/core/activities/finds/walks';
import { fireflySetup, leafSetup } from '../../../src/core/activities/finds/woods';
import type { Rng } from '../../../src/core/activities/rules';
import { answer, seat, type Driver, type Pick } from '../types';

/**
 * A walk on the shared rules (CollectGame, shown by CollectView).
 *   in turn: the bins fill one after another; a find is right when it is what the bin wants now.
 *   sort:    she picks a find up (not judged) and carries it to a bin; the bin is the answer. The
 *            driver picks up the next find that has a bin, as the game's own pointer does.
 * `most`: the tide pools ask one more question when the walk is over (which pool had the most?).
 */
function collect<K extends string>(make: (level: number, rng: Rng) => CollectSetup<K> & { most?: boolean }): Driver {
  return {
      open(level, mode, rng) {
      const setup = make(level, rng);
      // The view places the finds by the day (dailyRng); here by the child's own seed, so a run repeats.
      const g = new CollectGame(mode, setup, rng);
      const last = setup.most ? new MostPool(mode, poolCounts(setup.finds)) : null;
      const more = last !== null;
      return seat(() => (last ? last.done : g.done), (): Pick[] => {
        if (g.done && last) return TIDE_POOLS.map((at, i) => ({ right: i === last.answer, at, tap: () => answer(last.pick(i)) }));
        if (g.style === 'in-turn') {
          const bin = g.bin!;
          return g.left.map((f) => ({ right: f.kind === bin.kind && bin.got + f.value <= bin.need, at: f.at, tap: () => answer(g.collect(f.id), more) }));
        }
        if (!g.held) {
          const n = g.next();
          if (n && 'find' in n) g.pick(n.find.id);
        }
        const held = g.held!;
        return g.bins.map((b, i) => ({ right: b.kind === held.kind && b.got < b.need, tap: () => answer(g.drop(i), more) }));
      });
    },
  };
}

export const ornamentHunt = collect(ornamentSetup);
export const wreathWalk = collect((level) => wreathSetup(level));
export const geltHunt = collect((level) => geltSetup(level));
export const dreidelLetters = collect(lettersSetup);
export const harvestWalk = collect((level) => harvestSetup(level));
export const cornForEach = collect(cornSetup);
export const fireflyNumbers = collect((level) => fireflySetup(level));
export const leafSort = collect(leafSetup);
export const shellSort = collect((level) => shellSetup(level));
export const tidePoolCount = collect(tideSetup);
export const colorHunt = collect(huntSetup);
export const letterLeaves = collect(letterLeafSetup);
export const shapeWalk = collect(shapeWalkSetup);
export const rhymeBasket = collect(rhymeSetup);
export const firstSoundHunt = collect(soundHuntSetup);
export const seasonSort = collect(seasonSetup);

export const scavengerList: Driver = {
  open(level, mode, rng) {
    const g = new ScavengerHunt(mode, level, rng);
    return seat(() => g.done, () => {
      // Walking to the next place is not judged: the driver goes when nothing on the list is left here.
      const n = g.next();
      if (n && 'place' in n) g.go(n.place);
      return g.things.filter((t) => t.place === g.place && !g.isFound(t.id)).map((t) => ({ right: t.wanted, at: t.at, tap: () => answer(g.tap(t.id)) }));
    });
  },
};

export const treasureMap: Driver = {
  open(level, mode, rng) {
    const g = new TreasureHunt(mode, level, rng);
    return seat(() => g.done, () => {
      const n = g.next();
      if (n && 'place' in n) g.go(n.place);
      const want = g.next();
      const id = want && 'mound' in want ? want.mound.id : -1;
      return g.mounds.filter((m) => m.place === g.place && !g.isDug(m.id)).map((m) => ({ right: m.id === id, at: m.at, tap: () => answer(g.dig(m.id)) }));
    });
  },
};
