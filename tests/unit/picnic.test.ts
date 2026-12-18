import { expect, it } from 'vitest';
import { Picnic, settings } from '../../src/core/lantern/picnic';
import { Progress } from '../../src/core/progress';

it('counts once per guest, switches at the pot and preserves the lesson through free play', () => {
  const p = new Picnic();
  expect(p.serve('plate', 0)).toBe(false);
  for (const item of settings) {
    expect(p.goal).toBe(item);
    expect(p.serve(item, 1)).toBe(true);
    if (item === 'tray' || item === 'teapot') continue;
    expect(p.serve(item, 1)).toBe(false);
    p.serve(item, 2);
    p.serve(item, 0);
  }
  expect(p.free).toBe(true);
  for (let i = 0; i < 7; i++) expect(p.serve('scone', 0)).toBe(true);
  p.free = false;
  expect(p.goal).toBe('scone');
  for (const i of [2, 2, 0, 1, 0]) expect(p.serve('scone', i)).toBe(true);
  expect(p.serve('scone', 0)).toBe(false);
  expect(p.goal).toBe('scone');
  p.serve('scone', 1);
  expect(p.seats.map(s => s.scones)).toEqual([2, 2, 2]);
  expect(p.serve('star', 0)).toBe(false);
  p.serve('leaf', 2);
  p.serve('heart', 0);
  expect(p.goal).toBe('star');
  p.serve('star', 1);
  expect(p.free).toBe(true);
  p.free = false;
  expect(p.goal).toBe('cup');
});

it('keeps cloths local to one child and clears them on reset', () => {
  let data = '';
  const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
  const p = new Progress(store);
  p.setPicnicCloth('leaf');
  expect(new Progress(store).child.picnicCloth).toBe('leaf');
  p.selectChild(p.addChild('owl')!);
  expect(p.child.picnicCloth).toBeUndefined();
  p.setPicnicCloth('star');
  p.reset();
  expect(new Progress(store).child.picnicCloth).toBeUndefined();
});
