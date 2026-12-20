import { expect, it } from 'vitest';
import { LIGHT, NAILS, Salon, readSalon, requests, tools } from '../../src/core/lantern/salon';
import { Progress } from '../../src/core/progress';

it('teaches the grooming words in order and ignores the wrong tool', () => {
  const s = new Salon();
  expect(s.request?.id).toBe('words');
  expect(s.use('braid')).toBe(false);
  expect(s.use('glitter')).toBe(false);
  for (const tool of tools.slice(0, -1)) {
    expect(s.goal).toEqual({ kind: 'tool', tool });
    expect(s.use(tool)).toBe('ok');
  }
  expect(s.look.style).toBe('curl');
  expect(s.look.shine).toBe(true);
  expect(s.use('clip', 'blue')).toBe('request');
  expect(s.request?.id).toBe('pattern');
});

it('finishes the AB patterns, then opens free play after Guided Light', () => {
  const s = new Salon({ step: 1 });
  expect(s.goal).toEqual({ kind: 'nail', paw: 0, nail: 4, color: 'pink' });
  expect(s.pick('blue')).toBe(false);
  expect(s.paint(1, 2, 'pink')).toBe(false);
  expect(s.paint(0, 4, 'pink')).toBe('ok');
  expect(s.look.paws[0].map(n => n?.color)).toEqual(['pink', 'blue', 'pink', 'blue', 'pink']);
  expect(s.pick('purple')).toBe(false);
  expect(s.pick('yellow')).toBe('ok');
  expect(s.pick('yellow')).toBe('light');
  expect(s.free).toBe(true);
  expect(s.step).toBe(LIGHT);
  expect(s.goal).toBeUndefined();
});

it('serves the deeper requests: mirror paws, a matching bow and counting to five twice', () => {
  const s = new Salon({ step: LIGHT });
  expect(s.request?.id).toBe('mirror');
  const left = s.look.paws[0].map(n => n!.color);
  for (let i = 0; i < NAILS; i++) {
    const want = left[NAILS - 1 - i];
    expect(s.pick(want === 'blue' ? 'green' : 'blue')).toBe(false);
    expect(s.pick(want)).toBe(i < NAILS - 1 ? 'ok' : 'request');
  }
  expect(s.request?.id).toBe('bow');
  expect(s.look.scarf).toBe('purple');
  expect(s.use('clip', 'pink')).toBe(false);
  expect(s.use('clip', 'purple')).toBe('request');
  expect(s.request?.id).toBe('count');
  // Any color counts, but only on the glowing nail.
  expect(s.paint(0, 3, 'green')).toBe(false);
  for (let n = 0; n < NAILS * 2 - 1; n++) expect(s.pick(n % 2 ? 'blue' : 'pink')).toBe('ok');
  expect(s.paint(1, 4, 'yellow', 'stars')).toBe('all');
  expect(s.free).toBe(true);
  expect(s.step).toBe(0);
  s.toggle();
  expect(s.request?.id).toBe('words');
});

it('keeps free play separate from the lesson and lets anything go there', () => {
  const s = new Salon();
  s.toggle();
  expect(s.paint(1, 0, 'green', 'dots')).toBe('ok');
  expect(s.use('fluff')).toBe('ok');
  expect(s.use('fluff')).toBe('ok');
  expect(s.use('clip', 'yellow')).toBe('ok');
  expect(s.use('sticker')).toBe('ok');
  expect(s.use('glitter')).toBe('ok');
  expect(s.paint(1, NAILS, 'green')).toBe(false);
  expect(s.look).toMatchObject({ tufts: 2, bow: 'yellow', cheeks: 1, glitter: true, style: 'fluffy' });
  s.toggle();
  expect(s.look.paws[1][0]?.color).toBe('pink');
  expect(s.goal).toEqual({ kind: 'tool', tool: 'comb' });
  s.toggle();
  s.clear();
  expect(s.look).toMatchObject({ friend: 'puff', tufts: 0, cheeks: 0 });
  expect(s.look.paws[1].every(n => n === null)).toBe(true);
});

it('restores a saved look and bounds whatever localStorage holds', () => {
  const s = new Salon();
  s.toggle();
  s.paint(0, 2, 'purple', 'stripes');
  s.use('braid');
  const saved = s.save();
  const again = new Salon(saved);
  again.toggle();
  expect(again.look.style).toBe('braid');
  expect(again.look.paws[0][2]).toEqual({ color: 'purple', art: 'stripes' });
  expect(readSalon({ step: 99, look: { friend: 'pip', tufts: 40, cheeks: -1, style: 'mohawk', paws: [[{ color: 'red', art: 'solid' }], 'x'] } }))
    .toEqual({ step: 0, look: { friend: 'pip', style: 'fluffy', tufts: 0, cheeks: 0, glitter: false, shine: false, paws: [Array(NAILS).fill(null), Array(NAILS).fill(null)] } });
  expect(readSalon({ step: 3 })).toEqual({ step: 3 });
  expect(readSalon({ step: 0, look: { friend: 'wolf' } })).toBeUndefined();
  expect(readSalon('nope')).toBeUndefined();
  expect(new Salon({ step: requests.length }).step).toBe(0);
});

it('keeps the salon local to one child and clears it on reset', () => {
  let data = '';
  const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
  const p = new Progress(store);
  const s = new Salon({ step: 3 });
  s.toggle();
  s.use('curl');
  p.setSalon(s.save());
  expect(new Progress(store).child.salon).toMatchObject({ step: 3, look: { style: 'curl' } });
  p.selectChild(p.addChild('owl')!);
  expect(p.child.salon).toBeUndefined();
  p.setSalon({ step: 1 });
  p.reset();
  expect(new Progress(store).child.salon).toBeUndefined();
});
