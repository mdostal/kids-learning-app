import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  ARCH_LEFT, ARCH_RIGHT, ARCH_SHELLS, COLS, LEVELS, LIGHT, STEP_COL, SandcastleStudio, lessons, readBeach, readSandSave, stable,
} from '../../src/core/lantern/sandcastle';

/** Play one guided lesson through with the right answers. */
function finish(studio: SandcastleStudio) {
  const outcomes = [];
  for (let goal = studio.goal; goal; goal = studio.free ? undefined : studio.goal) {
    const before = studio.step;
    if (goal.kind === 'compare') outcomes.push(studio.choose(goal.answer));
    else if (goal.kind === 'treasure') outcomes.push(studio.treasure(goal.treasure));
    else if (goal.kind === 'stack') outcomes.push(studio.pack(goal.size));
    else outcomes.push(studio.decorate(goal.deco));
    if (studio.step !== before) break;
  }
  return outcomes;
}

describe('sandcastle beach rules (PANT-2845)', () => {
  it('Guided Light compares, with the right answer on both sides', () => {
    const studio = new SandcastleStudio();
    expect(studio.lesson?.id).toBe('compare');
    const answers = lessons[0].goals.map(g => (g.kind === 'compare' ? g.answer : -1));
    expect(answers).toContain(0);
    expect(answers).toContain(1);
    const goal = studio.goal;
    if (goal?.kind !== 'compare') throw new Error('compare first');
    expect(studio.choose(goal.answer ? 0 : 1)).toBe(false);
    expect(studio.goal).toBe(goal);
    expect(finish(studio).at(-1)).toBe('lesson');
    expect(studio.lesson?.id).toBe('treasures');
  });

  it('the compare cards really are tall/short, wide/narrow and heavy/light', () => {
    for (const goal of lessons[0].goals) {
      if (goal.kind !== 'compare') throw new Error('compare lesson');
      const right = goal.pair[goal.answer];
      const other = goal.pair[1 - goal.answer];
      if (goal.word === 'tall') expect(right.kind === 'tower' && other.kind === 'tower' && right.height > other.height).toBe(true);
      if (goal.word === 'short') expect(right.kind === 'tower' && other.kind === 'tower' && right.height < other.height).toBe(true);
      if (goal.word === 'wide') expect(right).toEqual({ kind: 'bucket', size: 'wide' });
      if (goal.word === 'narrow') expect(right).toEqual({ kind: 'bucket', size: 'narrow' });
      if (goal.word === 'heavy') expect(right).toEqual({ kind: 'load', what: 'sand' });
      if (goal.word === 'light') expect(right).toEqual({ kind: 'load', what: 'kelp' });
    }
  });

  it('naming every coastal treasure finishes Guided Light and opens free play', () => {
    const studio = new SandcastleStudio({ step: 1 });
    expect(studio.treasure('kelp')).toBe(false);
    expect(lessons[1].goals.map(g => (g.kind === 'treasure' ? g.treasure : ''))).toEqual(['scallop', 'conch', 'kelp', 'driftwood']);
    expect(finish(studio).at(-1)).toBe('light');
    expect(studio.step).toBe(LIGHT);
    expect(studio.free).toBe(true);
  });

  it('the stepped tower: wide base, then middle, then a narrow spire, and it stands', () => {
    const studio = new SandcastleStudio({ step: 2 });
    expect(studio.pack('narrow')).toBe(false);
    expect(studio.pack('wide', STEP_COL + 1)).toBe(false);
    expect(studio.pack('wide', STEP_COL)).toBe('ok');
    const tower = studio.beach[STEP_COL];
    expect(studio.pack('middle')).toBe('ok');
    expect(tower.blocks.map(b => b.size)).toEqual(['wide', 'middle']);
    expect(stable(tower)).toBe(true);
    expect(studio.pack('narrow')).toBe('lesson');
    expect(stable(tower)).toBe(true);
    expect(studio.lesson?.id).toBe('arch');
  });

  it('a narrow block under a wide one does not stand', () => {
    expect(stable({ blocks: [{ size: 'narrow' }, { size: 'wide' }] })).toBe(false);
    expect(stable({ blocks: [{ size: 'wide' }, { size: 'wide' }, { size: 'narrow' }] })).toBe(true);
  });

  it('the shell arch: the right gate copies the left gate, level by level', () => {
    const studio = new SandcastleStudio({ step: 3 });
    expect(studio.beach[ARCH_LEFT].blocks.map(b => b.deco)).toEqual(ARCH_SHELLS);
    expect(studio.beach[ARCH_RIGHT].blocks.every(b => !b.deco)).toBe(true);
    expect(studio.decorate('conch')).toBe(false);
    expect(studio.decorate('scallop', ARCH_LEFT)).toBe(false);
    const right = studio.beach[ARCH_RIGHT];
    expect(studio.decorate('scallop', ARCH_RIGHT)).toBe('ok');
    expect(studio.decorate('conch')).toBe('ok');
    expect(right.blocks.map(b => b.deco)).toEqual(['scallop', 'conch', undefined]);
    // The last shell finishes every lesson and goes back to the start, in free play.
    expect(studio.decorate('scallop')).toBe('all');
    expect(right.blocks.map(b => b.deco)).toEqual(ARCH_SHELLS);
    expect(studio.step).toBe(0);
    expect(studio.free).toBe(true);
  });

  it('free play: towers, shell windows, crab doors, flags, the scoop, the moat and the tide', () => {
    const studio = new SandcastleStudio({ step: 2 });
    studio.toggle();
    expect(studio.lesson).toBeUndefined();
    expect(studio.pack('wide')).toBe(false);
    expect(studio.decorate('scallop', 0)).toBe(false);
    expect(studio.decorate('driftwood', 0)).toBe(false);
    for (let i = 0; i < LEVELS; i++) expect(studio.pack('wide', 0)).toBe('ok');
    expect(studio.pack('narrow', 0)).toBe(false);
    expect(studio.pack('wide', COLS)).toBe(false);
    expect(studio.decorate('scallop', 0)).toBe('ok');
    expect(studio.decorate('crab', 0)).toBe('ok');
    expect(studio.decorate('driftwood', 0)).toBe('ok');
    const tower = studio.beach[0];
    expect(tower.blocks[0].deco).toBe('crab');
    expect(tower.blocks.at(-1)?.deco).toBe('scallop');
    expect(tower.flag).toBe(true);
    expect(studio.scoop(1)).toBe(false);
    for (let i = 0; i < LEVELS; i++) expect(studio.scoop(0)).toBe('ok');
    expect(tower.flag).toBeUndefined();
    studio.pack('middle', 3);
    expect(studio.carve()).toBe('ok');
    expect(studio.moat).toBe(true);
    studio.tide();
    expect(studio.moat).toBe(false);
    expect(studio.beach.every(t => !t.blocks.length)).toBe(true);
  });

  it('guided play leaves the free-play kingdom alone, and the moat and tide only work in free play', () => {
    const studio = new SandcastleStudio({ step: 2, beach: [{ blocks: [{ size: 'wide' }] }] });
    expect(studio.carve()).toBe(false);
    studio.tide();
    expect(studio.scoop(0)).toBe(false);
    studio.pack('wide');
    expect(studio.beach[0].blocks).toEqual([]);
    studio.toggle();
    expect(studio.beach[0].blocks).toEqual([{ size: 'wide' }]);
  });
});

