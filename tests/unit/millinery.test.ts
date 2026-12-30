import { expect, it } from 'vitest';
import { wearItem } from '../../src/core/economy/shop';
import { itemsIn } from '../../src/core/economy/catalog';
import { emptyKnit, FORMULA, KnittingLesson, readKnit, stitch, TRIMS } from '../../src/core/lantern/millinery';
import { seasonalDefault, swapLayers } from '../../src/core/lantern/outfits';
import { wornOn } from '../../src/core/lantern/plushSprites';
import { Progress } from '../../src/core/progress';

it('opens free play after two matches and resumes through the full repeat and ear fit', () => {
  const l = new KnittingLesson();
  let k = emptyKnit();
  expect(l.pick(k, 'wizard')).toBe(k);
  k = l.pick(k, 'sunhat');
  k = l.pick(k, 'beanie');
  expect(l.free).toBe(true);
  for (const t of TRIMS) k = l.pick(k, t);
  expect(k.trims).toEqual(TRIMS);
  l.toggle();
  for (const p of ['beret', 'bonnet', 'visor', 'sunhat', 'pompom'] as const) k = l.pick(k, p);
  for (const y of FORMULA) {
    expect(l.answer).toBe(y);
    expect(l.pick(k, 'blue')).toBe(k);
    k = l.pick(k, y);
  }
  expect(k.stripes).toEqual(FORMULA);
  expect(l.goal).toBe('ears');
  expect(l.pick(k, 'beanie')).toBe(k);
  expect(l.pick(k, 'earmuffs').hat).toBe('earmuffs');
  expect(l.free).toBe(true);
});

it('keeps a bounded design across outfit swaps and reloads without sharing arrays', () => {
  const store = new Map<string, string>();
  const kv = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const p = new Progress(kv);
  const knit = stitch(stitch(emptyKnit(), 'bow'), 'red');
  p.setOutfit('lantern', swapLayers({ ...seasonalDefault(), knit }));
  knit.trims.pop();
  const again = new Progress(kv);
  again.outfitOf('lantern').knit!.stripes.pop();
  expect(again.outfitOf('lantern').knit).toEqual({ hat: 'beanie', trims: ['bow'], stripes: ['red'] });
  expect(again.outfitOf('nubbin').knit).toBeUndefined();
  again.selectChild(again.addChild(again.freeBadges()[0])!);
  expect(again.outfitOf('lantern').knit).toBeUndefined();
  expect(readKnit({ ...knit, hat: 'unknown' })).toBeUndefined();
  expect(readKnit({ ...knit, stripes: Array(7).fill('blue') })).toBeUndefined();
});

it('allows the brush immediately and keeps the other layer when wearing shop wool', () => {
  const lesson = new KnittingLesson();
  lesson.toggle();
  const knit = lesson.pick(lesson.pick(emptyKnit(), 'wizard'), 'blue');
  expect(knit.hat).toBe('wizard');
  expect(knit.stripes).toEqual(['blue']);
  const worn = { ...seasonalDefault(), hat: true, knit };
  expect(wearItem(worn, itemsIn('hat')[0]).knit).toEqual({ trims: [], stripes: ['blue'] });
  expect(wearItem(worn, itemsIn('scarf')[0]).knit).toEqual({ hat: 'wizard', trims: [], stripes: [] });
  lesson.toggle();
  expect(lesson.goal).toBe('sun');
});

it('preserves custom knitting when unsupported mitten layers are removed', () => {
  const knit = stitch(stitch(emptyKnit(), 'wizard'), 'red');
  const worn = { hat: true, scarf: true, mittens: true, knit };
  expect(wornOn('lantern', worn)).toEqual({ ...worn, mittens: false });
  expect(wornOn('nubbin', worn)).toEqual(worn);
  expect(worn.mittens).toBe(true);
});
