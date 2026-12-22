import { describe, expect, it } from 'vitest';
import {
  ARRANGE, DEEP_GOALS, FlowerBar, GIFTS, RING, SORT, VASE, colours, parseBouquet, parseGift, plantParts, rows, sizes, warmthOf, wornBy,
  type Bouquet,
} from '../../src/core/lantern/bouquet';

/** Play Guided Light through: tap each part, sort each bloom, then give the bouquet. */
function playLight(b: FlowerBar) {
  for (const part of plantParts) {
    expect(b.phase).toBe('part');
    expect(b.touch(part)).toBe('good');
  }
  for (const bloom of SORT) {
    expect(b.toSort).toEqual(bloom);
    expect(b.sort(warmthOf[bloom.colour!])).toBe('good');
  }
  expect(b.phase).toBe('give');
  expect(b.give('pip')).toBe('good');
}

function playDeeper(b: FlowerBar) {
  for (let n = 0; n < 2; n++) {
    while (b.phase === 'ring') expect(b.add(b.wantKind!)).toBe('good');
    expect(b.crown!.ring).toHaveLength(RING);
    expect(b.give('nubbin')).toBe('good');
  }
  while (b.phase === 'arrange') expect(b.place(b.wantSize!)).toBe('good');
  expect(b.give('plum')).toBe('good');
}

