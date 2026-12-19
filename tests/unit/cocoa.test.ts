import { describe, expect, it } from 'vitest';
import {
  ARRIVE_REACH,
  bellTone,
  COCOA_KETTLE,
  deliveryTargets,
  pickDeliveryFriend,
  pickRider,
  SLED_TOYS,
  snowyFriends,
  WalkOwner,
  type CocoaSpot,
} from '../../src/core/lantern/cocoa';
import { FRIEND_SPOTS } from '../../src/core/lantern/friends';
import { HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_PLAYS, HOME_SPOTS, nearestNode, toScreen, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { findTile, inBlock, LAUNCH_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const S = HOME_MAP.scale;
const box = (c: CocoaSpot): Box => ({ ...toScreen(c.at), width: c.size * S, height: c.size * S });
const overlaps = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height;
const toSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};
const SPOTS: CocoaSpot[] = [COCOA_KETTLE, ...SLED_TOYS];

describe('cocoa kettle and sled toys (PANT-2641)', () => {
  it('six snowdrifts and four bells, unique ids, tap boxes of at least 96 px', () => {
    expect(SLED_TOYS.filter((t) => t.kind === 'drift')).toHaveLength(6);
    expect(SLED_TOYS.filter((t) => t.kind === 'bell')).toHaveLength(4);
    const ids = SPOTS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of SPOTS) expect(t.size * S, t.id).toBeGreaterThanOrEqual(96);
  });

  it('stand on painted launch tiles, in view from their junction, beside the trail and not on it', () => {
    for (const t of SPOTS) {
      const b = box(t);
      for (const p of [t.at, { x: t.at.x - t.size / 2, y: t.at.y - t.size / 2 }, { x: t.at.x + t.size / 2, y: t.at.y + t.size / 2 }]) {
        const cell = tileAt(p);
        expect(inBlock(LAUNCH_BLOCK, cell.col, cell.row) && findTile(cell.col, cell.row), `${t.id} at ${p.x},${p.y}`).toBeTruthy();
      }
      const node = toScreen(TRAIL_NODES[t.node]);
      expect(Math.abs(b.x - node.x) + b.width / 2, `${t.id} across`).toBeLessThan(GAME_WIDTH / 2 - 20);
      expect(Math.abs(b.y - node.y) + b.height / 2, `${t.id} down`).toBeLessThan(GAME_HEIGHT / 2 - 20);
      // A tap on the trail always walks: no toy lies over a junction or the middle of a trail.
      for (const [id, n] of Object.entries(TRAIL_NODES)) expect(Math.abs(n.x - t.at.x) * 2 <= t.size && Math.abs(n.y - t.at.y) * 2 <= t.size, `${t.id} covers ${id}`).toBe(false);
      for (const [a, c] of TRAIL_EDGES) expect(toSegment(t.at, TRAIL_NODES[a], TRAIL_NODES[c]), `${t.id} on ${a}-${c}`).toBeGreaterThanOrEqual(t.size / 2);
    }
  });

  it('do not lie over a signpost, a house, a game sign, a critter, a friend, a world thing or each other', () => {
    const others: [string, Box][] = [
      ...HOME_SPOTS.map((s): [string, Box] => [`sign ${s.id}`, { x: toScreen(s.sign).x, y: toScreen(s.sign).y - 83, width: 200, height: 200 }]),
      ...HOME_HOUSES.map((h): [string, Box] => [`house ${h.id}`, { ...toScreen(h), width: h.width * S, height: h.height * S }]),
      ...HOME_PLAYS.flatMap((play) => [
        ...play.games.map((g): [string, Box] => [`game ${g.activityId}`, { ...toScreen(g.at), width: HOME_GAME_SIGN.touch, height: HOME_GAME_SIGN.touch }]),
        ...play.critters.map((c, i): [string, Box] => [`critter ${play.placeId} ${i}`, { ...toScreen(c), width: HOME_GAME_SIGN.critterTouch, height: HOME_GAME_SIGN.critterTouch }]),
      ]),
      ...FRIEND_SPOTS.flatMap((f): [string, Box][] => (f.where === 'home' ? [[`friend ${f.id}`, { ...toScreen({ x: f.at.x, y: f.at.y - 60 }), width: 130 * S, height: 160 * S }]] : [])),
      ...WORLD_THINGS.map((t): [string, Box] => [`thing ${t.id}`, { ...toScreen(t.area), width: t.area.width * S, height: t.area.height * S }]),
    ];
    for (const t of SPOTS) for (const [name, b] of others) expect(overlaps(box(t), b), `${t.id} over ${name}`).toBe(false);
    for (const [i, a] of SPOTS.entries()) for (const b of SPOTS.slice(i + 1)) expect(overlaps(box(a), box(b)), `${a.id} over ${b.id}`).toBe(false);
  });

  it('the kettle stands where Dev Mode baked it (south of the plaza since 2026-12-19), its junction the nearest one', () => {
    // The founder moved the kettle down from Sled Hill into the village square; the guide walks to
    // the junction nearest to it (src/core/lantern/bakedProps.ts).
    expect(COCOA_KETTLE.node).toBe(nearestNode(COCOA_KETTLE.at));
    const n = TRAIL_NODES[COCOA_KETTLE.node];
    expect(Math.hypot(COCOA_KETTLE.at.x - n.x, COCOA_KETTLE.at.y - n.y)).toBeLessThan(200);
  });

  it('each bell rings its own pentatonic note, in the voice of the picked chime', () => {
    const bells = SLED_TOYS.filter((t) => t.kind === 'bell');
    const notes = bells.map((b) => bellTone(b)[0]!.freq);
    expect(new Set(notes).size).toBe(bells.length);
    for (const chime of [undefined, 'chime-bells', 'chime-wood']) {
      for (const b of bells) {
        const tone = bellTone(b, chime);
        expect(tone.length).toBeGreaterThan(0);
        for (const n of tone) expect(n.freq).toBeGreaterThan(0);
      }
    }
    expect(bellTone(bells[0]!, 'chime-wood')[0]!.wave).toBe('triangle');
  });
});

