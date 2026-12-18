import { describe, expect, it } from 'vitest';
import { Bakery, readCake } from '../../src/core/lantern/bakery';
import { Progress } from '../../src/core/progress';

describe('Village Hearth Bakery', () => {
  it('keeps gentle retries and a free detour out of the two light goals', () => {
    const g = new Bakery(false);
    expect(g.apply('egg')).toBe(false);
    g.apply('scoop');
    g.toggle();
    g.apply('gingerbread');
    g.toggle();
    expect(g.cue).toBe('one');
    for (const item of ['scoop','scoop','egg','whisk','roller','spatula','star'] as const) {
      expect(g.free).toBe(false);
      expect(g.apply(item)).toBe(true);
    }
    expect(g.free).toBe(true);
    expect(g.cake.base).toBe('cupcake');
  });

  it('requires half then whole orders and the matching swirl before serving', () => {
    const g = new Bakery(true);
    g.toggle();
    expect(g.apply('whole')).toBe(false);
    for (const amount of ['half','whole','half'] as const) {
      const [, bake, color] = g.order;
      expect(g.apply(amount)).toBe(true);
      expect(g.apply(bake)).toBe(true);
      expect(g.cake.left).toBe(color);
      expect(g.cake.right).toBeUndefined();
      expect(g.apply('serve')).toBe(false);
      expect(g.apply(color)).toBe(true);
      expect(g.cake.right).toBe(color);
      expect(g.apply('serve')).toBe(true);
    }
    expect(g.guest).toBe(3);
  });

  it('bounds saves, restores the display per child and clears it on reset', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    const g = new Bakery(true);
    for (const item of ['layer','layer','rose','eyes','berry','sprinkles','serve'] as const) g.apply(item);
    expect(g.cake.layers).toBe(3);
    new Progress(store).saveBakery(g.cake, true);
    const p = new Progress(store);
    expect(p.child.bakeryCake).toEqual(g.cake);
    p.child.bakeryCake!.extras.pop();
    expect(p.child.bakeryCake).toEqual(g.cake);
    expect(readCake({ ...g.cake, layers: 99 })).toBeUndefined();
    expect(readCake({ ...g.cake, extras: ['bogus'] })).toBeUndefined();
    const id = p.childId;
    expect(p.selectChild(p.addChild('owl')!)).toBe(true);
    expect(p.child.bakeryCake).toBeUndefined();
    p.selectChild(id);
    expect(p.child.bakeryUnlocked).toBe(true);
    p.reset();
    expect(p.child.bakeryCake).toBeUndefined();
    expect(p.child.bakeryUnlocked).toBeUndefined();
  });
});
