import { expect, it } from 'vitest';
import { Clinic, tools, type Tool } from '../../src/core/lantern/clinic';
import { Progress } from '../../src/core/progress';

it('keeps the request after exploration, opens free play after two matches and resumes in order', () => {
  const game = new Clinic();
  expect(game.use('tea')).toBe(false);
  expect(game.use('temperature')).toBe(true);
  expect(game.free).toBe(false);
  game.use('blanket');
  expect(game.free).toBe(true);
  for (const tool of Object.keys(tools) as Tool[]) expect(game.use(tool)).toBe(true);
  game.free = false;
  for (const tool of ['thread', 'listen', 'cocoa', 'clean', 'heart', 'hug', 'tea'] as const) {
    expect(game.goal).toBe(tool);
    game.use(tool);
  }
  expect(game.goal).toBe('temperature');
});

it('saves a patch only for its maker and clears it on reset', () => {
  let data: string | null = null;
  const progress = new Progress({ getItem: () => data, setItem: (_, value) => { data = value; } });
  progress.wearPatch('star');
  progress.load();
  expect(progress.child.clinicPatch).toBe('star');
  const first = progress.child.id;
  progress.selectChild(progress.addChild(progress.freeBadges()[0])!);
  expect(progress.child.clinicPatch).toBeUndefined();
  progress.selectChild(first);
  progress.reset();
  expect(progress.child.clinicPatch).toBeUndefined();
});
