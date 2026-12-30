import { describe, expect, it } from 'vitest';
import {
  BOWL, DEEP_GOALS, GROUP_GOALS, Kitchen, TABLE, animals, choicesFor, dishName, emptyBox, foods, groupOf, groups, parseDish, parseKitchen,
  prepOf, traitFoods, traits, type Food,
} from '../../src/core/lantern/kitchen';

/** Play Guided Light through: pick a right food, wash it, prep it, pack it, five times, then serve. */
function playLight(k: Kitchen) {
  for (const goal of GROUP_GOALS) {
    const food = k.choices.find((f) => groupOf[f] === goal.group)!;
    expect(k.add(food)).toBe('good');
    expect(k.wash()).toBe('good');
    for (let i = 0; i < goal.beats; i++) expect(k.prep()).toBe('good');
    expect(k.pack()).toBe('good');
  }
  expect(k.phase).toBe('serve');
  expect(k.serve()).toBe('good');
}

function playDeeper(k: Kitchen) {
  while (k.phase === 'fill') expect(k.add(traitFoods[k.wantTrait!.trait][0])).toBe('good');
  expect(k.serve()).toBe('good');
  for (let n = 0; n < 2; n++) {
    while (k.phase === 'face') expect(k.decorate(k.wantPart!)).toBe('good');
    expect(k.serve()).toBe('good');
  }
}

