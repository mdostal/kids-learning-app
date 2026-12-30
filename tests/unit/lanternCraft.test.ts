import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import { BORDER, LanternCraft, LIGHT, PANELS, POSTS, harmonyOf, lessons, plain, readCraft, readLantern, type Goal } from '../../src/core/lantern/lanternCraft';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(craft: LanternCraft, goal: Goal) {
  if (goal.kind === 'tint') return craft.paint(goal.panel, goal.harmony === 'warm' ? 'orange' : 'blue');
  if (goal.kind === 'border') return craft.stamp(goal.slot, goal.shape);
  return craft.shape(goal.shape);
}

function finishLesson(craft: LanternCraft) {
  let out = answer(craft, craft.goal!);
  while (out === 'ok') out = answer(craft, craft.goal!);
  return out;
}

describe('lantern craft rules (PANT-2836)', () => {
  it('names the four shapes, then unfolds halves, then opens free play', () => {
    const craft = new LanternCraft();
    expect(craft.lesson?.id).toBe('shapes');
    expect(craft.shape('star')).toBe(false);
    expect(craft.shape('circle')).toBe('ok');
    expect(craft.goal).toEqual({ kind: 'shape', shape: 'triangle' });
    craft.shape('triangle');
    craft.shape('star');
    expect(craft.shape('crescent')).toBe('lesson');
    expect(craft.lesson?.id).toBe('fold');
    expect(craft.goal).toEqual({ kind: 'fold', shape: 'star' });
    expect(finishLesson(craft)).toBe('light');
    expect(craft.step).toBe(LIGHT);
    expect(craft.free).toBe(true);
  });

  it('a warm lantern takes only warm paper, and only on the glowing panel', () => {
    const craft = new LanternCraft({ step: 2 });
    expect(craft.lesson?.id).toBe('warm');
    expect(craft.tint('blue')).toBe(false);
    expect(craft.paint(1, 'red')).toBe(false);
    expect(craft.paint(0, 'red')).toBe('ok');
    expect(craft.tint('yellow')).toBe('ok');
    expect(craft.lantern.tints.slice(0, 2)).toEqual(['red', 'yellow']);
    craft.tint('orange');
    expect(craft.tint('red')).toBe('lesson');
    expect(craft.lesson?.id).toBe('cool');
    expect(craft.tint('red')).toBe(false);
    expect(craft.tint('purple')).toBe('ok');
  });

  it('the border repeats star, circle; every lesson done opens free play again', () => {
    const craft = new LanternCraft({ step: 4 });
    expect(craft.goal).toEqual({ kind: 'border', slot: 4, shape: 'star' });
    expect(craft.stamp(4, 'circle')).toBe(false);
    expect(craft.stamp(5, 'circle')).toBe(false);
    expect(craft.shape('star')).toBe('ok');
    expect(craft.lantern.border[4]).toBe('star');
    expect(craft.stamp(5, 'circle')).toBe('all');
    expect(craft.step).toBe(0);
    expect(craft.free).toBe(true);
  });

  it('every lesson can be finished', () => {
    const craft = new LanternCraft();
    const outcomes = lessons.map(() => {
      craft.free = false;
      return finishLesson(craft);
    });
    expect(outcomes).toEqual(['lesson', 'light', 'lesson', 'lesson', 'all']);
  });

  it('free play keeps its own lantern, so switching never solves a lesson', () => {
    const craft = new LanternCraft({ step: 2 });
    craft.toggle();
    expect(craft.cut(0, 'star')).toBe('ok');
    expect(craft.paint(0, 'blue')).toBe('ok');
    expect(craft.stamp(0, 'crescent')).toBe('ok');
    expect(craft.tassel('green')).toBe('ok');
    craft.toggle();
    expect(craft.lantern.tints).toEqual(plain().tints);
    expect(craft.cut(0, 'star')).toBe(false);
    expect(craft.tassel('red')).toBe(false);
    expect(craft.hang()).toBe(false);
  });

  it('hangs lanterns on five posts, oldest goes first, and starts a fresh one', () => {
    const craft = new LanternCraft();
    craft.free = true;
    for (let i = 0; i < POSTS + 1; i++) {
      craft.paint(0, i % 2 ? 'red' : 'blue');
      craft.cut(1, i === 0 ? 'star' : 'circle');
      expect(craft.hang()).toBe('ok');
      expect(craft.lantern).toEqual(plain());
    }
    expect(craft.hung).toHaveLength(POSTS);
    expect(craft.hung[0].tints[0]).toBe('red');
    expect(craft.hung.every(l => l.cuts[1] === 'circle')).toBe(true);
  });

  it('rejects panels and slots out of range', () => {
    const craft = new LanternCraft();
    craft.free = true;
    expect(craft.paint(PANELS, 'red')).toBe(false);
    expect(craft.paint(-1, 'red')).toBe(false);
    expect(craft.paint(0.5, 'red')).toBe(false);
    expect(craft.stamp(BORDER, 'star')).toBe(false);
    expect(craft.cut(PANELS, 'star')).toBe(false);
  });

  it('sorts colors into warm and cool', () => {
    expect(['red', 'orange', 'yellow'].map(c => harmonyOf(c as 'red'))).toEqual(['warm', 'warm', 'warm']);
    expect(['blue', 'green', 'purple'].map(c => harmonyOf(c as 'blue'))).toEqual(['cool', 'cool', 'cool']);
  });
});

