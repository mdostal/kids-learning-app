import { it, expect } from 'vitest';
import { starter, orders, stitch, missing, tailorSave } from '../../src/core/lantern/tailor';
import { Progress } from '../../src/core/progress';

it('requires both mirror pairs and each of the three independent clues', () => {
  expect(stitch(starter, 0, 0)).toBeNull();
  const light = { ...starter, ...orders[0] };
  expect(stitch(light, 0, 0)?.goals).toBe(1);
  const deep = { ...light, ...orders[1] };
  for (const k of ['fur', 'ears', 'belly'] as const) {
    const partial = { ...deep, [k]: starter[k] };
    expect(missing(partial, 1)).toEqual([k]);
    expect(stitch(partial, 1, 1)).toBeNull();
  }
  expect(stitch(deep, 1, 1)?.goals).toBe(2);
  expect(stitch(starter, null, 1)?.goals).toBe(1);
  expect(stitch(light, 0, 2)?.goals).toBe(2);
});

it('keeps a pattern per child, independent of named friends, and clears it on reset', () => {
  const data = new Map<string,string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k,v) };
  const p = new Progress(store);
  const save = stitch(starter, null, 0)!;
  p.wearPatch('star');
  p.wearPlush(save);
  const q = new Progress(store);
  expect(q.child.tailor).toEqual(save);
  expect(q.child.clinicPatch).toBe('star');
  expect(q.metFriends).toEqual([]);
  q.selectChild(q.addChild('owl')!);
  expect(q.child.tailor).toBeUndefined();
  q.selectChild('c1');
  q.setBuddy('nubbin');
  expect(q.child.tailor).toEqual({ ...save, following: false });
  q.wearPlush(save);
  expect(q.buddy).toBeUndefined();
  q.reset();
  const reset = new Progress(store).child;
  expect(reset.tailor).toBeUndefined();
  expect(reset.clinicPatch).toBeUndefined();
  expect(tailorSave.safeParse({ ...save, pattern: { ...starter, ears: 'unknown' } }).success).toBe(false);
});
