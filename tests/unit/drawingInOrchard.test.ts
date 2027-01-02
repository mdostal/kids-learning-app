import { describe, expect, it } from 'vitest';
import { doorSpot, HOME_DOORS, HOME_SPOTS, livesAtDoor, type Visitor } from '../../src/core/lantern/homeMap';
import { CLOUD_MEADOW_SKY, spotsFor, type Hotspot } from '../../src/core/lantern/places';
import { placeGames, roomGames, signActivities, signDoors, signStars, spotForActivity } from '../../src/core/lantern/signRooms';
import { Navigator, type Place } from '../../src/core/navigation';
import { allActivities, findWorld, SceneKey, WORLDS, zonesOf } from '../../src/core/worlds';

/*
 * Drawing, coloring and dot-to-dot live in the orchard only (ow-14; founder, 2027-01-01: "one place per kind of
 * learning"). One rule decides it, `livesAtDoor` in src/core/lantern/homeMap.ts, and every reader of a place's
 * games goes through it. What needs a browser is in tests/e2e/open-west.spec.ts.
 */

/** The three children the rule tells apart. */
const WALKS: Visitor = { painted: true, locked: false }; // the painted look, free to walk the map
const LOCKED: Visitor = { painted: true, locked: true }; // a grown-up has locked this child in: no map
const FLAT: Visitor = { painted: false, locked: false }; // the old flat look: no map at all
const EVERYONE = [WALKS, LOCKED, FLAT];

const calm = findWorld('calm')!;
const [meadow, pond] = zonesOf(calm) as [ReturnType<typeof zonesOf>[number], ReturnType<typeof zonesOf>[number]];
/** The orchard's three doors; the six of Word Beach are in openEast.test.ts (ow-18). */
const ORCHARD = HOME_DOORS.filter((d) => d.placeId === 'calm');
const ids = (list: readonly { id: string }[]): string[] => list.map((a) => a.id);
const THREE = ['coloring', 'dot-to-dot', 'free-draw'];
const STAY = ['mazes', 'memory', 'jigsaw'];
const key = (w: string, a: string): string => `${w}/${a}`;

describe('the one rule: a game with a door on the map lives at its door (AC1, AC3)', () => {
  it('for a child who can walk there; in its room for a child locked in, and in the flat look', () => {
    expect(ids(ORCHARD.map((d) => ({ id: d.activityId }))).sort()).toEqual(THREE);
    for (const d of ORCHARD) {
      expect(livesAtDoor(d.placeId, d.activityId, WALKS), d.activityId).toBe(d);
      expect(livesAtDoor(d.placeId, d.activityId, LOCKED), `${d.activityId}, locked in`).toBeUndefined();
      expect(livesAtDoor(d.placeId, d.activityId, FLAT), `${d.activityId}, flat look`).toBeUndefined();
    }
    for (const who of EVERYONE) for (const id of STAY) expect(livesAtDoor('calm', id, who), id).toBeUndefined();
  });

  it('Cloud Meadow\'s first room has mazes, memory and the jigsaw; all six for a locked child and in the flat look', () => {
    expect(ids(roomGames('calm', meadow, WALKS))).toEqual(STAY);
    for (const who of [LOCKED, FLAT]) expect(ids(roomGames('calm', meadow, who))).toEqual(ids(meadow.activities));
    expect(meadow.activities).toHaveLength(6);
  });

  // Picture Pond's six games moved to Word Beach later (ow-18, openEast.test.ts), Number Pier's five to the pier (ow-22, openIslands.test.ts).
  it('Music Pond and every room of every other place but Picture Pond and Number Pier are as they were', () => {
    for (const who of EVERYONE) {
      expect(ids(roomGames('calm', pond, who))).toEqual(ids(pond.activities));
      for (const w of WORLDS.filter((x) => x.id !== 'calm')) for (const z of zonesOf(w).filter((x) => !['picture-pond', 'number-pier'].includes(x.id))) expect(roomGames(w.id, z, who), `${w.id}/${z.id}`).toEqual(z.activities);
    }
  });
});

