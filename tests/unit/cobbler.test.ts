import { expect, it } from 'vitest';
import { Cobbler, goals, rack, readDesign } from '../../src/core/cobbler';
import { Progress } from '../../src/core/progress';

it('matches opposite boots before opening the sandbox, then resumes through all four habitats', () => {
  const game = new Cobbler();
  expect(game.choose('right', 'shape', 'rain')).toBe(false);
  expect(game.choose('left', 'shape', 'snow')).toBe(false);
  expect(game.design.step).toBe(0);
  expect(game.choose('left', 'shape', 'rain')).toBe(true);
  expect(game.free).toBe(false);
  expect(game.choose('right', 'shape', 'rain')).toBe(true);
  expect(game.free).toBe(true);
  game.choose('right', 'shape', 'cowboy');
  game.choose('left', 'trim', 'sparkle');
  game.choose('right', 'trim', 'laces');
  const resume = new Cobbler(game.design);
  resume.toggle();
  expect(resume.practice.left).toEqual(resume.practice.right);
  for (const goal of goals.slice(2)) {
    expect(resume.goal).toEqual(goal);
    expect(rack[goal.tray]).toContain(goal.answer);
    expect(resume.choose(goal.side, goal.tray, goal.answer)).toBe(true);
  }
  expect(new Set(goals.filter(g => g.place).map(g => g.place)).size).toBe(4);
  expect(resume.free).toBe(true);
  expect(resume.pair.left.trim).toBe('sparkle');
  expect(resume.pair.right).toMatchObject({ shape: 'cowboy', trim: 'laces' });
  resume.toggle();
  expect(resume.goal).toBe(goals[0]);
});

it('keeps designs isolated across saves, siblings and reset, rejecting malformed parts', () => {
  let raw = '';
  const store = { getItem: () => raw, setItem: (_: string, value: string) => { raw = value; } };
  const p = new Progress(store);
  const game = new Cobbler();
  game.toggle();
  game.choose('left', 'dye', 'wave');
  p.setCobbler(game.design);
  game.choose('left', 'dye', 'leaf');
  const saved = new Progress(store);
  expect(saved.child.cobbler?.left.dye).toBe('wave');
  const id = saved.childId;
  saved.selectChild(saved.addChild('bear')!);
  expect(saved.child.cobbler).toBeUndefined();
  saved.selectChild(id);
  expect(saved.child.cobbler?.left.dye).toBe('wave');
  saved.reset();
  expect(saved.child.cobbler).toBeUndefined();
  expect(readDesign({ ...game.design, step: -1 })).toBeUndefined();
  expect(readDesign({ ...game.design, left: { ...game.design.left, shape: 'other' } })).toBeUndefined();
});