describe('who rides and who gets the cocoa', () => {
  it('the buddy rides, or Nubbin when there is none', () => {
    expect(pickRider(undefined)).toBe('nubbin');
    expect(pickRider('bramble')).toBe('bramble');
  });

  it('only snowy home friends, never the rider, met friends first', () => {
    const snowy = snowyFriends();
    expect(snowy).toContain('wick');
    expect(snowy).not.toContain('ember');
    const targets = deliveryTargets(['glim', 'nubbin'], 'nubbin', '2026-12-15');
    expect(targets).not.toContain('nubbin');
    expect(targets[0]).toBe('glim');
    expect(new Set(targets)).toEqual(new Set(snowy.filter((id) => id !== 'nubbin')));
  });

  it('the same day gives the same friend, and the days take turns', () => {
    const met = ['wick', 'glim', 'pipkin', 'bramble', 'panda'];
    expect(pickDeliveryFriend(met, 'nubbin', '2026-12-15')).toBe(pickDeliveryFriend(met, 'nubbin', '2026-12-15'));
    const week = new Set(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map((d) => pickDeliveryFriend(met, 'nubbin', d)));
    expect(week.size).toBeGreaterThan(1);
  });

  it('never sends the cocoa to its own rider', () => {
    for (const rider of [...snowyFriends(), 'ember']) {
      for (const met of [[], snowyFriends()]) expect(pickDeliveryFriend(met, rider, '2026-12-15'), rider).not.toBe(rider);
    }
  });

  it('the sled arrives a short hop from the friend', () => {
    expect(ARRIVE_REACH).toBe(90);
  });
});

describe('two fingers (sibling co-play)', () => {
  it('the first finger down owns walking until it lifts; others only tap', () => {
    const own = new WalkOwner();
    expect(own.mayWalk(2)).toBe(true);
    expect(own.down(1)).toBe(true);
    expect(own.down(2)).toBe(false);
    expect(own.mayWalk(2)).toBe(false);
    own.up(2);
    expect(own.current).toBe(1);
    own.up(1);
    expect(own.current).toBeNull();
    expect(own.down(2)).toBe(true);
  });
});
