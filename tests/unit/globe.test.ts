import { Progress } from '../../src/core/progress';
import { expect, it } from 'vitest';
import { advance, display, place, freshGlobe, target, type Piece } from '../../src/core/activities/calm/globe';

const item = (piece: Piece) => ({ piece, x: 0, y: 0 });

it('builds a meadow in order and switches to the saved sandbox only after the three habitat matches', () => {
  let globe = { ...freshGlobe(), garden: [item('puff')] };
  expect(place(globe, item('moss'))).toBe(globe);
  for (const piece of ['pebbles', 'soil', 'moss', 'flower', 'cactus', 'pine', 'shell'] as const) {
    expect(target(globe)).toBe(piece);
    if (piece === 'flower') expect(display(globe).map((i) => i.piece)).toEqual(['pebbles', 'soil', 'moss']);
    if (piece === 'pine') expect(display(globe)).toEqual([]);
    globe = place(globe, item(piece));
  }
  expect(globe.free).toBe(true);
  expect(display(globe)).toEqual([item('puff')]);
});

it('bounds the garden, allows repeats and keeps one of each base layer', () => {
  let globe = { ...freshGlobe(), free: true };
  for (let i = 0; i < 30; i++) globe = place(globe, item('star'));
  globe = place(place(globe, item('soil')), item('soil'));
  expect(globe.garden).toHaveLength(24);
  expect(globe.garden.filter((p) => p.piece === 'soil')).toHaveLength(1);
});

it('tilt moves snow and glass keeps it inside after an impulse', () => {
  const f = { x: 0, y: 0, vx: 0, vy: -3 };
  advance(f, 0.03, -1);
  expect(f.x).toBeLessThan(0);
  for (let i = 0; i < 300; i++) {
    advance(f, 0.05, 1);
    expect(Math.hypot(f.x, f.y)).toBeLessThan(0.941);
  }
});

it('keeps each child’s globe separate and clears it on reset', () => {
  const progress = new Progress(null);
  const first = progress.childId;
  progress.setGlobe({ free: true, step: 2, garden: [item('pine')] });
  progress.selectChild(progress.addChild('owl')!);
  expect(progress.globe).toEqual(freshGlobe());
  progress.selectChild(first);
  expect(progress.globe.garden).toEqual([item('pine')]);
  progress.reset();
  expect(progress.globe).toEqual(freshGlobe());
});
