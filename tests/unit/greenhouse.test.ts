import { describe, expect, it } from 'vitest';
import { DEEPER, Greenhouse, LESSONS, LIGHT, needs, plants, readGreenhouse, stageOf, visitorOf } from '../../src/core/lantern/greenhouse';
import { Progress } from '../../src/core/progress';

/** Answer the current lesson the right way. */
function solve(g: Greenhouse) {
  const l = g.lesson!;
  if (l.kind === 'grow') {
    let out;
    for (let i = 0; i < l.count; i++) out = g.use(l.tool);
    return out;
  }
  if (l.kind === 'name') return g.name(l.answer);
  g.place(needs[l.plant].light);
  return g.water(needs[l.plant].soil);
}

describe('greenhouse lessons (PANT-2834)', () => {
  it('grows a seed to a bloom by counting drops and sunbeams, refusing the wrong tool', () => {
    const g = new Greenhouse();
    expect(g.stage).toBe('light');
    expect(stageOf(g.shown[0])).toBeUndefined();
    expect(g.use('water')).toBe(false);
    expect(g.use('seed')).toBe('lesson');
    expect(stageOf(g.guided)).toBe('seed');
    expect(g.left).toBe(3);
    expect(g.use('sun')).toBe(false);
    expect(g.use('water')).toBe('ok');
    expect(g.use('water', 1)).toBe(false);
    expect(g.left).toBe(2);
    g.use('water');
    expect(g.use('water')).toBe('lesson');
    expect(stageOf(g.guided)).toBe('sprout');
    for (const stage of ['stem', 'bud', 'bloom']) {
      solve(g);
      expect(stageOf(g.guided)).toBe(stage);
    }
    expect(visitorOf(g.guided)).toBe('bumblebee');
  });

  it('names the stages, then opens free play at the end of Light', () => {
    const g = new Greenhouse({ step: 5, pots: [] });
    expect(g.lesson).toEqual({ kind: 'name', answer: 'sprout' });
    expect(g.name('bud')).toBe(false);
    expect(g.name('sprout')).toBe('lesson');
    expect(g.name('bud')).toBe('lesson');
    expect(g.name('seed')).toBe('light');
    expect(g.free).toBe(true);
    expect(g.step).toBe(LIGHT.length);
    g.toggle();
    expect(g.stage).toBe('deeper');
  });

  it('puts each flower in its light and soil to bring its visitor, then starts Deeper over', () => {
    const g = new Greenhouse({ step: LIGHT.length, pots: [] });
    expect(g.lesson).toEqual(DEEPER[0]);
    expect(stageOf(g.guided)).toBe('bud');
    expect(g.water('dry')).toBe(false);
    expect(g.place('shade')).toBe(false);
    expect(g.place('sun')).toBe('ok');
    expect(g.water('wet')).toBe(false);
    expect(g.water('dry')).toBe('lesson');
    expect(g.lesson).toEqual({ kind: 'needs', plant: 'bluebell' });
    expect(g.guided.plant).toBe('bluebell');
    expect(solve(g)).toBe('lesson');
    expect(solve(g)).toBe('all');
    expect(g.free).toBe(true);
    expect(g.step).toBe(LIGHT.length);
  });

  it('every lesson can be finished', () => {
    const g = new Greenhouse();
    const seen = [];
    for (let i = 0; i < LESSONS.length; i++) {
      g.free = false;
      seen.push(solve(g));
    }
    expect(seen.filter(o => o === false)).toEqual([]);
    expect(seen.at(-1)).toBe('all');
  });

  it('keeps the free-play shelf apart from the lessons', () => {
    const g = new Greenhouse();
    expect(g.paint(0)).toBe(false);
    g.toggle();
    expect(g.shown).toHaveLength(3);
    expect(g.use('water', 1)).toBe(false);
    expect(g.use('seed', 1, 'moonflower')).toBe('ok');
    for (let i = 0; i < 4; i++) expect(g.use(i % 2 ? 'sun' : 'water', 1)).toBe('ok');
    expect(g.use('water', 1)).toBe(false);
    expect(visitorOf(g.shelf[1])).toBe('moth');
    expect(g.use('seed', 7)).toBe(false);
    expect(g.paint(2)).toBe(true);
    expect(g.paint(2, true)).toBe(true);
    expect(g.shelf[2]).toMatchObject({ paint: 'pink', pattern: 'dots' });
    g.toggle();
    expect(g.shown[0].plant).toBeUndefined();
    expect(g.use('seed')).toBe('lesson');
    g.toggle();
    g.clear();
    expect(g.shelf[1].plant).toBeUndefined();
    expect(g.shelf[2].paint).toBe('pink');
  });

  it('gives every flower a visitor', () => {
    for (const p of plants) expect(visitorOf({ plant: p, stage: 4, paint: 'clay', pattern: 'plain' })).toBe(needs[p].visitor);
    expect(visitorOf({ plant: 'lily', stage: 3, paint: 'clay', pattern: 'plain' })).toBeUndefined();
  });
});

describe('greenhouse save', () => {
  it('reads only bounded, known values', () => {
    expect(readGreenhouse(undefined)).toBeUndefined();
    expect(readGreenhouse({ step: 0, pots: [] })).toBeUndefined();
    expect(readGreenhouse({ step: 99, pots: [{ plant: 'cactus', stage: 2, paint: 'gold' }, { plant: 'lily', stage: 9 }, { plant: 'lily', stage: 2, pattern: 'hearts' }] })).toEqual({
      step: 0,
      pots: [
        { stage: -1, paint: 'clay', pattern: 'plain' },
        { stage: -1, paint: 'clay', pattern: 'plain' },
        { plant: 'lily', stage: 2, paint: 'clay', pattern: 'hearts' },
      ],
    });
    expect(readGreenhouse({ step: 3 })?.step).toBe(3);
  });

  it('keeps the greenhouse local to one child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const g = new Greenhouse();
    g.toggle();
    g.use('seed', 0, 'rainbow');
    g.use('sun', 0);
    p.setGreenhouse({ ...g.save(), step: 4 });
    const again = new Progress(store).child.greenhouse!;
    expect(again.step).toBe(4);
    expect(again.pots[0]).toMatchObject({ plant: 'rainbow', stage: 1 });
    expect(new Greenhouse(again).lesson).toEqual(LIGHT[4]);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.greenhouse).toBeUndefined();
    p.setGreenhouse(g.save());
    p.reset();
    expect(new Progress(store).child.greenhouse).toBeUndefined();
  });
});