describe('the bouquet bar rules', () => {
  it('sorts every colour as warm or cool, and the sorting lesson uses both baskets', () => {
    for (const c of colours) expect(['warm', 'cool']).toContain(warmthOf[c]);
    const used = new Set(SORT.map((p) => warmthOf[p.colour!]));
    expect(used).toEqual(new Set(['warm', 'cool']));
  });

  it('Guided Light names the parts, sorts the blooms into the bouquet, then gives it', () => {
    const b = new FlowerBar();
    expect(b.cue).toBe('stem');
    // A wrong part, or the wrong basket, changes nothing.
    expect(b.touch('berry')).toBe('wrong');
    expect(b.cue).toBe('stem');
    for (const part of plantParts) b.touch(part);
    expect(b.cue).toBe('sort');
    expect(b.sort('cool')).toBe('wrong');
    expect(b.sort('warm')).toBe('good');
    expect(b.cue).toBe('sort-blue');
    expect(b.give('pip')).toBe('wrong');
    for (const bloom of SORT.slice(1)) b.sort(warmthOf[bloom.colour!]);
    expect(b.bouquet!.stems).toHaveLength(SORT.length);
    expect(b.cue).toBe('give');
    b.give('pip');
    expect(b.phase).toBe('done');
    b.next();
    expect(b.done).toBe(1);
    expect(b.level).toBe(1);
    expect(b.gifts.at(-1)?.friend).toBe('pip');
  });

  it('Guided Deeper weaves repeating crowns from one woven round, then arranges tall to short', () => {
    const b = new FlowerBar({ done: 1, gifts: [] });
    expect(b.phase).toBe('ring');
    expect(b.crown!.ring.map((p) => p.kind)).toEqual(['daisy', 'leaf']);
    expect(b.cue).toBe('ring-0');
    expect(b.add('leaf')).toBe('wrong');
    expect(b.add('daisy')).toBe('good');
    expect(b.cue).toBe('next');
    while (b.phase === 'ring') b.add(b.wantKind!);
    b.give('nubbin');
    expect(b.cue).toBe('ring-1');
    const pattern = (DEEP_GOALS[1] as { pattern: readonly string[] }).pattern;
    while (b.phase === 'ring') b.add(b.wantKind!);
    expect(b.crown!.ring.map((p) => p.kind)).toEqual([...pattern, ...pattern]);
    b.give('puff');
    // The vase: the tallest first, whatever order the bench offers.
    expect(b.cue).toBe('tall');
    expect(b.bench).toHaveLength(ARRANGE.length);
    expect(b.place('short')).toBe('wrong');
    expect(b.place('tall')).toBe('good');
    expect(b.cue).toBe('middle');
    expect(b.bench.map((s) => s.size)).not.toContain('tall');
    b.place('middle');
    b.place('short');
    expect(b.bouquet!.stems.map((s) => s.size)).toEqual([...sizes]);
    b.give('plum');
    expect(b.phase).toBe('done');
    b.next();
    expect(b.done).toBe(2);
    expect(b.free).toBe(true);
  });

  it('plays both lessons through to free play from a fresh start', () => {
    const b = new FlowerBar();
    playLight(b);
    b.next();
    playDeeper(b);
    b.next();
    expect(b.phase).toBe('free');
    expect(b.save().done).toBe(2);
    expect(Object.keys(wornBy(b.gifts)).sort()).toEqual(['nubbin', 'pip', 'plum']);
  });

  it('free play makes any crown or vase up to its limits, takes pieces out, and gives them', () => {
    const b = new FlowerBar({ done: 2, gifts: [] });
    expect(b.cue).toBe('free');
    expect(b.measure('tall')).toBe('wrong');
    b.pick('blue');
    for (let i = 0; i < RING; i++) expect(b.add('rose')).toBe('changed');
    expect(b.add('leaf')).toBe('wrong');
    expect(b.crown!.ring[0]).toEqual({ kind: 'rose', colour: 'blue' });
    expect(b.takeOut(RING)).toBe('wrong');
    expect(b.takeOut(0)).toBe('changed');
    expect(b.crown!.ring).toHaveLength(RING - 1);
    expect(b.give('pip')).toBe('good');
    expect(b.crown!.ring).toHaveLength(0);
    expect(b.give('pip')).toBe('wrong');
    b.switchMade();
    expect(b.cue).toBe('vase');
    b.measure('short');
    b.add('berry');
    expect(b.bouquet!.stems[0]).toEqual({ kind: 'berry', size: 'short' });
    for (let i = 1; i < VASE; i++) b.add('tulip');
    expect(b.add('tulip')).toBe('wrong');
    expect(rows(b.bouquet!).short).toHaveLength(VASE);
    b.empty();
    expect(b.bouquet!.stems).toHaveLength(0);
  });

  it('a lesson cannot be emptied or switched, and switching modes starts fresh', () => {
    const b = new FlowerBar({ done: 1, gifts: [] });
    expect(b.empty()).toBe(false);
    expect(b.switchMade()).toBe(false);
    expect(b.pick('red')).toBe('wrong');
    b.switchMode();
    expect(b.phase).toBe('free');
    b.switchMode();
    expect(b.phase).toBe('ring');
    expect(b.crown!.ring).toHaveLength(2);
  });

  it('remembers only the last gifts, and each friend wears their last one', () => {
    const b = new FlowerBar({ done: 2, gifts: [] });
    for (let i = 0; i < GIFTS + 3; i++) {
      b.add('daisy');
      b.give(i % 2 ? 'plum' : 'pip');
    }
    expect(b.gifts).toHaveLength(GIFTS);
    const worn = wornBy(b.gifts);
    expect(worn.pip).toBe(b.gifts.at(-1));
    expect(worn.plum).toBe(b.gifts.at(-2));
  });

  it('reads back only sensible saves', () => {
    expect(parseBouquet(undefined)).toBeUndefined();
    expect(parseBouquet({ done: 0, gifts: [] })).toBeUndefined();
    expect(parseBouquet({ done: 7, gifts: 'x' })).toBeUndefined();
    expect(parseBouquet({ done: 2 })).toEqual({ done: 2, gifts: [] });
    // Unknown friends, kinds and empty gifts are dropped; a bad colour gets the lesson colour; a bad size is middle.
    expect(parseGift({ kind: 'crown', ring: [{ kind: 'daisy' }], friend: 'wolf' })).toBeUndefined();
    expect(parseGift({ kind: 'crown', ring: [], friend: 'pip' })).toBeUndefined();
    expect(parseGift({ kind: 'crown', ring: [{ kind: 'cactus' }, { kind: 'rose', colour: 'green' }], friend: 'pip' }))
      .toEqual({ kind: 'crown', ring: [{ kind: 'rose', colour: 'red' }], friend: 'pip' });
    const vase = parseGift({ kind: 'bouquet', stems: [{ kind: 'leaf', colour: 'blue', size: 'huge' }], friend: 'plum' }) as Bouquet;
    expect(vase.stems).toEqual([{ kind: 'leaf', size: 'middle' }]);
    // Never more than a crown, a vase or the gift list holds.
    const big = parseBouquet({
      done: 1,
      gifts: Array.from({ length: GIFTS + 5 }, () => ({ kind: 'crown', ring: Array(RING + 4).fill({ kind: 'leaf' }), friend: 'puff' })),
    })!;
    expect(big.gifts).toHaveLength(GIFTS);
    expect(big.gifts[0].kind === 'crown' && big.gifts[0].ring).toHaveLength(RING);
    // A save from the game reads back the same.
    const b = new FlowerBar();
    playLight(b);
    b.next();
    expect(parseBouquet(JSON.parse(JSON.stringify(b.save())))).toEqual(b.save());
  });
});