describe('saved lantern craft (PANT-2836)', () => {
  it('round-trips the step, the free lantern and the hung row', () => {
    const craft = new LanternCraft({ step: 3 });
    craft.free = true;
    craft.paint(2, 'green');
    craft.hang();
    craft.cut(3, 'crescent');
    craft.tassel('yellow');
    const saved = readCraft(JSON.parse(JSON.stringify(craft.save())))!;
    expect(saved.step).toBe(3);
    expect(saved.hung).toHaveLength(1);
    expect(saved.hung![0].tints[2]).toBe('green');
    expect(saved.lantern?.cuts[3]).toBe('crescent');
    const again = new LanternCraft(saved);
    expect(again.lesson?.id).toBe('cool');
    again.free = true;
    expect(again.lantern.tassel).toBe('yellow');
  });

  it('nothing worth keeping is undefined', () => {
    expect(readCraft(new LanternCraft().save())).toBeUndefined();
    expect(readCraft(null)).toBeUndefined();
    expect(readCraft('x')).toBeUndefined();
  });

  it('bounds and checks whatever localStorage holds', () => {
    const saved = readCraft({
      step: 99,
      lantern: { tints: ['red', 'pink', 7], cuts: ['heart', 'star', null, 'circle', 'star'], border: 'nope', tassel: 'gold' },
      hung: [...Array(9)].map(() => ({ tints: ['blue'] })).concat([null as never]),
    })!;
    expect(saved.step).toBe(0);
    expect(saved.lantern).toEqual({ tints: ['red', null, null, null], cuts: [null, 'star', null, 'circle'], border: Array(BORDER).fill(null) });
    expect(saved.hung).toHaveLength(POSTS);
    expect(new LanternCraft({ step: -2 }).step).toBe(0);
    expect(new LanternCraft({ step: 1.5 }).step).toBe(0);
  });

  it('readLantern deep-copies', () => {
    const live = plain();
    const copy = readLantern(live)!;
    copy.tints[0] = 'red';
    expect(live.tints[0]).toBeNull();
  });
});

describe('lantern craft progress (PANT-2836)', () => {
  it('keeps the workshop per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const craft = new LanternCraft({ step: 2 });
    craft.free = true;
    craft.paint(0, 'red');
    craft.hang();
    p.setLanternCraft(craft.save());
    expect(new Progress(store).child.lanternCraft?.hung?.[0].tints[0]).toBe('red');
    expect(new Progress(store).child.lanternCraft?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.lanternCraft).toBeUndefined();
    p.setLanternCraft(new LanternCraft().save());
    expect(p.child.lanternCraft).toBeUndefined();
    p.setLanternCraft(craft.save());
    p.reset();
    expect(new Progress(store).child.lanternCraft).toBeUndefined();
  });
});