describe('each game is in one place on the map (AC2; the metric: games listed in two places, 3 before, 0 now)', () => {
  /** Every game a pin's card lists, for a child who walks the map. */
  const listed = HOME_SPOTS.flatMap((s) => [...signActivities(s, WALKS).map((a) => key(s.placeId!, a.id)), ...signDoors(s).map((d) => key(d.world.id, d.game.id))]);

  it('no game is on two cards', () => {
    const twice = listed.filter((k, i) => listed.indexOf(k) !== i);
    expect(twice).toEqual([]);
  });

  it('and none is lost: every game of every place with a sign is on a card', () => {
    const all = WORLDS.filter((w) => HOME_SPOTS.some((s) => s.placeId === w.id)).flatMap((w) => allActivities(w).map((a) => key(w.id, a.id)));
    expect([...listed].sort()).toEqual([...all].sort());
  });

  it('Cloud Meadow\'s card lists what is there, the Painting card the three', () => {
    const sign = (id: string) => HOME_SPOTS.find((s) => s.id === id)!;
    expect(ids(signActivities(sign('calm'), WALKS))).toEqual([...STAY, ...ids(pond.activities)]);
    expect(ids(signDoors(sign('painting')).map((d) => d.game)).sort()).toEqual(THREE);
    expect(signActivities(sign('painting'), WALKS)).toEqual([]);
  });

  it('the sign shown for a game (today\'s path, the sticker book) is the one it is at', () => {
    for (const id of THREE) {
      expect(spotForActivity('calm', id, WALKS)?.id, id).toBe('painting');
      expect(spotForActivity('calm', id, LOCKED)?.id, `${id}, locked in`).toBe('calm');
      expect(spotForActivity('calm', id, FLAT)?.id, `${id}, flat look`).toBe('calm');
    }
    for (const who of EVERYONE) for (const id of [...STAY, ...ids(pond.activities)]) expect(spotForActivity('calm', id, who)?.id, id).toBe('calm');
  });
});

describe('every way to start a game leads to where the game is (AC2, AC3)', () => {
  /** A navigator as main.ts makes it for this child, standing in `from`. */
  function nav(who: Visitor, from: 'home' | 'a room'): { nav: Navigator; started: Place[] } {
    const started: Place[] = [];
    const n = new Navigator((p) => started.push(p), undefined, (w, a) => livesAtDoor(w, a, who) !== undefined);
    if (from === 'a room') {
      n.enterWorld('letters');
      n.arrived();
      started.length = 0;
    }
    return { nav: n, started };
  }

  it('from a room, the three open over the map at the Painting sign; from the map the scene walks there itself', () => {
    for (const id of THREE) {
      const a = nav(WALKS, 'a room');
      expect(a.nav.openActivity('calm', id), id).toBe(true);
      expect(a.started).toEqual([{ scene: SceneKey.Hub, at: 'painting', openActivity: { worldId: 'calm', activityId: id } }]);
      // `direct` is how the big map's tiles ask: the answer is the same.
      const b = nav(WALKS, 'a room');
      expect(b.nav.openActivity('calm', id, true), id).toBe(true);
      expect(b.started[0]).toMatchObject({ scene: SceneKey.Hub, at: 'painting' });
      const c = nav(WALKS, 'home');
      expect(c.nav.openActivity('calm', id), `${id}, from the map`).toBe(false);
      expect(c.started).toEqual([]);
    }
  });

  it('no way leads to a room without the game, for any game and any child', () => {
    for (const who of EVERYONE) {
      for (const w of WORLDS) {
        for (const a of allActivities(w)) {
          const { nav: n, started } = nav(who, 'a room');
          if (!n.openActivity(w.id, a.id, true)) continue;
          const to = started[0]!;
          if (to.scene !== SceneKey.World) {
            expect(livesAtDoor(w.id, a.id, who), `${w.id}/${a.id} was sent to the map`).toBeDefined();
            continue;
          }
          expect(ids(roomGames(w.id, zonesOf(w)[to.zone]!, who)), `${w.id}/${a.id} in room ${to.zone}`).toContain(a.id);
          expect(to.open).toBe(a.id);
        }
      }
    }
  });

  it('a locked child and the flat look get the three in Cloud Meadow\'s room, opened there', () => {
    for (const who of [LOCKED, FLAT]) {
      for (const id of THREE) {
        const { nav: n, started } = nav(who, 'a room');
        expect(n.openActivity('calm', id)).toBe(true);
        expect(started).toEqual([{ scene: SceneKey.World, worldId: 'calm', zone: 0, open: id }]);
      }
    }
    // A lock to one of the three games opens it in the room.
    const { nav: n, started } = nav(LOCKED, 'home');
    expect(n.enterLocked({ kind: 'activity', worldId: 'calm', activityId: 'free-draw' })).toBe(true);
    expect(started).toEqual([{ scene: SceneKey.World, worldId: 'calm', zone: 0, open: 'free-draw' }]);
  });
});

