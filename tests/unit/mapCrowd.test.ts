import { describe, expect, it } from 'vitest';
import { FRIEND_SPOTS } from '../../src/core/lantern/friends';
import { HIDDEN_EDGES, TRAIL_EDGES, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { BIRDS, CHARACTER_GAP, crowding, FRIEND_GAP, mapCharacters, mapItems, WALK_ON, type MapCharacter, type MapItem } from '../../src/core/lantern/mapCrowd';

/**
 * Founder, 2026-12-20: "clean the paths so they don't stand on top of items too often -- only the
 * birds characters should be on top of things, and the rest should be spread out."
 */
describe('who stands where on the home map (mapCrowd)', () => {
  it('knows the map: signs, games, things, toys, treasures and sled toys; friends, critters and wildlife', () => {
    const kinds = new Set(mapItems().map((i) => i.kind));
    for (const k of ['sign', 'game', 'thing', 'toy', 'treasure', 'sled'] as const) expect(kinds, k).toContain(k);
    const chars = mapCharacters();
    expect(new Set(chars.map((c) => c.kind))).toEqual(new Set(['friend', 'critter', 'ambient']));
    expect(chars.filter((c) => c.kind === 'friend').map((c) => c.id).sort()).toEqual(FRIEND_SPOTS.filter((f) => f.where === 'home').map((f) => `friend-${f.id}`).sort());
    // Some of them are birds, and only the chicks and owlets are.
    expect(chars.some((c) => c.bird)).toBe(true);
    expect([...BIRDS].sort()).toEqual(['chick', 'owlet']);
    // The footbridge's planks are made to be walked over.
    expect(mapItems().some((i) => i.walkOn && [...WALK_ON].some((w) => i.id.startsWith(w)))).toBe(true);
  });

  it('nothing is crowded: no character but a bird on a thing or a trail, characters spread out, no trail point on a thing', () => {
    expect(crowding().map((c) => `${c.what}: ${c.a} / ${c.b} (${c.d} px)`)).toEqual([]);
  });

  it('the lantern-post shortcut keeps clear of things too, once it is found', () => {
    expect(crowding(undefined, undefined, TRAIL_NODES, [...TRAIL_EDGES, ...HIDDEN_EDGES])).toEqual([]);
  });

  describe('the rules', () => {
    const item: MapItem = { id: 'sign-x', kind: 'sign', at: { x: 0, y: 0 }, r: 40 };
    const mouse: MapCharacter = { id: 'critter-mouse', kind: 'critter', at: { x: 20, y: 0 }, r: 28, bird: false };
    const chick: MapCharacter = { ...mouse, id: 'critter-chick', bird: true };

    it('a bird may perch on a thing; anyone else may not', () => {
      expect(crowding([item], [chick], {}, [])).toEqual([]);
      expect(crowding([item], [mouse], {}, []).map((c) => c.what)).toEqual(['on-item']);
    });

    it('characters keep apart, and friends further apart', () => {
      const a = { ...mouse, at: { x: 500, y: 0 } };
      const b = { ...mouse, id: 'critter-b', at: { x: 500 + CHARACTER_GAP - 1, y: 0 } };
      expect(crowding([], [a, b], {}, []).map((c) => c.what)).toEqual(['too-close']);
      expect(crowding([], [a, { ...b, at: { x: 500 + CHARACTER_GAP, y: 0 } }], {}, [])).toEqual([]);
      const f1: MapCharacter = { id: 'friend-a', kind: 'friend', at: { x: 0, y: 500 }, r: 34, bird: false };
      const f2: MapCharacter = { ...f1, id: 'friend-b', at: { x: FRIEND_GAP - 1, y: 500 } };
      expect(crowding([], [f1, f2], {}, []).map((c) => c.what)).toEqual(['too-close']);
    });

    it('no character but a bird stands on a trail, and no trail stops on or runs across a thing', () => {
      const trail = { A: { x: -100, y: 0 }, B: { x: 100, y: 0 } };
      expect(crowding([], [{ ...mouse, at: { x: 0, y: 10 } }], trail, [['A', 'B']]).map((c) => c.what)).toEqual(['on-trail']);
      expect(crowding([], [{ ...chick, at: { x: 0, y: 10 } }], trail, [['A', 'B']])).toEqual([]);
      expect(crowding([item], [], trail, [['A', 'B']]).map((c) => c.what)).toEqual(['trail-through-item']);
      expect(crowding([item], [], { A: { x: 10, y: 0 } }, []).map((c) => c.what)).toEqual(['trail-on-item']);
      // A thing made to be walked over is crossed freely.
      expect(crowding([{ ...item, walkOn: true }], [], trail, [['A', 'B']])).toEqual([]);
    });
  });
});
