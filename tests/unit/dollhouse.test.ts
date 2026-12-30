import { describe, expect, it } from 'vitest';
import {
  Dollhouse, FREE_AFTER, GOALS, PIECES, emptyHouse, guestDoes, missing, place, spotsFor, validHouse,
  type Goal,
} from '../../src/core/lantern/dollhouse';
import { Progress } from '../../src/core/progress';

const spot = (id: string) => GOALS.find((g) => g.id === id) as Extract<Goal, { kind: 'spot' }>;

describe('dollhouse rules', () => {
  it('every piece has a picture or a drawn shape and a layer', () => {
    for (const p of Object.values(PIECES)) expect(['wall', 'floor', 'rug']).toContain(p.layer);
  });

  it('sorting: the asked piece goes to its room, others bounce back with a reason', () => {
    const d = new Dollhouse();
    expect(d.asked).toBe('bed');
    expect(d.drop('lamp', 'sleep', 0)).toBe('not-asked');
    expect(d.drop('bed', 'eat', 0)).toBe('wrong-room');
    expect(d.drop('bed', 'sleep', 1)).toBe('done');
    expect(d.asked).toBe('bookshelf');
  });

  it('free play opens itself after two guided goals and keeps the next goal', () => {
    const d = new Dollhouse();
    d.drop('bed', 'sleep', 0);
    expect(d.free).toBe(false);
    d.drop('bookshelf', 'read', 0);
    expect(d.solved).toBe(FREE_AFTER);
    expect(d.free).toBe(true);
    expect(d.goal).toBeUndefined();
    d.free = false;
    expect(d.asked).toBe('teapot');
  });

  it('spatial words pick the right slots', () => {
    expect(spotsFor(spot('rug-under-bed'))).toEqual([{ room: 'sleep', layer: 'rug', slot: 1 }]);
    expect(spotsFor(spot('lamp-next-to-armchair'))).toEqual([{ room: 'read', layer: 'floor', slot: 1 }]);
    expect(spotsFor(spot('picture-above-bed'))).toEqual([{ room: 'sleep', layer: 'wall', slot: 2 }]);
    expect(spotsFor(spot('plant-between-chairs'))).toEqual([{ room: 'eat', layer: 'floor', slot: 1 }]);
  });

  it('a spatial goal sets up its anchors, and a wrong spot is not a failure', () => {
    const d = new Dollhouse(undefined, GOALS.findIndex((g) => g.id === 'rug-under-bed'));
    expect(d.house.sleep.floor[1]).toBe('bed');
    expect(d.drop('rug', 'sleep', 0)).toBe('wrong-spot');
    expect(d.drop('rug', 'sleep', 1)).toBe('done');
    // The set-up bed cannot be taken away during its goal.
    const e = new Dollhouse(undefined, GOALS.findIndex((g) => g.id === 'rug-under-bed'));
    e.remove({ room: 'sleep', layer: 'floor', slot: 1 });
    expect(e.house.sleep.floor[1]).toBe('bed');
  });

  it("a clue card fills as the friend's room matches it", () => {
    const i = GOALS.findIndex((g) => g.id === 'pip-reading-nook');
    const d = new Dollhouse(undefined, i);
    const g = GOALS[i] as Extract<Goal, { kind: 'clue' }>;
    expect(missing(d.house.read, g).pieces).toHaveLength(3);
    expect(d.drop('bookshelf', 'read', 0)).toBe('placed');
    expect(d.drop('lamp', 'read', 1)).toBe('placed');
    expect(d.drop('rug', 'read', 1)).toBe('placed');
    expect(missing(d.house.read, g).pieces).toEqual([['bookshelf', 1]]);
    expect(d.drop('bookshelf', 'read', 2)).toBe('done');
    // The finished nook stays to be seen, with Pip moved in; the next goal starts fresh.
    expect(d.finished?.read.floor).toEqual(['bookshelf', 'lamp', 'bookshelf']);
    expect(d.finished?.read.guest).toContain('pip');
    expect(d.house.read.floor).toEqual([null, null, null]);
  });

  it('a clue can ask for a wallpaper too', () => {
    const i = GOALS.findIndex((g) => g.id === 'puff-sleepy-room');
    const d = new Dollhouse(undefined, i);
    d.paper('sleep', 'plain');
    d.drop('bed', 'sleep', 0);
    d.drop('pillow', 'sleep', 1);
    expect(d.drop('curtains', 'sleep', 0)).toBe('placed');
    expect(d.paper('sleep', 'dots')).toBe('done');
  });

  it('free play never fails and a piece only fits its own layer', () => {
    const d = new Dollhouse();
    d.free = true;
    expect(d.drop('picture', 'eat', 2)).toBe('placed');
    expect(d.drop('bed', 'eat', 2)).toBe('placed');
    expect(d.drop('bed', 'eat', 2, 'wall')).toBe('no-fit');
    d.seat('pip', 'eat', 2);
    d.seat('pip', 'sleep', 0);
    expect(d.own.eat.guest[2]).toBeNull();
    expect(d.own.sleep.guest[0]).toBe('pip');
  });

  it('plush guests nap, read or snack by what is on their slot', () => {
    const h = emptyHouse();
    place(h, 'bed', 'sleep', 0);
    place(h, 'lamp', 'read', 0);
    place(h, 'teapot', 'eat', 0);
    expect(guestDoes(h.sleep, 0)).toBe('nap');
    expect(guestDoes(h.read, 0)).toBe('read');
    expect(guestDoes(h.eat, 0)).toBe('snack');
    expect(guestDoes(h.eat, 1)).toBe('play');
  });

  it('only keeps a valid saved house', () => {
    expect(validHouse(null)).toBeUndefined();
    expect(validHouse({})).toBeUndefined();
    expect(validHouse(emptyHouse())).toBeUndefined();
    const h = validHouse({ sleep: { paper: 'stripes', wall: ['bed', 'picture'], floor: ['bed', 'nope'], rug: [true], guest: ['pip', 'wolf'] } });
    expect(h?.sleep.paper).toBe('stripes');
    expect(h?.sleep.wall).toEqual([null, 'picture', null]);
    expect(h?.sleep.floor).toEqual(['bed', null, null]);
    expect(h?.sleep.rug).toEqual([true, false, false]);
    expect(h?.sleep.guest).toEqual(['pip', null, null]);
  });

  it('a saved house loads into free play untouched by guided goals', () => {
    const saved = emptyHouse();
    place(saved, 'plant', 'read', 1);
    const d = new Dollhouse(saved);
    expect(d.house.read.floor[1]).toBeNull();
    d.free = true;
    expect(d.house.read.floor[1]).toBe('plant');
    saved.read.floor[1] = null;
    expect(d.own.read.floor[1]).toBe('plant');
  });
});

describe('dollhouse progress', () => {
  it('keeps the free house per child, reloads it and forgets it on reset', () => {
    let data: string | null = null;
    const progress = new Progress({ getItem: () => data, setItem: (_, value) => { data = value; } });
    const h = emptyHouse();
    place(h, 'bed', 'sleep', 0);
    progress.setDollhouse(h);
    h.sleep.floor[0] = null;
    expect(progress.dollhouse?.sleep.floor[0]).toBe('bed');
    progress.load();
    expect(progress.dollhouse?.sleep.floor[0]).toBe('bed');
    const first = progress.child.id;
    progress.selectChild(progress.addChild(progress.freeBadges()[0])!);
    expect(progress.dollhouse).toBeUndefined();
    progress.selectChild(first);
    expect(progress.dollhouse?.sleep.floor[0]).toBe('bed');
    progress.setDollhouse(emptyHouse());
    expect(progress.dollhouse).toBeUndefined();
    place(h, 'lamp', 'read', 2);
    progress.setDollhouse(h);
    progress.reset();
    expect(progress.dollhouse).toBeUndefined();
  });
});