describe('the garden kitchen rules', () => {
  it('every food belongs to a group, every group has a food, and every trait has foods', () => {
    for (const g of groups) expect(foods.some((f) => groupOf[f] === g), g).toBe(true);
    for (const t of traits) expect(traitFoods[t].length, t).toBeGreaterThan(0);
    expect(Object.keys(prepOf).sort()).toEqual([...foods].sort());
  });

  it('offers three different foods with exactly one from the asked group', () => {
    GROUP_GOALS.forEach((goal, step) => {
      const list = choicesFor(goal, step);
      expect(new Set(list).size).toBe(3);
      expect(list.filter((f) => groupOf[f] === goal.group)).toHaveLength(1);
    });
  });

  it('Guided Light teaches the food groups with wash and a counted prep rhythm', () => {
    const k = new Kitchen();
    expect(k.cue).toBe('root');
    const wrong = k.choices.find((f) => groupOf[f] !== 'root')!;
    expect(k.add(wrong)).toBe('wrong');
    expect(k.cue).toBe('root');
    // Steps never skip ahead: no prep or packing before the food is washed.
    expect(k.add('carrot')).toBe('good');
    expect(k.prep()).toBe('wrong');
    expect(k.pack()).toBe('wrong');
    expect(k.cue).toBe('wash');
    k.wash();
    expect(k.cue).toBe('slice');
    k.prep();
    k.prep();
    expect(k.phase).toBe('prep');
    k.prep();
    expect(k.cue).toBe('pack');
    k.pack();
    expect(k.bento!.box[1]).toBe('carrot');
    expect(k.cue).toBe('leafy');
  });

  it('packs rice in the rice corner and finishes Light with a full box', () => {
    const k = new Kitchen();
    playLight(k);
    expect(k.finished).toBe(true);
    expect(k.table.at(-1)).toMatchObject({ kind: 'bento' });
    const box = (k.table.at(-1) as { box: Food[] }).box;
    expect(box[0]).toBe('rice');
    expect(box.map((f) => groupOf[f]).sort()).toEqual([...groups].sort());
    k.next();
    expect(k.done).toBe(1);
    expect(k.level).toBe(1);
    expect(k.cue).toBe('want-crunchy');
  });

  it('Guided Deeper builds a balanced rainbow box, then bear and bunny faces', () => {
    const k = new Kitchen({ done: 1, table: [] });
    expect(k.bento!.box[0]).toBe('rice');
    expect(k.add('strawberry')).toBe('wrong');
    expect(k.add('apple')).toBe('good');
    expect(k.cue).toBe('want-warm');
    k.add('sweetpotato');
    k.add('mint');
    expect(k.cue).toBe('want-sweet');
    k.add('strawberry');
    expect(k.phase).toBe('serve');
    expect(k.serve()).toBe('good');
    expect(k.cue).toBe('bear');
    expect(k.decorate('long-ears')).toBe('wrong');
    for (const p of animals.bear) expect(k.decorate(p)).toBe('good');
    expect(k.serve()).toBe('good');
    expect(dishName(k.table.at(-1)!)).toBe('bear bento');
    expect(k.cue).toBe('bunny');
    for (const p of animals.bunny) k.decorate(p);
    k.serve();
    expect(k.finished).toBe(true);
    k.next();
    expect(k.free).toBe(true);
    expect(k.done).toBe(2);
  });

  it('a lesson never serves early, serves twice, or loses work', () => {
    const k = new Kitchen();
    expect(k.serve()).toBe('wrong');
    expect(k.empty()).toBe(false);
    expect(k.switchDish()).toBe(false);
    expect(k.takeOut(0)).toBe('wrong');
    playLight(k);
    expect(k.serve()).toBe('wrong');
    expect(k.table).toHaveLength(1);
  });

  it('free play fills any box, dresses the rice ball, takes food out and serves', () => {
    const k = new Kitchen({ done: 2, table: [] });
    expect(k.phase).toBe('free');
    expect(k.decorate('eyes')).toBe('wrong');
    for (const f of ['rice', 'apple', 'apple', 'mint', 'carrot'] as Food[]) expect(k.add(f)).toBe('changed');
    expect(k.add('basil')).toBe('wrong');
    k.decorate('round-ears');
    k.decorate('pointy-ears');
    k.decorate('eyes');
    expect(k.bento!.face).toEqual(['pointy-ears', 'eyes']);
    k.decorate('eyes');
    expect(k.bento!.face).toEqual(['pointy-ears']);
    for (const p of ['eyes', 'nose', 'whiskers'] as const) k.decorate(p);
    expect(dishName(k.dish)).toBe('cat bento');
    expect(k.takeOut(0)).toBe('changed');
    expect(k.bento!.face).toEqual([]);
    expect(k.serve()).toBe('good');
    expect(k.bento!.box.every((f) => !f)).toBe(true);
  });

  it('free play soups take a broth, up to six toppings and a stir', () => {
    const k = new Kitchen({ done: 2, table: [] });
    k.switchDish();
    expect(k.cue).toBe('soup');
    expect(k.stir()).toBe('wrong');
    expect(k.serve()).toBe('wrong');
    k.pour('miso');
    for (let i = 0; i < BOWL; i++) expect(k.add(foods[i % foods.length])).toBe('changed');
    expect(k.add('mint')).toBe('wrong');
    expect(k.stir()).toBe('changed');
    k.serve();
    expect(dishName(k.table.at(-1)!)).toBe('miso soup');
    expect(k.dish).toMatchObject({ kind: 'soup', toppings: [] });
  });

  it('keeps only the last twelve dishes on the table', () => {
    const k = new Kitchen({ done: 2, table: [] });
    for (let i = 0; i < TABLE + 3; i++) {
      k.add(foods[i % foods.length]);
      k.serve();
    }
    expect(k.table).toHaveLength(TABLE);
    expect((k.table[0] as { box: Food[] }).box[0]).toBe(foods[3]);
  });

  it('switching modes starts a fresh dish and returns to the right lesson', () => {
    const k = new Kitchen({ done: 1, table: [] });
    k.add('carrot');
    k.switchMode();
    expect(k.free).toBe(true);
    expect(k.bento!.box.every((f) => !f)).toBe(true);
    k.switchMode();
    expect(k.level).toBe(1);
    expect(k.cue).toBe('want-crunchy');
    expect(DEEP_GOALS).toHaveLength(3);
  });

  it('every lesson can be finished from a fresh save, and the save round-trips', () => {
    const k = new Kitchen();
    playLight(k);
    k.next();
    playDeeper(k);
    k.next();
    const save = parseKitchen(JSON.parse(JSON.stringify(k.save())));
    expect(save).toEqual(k.save());
    expect(save!.done).toBe(2);
    expect(save!.table).toHaveLength(4);
  });

  it('parses a save defensively', () => {
    expect(parseKitchen(undefined)).toBeUndefined();
    expect(parseKitchen({ done: 0, table: [] })).toBeUndefined();
    expect(parseKitchen({ done: 7, table: 'x' })).toBeUndefined();
    const save = parseKitchen({
      done: 2,
      table: [
        { kind: 'bento', box: ['rice', 'pizza', 'apple', null, 'mint', 'carrot', 'carrot'], face: ['eyes', 'eyes', 'laser', 'round-ears', 'long-ears'] },
        { kind: 'bento', box: ['carrot'], face: ['eyes'] },
        { kind: 'soup', broth: 'lava', toppings: ['apple', 'rock', ...Array(9).fill('mint')] },
        { kind: 'bento', box: [] },
        { kind: 'pie' },
        ...Array(20).fill({ kind: 'soup', toppings: ['apple'] }),
      ],
    })!;
    expect(save.done).toBe(2);
    expect(save.table).toHaveLength(TABLE);
    const old = parseKitchen({
      done: 1,
      table: [
        { kind: 'bento', box: ['rice', 'pizza', 'apple', null, 'mint', 'carrot', 'carrot'], face: ['eyes', 'eyes', 'laser', 'round-ears', 'long-ears'] },
        { kind: 'bento', box: ['carrot'], face: ['eyes'] },
        { kind: 'soup', broth: 'lava', toppings: ['apple', 'rock', ...Array(9).fill('mint')] },
        { kind: 'bento', box: [] },
      ],
    })!;
    expect(old.table).toHaveLength(3);
    expect(old.table[0]).toEqual({ kind: 'bento', box: ['rice', null, 'apple', null, 'mint'], face: ['eyes', 'long-ears'] });
    // A face only sits on rice.
    expect(old.table[1]).toEqual({ kind: 'bento', box: ['carrot', null, null, null, null], face: [] });
    expect(old.table[2]).toEqual({ kind: 'soup', broth: 'golden', toppings: ['apple', 'mint', 'mint', 'mint', 'mint', 'mint'] });
    expect(parseDish(emptyBox())).toEqual(emptyBox());
  });
});
