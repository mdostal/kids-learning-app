import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { CANDLES, KinaraGame, LIGHTING_ORDER, PRINCIPLES } from '../../src/core/activities/kinara';
import { HARVEST, HARVEST_MAX_ITEMS, HarvestGame } from '../../src/core/activities/harvest';
import { BEADS, PATTERN, PatternGame, UNITS, type Bead } from '../../src/core/activities/pattern';
import { ColoringGame, COLORING_PAGES, KWANZAA_CRAYONS, regionPoint, shapeContains } from '../../src/core/activities/coloring';
import { contentOf, MODES } from '../../src/core/progress';
import { ACTIVITY_AREA, doorStarAt, HARVEST_MAT, HUB_DOOR, QUESTION_NOTE } from '../../src/core/layout';

const SEEDS = [1, 2, 3, 42, 1234, 99999];

describe('light the kinara', () => {
  it('seven candles: three red on the left, one black in the middle, three green on the right', () => {
    expect(CANDLES).toEqual(['red', 'red', 'red', 'black', 'green', 'green', 'green']);
  });

  it('the black candle is lit first, then the others from left to right, one a day', () => {
    expect(LIGHTING_ORDER).toEqual([3, 0, 1, 2, 4, 5, 6]);
    expect(CANDLES[LIGHTING_ORDER[0]]).toBe('black');
    expect(new Set(LIGHTING_ORDER).size).toBe(7);
  });

  it('the seven principles, in day order', () => {
    expect(PRINCIPLES.map((p) => p.name)).toEqual(['Umoja', 'Kujichagulia', 'Ujima', 'Ujamaa', 'Nia', 'Kuumba', 'Imani']);
    expect(PRINCIPLES.map((p) => p.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('Easy glows the next candle; Hard does not', () => {
    expect(new KinaraGame('easy').glowNext).toBe(true);
    expect(new KinaraGame('hard').glowNext).toBe(false);
  });

  it.each(MODES)('%s: lighting in order earns a point a day and the star on day seven', (mode) => {
    const g = new KinaraGame(mode);
    for (let day = 1; day <= 7; day++) {
      const out = g.light(g.next!);
      expect(out).toMatchObject({ verdict: 'right', hint: 'none', roundDone: true, done: day === 7 });
      expect(g.day).toBe(day);
    }
    expect(g.points).toBe(7);
    expect(g.lit.every(Boolean)).toBe(true);
    expect(g.star).toBe(true);
    expect(g.next).toBeUndefined();
    expect(g.light(0)).toMatchObject({ verdict: 'ignored' });
  });

  // The same in every way of playing (Play too): a hint twice, then show-me on the third wrong try.
  it.each(MODES)('%s: a candle out of turn gets a gentle hint twice, then show-me on the third, and costs nothing', (mode) => {
    const g = new KinaraGame(mode);
    expect(g.light(0)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
    expect(g.light(6)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false });
    expect(g.light(0)).toMatchObject({ verdict: 'wrong', hint: 'show', done: false });
    expect(g.lit.some(Boolean)).toBe(false);
    expect(g.points).toBe(0);
    // Day one is still the black candle, and the next day starts with a fresh ladder.
    expect(g.light(3).verdict).toBe('right');
    expect(g.light(6)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.light(6)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.light(6)).toMatchObject({ verdict: 'wrong', hint: 'show' });
  });

  it('a candle that is already lit, or a tap off the kinara, is ignored', () => {
    const g = new KinaraGame('easy');
    g.light(3);
    expect(g.light(3).verdict).toBe('ignored');
    expect(g.light(-1).verdict).toBe('ignored');
    expect(g.light(7).verdict).toBe('ignored');
    expect(g.hints.tries).toBe(0);
  });
});

describe('harvest mat counting (muhindi and mazao)', () => {
  it.each(MODES)('%s: the number cards stand inside the panel, beside the mat, under the note, clear of each other', (mode) => {
    const c = contentOf(HARVEST, mode);
    const { mat, note, card } = HARVEST_MAT;
    const h = c.dots ? card.dotsH : card.h;
    const cards = Array.from({ length: c.choices }, (_, i) => HARVEST_MAT.cardAt(i, c.choices)).map((p) => ({ l: p.x - card.w / 2, r: p.x + card.w / 2, t: p.y - card.top, b: p.y - card.top + h }));
    const gap = 12;
    for (const [i, a] of cards.entries()) {
      expect(a.l).toBeGreaterThanOrEqual(mat.x + mat.w + gap);
      expect(a.r).toBeLessThanOrEqual(ACTIVITY_AREA.right - gap);
      expect(a.t).toBeGreaterThanOrEqual(note.y + QUESTION_NOTE.big.h / 2 + gap);
      expect(a.b).toBeLessThanOrEqual(ACTIVITY_AREA.bottom - gap);
      for (const b of cards.slice(i + 1)) expect(a.r + gap <= b.l || b.r + gap <= a.l || a.b + gap <= b.t || b.b + gap <= a.t).toBe(true);
    }
  });

  it.each(MODES)('%s: rounds stay in range with distinct choices that include the answer', (mode) => {
    const c = contentOf(HARVEST, mode);
    for (const seed of SEEDS) {
      const g = new HarvestGame(mode, seededRng(seed));
      expect(g.rounds).toHaveLength(c.rounds);
      expect(new Set(g.rounds.map((r) => r.n)).size).toBe(c.rounds);
      for (const r of g.rounds) {
        expect(r.n).toBeGreaterThanOrEqual(c.min);
        expect(r.n).toBeLessThanOrEqual(c.max);
        expect(r.choices).toHaveLength(c.choices);
        expect(new Set(r.choices).size).toBe(c.choices);
        expect(r.choices).toContain(r.n);
        expect([...r.choices].sort((a, b) => a - b)).toEqual(r.choices);
        expect(r.items.filter((i) => i === r.ask)).toHaveLength(r.n);
        expect(r.items.filter((i) => i !== r.ask)).toHaveLength(r.others);
        expect(r.items.length).toBeLessThanOrEqual(HARVEST_MAX_ITEMS);
      }
      // Corn and fruit take turns.
      expect(g.rounds[0].ask).not.toBe(g.rounds[1].ask);
      expect(g.rounds[1].ask).not.toBe(g.rounds[2].ask);
    }
  });

  it('Easy shows one kind with dots; Hard mixes in 2 to 4 of the other kind, numbers only', () => {
    for (const seed of SEEDS) {
      const easy = new HarvestGame('easy', seededRng(seed));
      expect(easy.showDots).toBe(true);
      for (const r of easy.rounds) expect(r.others).toBe(0);
      const hard = new HarvestGame('hard', seededRng(seed));
      expect(hard.showDots).toBe(false);
      for (const r of hard.rounds) {
        expect(r.others).toBeGreaterThanOrEqual(2);
        expect(r.others).toBeLessThanOrEqual(4);
      }
    }
  });

  it.each(MODES)('%s: the right number earns a point; three rounds give the star', (mode) => {
    const g = new HarvestGame(mode, seededRng(5));
    for (let i = 0; i < 3; i++) {
      const out = g.answer(g.current!.n);
      expect(out).toMatchObject({ verdict: 'right', roundDone: true, done: i === 2 });
    }
    expect(g.points).toBe(3);
    expect(g.star).toBe(true);
    expect(g.answer(1).verdict).toBe('ignored');
  });

  it.each(MODES)('%s: a wrong number gets a hint twice, then count-along on the third; a number not offered is ignored', (mode) => {
    const g = new HarvestGame(mode, seededRng(5));
    const r = g.current!;
    const wrong = r.choices.find((k) => k !== r.n)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.answer(99).verdict).toBe('ignored');
    // Hard: the total on the mat is not the answer when the other kind is mixed in.
    if (mode === 'hard') expect(r.items.length).not.toBe(r.n);
    expect(g.points).toBe(0);
    expect(g.round).toBe(0);
  });
});

describe('red, black and green bead patterns', () => {
  it.each(MODES)('%s: every string repeats its pattern and the gap has one right bead', (mode) => {
    for (const seed of SEEDS) {
      const g = new PatternGame(mode, seededRng(seed));
      expect(g.rounds).toHaveLength(contentOf(PATTERN, mode).rounds);
      for (const r of g.rounds) {
        r.beads.forEach((b, i) => expect(b).toBe(r.unit[i % r.unit.length]));
        expect(r.beads.length % r.unit.length).toBe(0);
        expect(r.beads.length).toBeGreaterThanOrEqual(r.unit.length * 2);
        // At least one whole pattern shows before the gap, so the answer can be worked out.
        expect(r.gap).toBeGreaterThanOrEqual(r.unit.length);
        expect(r.gap).toBeLessThan(r.beads.length);
        for (const b of r.unit) expect(BEADS).toContain(b);
      }
    }
  });

  it('Easy is two colors taking turns with the gap at the end', () => {
    for (const seed of SEEDS)
      for (const r of new PatternGame('easy', seededRng(seed)).rounds) {
        expect(r.unit).toHaveLength(2);
        expect(r.unit[0]).not.toBe(r.unit[1]);
        expect(r.gap).toBe(r.beads.length - 1);
      }
  });

  it('Hard plays three different longer patterns (ABC, AAB, ABB, AABB)', () => {
    const shape = (u: Bead[]) => u.map((b) => [...new Set(u)].indexOf(b)).join('');
    const allowed = UNITS.hard.map((u) => u.join(''));
    for (const seed of SEEDS) {
      const shapes = new PatternGame('hard', seededRng(seed)).rounds.map((r) => shape(r.unit));
      for (const s of shapes) expect(allowed).toContain(s);
      expect(new Set(shapes).size).toBe(3);
    }
  });

  it.each(MODES)('%s: the right bead earns a point; three rounds give the star', (mode) => {
    const g = new PatternGame(mode, seededRng(11));
    for (let i = 0; i < 3; i++) expect(g.pick(g.answer!)).toMatchObject({ verdict: 'right', roundDone: true, done: i === 2 });
    expect(g.points).toBe(3);
    expect(g.star).toBe(true);
    expect(g.pick('red').verdict).toBe('ignored');
  });

  it.each(MODES)('%s: a wrong bead gets a hint twice, then show-me on the third, and costs nothing', (mode) => {
    const g = new PatternGame(mode, seededRng(11));
    const wrong = BEADS.find((b) => b !== g.answer)!;
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.pick(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    expect(g.round).toBe(0);
    expect(g.pick('white' as Bead).verdict).toBe('ignored');
  });
});

describe('Kwanzaa coloring page', () => {
  const page = COLORING_PAGES.kwanzaa;

  it('the crayon box has red, black and green', () => {
    for (const c of ['red', 'black', 'green'] as const) expect(KWANZAA_CRAYONS).toContain(c);
    expect(page.crayons).toBe(KWANZAA_CRAYONS);
  });

  it.each(MODES)('%s: unique ids, and every part to color is tapped at its tap point', (mode) => {
    const g = new ColoringGame(mode, page);
    expect(new Set(g.regions.map((r) => r.id)).size).toBe(g.regions.length);
    for (const r of g.regions.filter((r) => !r.preset)) {
      const c = regionPoint(r);
      expect(shapeContains(r.shape, c.x, c.y), r.id).toBe(true);
      expect(g.regionAt(c.x, c.y)?.id, r.id).toBe(r.id);
    }
  });

  it('Easy comes with the candles already red, black and green; Hard lets the child color them', () => {
    const easy = new ColoringGame('easy', page);
    const candles = ['candle-1', 'candle-2', 'candle-3', 'candle-4', 'candle-5', 'candle-6', 'candle-7'];
    expect(candles.map((id) => easy.fills.get(id))).toEqual(['red', 'red', 'red', 'black', 'green', 'green', 'green']);
    const hard = new ColoringGame('hard', page);
    for (const id of candles) expect(hard.fills.has(id)).toBe(false);
    const toColor = (g: ColoringGame) => g.regions.filter((r) => !r.preset).length;
    expect(toColor(easy)).toBe(5);
    expect(toColor(hard)).toBeGreaterThan(toColor(easy));
  });

  it('only crayons in this box can be picked', () => {
    const g = new ColoringGame('easy', page);
    g.pickColor('white');
    expect(g.brush).toBeNull();
    g.pickColor('black');
    expect(g.brush).toBe('black');
  });

  it.each(MODES)('%s: coloring every part gives the star, once; pre-colored parts earn no points', (mode) => {
    const g = new ColoringGame(mode, page);
    const parts = g.regions.filter((r) => !r.preset).length;
    const c0 = regionPoint(g.nextBlank!);
    // No crayon yet: a hint in every way of playing (Play too), and no point.
    expect(g.tapAt(c0.x, c0.y)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.points).toBe(0);
    g.pickColor('green');
    let out;
    for (let i = 0; i < g.regions.length && g.nextBlank; i++) {
      const c = regionPoint(g.nextBlank);
      out = g.tapAt(c.x, c.y);
    }
    expect(out!.done).toBe(true);
    expect(g.points).toBe(parts);
    expect(g.tapAt(c0.x, c0.y).done).toBe(false);
  });
});

describe('door stars wrap into rows', () => {
  it('puts at most perRow stars in a row, each row centred, extra rows above', () => {
    const at = Array.from({ length: 6 }, (_, i) => doorStarAt(i, 6));
    expect(at.filter((p) => p.dy === 0)).toHaveLength(HUB_DOOR.perRow);
    expect(at.slice(4).map((p) => p.dy)).toEqual([-HUB_DOOR.rowGap, -HUB_DOOR.rowGap]);
    expect(at[4]!.dx + at[5]!.dx).toBe(0);
    expect(doorStarAt(0, 3).dx + doorStarAt(2, 3).dx).toBe(0);
  });
});
