import { expect, it } from 'vitest';
import { Loom, orders, patternStamp, validFabric } from '../../src/core/lantern/loom';
import { Progress } from '../../src/core/progress';
import { seasonalDefault, swapLayers } from '../../src/core/lantern/outfits';
import { wearItem } from '../../src/core/economy/shop';
import { itemsIn } from '../../src/core/economy/catalog';

it('keeps misses gentle, opens free play on goal two, and checks both repeats', () => {
  const loom = new Loom();
  loom.dip(0);
  loom.dip(2);
  expect(loom.stage).toBe(0);
  loom.dip(1);
  loom.dip(0);
  loom.choose(2);
  expect(loom.stage).toBe(1);
  loom.choose(1);
  expect(loom.free).toBe(true);
  expect(loom.recipe).toBe('014');
  loom.toggle();
  for (const order of orders) {
    expect(loom.order).toBe(order);
    loom.dip(1);
    expect(loom.threads).toBe('');
    for (const digit of order) loom.dip(+digit);
    expect(loom.threads).toBe(order);
    loom.finish();
    expect(loom.threads).toBe('');
  }
  expect(loom.order).toBe(orders[0]);
});

it('allows immediate play, symmetric pairs and a bounded rolling repeat', () => {
  const loom = new Loom();
  loom.toggle();
  for (const vat of '01021203313210') loom.dip(+vat);
  expect(loom.threads).toBe('567894');
  for (let print=0; print<5; print++) {
    loom.print = print;
    const stamp = patternStamp(loom.recipe);
    expect(validFabric(loom.recipe)).toBe(true);
    expect(stamp(.1,.45).every(Number.isFinite)).toBe(true);
    expect(stamp(.1,.45)).not.toEqual(stamp(.62,.87));
  }
  loom.clear();
  expect(loom.recipe).toBe('');
});

it('loads a print only for its child, without granting shop colors', () => {
  let saved = '';
  const store = { getItem: () => saved || null, setItem: (_: string, data: string) => { saved = data; } };
  const p = new Progress(store);
  const hat = { ...seasonalDefault(), fabric: '42132', color: { hat: '0x123456' } };
  p.setOutfit('lantern', hat);
  const again = new Progress(store);
  const worn = again.outfitOf('lantern');
  expect(worn.fabric).toBe(hat.fabric);
  expect(worn.color).toBeUndefined();
  expect(swapLayers(worn, true).fabric).toBe(hat.fabric);
  expect(wearItem(worn, itemsIn('hat')[0])).not.toHaveProperty('fabric');
  again.selectChild(again.addChild(again.freeBadges()[0])!);
  expect(again.outfitOf('lantern').fabric).toBeUndefined();
  for (const fabric of ['510', '039', '11', '001234567', '01x']) {
    again.setOutfit('lantern', { ...hat, fabric });
    expect(again.outfitOf('lantern').fabric).toBeUndefined();
  }
});

it('keeps both studio designs while changing which hat is visible', () => {
  let saved = '';
  const store = { getItem: () => saved || null, setItem: (_: string, data: string) => { saved = data; } };
  const p = new Progress(store);
  const knit = { hat: 'beret' as const, stripes: [], trims: [] };
  p.setOutfit('lantern', { ...seasonalDefault(), hat: true, knit, fabric: '010', preferFabric: true });
  const worn = new Progress(store).outfitOf('lantern');
  expect(worn).toMatchObject({ knit, fabric: '010', preferFabric: true });
  expect(swapLayers(worn).preferFabric).toBe(true);
  p.setOutfit('lantern', { ...worn, preferFabric: undefined });
  expect(p.outfitOf('lantern').preferFabric).toBeUndefined();
  expect(p.outfitOf('lantern')).toMatchObject({ knit, fabric: '010' });
});
