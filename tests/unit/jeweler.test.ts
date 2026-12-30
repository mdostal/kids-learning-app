import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import { CENTER, GIFTS, Jeweler, LIGHT, MAX, WRIST, bare, friends, lessons, readJeweler, readStrand, type Goal } from '../../src/core/lantern/jeweler';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(j: Jeweler, goal: Goal) {
  if (goal.kind === 'name') return goal.part === 'clasp' ? j.clasp() : j.pick(goal.part);
  if (goal.kind === 'string') return j.pick(goal.piece);
  if (goal.kind === 'clasp') return j.clasp();
  for (let i = 0; i < goal.n; i++) j.pick('cube');
  return j.clasp();
}

function finishLesson(j: Jeweler) {
  let out: ReturnType<Jeweler['pick']> = false;
  for (const goal of j.lesson!.goals) out = answer(j, goal);
  return out;
}

describe('charm jeweler rules (PANT-2840)', () => {
  it('names the beads and the clasp; a wrong pick does nothing', () => {
    const j = new Jeweler();
    expect(j.lesson?.id).toBe('names');
    expect(j.pick('cube')).toBe(false);
    expect(j.clasp()).toBe(false);
    for (const part of ['pearl', 'cube', 'star', 'bell'] as const) expect(j.pick(part)).toBe('ok');
    expect(j.clasp()).toBe('lesson');
    expect(j.lesson?.id).toBe('ab');
  });

  it('copies AB, then ABB, closes each with the clasp, and opens free play', () => {
    const j = new Jeweler({ step: 1 });
    expect(j.clasp()).toBe(false);
    expect(j.pick('cube')).toBe(false);
    for (const p of ['pearl', 'cube', 'pearl', 'cube'] as const) expect(j.pick(p)).toBe('ok');
    expect(j.strand.beads).toEqual(['pearl', 'cube', 'pearl', 'cube']);
    expect(j.pick('pearl')).toBe(false);
    expect(j.clasp()).toBe('lesson');
    expect(j.lesson?.pattern).toEqual(['star', 'bell', 'bell', 'star', 'bell', 'bell']);
    expect(finishLesson(j)).toBe('light');
    expect(j.free).toBe(true);
    expect(j.step).toBe(LIGHT);
  });

  it('the mirror necklace matches round the shell', () => {
    const j = new Jeweler({ step: 3 });
    expect(j.strand.beads[CENTER]).toBe('shell');
    expect(j.pick('pearl')).toBe(false);
    for (const p of ['cube', 'star', 'pearl'] as const) expect(j.pick(p)).toBe('ok');
    const b = j.strand.beads;
    expect(b).toEqual([...b].reverse());
    expect(j.clasp()).toBe('lesson');
    expect(j.lesson?.id).toBe('wrist');
  });

  it('counts beads to fit the wrist: no clasp early, no bead past it, no charm', () => {
    const j = new Jeweler({ step: 4 });
    expect(j.pick('shell')).toBe(false);
    for (let i = 0; i < WRIST - 1; i++) expect(j.pick('star')).toBe('ok');
    expect(j.clasp()).toBe(false);
    expect(j.pick('bell')).toBe('ok');
    expect(j.pick('bell')).toBe(false);
    expect(j.strand.beads).toHaveLength(WRIST);
    expect(j.clasp()).toBe('all');
    expect(j.free).toBe(true);
    expect(j.step).toBe(0);
  });

  it('every lesson can be finished', () => {
    const j = new Jeweler();
    const outs = lessons.map(() => {
      j.free = false;
      return finishLesson(j);
    });
    expect(outs).toEqual(['lesson', 'lesson', 'light', 'lesson', 'all']);
  });

  it('free play keeps its own cord, so switching never solves a lesson', () => {
    const j = new Jeweler({ step: 1 });
    j.toggle();
    expect(j.pick('pearl')).toBe('ok');
    expect(j.cord('red')).toBe('ok');
    j.toggle();
    expect(j.strand.beads).toEqual([]);
    expect(j.cord('green')).toBe(false);
    expect(j.undo()).toBe(false);
    expect(j.wrap()).toBe(false);
  });

  it('free play strings up to MAX, clasps, undoes, and wraps gifts for friends in turn', () => {
    const j = new Jeweler();
    j.free = true;
    expect(j.clasp()).toBe(false);
    for (let i = 0; i < MAX; i++) expect(j.pick(i % 2 ? 'heart' : 'bell')).toBe('ok');
    expect(j.pick('pearl')).toBe(false);
    expect(j.wrap()).toBe(false);
    expect(j.clasp()).toBe('ok');
    expect(j.pick('pearl')).toBe(false);
    expect(j.undo()).toBe('ok');
    expect(j.strand.closed).toBe(false);
    expect(j.undo()).toBe('ok');
    expect(j.strand.beads).toHaveLength(MAX - 1);
    j.cord('purple');
    j.clasp();
    expect(j.nextFriend).toBe(friends[0]);
    expect(j.wrap()).toBe('ok');
    expect(j.gifts[0].to).toBe(friends[0]);
    expect(j.strand).toEqual(bare('purple'));
    for (let i = 0; i < GIFTS + 1; i++) {
      j.pick('star');
      j.clasp();
      j.wrap();
    }
    expect(j.gifts).toHaveLength(GIFTS);
    expect(j.gifts[0].strand.beads).toEqual(['star']);
  });
});

