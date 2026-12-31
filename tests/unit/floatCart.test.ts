import { describe, expect, it } from 'vitest';
import { COUNTER, FloatCart, LIGHT_GOALS, ORDERS, TOWER, emptyTreat, fits, parseCart, sortItems, treatName } from '../../src/core/lantern/floatCart';

/** Play Guided Light through: the colours, the counts, then warm and cold. */
function playLight(cart: FloatCart) {
  for (const goal of LIGHT_GOALS) {
    expect(cart.cue).toBe(goal.cue);
    if (goal.kind === 'sort') {
      expect(cart.sort(sortItems[goal.item])).toBe('good');
      continue;
    }
    if (goal.kind === 'flavor') expect(cart.add(goal.flavor)).toBe('good');
    else for (let i = 1; i <= goal.n; i++) expect(cart.add('vanilla')).toBe(i === goal.n ? 'good' : 'changed');
    expect(cart.cue).toBe('serve');
    expect(cart.serve()).toBe('good');
  }
}

/** Play Guided Deeper through: each order bottom to top, then the bell. */
function playOrders(cart: FloatCart) {
  for (const order of ORDERS) {
    expect(cart.cue).toBe(order.cue);
    expect(cart.treat.holder).toBe(order.holder);
    order.layers.forEach((l, i) => expect(cart.add(l)).toBe(i === 2 ? 'good' : 'changed'));
    expect(cart.serve()).toBe('good');
  }
}

