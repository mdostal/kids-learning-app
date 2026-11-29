import { describe, expect, it } from 'vitest';
import { Score, shuffle, wrong } from '../../src/core/activity';
import { HOLDERS, holdersForNight, Menorah, nightsFor } from '../../src/core/hanukkah/menorah';
import { applyLetter, Dreidel, LETTER_MOVE, LETTERS, MOVES, refill, type Move } from '../../src/core/hanukkah/dreidel';
import { GRATE_TAPS, Latkes, SIDE_ONE_MS, SIDE_TWO_MS } from '../../src/core/hanukkah/latkes';
import { bounds, Coloring, CRAYONS, DREIDEL_PAGE, MENORAH_PAGE, partsBigEnough, regionAt } from '../../src/core/hanukkah/coloring';
import { Palette } from '../../src/core/palette';

/** A predictable "random" sequence. */
function seq(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('shared activity score', () => {
  it('right scores, wrong never takes points away, done happens once', () => {
    const s = new Score();
    s.apply({ kind: 'right' });
    s.apply(wrong('x'));
    expect(s.points).toBe(1);
    expect(s.hints).toBe(1);
    expect(s.apply({ kind: 'done' }).kind).toBe('done');
    expect(s.done).toBe(true);
    expect(s.apply({ kind: 'done' }).kind).toBe('ignored');
    expect(s.points).toBe(2);
  });

  it('shuffle keeps every item', () => {
    expect(shuffle([1, 2, 3, 4], seq(0.9, 0.1, 0.5)).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('menorah', () => {
  it('night n has n candles on the right; the shamash is extra (8 holders)', () => {
    expect(HOLDERS).toBe(8);
    expect(holdersForNight(1)).toEqual([7]);
    expect(holdersForNight(3)).toEqual([5, 6, 7]);
    expect(holdersForNight(8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(() => holdersForNight(9)).toThrow();
    expect(() => holdersForNight(0)).toThrow();
  });

  it('Easy plays nights 1, 2, 3; Hard plays two nights from 4 to 8, in order', () => {
    expect(nightsFor('easy', Math.random)).toEqual([1, 2, 3]);
    for (let k = 0; k < 20; k++) {
      const n = nightsFor('hard', Math.random);
      expect(n).toHaveLength(2);
      expect(n[0]).toBeLessThan(n[1]);
      n.forEach((x) => expect(x).toBeGreaterThanOrEqual(4));
      n.forEach((x) => expect(x).toBeLessThanOrEqual(8));
    }
  });

  it('Easy, right: shamash then each candle, night by night, then done and its star', () => {
    const m = new Menorah('easy');
    for (const night of [1, 2, 3]) {
      expect(m.night).toBe(night);
      expect([...m.placed].sort()).toEqual(holdersForNight(night));
      expect(m.tapShamash().kind).toBe('right');
      const holders = holdersForNight(night);
      holders.forEach((h, i) => {
        const f = m.tapHolder(h);
        expect(f.kind).toBe(night === 3 && i === holders.length - 1 ? 'done' : 'right');
      });
      if (night < 3) {
        expect(m.nightComplete).toBe(true);
        expect(m.nextNight()).toBe(true);
      }
    }
    expect(m.score.done).toBe(true);
    expect(m.phase).toBe('finished');
    // 3 shamash lights + 1 + 2 + 3 candles
    expect(m.score.points).toBe(9);
  });

  it('Easy lets the candles be lit in any order', () => {
    const m = new Menorah('easy');
    m.tapShamash();
    m.nextNight(); // not yet: night 1 isn't lit
    expect(m.night).toBe(1);
    m.tapHolder(7);
    m.nextNight();
    m.tapShamash();
    expect(m.tapHolder(7).kind).toBe('right');
    expect(m.tapHolder(6).kind).toBe('right');
  });

  it('wrong + hint: a candle before the shamash, an empty holder; nothing is lost', () => {
    const m = new Menorah('easy');
    expect(m.tapHolder(7)).toEqual({ kind: 'wrong', hint: 'shamash-first' });
    m.tapShamash();
    expect(m.tapHolder(0)).toEqual({ kind: 'wrong', hint: 'no-candle' });
    expect(m.score.points).toBe(1);
    expect(m.score.hints).toBe(2);
    expect(m.tapHolder(7).kind).toBe('right');
    expect(m.tapHolder(7).kind).toBe('ignored'); // already lit
    expect(m.tapShamash().kind).toBe('ignored');
  });

  it('Hard, right: place from the right, shamash, light from the left (newest first)', () => {
    const m = new Menorah('hard', seq(0)); // shuffle with 0s -> nights [5, 6]... any valid pair
    const nights = [...m.nights];
    nights.forEach((night, k) => {
      expect(m.phase).toBe('place');
      for (let i = 0; i < night; i++) {
        expect(m.nextHolder).toBe(7 - i);
        expect(m.tapHolder(7 - i).kind).toBe('right');
      }
      expect(m.phase).toBe('shamash');
      m.tapShamash();
      const order = holdersForNight(night); // leftmost first, then left to right
      order.forEach((h, i) => {
        expect(m.nextCandle).toBe(h);
        const f = m.tapHolder(h);
        expect(f.kind).toBe(k === nights.length - 1 && i === order.length - 1 ? 'done' : 'right');
      });
      m.nextNight();
    });
    expect(m.score.done).toBe(true);
  });

  it('Hard, wrong + hint: placing from the left, shamash too early, lighting the oldest first', () => {
    const m = new Menorah('hard', seq(0));
    expect(m.tapHolder(0)).toEqual({ kind: 'wrong', hint: 'from-right' });
    expect(m.tapShamash()).toEqual({ kind: 'wrong', hint: 'place-first' });
    for (let i = 0; i < m.night; i++) m.tapHolder(7 - i);
    expect(m.tapHolder(7)).toEqual({ kind: 'wrong', hint: 'shamash-first' });
    m.tapShamash();
    expect(m.tapHolder(7)).toEqual({ kind: 'wrong', hint: 'from-left' });
    expect(m.tapHolder(8 - m.night).kind).toBe('right');
    expect(m.score.hints).toBe(4);
  });
});

describe('dreidel', () => {
  it('the four letters and what they mean in the game', () => {
    expect(LETTERS).toEqual(['nun', 'gimel', 'hei', 'shin']);
    expect(LETTER_MOVE).toEqual({ nun: 'nothing', gimel: 'take-all', hei: 'take-half', shin: 'put-one' });
  });

  it('nun nothing, gimel all, hei half rounded up, shin put one in', () => {
    expect(applyLetter('nun', { pot: 4, mine: 3 })).toEqual({ pot: 4, mine: 3 });
    expect(applyLetter('gimel', { pot: 4, mine: 3 })).toEqual({ pot: 0, mine: 7 });
    expect(applyLetter('hei', { pot: 4, mine: 3 })).toEqual({ pot: 2, mine: 5 });
    expect(applyLetter('hei', { pot: 5, mine: 0 })).toEqual({ pot: 2, mine: 3 });
    expect(applyLetter('shin', { pot: 4, mine: 3 })).toEqual({ pot: 5, mine: 2 });
    expect(applyLetter('shin', { pot: 4, mine: 0 })).toEqual({ pot: 4, mine: 0 });
  });

  it('everyone puts one in when the pot is empty or has one coin', () => {
    expect(refill({ pot: 0, mine: 3 })).toEqual({ pot: 2, mine: 2 });
    expect(refill({ pot: 1, mine: 3 })).toEqual({ pot: 3, mine: 2 });
    expect(refill({ pot: 2, mine: 3 })).toEqual({ pot: 2, mine: 3 });
    expect(refill({ pot: 0, mine: 0 })).toEqual({ pot: 1, mine: 0 }); // Nubbin still puts one in
  });

  it('Easy: four spins, every letter once, two pictures with the right one among them', () => {
    const d = new Dreidel('easy');
    expect([...d.spins].sort()).toEqual([...LETTERS].sort());
    for (let i = 0; i < 4; i++) {
      d.spin();
      expect(d.choices).toHaveLength(2);
      expect(d.choices).toContain(LETTER_MOVE[d.letter!]);
      expect(d.choose(LETTER_MOVE[d.letter!]).kind).toBe(i === 3 ? 'done' : 'right');
    }
    expect(d.score.done).toBe(true);
    expect(d.score.points).toBe(4);
  });

  it('Hard: six spins (every letter at least once), all four pictures', () => {
    const d = new Dreidel('hard');
    expect(d.spins).toHaveLength(6);
    expect(new Set(d.spins).size).toBe(4);
    d.spin();
    expect([...d.choices].sort()).toEqual([...MOVES].sort());
  });

  it('wrong + hint: the hint says what the letter means; coins only change on the right move', () => {
    const d = new Dreidel('hard', seq(0));
    expect(d.choose('nothing')).toEqual({ kind: 'wrong', hint: 'spin-first' });
    d.spin();
    const letter = d.letter!;
    const bad = MOVES.find((m) => m !== LETTER_MOVE[letter]) as Move;
    const before = { ...d.coins };
    expect(d.choose(bad)).toEqual({ kind: 'wrong', hint: `means-${letter}` });
    expect(d.coins).toEqual(before);
    expect(d.score.points).toBe(0);
    expect(d.choose(LETTER_MOVE[letter]).kind).toBe('right');
    expect(d.score.points).toBe(1);
    expect(d.choose(LETTER_MOVE[letter])).toEqual({ kind: 'wrong', hint: 'spin-first' }); // spin again first
  });

  it('starts with both players having put a coin in', () => {
    const d = new Dreidel('easy');
    expect(d.coins).toEqual({ pot: 2, mine: 4 });
  });
});

describe('latkes', () => {
  function fryAll(l: Latkes) {
    l.tick(SIDE_ONE_MS);
    l.pan.forEach((_, i) => l.flip(i));
    l.tick(SIDE_TWO_MS);
  }

  it('right: grate, mix, scoop 3 (Easy), flip when golden, topping -> done', () => {
    const l = new Latkes('easy');
    expect(l.glowing).toBe('grate');
    for (let i = 0; i < GRATE_TAPS; i++) expect(l.use('grate').kind).toBe('right');
    expect(l.glowing).toBe('mix');
    expect(l.use('mix').kind).toBe('right');
    for (let i = 0; i < 3; i++) expect(l.use('scoop').kind).toBe('right');
    expect(l.step).toBe('fry');
    expect(l.tick(SIDE_ONE_MS - 1)).toBe(false);
    l.tick(1);
    expect(l.pan.every((p) => p.state === 'golden')).toBe(true);
    expect(l.flip(0).kind).toBe('right');
    l.flip(1);
    l.flip(2);
    l.tick(SIDE_TWO_MS);
    expect(l.step).toBe('topping');
    expect(l.addTopping('applesauce').kind).toBe('done');
    expect(l.score.done).toBe(true);
    expect(l.score.points).toBe(GRATE_TAPS + 1 + 3 + 3 + 1);
  });

  it('sour cream is right too, and Hard makes 5 with nothing glowing', () => {
    const l = new Latkes('hard');
    expect(l.target).toBe(5);
    expect(l.glowing).toBeNull();
    for (let i = 0; i < GRATE_TAPS; i++) l.use('grate');
    l.use('mix');
    for (let i = 0; i < 5; i++) l.use('scoop');
    fryAll(l);
    expect(l.addTopping('sour-cream').kind).toBe('done');
  });

  it('wrong + hint: out of order, too many latkes, flipping too soon, topping too soon', () => {
    const l = new Latkes('easy');
    expect(l.use('mix')).toEqual({ kind: 'wrong', hint: 'now-grate' });
    expect(l.addTopping('applesauce')).toEqual({ kind: 'wrong', hint: 'now-grate' });
    for (let i = 0; i < GRATE_TAPS; i++) l.use('grate');
    expect(l.use('scoop')).toEqual({ kind: 'wrong', hint: 'now-mix' });
    expect(l.use('grate').kind).toBe('ignored'); // already grated
    l.use('mix');
    for (let i = 0; i < 3; i++) l.use('scoop');
    expect(l.use('scoop')).toEqual({ kind: 'wrong', hint: 'enough' });
    expect(l.pan).toHaveLength(3);
    expect(l.flip(0)).toEqual({ kind: 'wrong', hint: 'wait-golden' });
    const points = l.score.points;
    expect(l.score.hints).toBe(5);
    fryAll(l);
    expect(l.score.points).toBe(points + 3);
  });
});

describe('coloring page', () => {
  it('Easy is the dreidel page, Hard the menorah page with 8 candles and the shamash', () => {
    expect(new Coloring('easy').page).toBe(DREIDEL_PAGE);
    const hard = new Coloring('hard').page;
    expect(hard).toBe(MENORAH_PAGE);
    expect(hard.regions.filter((r) => r.id.startsWith('candle-'))).toHaveLength(8);
    const shamash = bounds(hard.regions.find((r) => r.id === 'shamash')!.points);
    const candle = bounds(hard.regions.find((r) => r.id === 'candle-0')!.points);
    expect(shamash.y).toBeLessThan(candle.y); // the shamash stands higher
  });

  it('every part is big enough to tap and inside the page; parts do not overlap', () => {
    for (const page of [DREIDEL_PAGE, MENORAH_PAGE]) {
      expect(partsBigEnough(page)).toBe(true);
      for (const r of page.regions) {
        const b = bounds(r.points);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(page.width);
        expect(b.y + b.height).toBeLessThanOrEqual(page.height);
        // the middle of each part's box finds that part
        const c = [b.x + b.width / 2, b.y + b.height / 2] as const;
        expect(regionAt(page, c)?.id, `${page.id}/${r.id}`).toBe(r.id);
      }
    }
  });

  it('crayons are palette colors', () => {
    for (const c of CRAYONS) expect(Palette[c as keyof typeof Palette], c).toBeTypeOf('number');
  });

  it('right: filling every part finishes the page once; any color is right', () => {
    const c = new Coloring('easy');
    const ids = c.page.regions.map((r) => r.id);
    ids.forEach((id, i) => {
      c.pick(CRAYONS[i % CRAYONS.length]);
      expect(c.fill(id).kind).toBe(i === ids.length - 1 ? 'done' : 'right');
    });
    expect(c.score.points).toBe(ids.length);
    c.pick('sun');
    expect(c.fill(ids[1]).kind).toBe('ignored'); // recoloring still works, no more points
    expect(c.fills.get(ids[1])).toBe('sun');
  });

  it('wrong + hint: tapping off the picture; recoloring before done scores nothing', () => {
    const c = new Coloring('easy');
    expect(c.tap([5, 5])).toEqual({ kind: 'wrong', hint: 'tap-picture' });
    expect(c.tap([265, 60]).kind).toBe('right'); // handle
    c.pick('coral');
    expect(c.tap([265, 60]).kind).toBe('ignored');
    expect(c.fills.get('handle')).toBe('coral');
    expect(c.score.points).toBe(1);
  });
});