describe('nothing earned goes missing, and counts match what a child finds (AC4)', () => {
  const book = (done: string[]) => ({ isDone: (w: string, a: string) => done.includes(key(w, a)), starsIn: (w: string) => done.filter((d) => d.startsWith(`${w}/`)).length });
  const sign = (id: string) => HOME_SPOTS.find((s) => s.id === id)!;
  /** A child from before this change: stars in all six games of the room, and one in Music Pond. */
  const before = ['calm/coloring', 'calm/free-draw', 'calm/mazes', 'calm/dot-to-dot', 'calm/memory', 'calm/jigsaw', 'calm/xylophone'];

  it('every star from before is still counted, each at one sign', () => {
    const stars = book(before);
    expect(signStars(sign('calm'), stars, WALKS)).toBe(4);
    expect(signStars(sign('painting'), stars, WALKS)).toBe(3);
    expect(signStars(sign('calm'), stars, WALKS) + signStars(sign('painting'), stars, WALKS)).toBe(before.length);
  });

  it('a sign never shows more stars than it has games, nor a star of a game that is elsewhere', () => {
    const all = book(allActivities(calm).map((a) => key('calm', a.id)));
    expect(signStars(sign('calm'), all, WALKS)).toBe(signActivities(sign('calm'), WALKS).length);
    expect(signStars(sign('calm'), all, WALKS)).toBe(7);
    expect(signStars(sign('painting'), all, WALKS)).toBe(3);
    expect(signStars(sign('calm'), book(['calm/free-draw']), WALKS)).toBe(0);
    expect(signStars(sign('painting'), book(['calm/mazes']), WALKS)).toBe(0);
  });

  it('a star from a game that no longer exists still counts at Cloud Meadow, not at Painting', () => {
    const stars = book(['calm/a-game-that-is-gone', 'calm/coloring']);
    expect(signStars(sign('calm'), stars, WALKS)).toBe(1);
    expect(signStars(sign('painting'), stars, WALKS)).toBe(1);
  });

  it('"every star in Cloud Meadow" asks for the games found there: seven for a child who walks, all ten for one locked in', () => {
    expect(ids(placeGames(calm, WALKS))).toEqual([...STAY, ...ids(pond.activities)]);
    expect(placeGames(calm, WALKS).some((a) => THREE.includes(a.id)), 'a game that is not in the place is asked for').toBe(false);
    for (const who of [LOCKED, FLAT]) expect(placeGames(calm, who)).toEqual(allActivities(calm));
  });

  it('the games keep their ids and their place, so stars, levels, stickers and pictures stay where they were saved', () => {
    for (const d of ORCHARD) {
      expect(d.placeId).toBe('calm');
      expect(ids(meadow.activities)).toContain(d.activityId);
      expect(doorSpot(d)?.id).toBe('painting');
    }
  });
});

describe('the three signs left in the room (AC5)', () => {
  const box = (h: Hotspot) => ({ l: h.x - h.width / 2, r: h.x + h.width / 2, t: h.y - h.height / 2, b: h.y + h.height / 2 });
  const apart = (a: Hotspot, b: Hotspot): boolean => box(a).r <= box(b).l || box(b).r <= box(a).l || box(a).b <= box(b).t || box(b).b <= box(a).t;
  const three = spotsFor(CLOUD_MEADOW_SKY, STAY);
  const six = spotsFor(CLOUD_MEADOW_SKY, ids(meadow.activities));

  it('a locked child\'s six signs stand where they always did', () => {
    expect(six).toEqual(CLOUD_MEADOW_SKY.spots);
  });

  it('only games that stay are moved, each to a painted thing that held a sign before, and no two to the same one', () => {
    expect(Object.keys(three).sort()).toEqual([...STAY].sort());
    for (const id of Object.keys(CLOUD_MEADOW_SKY.spread ?? {})) expect(STAY, id).toContain(id);
    const things = Object.values(CLOUD_MEADOW_SKY.spots);
    for (const [id, at] of Object.entries(three)) expect(things, id).toContainEqual(at);
    const at = Object.values(three).map((h) => `${h.x},${h.y}`);
    expect(new Set(at).size).toBe(3);
  });

  it('they are spread over the room: about a quarter, a half and three quarters of the way from the basket to the arch', () => {
    const xs = Object.values(three).map((h) => h.x).sort((a, b) => a - b);
    const left = box(CLOUD_MEADOW_SKY.wayBack).r;
    const right = box(CLOUD_MEADOW_SKY.wayOn!).l;
    const share = xs.map((x) => (x - left) / (right - left));
    expect(share[0]).toBeGreaterThan(0.1);
    expect(share[0]).toBeLessThan(0.3);
    expect(share[1]).toBeGreaterThan(0.38);
    expect(share[1]).toBeLessThan(0.62);
    expect(share[2]).toBeGreaterThan(0.7);
    expect(share[2]).toBeLessThan(0.9);
    // No two signs close together with a hole beside them: the gaps are within a fifth of each other.
    const gaps = [xs[1]! - xs[0]!, xs[2]! - xs[1]!];
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.2);
  });

  it('each is at least 112 px to touch and clear of the tufts, the story\'s spots and the ways out', () => {
    const others = [CLOUD_MEADOW_SKY.wayBack, CLOUD_MEADOW_SKY.wayOn!, ...Object.values(CLOUD_MEADOW_SKY.tufts!), ...Object.values(CLOUD_MEADOW_SKY.storySpots!)];
    for (const [id, at] of Object.entries(three)) {
      expect(Math.min(at.width, at.height), id).toBeGreaterThanOrEqual(112);
      for (const o of others) expect(apart(at, o), `${id} and the thing at ${o.x},${o.y}`).toBe(true);
      for (const [other, o] of Object.entries(three)) if (other !== id) expect(apart(at, o), `${id} and ${other}`).toBe(true);
    }
  });
});