describe('the float cart rules', () => {
  it('names treats by what is in them', () => {
    expect(treatName({ holder: 'mug', layers: ['cocoa', 'cream'], stick: true })).toBe('hot cocoa');
    expect(treatName({ holder: 'cone', layers: ['mint'], stick: false })).toBe('ice cream cone');
    expect(treatName({ holder: 'cup', layers: ['mint', 'cream'], stick: false })).toBe('sundae');
    expect(treatName({ holder: 'cone', layers: ['mint', 'lemon', 'grape', 'orange', 'vanilla'], stick: false })).toBe('scoop tower');
    expect(treatName({ holder: 'cone', layers: ['mallow', 'mallow', 'mallow'], stick: false })).toBe('marshmallow monster');
  });

  it('pours cocoa only into an empty mug, and stacks no higher than the tower', () => {
    expect(fits(emptyTreat('cone'), 'cocoa')).toBe(false);
    expect(fits(emptyTreat('mug'), 'cocoa')).toBe(true);
    expect(fits({ holder: 'mug', layers: ['mint'], stick: false }, 'cocoa')).toBe(false);
    expect(fits({ holder: 'cone', layers: Array(TOWER).fill('mint'), stick: false }, 'lemon')).toBe(false);
  });

  it('Guided Light: a wrong colour is not scooped and the cue stays; the right one asks for the bell', () => {
    const cart = new FloatCart();
    expect(cart.cue).toBe('pink');
    expect(cart.add('lemon')).toBe('wrong');
    expect(cart.treat.layers).toEqual([]);
    expect(cart.serve()).toBe('wrong');
    expect(cart.add('strawberry')).toBe('good');
    expect(cart.phase).toBe('serve');
    expect(cart.add('strawberry')).toBe('wrong');
    expect(cart.serve()).toBe('good');
    expect(cart.served?.layers).toEqual(['strawberry']);
    expect(cart.cue).toBe('green');
  });

  it('counting stops at the number asked for, and only scoops count', () => {
    const cart = new FloatCart();
    cart.add('strawberry');
    cart.serve();
    cart.add('mint');
    cart.serve();
    expect(cart.cue).toBe('three');
    expect(cart.add('cream')).toBe('wrong');
    cart.add('lemon');
    cart.add('grape');
    expect(cart.add('orange')).toBe('good');
    expect(cart.add('mint')).toBe('wrong');
    expect(cart.treat.layers.length).toBe(3);
  });

  it('warm or cold: a wrong side keeps the treat; the right one moves on', () => {
    const cart = new FloatCart();
    for (let i = 0; i < 4; i++) cart.step++;
    expect(cart.phase).toBe('sort');
    expect(cart.cue).toBe('sort-sorbet');
    expect(cart.sort('warm')).toBe('wrong');
    expect(cart.cue).toBe('sort-sorbet');
    expect(cart.sort('cold')).toBe('good');
    expect(cart.cue).toBe('sort-cocoa');
    expect(cart.add('mint')).toBe('wrong');
  });

  it('Guided Deeper: orders are built bottom, middle, top, and a wrong layer is never added', () => {
    const cart = new FloatCart({ done: 1, counter: [] });
    expect(cart.cue).toBe('order1');
    expect(cart.add('strawberry')).toBe('wrong');
    expect(cart.add('lemon')).toBe('changed');
    expect(cart.cue).toBe('middle');
    expect(cart.add('blueberry')).toBe('wrong');
    expect(cart.add('strawberry')).toBe('changed');
    expect(cart.cue).toBe('top');
    expect(cart.add('blueberry')).toBe('good');
    expect(cart.cue).toBe('serve');
    expect(cart.hold('cup')).toBe('wrong');
    expect(cart.toggleStick()).toBe('wrong');
    expect(cart.slurp()).toBe(false);
  });

  it('plays both lessons through into free play and keeps the counter', () => {
    const cart = new FloatCart();
    playLight(cart);
    expect(cart.finished).toBe(true);
    cart.next();
    expect(cart.done).toBe(1);
    playOrders(cart);
    cart.next();
    expect(cart.done).toBe(2);
    expect(cart.free).toBe(true);
    expect(cart.cue).toBe('free');
    expect(cart.counter.length).toBe(7);
    expect(cart.counter.at(-1)?.layers).toEqual(['mint', 'grape', 'cream']);
  });

  it('free play: any holder, a cinnamon stick, ten-scoop towers and slurping', () => {
    const cart = new FloatCart({ done: 2, counter: [] });
    expect(cart.serve()).toBe('wrong');
    expect(cart.hold('mug')).toBe('changed');
    expect(cart.add('cocoa')).toBe('changed');
    expect(cart.add('mallow')).toBe('changed');
    expect(cart.toggleStick()).toBe('changed');
    expect(cart.hold('cone')).toBe('changed');
    expect(cart.treat).toEqual({ holder: 'cone', layers: ['mallow'], stick: true });
    for (let i = 1; i < TOWER; i++) expect(cart.add('grape')).toBe('changed');
    expect(cart.add('grape')).toBe('wrong');
    expect(cart.slurp()).toBe(true);
    expect(cart.treat.layers).toEqual([]);
    cart.add('lemon');
    expect(cart.serve()).toBe('good');
    expect(cart.counter).toEqual([{ holder: 'cone', layers: ['lemon'], stick: false }]);
    cart.switchMode();
    expect(cart.cue).toBe('pink');
  });

  it('reads a save defensively', () => {
    expect(parseCart(undefined)).toBeUndefined();
    expect(parseCart({ done: 0, counter: [] })).toBeUndefined();
    expect(parseCart({ done: 7, counter: [{ holder: 'cone', layers: ['mint'] }] })).toEqual({ done: 0, counter: [{ holder: 'cone', layers: ['mint'], stick: false }] });
    const save = parseCart({
      done: 2,
      counter: [
        { holder: 'bucket', layers: ['mint'] },
        { holder: 'cone', layers: ['cocoa', 'mint', 'soap', 'cream'], stick: 'yes' },
        ...Array.from({ length: 12 }, () => ({ holder: 'cup', layers: Array(20).fill('lemon') })),
      ],
    });
    expect(save?.done).toBe(2);
    expect(save?.counter.length).toBe(COUNTER);
    expect(save?.counter.every(t => t.layers.length === TOWER)).toBe(true);
    expect(parseCart({ done: 1, counter: [{ holder: 'cone', layers: ['cocoa', 'mint', 'soap', 'cream'], stick: 'yes' }] })?.counter[0]).toEqual({ holder: 'cone', layers: ['mint', 'cream'], stick: false });
  });
});