describe('saved charm jeweler (PANT-2840)', () => {
  it('round-trips the step, the free cord and the gifts', () => {
    const j = new Jeweler({ step: 3 });
    j.free = true;
    j.pick('shell');
    j.clasp();
    j.wrap();
    j.pick('pearl');
    const back = new Jeweler(readJeweler(JSON.parse(JSON.stringify(j.save())))!);
    expect(back.step).toBe(3);
    expect(back.gifts).toEqual([{ strand: { cord: 'blue', beads: ['shell'], closed: true }, to: friends[0] }]);
    back.free = true;
    expect(back.strand.beads).toEqual(['pearl']);
  });

  it('nothing worth keeping is undefined', () => {
    expect(readJeweler(new Jeweler().save())).toBeUndefined();
    expect(readJeweler(null)).toBeUndefined();
  });

  it('bounds and checks whatever localStorage holds', () => {
    const save = readJeweler({
      step: 99,
      strand: { cord: 'gold', beads: [...Array(40).fill('pearl'), 'rock'], closed: 'yes' },
      gifts: [...Array(9).fill({ strand: { beads: ['cube'], closed: true }, to: 'wick' }), { strand: { beads: ['cube'] }, to: 'wick' }, { strand: { beads: ['cube'], closed: true }, to: 'nobody' }],
    })!;
    expect(save.step).toBe(0);
    expect(save.strand).toEqual({ cord: 'blue', beads: Array(MAX).fill('pearl'), closed: false });
    expect(save.gifts).toHaveLength(GIFTS);
    expect(readStrand({ beads: [], closed: true })?.closed).toBe(false);
  });

  it('readStrand deep-copies', () => {
    const s = bare();
    const c = readStrand(s)!;
    c.beads.push('pearl');
    expect(s.beads).toEqual([]);
  });
});

describe('charm jeweler progress (PANT-2840)', () => {
  it('keeps the bench per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const j = new Jeweler({ step: 2 });
    j.free = true;
    j.pick('bell');
    j.clasp();
    j.wrap();
    p.setJeweler(j.save());
    expect(new Progress(store).child.jeweler?.gifts?.[0].strand.beads).toEqual(['bell']);
    expect(new Progress(store).child.jeweler?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.jeweler).toBeUndefined();
    p.setJeweler(new Jeweler().save());
    expect(p.child.jeweler).toBeUndefined();
    p.setJeweler(j.save());
    p.reset();
    expect(new Progress(store).child.jeweler).toBeUndefined();
  });
});
