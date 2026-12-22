import { describe, expect, it } from 'vitest';
import { FIRST_FRIEND_ID, FRIENDS, GUIDE_ID } from '../../src/core/lantern/cast';
import {
  BUDDY_FOLLOW_THRESHOLD,
  BUDDY_OFFSET_X,
  BUDDY_OFFSET_Y,
  besideFriends,
  buddyTarget,
  FRIEND_GREET_TONES,
  FRIEND_IDS,
  FRIEND_SPOTS,
  friendsAtHome,
  friendsInPlace,
  isFriendId,
} from '../../src/core/lantern/friends';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { paintedPlace } from '../../src/core/lantern/places';
import { parseProgress, Progress } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
}

describe('Lantern friends placement and greetings (PANT-2143)', () => {
  it('places every non-guide friend in the world, including the first friend', () => {
    const placedIds = FRIEND_SPOTS.map((s) => s.id);
    expect(placedIds).toContain(FIRST_FRIEND_ID);
    expect(new Set(placedIds).size).toBe(FRIENDS.length);
    for (const f of FRIENDS) {
      expect(placedIds).toContain(f.id);
      expect(isFriendId(f.id)).toBe(true);
    }
    expect(isFriendId(GUIDE_ID)).toBe(false);
    expect(isFriendId('unknown')).toBe(false);
  });

  it('places the first friend on the home map and core friends on valid Dress-up House seats', () => {
    const home = friendsAtHome();
    expect(home.some((s) => s.id === FIRST_FRIEND_ID)).toBe(true);

    const house = paintedPlace('house', 'main');
    expect(house).toBeDefined();
    const houseFriends = friendsInPlace('dress-up-house');
    expect(houseFriends.length).toBeGreaterThanOrEqual(4);
    for (const spot of houseFriends) {
      expect(house?.seats?.[spot.seatId]).toBeDefined();
    }
  });

  it('gives every friend a nonverbal greeting tone', () => {
    for (const id of FRIEND_IDS) {
      expect(FRIEND_GREET_TONES[id].length).toBeGreaterThan(0);
    }
  });

  it('computes a clamped buddy follow target and stays put when close enough', () => {
    const bounds = { minX: 100, maxX: 900, minY: 200, maxY: 800 };
    // Guide at (500, 500) facing right (+1) -> buddy prefers (500 - offset, 500 + offsetY)
    const target = buddyTarget({ x: 500, y: 500 }, 1, { x: 200, y: 500 }, bounds);
    expect(target).toEqual({ x: 500 - BUDDY_OFFSET_X, y: 500 + BUDDY_OFFSET_Y });

    // Already within follow threshold -> null (no walk needed)
    const close = buddyTarget({ x: 500, y: 500 }, 1, { x: 500 - BUDDY_OFFSET_X + BUDDY_FOLLOW_THRESHOLD / 2, y: 500 + BUDDY_OFFSET_Y }, bounds);
    expect(close).toBeNull();

    // Clamped to bounds
    const clamped = buddyTarget({ x: 110, y: 795 }, 1, { x: 400, y: 400 }, bounds);
    expect(clamped).toEqual({ x: 100, y: 800 });
  });
});

describe('Progress: met friends and travel buddy persistence (PANT-2143)', () => {
  it('saves met friends and active buddy on the device and restores them on a fresh session', () => {
    const store = memoryStore();
    const p1 = new Progress(store);
    expect(p1.metFriends).toEqual([]);
    expect(p1.buddy).toBeUndefined();

    expect(p1.meetFriend('nubbin')).toBe(true);
    expect(p1.meetFriend('nubbin')).toBe(false); // already met
    expect(p1.hasMetFriend('nubbin')).toBe(true);

    expect(p1.setBuddy('nubbin')).toBe(true);
    expect(p1.setBuddy('nubbin')).toBe(false); // already buddy
    expect(p1.buddy).toBe('nubbin');

    // Fresh session loads the same met friends and buddy
    const p2 = new Progress(store);
    expect(p2.metFriends).toEqual(['nubbin']);
    expect(p2.buddy).toBe('nubbin');
  });

  it('auto-marks a friend as met when set as buddy, and ignores unknown ids', () => {
    const p = new Progress(memoryStore());
    expect(p.meetFriend('not-a-friend')).toBe(false);
    expect(p.setBuddy('not-a-friend' as never)).toBe(false);

    expect(p.setBuddy('bramble')).toBe(true);
    expect(p.buddy).toBe('bramble');
    expect(p.hasMetFriend('bramble')).toBe(true);

    expect(p.setBuddy(null)).toBe(true);
    expect(p.buddy).toBeUndefined();
    expect(p.hasMetFriend('bramble')).toBe(true);
  });

  it('keeps met friends and buddy per child and clears them on reset()', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.setBuddy('nubbin');
    const c2 = p.addChild('owl')!;
    p.selectChild(c2);
    expect(p.metFriends).toEqual([]);
    expect(p.buddy).toBeUndefined();

    p.setBuddy('puff');
    expect(p.buddy).toBe('puff');
    p.reset();
    expect(p.metFriends).toEqual([]);
    expect(p.buddy).toBeUndefined();

    // First child still has their buddy
    p.selectChild('c1');
    expect(p.buddy).toBe('nubbin');
    expect(p.metFriends).toEqual(['nubbin']);
  });

  it('drops invalid friend/buddy ids when parsing saved data', () => {
    const raw = JSON.stringify({
      v: 2,
      current: 'c1',
      children: [
        {
          id: 'c1',
          badge: 'fox',
          metFriends: ['nubbin', 'bogus', 'nubbin'],
          buddy: 'puff',
        },
      ],
    });
    const parsed = parseProgress(raw);
    expect(parsed.children[0].metFriends).toEqual(['nubbin', 'puff']);
    expect(parsed.children[0].buddy).toBe('puff');
  });
});

describe('room for a guide and buddy at a stop', () => {
  it.each([['wick', 's1p11'], ['nubbin', 'plazaSSE'], ['panda', 'swMeadow']] as const)('stands beside %s without moving the friend', (id, node) => {
    const friend = toScreen(friendsAtHome().find((f) => f.id === id)!.at);
    const at = toScreen(TRAIL_NODES[node]);
    const guide = besideFriends(at, [friend], () => 0);
    const buddy = besideFriends(guide, [guide, friend], () => 0);
    for (const [a, b] of [[friend, guide], [guide, buddy], [friend, buddy]] as const) {
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(136);
    }
    expect(besideFriends(guide, [friend], () => 0)).toBe(guide);
  });

  it('takes the open side even if the other is nearer', () => {
    const stop = besideFriends({ x: -20, y: 0 }, [{ x: 0, y: 0 }], (p) => Number(p.x < 0));
    expect(stop.x).toBeGreaterThan(0);
  });
});