describe('saved sand beach (PANT-2845)', () => {
  it('round-trips the step, the kingdom and the moat', () => {
    const studio = new SandcastleStudio({ step: 1 });
    studio.toggle();
    studio.pack('wide', 2);
    studio.decorate('conch', 2);
    studio.decorate('driftwood', 2);
    studio.carve();
    const again = new SandcastleStudio(readSandSave(JSON.parse(JSON.stringify(studio.save())))!);
    expect(again.step).toBe(1);
    expect(again.moat).toBe(true);
    again.toggle();
    expect(again.beach[2]).toEqual({ blocks: [{ size: 'wide', deco: 'conch' }], flag: true });
  });

  it('drops anything strange or too big from storage', () => {
    expect(readSandSave(null)).toBeUndefined();
    expect(readSandSave('beach')).toBeUndefined();
    expect(readSandSave({ step: 0 })).toBeUndefined();
    expect(readSandSave({ step: 99 })).toBeUndefined();
    expect(readSandSave({ step: 1.5, moat: 'yes' })).toBeUndefined();
    expect(readSandSave({ step: 3 })).toEqual({ step: 3 });
    const beach = readBeach([
      { blocks: Array.from({ length: 9 }, () => ({ size: 'wide', deco: 'bomb' })), flag: true },
      { blocks: [{ size: 'huge' }, { size: 'narrow', deco: 'crab' }] },
      { blocks: [], flag: true },
      'tower', null, 7, { blocks: [{ size: 'wide' }] }, { blocks: [{ size: 'wide' }] },
    ])!;
    expect(beach).toHaveLength(COLS);
    expect(beach[0].blocks).toHaveLength(LEVELS);
    expect(beach[0].blocks[0]).toEqual({ size: 'wide' });
    expect(beach[0].flag).toBe(true);
    expect(beach[1].blocks).toEqual([{ size: 'narrow', deco: 'crab' }]);
    expect(beach[2]).toEqual({ blocks: [] });
    expect(beach[3]).toEqual({ blocks: [] });
    expect(readBeach('beach')).toBeUndefined();
  });

  it('a save does not share towers with the live studio', () => {
    const studio = new SandcastleStudio({ step: 2 });
    studio.toggle();
    studio.pack('wide', 0);
    const save = studio.save();
    studio.pack('narrow', 0);
    expect(save.beach?.[0].blocks).toHaveLength(1);
  });
});

describe('sand beach progress (PANT-2845)', () => {
  it('keeps the beach per child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const studio = new SandcastleStudio({ step: 2 });
    studio.toggle();
    studio.pack('wide', 4);
    p.setSandcastle(studio.save());
    expect(new Progress(store).child.sandcastle?.beach?.[4].blocks).toEqual([{ size: 'wide' }]);
    expect(new Progress(store).child.sandcastle?.step).toBe(2);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.sandcastle).toBeUndefined();
    p.setSandcastle(new SandcastleStudio().save());
    expect(p.child.sandcastle).toBeUndefined();
    p.setSandcastle(studio.save());
    p.reset();
    expect(new Progress(store).child.sandcastle).toBeUndefined();
  });
});
