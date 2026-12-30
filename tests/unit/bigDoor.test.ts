import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AreaLock } from '../../src/core/areaLock';
import { HOME_HOUSES } from '../../src/core/lantern/homeMap';
import { enterPlaceAt, guideTouchBox, HUD_BOXES, PAINTED_PLACES, standingSpots, type PaintedPlace, type Pt } from '../../src/core/lantern/places';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET, WALKER_SWITCH } from '../../src/core/layout';
import { ARCH_CELLS } from '../../src/core/lantern/archCells';
import { archway, wayBackTo } from '../../src/core/navigation';
import { clampToArea, covers, type Rect } from '../../src/core/walk';
import { findWorld, zonesOf } from '../../src/core/worlds';
import { openings, ROOM_DOORS, signOf } from './roomDoors';
import { roomWays, type ArchPicture, type RoomWay } from './roomWays';

/*
 * The big door goes outside (ow-06, .pHive/epics/open-world): in every painted room the thing that looks like a
 * door leads to the map, and another room is behind a small arch that shows it. All 25 rooms, every time: what is
 * painted in each is in roomDoors.ts. What a tap then does is in tests/e2e/sign-rooms.spec.ts.
 */

const zoneIndex = (place: PaintedPlace): number => zonesOf(findWorld(place.worldId)!).findIndex((z) => z.id === place.zoneId);
const placeOf = (worldId: string, zone: number): PaintedPlace => PAINTED_PLACES.find((q) => q.worldId === worldId && zoneIndex(q) === zone)!;
const waysIn = (place: PaintedPlace, lock: AreaLock | null = null): RoomWay[] => roomWays(place.worldId, zoneIndex(place), lock);
const wholeLock = (place: PaintedPlace): AreaLock => ({ kind: 'world', worldId: place.worldId });
/** Middle and size to a box from its top left corner. */
const rect = (b: { x: number; y: number; width: number; height: number }): Rect => ({ x: b.x - b.width / 2, y: b.y - b.height / 2, width: b.width, height: b.height });
const at = (ways: RoomWay[], point: Pt): RoomWay[] => ways.filter((w) => covers(rect(w.at), point));
const shared = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
/** Where a way leads, in words for a failure: 'map words', 'room word-tree', 'shut'. */
const leads = (place: PaintedPlace, w: RoomWay | undefined): string => {
  if (!w) return 'nothing';
  if (w.to.to === 'map') return `map ${w.to.sign ?? place.worldId}`;
  return w.to.to === 'room' ? `room ${placeOf(place.worldId, w.to.zone).zoneId}` : 'shut';
};
/** What a tap on a painted point does. Two ways under one finger are a fault of their own. */
const tap = (place: PaintedPlace, point: Pt, lock: AreaLock | null = null): string => {
  const hit = at(waysIn(place, lock), point);
  return hit.length > 1 ? hit.map((w) => leads(place, w)).join(' and ') : leads(place, hit[0]);
};
/** The rooms next door that a child under this lock goes to straight from here. */
const joined = (place: PaintedPlace, lock: AreaLock | null = null): string[] =>
  (['back', 'next'] as const).flatMap((side) => {
    const a = archway(place.worldId, zoneIndex(place), side, lock);
    return a?.to === 'room' ? [placeOf(place.worldId, a.zone).id] : [];
  });
const arches = (place: PaintedPlace, lock: AreaLock | null = null): { way: RoomWay; picture: ArchPicture }[] =>
  waysIn(place, lock).flatMap((way) => (way.picture ? [{ way, picture: way.picture }] : []));
/** One line for each room (and lock) where something is wrong; the lists below are of these. */
const everyRoom = (wrong: (place: PaintedPlace) => string[]): string[] => PAINTED_PLACES.flatMap((place) => wrong(place).map((w) => `${place.id}: ${w}`));
/** A child who is free, and one locked to the whole of the place: they do not see the same ways. */
const eitherChild = (wrong: (place: PaintedPlace, lock: AreaLock | null) => string[]): string[] =>
  everyRoom((place) => [null, wholeLock(place)].flatMap((lock) => wrong(place, lock).map((w) => (lock ? `locked, ${w}` : w))));

describe('the big door goes outside (AC1, AC3, AC4)', () => {
  it('in all 25 rooms one tap on the big door goes to the map, at the sign of that room', () => {
    expect(Object.keys(ROOM_DOORS).sort()).toEqual(PAINTED_PLACES.map((q) => q.id).sort());
    expect(everyRoom((q) => [tap(q, ROOM_DOORS[q.id]!.door)].filter((to) => to !== `map ${signOf(q)}`))).toEqual([]);
  });

  it('a second painted opening leads to the room whose picture stands in it, or outside when there is no such room', () => {
    const wrong = everyRoom((q) =>
      (ROOM_DOORS[q.id]!.others ?? []).flatMap((o) => {
        const want = o.leads === 'map' ? `map ${signOf(q)}` : `room ${o.leads}`;
        const got = tap(q, o.at);
        return got === want ? [] : [`${o.at.x},${o.at.y} leads to ${got}, not ${want}`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it.each(['gingerbread-lane', 'snow-yard', 'window-street', 'harvest-yard', 'firefly-glen', 'music-pond'])('%s, which had no way outside, has one', (id) => {
    const q = PAINTED_PLACES.find((x) => x.id === id)!;
    expect(waysIn(q).filter((w) => w.to.to === 'map').map((w) => leads(q, w))).toEqual([`map ${signOf(q)}`]);
  });

  it('exactly one way is shown as the way outside, and it is the thing that looks most like it', () => {
    const wrong = everyRoom((q) => {
      const marked = waysIn(q).filter((w) => w.marked);
      const right = marked.length === 1 && marked[0]!.to.to === 'map' && covers(rect(marked[0]!.at), ROOM_DOORS[q.id]!.door);
      return right ? [] : [`${marked.length} marked: ${marked.map((w) => `${leads(q, w)} at ${w.at.x},${w.at.y}`).join('; ')}`];
    });
    expect(wrong).toEqual([]);
  });
});

describe('another room is a small arch with its picture (AC2)', () => {
  it('there is one for each room next door and no other, and no way outside looks like one', () => {
    const wrong = eitherChild((q, lock) => {
      const bad = waysIn(q, lock).filter((w) => (w.to.to === 'room') !== Boolean(w.picture)).map((w) => `${leads(q, w)} ${w.picture ? 'has' : 'has no'} picture`);
      const shown = waysIn(q, lock).flatMap((w) => (w.to.to === 'room' ? [placeOf(q.worldId, w.to.zone).id] : []));
      const want = joined(q, lock);
      if (shown.sort().join() !== want.sort().join()) bad.push(`ways to [${shown.join()}], next door is [${want.join()}]`);
      return bad;
    });
    expect(wrong).toEqual([]);
    // Not an empty list by accident: the rooms with one on each side are there.
    expect(arches(PAINTED_PLACES.find((q) => q.id === 'gingerbread-lane')!)).toHaveLength(2);
  });

  it('the picture is of the room behind it, never of the land outside or a sign', () => {
    const wrong = eitherChild((q, lock) =>
      arches(q, lock).flatMap(({ way, picture }) => {
        if (way.to.to !== 'room') return [`${leads(q, way)} has a picture`];
        const id = placeOf(q.worldId, way.to.zone).id;
        return [
          ...(picture.of === id ? [] : [`the arch to ${id} shows ${picture.of}`]),
          ...(picture.cell === ARCH_CELLS[id] ? [] : [`the arch to ${id} draws ${picture.file} at ${picture.cell}`]),
          ...(existsSync(`public/assets/lantern/${picture.file}`) ? [] : [`${picture.file} is not there`]),
        ];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it('every picture has a piece of the sheet to itself', () => {
    const boxes = Object.entries(ARCH_CELLS).map(([id, [x, y, width, height]]) => ({ id, x, y, width, height }));
    // Every room but the Dress-up House, which is next to none.
    expect(boxes.map((b) => b.id).sort()).toEqual(PAINTED_PLACES.filter((q) => q.worldId !== 'house').map((q) => q.id).sort());
    expect(boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => shared(a, b) > 0).map((b) => `${a.id} and ${b.id}`))).toEqual([]);
  });

  it('it is smaller than the big door, both ways, and its picture is where a tap on it counts', () => {
    const wrong = eitherChild((q, lock) => {
      const door = waysIn(q).find((w) => w.marked)!.at;
      return arches(q, lock).flatMap(({ way, picture }) => [
        ...(picture.width < door.width && picture.height < door.height ? [] : [`${picture.of} is ${picture.width}x${picture.height}, the door ${door.width}x${door.height}`]),
        ...(tap(q, picture, lock) === leads(q, way) ? [] : [`a tap on the picture of ${picture.of} leads to ${tap(q, picture, lock)}`]),
      ]);
    });
    expect(wrong).toEqual([]);
  });
});

describe('no way out is in the way (AC5)', () => {
  /** The guide switcher bottom left, as a square round its circle. */
  const { x: sx, y: sy, size } = WALKER_SWITCH.main;
  const buttons: Rect[] = [rect({ x: sx, y: sy, width: size, height: size }), ...HUD_BOXES.map((b) => ({ x: b.left, y: b.top, width: b.right - b.left, height: b.bottom - b.top }))];

  it('covers no game, seat, prop, medallion, thing of a story or other way by even a pixel, not the guide where it starts, not the critter, not a round button', () => {
    const wrong = eitherChild((q, lock) => {
      const ways = waysIn(q, lock);
      const things = { ...q.spots, ...q.seats, ...q.props, ...q.tufts, ...(q.medallion ? { medallion: q.medallion } : {}), ...Object.fromEntries(Object.entries(q.storySpots ?? {}).map(([id, t]) => [`the story's ${id}`, t])) };
      // An arch as drawn is measured too: it stands in front of what is painted.
      const boxes = ways.flatMap((w): { name: string; box: Rect; drawn: boolean; way: RoomWay }[] => [
        { name: leads(q, w), box: rect(w.at), drawn: false, way: w },
        ...(w.picture ? [{ name: `the picture of ${w.picture.of}`, box: rect(w.picture), drawn: true, way: w }] : []),
      ]);
      return boxes.flatMap(({ name, box, drawn, way }) => {
        const over = (b: Rect): boolean => shared(box, b) > 0;
        return [
          ...Object.entries(things).filter(([, t]) => over(rect(t))).map(([id]) => id),
          ...ways.filter((o) => o !== way && over(rect(o.at))).map((o) => `the way to ${leads(q, o)}`),
          ...(drawn && shared(box, guideTouchBox(q, q.start)) > 0 ? ['the guide at the start'] : []),
          // 96 px across, from its highest peek to the bottom edge.
          ...(shared(box, { x: q.critter.x - 48, y: q.critter.y - 64, width: 96, height: GAME_HEIGHT - q.critter.y + 64 }) > 0 ? ['the critter'] : []),
          ...(buttons.some((b) => shared(box, b) > 0) ? ['a round button'] : []),
        ].map((what) => `${name} covers ${what}`);
      });
    });
    expect(wrong).toEqual([]);
  });

  it('is at least the touch target size, and on the screen', () => {
    const wrong = eitherChild((q, lock) =>
      waysIn(q, lock).flatMap((w) =>
        [w.at, ...(w.picture ? [w.picture] : [])].flatMap((b) => {
          const r = rect(b);
          // A finger on the picture alone is enough, so it is measured as well as the box round it.
          const big = Math.min(b.width, b.height) >= (q.minTouch ?? MIN_TOUCH_TARGET);
          return big && r.x >= 0 && r.y >= 0 && r.x + r.width <= GAME_WIDTH && r.y + r.height <= GAME_HEIGHT ? [] : [`${leads(q, w)} is ${b.width}x${b.height} at ${b.x},${b.y}`];
        }),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('the guide does not come to rest on one: nowhere on an arch, and not over the middle of a door', () => {
    const wrong = eitherChild((q, lock) => {
      const ways = waysIn(q, lock);
      const own = (w: RoomWay): Pt => clampToArea(w.at.standAt, q.floor);
      const comingIn = ways.flatMap((w) => (w.to.to === 'room' ? [{ name: `coming in from ${leads(q, w)}`, at: clampToArea(enterPlaceAt(q, wayBackTo(q.worldId, zoneIndex(q), w.to.zone, lock)), q.floor) }] : []));
      const spots = [...standingSpots(q), ...comingIn, ...ways.map((w) => ({ name: leads(q, w), at: own(w) }))];
      return ways.flatMap((w) =>
        spots
          // From the spot of the way itself it goes through.
          .filter(({ at: s }) => s.x !== own(w).x || s.y !== own(w).y)
          .filter(({ at: s }) => (w.picture ? shared(guideTouchBox(q, s), rect(w.picture)) > 0 : covers(guideTouchBox(q, s), w.at)))
          .map(({ name }) => `over ${leads(q, w)} from ${name}`),
      );
    });
    expect(wrong).toEqual([]);
  });
});

describe('coming in from the room next door', () => {
  it('the guide stands beside the way that leads back there, nearer to it than to any other', () => {
    let seen = 0;
    const wrong = eitherChild((q, lock) => {
      const here = zoneIndex(q);
      const ways = waysIn(q, lock);
      return ways.flatMap((back) => {
        if (back.to.to !== 'room') return [];
        seen++;
        const spot = clampToArea(enterPlaceAt(q, wayBackTo(q.worldId, here, back.to.zone, lock)), q.floor);
        /** How far to the side of a way he stands. */
        const beside = (w: RoomWay): number => Math.max(0, Math.abs(spot.x - w.at.x) - w.at.width / 2);
        const nearer = ways.filter((w) => w !== back && beside(w) <= beside(back)).map((w) => `nearer to ${leads(q, w)}`);
        // In Sprout Patch the reading medallion stands between them.
        return [...nearer, ...(beside(back) <= (q.medallion ? 210 : 130) ? [] : [`${beside(back)} px away`])].map((what) => `from ${leads(q, back)}: ${what}`);
      });
    });
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(30);
  });
});

describe('a child a grown-up has locked in (AC6)', () => {
  /** Every lock that can hold a child in this room: its place, this room alone, one of its games, the learning path. */
  const locks = (q: PaintedPlace): AreaLock[] => [
    wholeLock(q),
    { kind: 'world', worldId: q.worldId, zoneId: q.zoneId },
    ...Object.keys(q.spots).slice(0, 1).map((activityId): AreaLock => ({ kind: 'activity', worldId: q.worldId, activityId })),
    { kind: 'learning', presetId: 'auto-mix' },
  ];
  const everyLock = (wrong: (place: PaintedPlace, lock: AreaLock) => string[]): string[] =>
    everyRoom((q) => locks(q).flatMap((lock) => wrong(q, lock).map((w) => `${lock.kind}${'zoneId' in lock ? ' (one room)' : ''}, ${w}`)));

  it('sees no way outside in any room: none leads there and none is shown as one', () => {
    expect(everyLock((q, lock) => waysIn(q, lock).filter((w) => w.to.to === 'map' || w.marked).map((w) => leads(q, w)))).toEqual([]);
  });

  it('gets an answer from every painted door and arch: a room next door, or a door that is shut and says so', () => {
    const silent = everyLock((q, lock) =>
      openings(q).flatMap((o) => {
        const to = tap(q, o, lock);
        return to === 'shut' || joined(q, lock).some((id) => to === `room ${PAINTED_PLACES.find((x) => x.id === id)!.zoneId}`) ? [] : [`${o.x},${o.y} does ${to}`];
      }),
    );
    expect(silent).toEqual([]);
  });
});

describe('the farm shop and the schoolhouse are tapped like their signs (AC8, t-142)', () => {
  // Read off tiles c0r2 and c-1r2 (painting px). A house in HOME_HOUSES does what its sign does. The school's bell keeps its own ring.
  // Doors and windows by the corners of their painted frames (the buildings stand at a slant), a door down to its step.
  const corners = {
    shapes: {
      door: [[510, 1835], [575, 1830], [598, 1935], [533, 1965]],
      'left window': [[430, 1865], [490, 1860], [505, 1920], [453, 1948]],
      'right window': [[610, 1812], [655, 1790], [670, 1828], [616, 1858]],
      'walls and roof': [[560, 1800], [260, 1800], [350, 1720]],
    },
    words: {
      door: [[-1068, 1915], [-1000, 1950], [-1000, 2075], [-1062, 2045]],
      'step of the door': [[-1090, 2060], [-1030, 2112]],
      'window left of the door': [[-1130, 1890], [-1080, 1925], [-1080, 1995], [-1130, 1960]],
      'window right of the door': [[-985, 1970], [-928, 2000], [-928, 2078], [-985, 2050]],
      'round window': [[-1056, 1806], [-1005, 1830], [-1005, 1875], [-1030, 1874]],
      'first side window': [[-872, 2000], [-823, 1968], [-823, 2032], [-872, 2065]],
      'middle side window': [[-803, 1955], [-753, 1926], [-753, 1995], [-803, 2024]],
      'last side window': [[-738, 1912], [-690, 1884], [-690, 1955], [-738, 1984]],
      roof: [[-850, 1800]],
    },
  } satisfies Record<string, Record<string, [number, number][]>>;
  it.each(['shapes', 'words'] as const)('%s: its whole door down to the ground, every window to its corners, walls and roof', (sign) => {
    const missed = Object.entries(corners[sign]).flatMap(([name, points]) =>
      points.filter(([x, y]) => !HOME_HOUSES.some((h) => h.id === sign && covers(rect(h), { x, y }))).map(([x, y]) => `${name} at ${x},${y}`),
    );
    expect(missed).toEqual([]);
  });

  it('the lamplight of the holiday cabins is not laid over them: their doors do not face us', () => {
    // The light lies under the middle of the box and round the door of the sign: right for the cabins alone.
    expect(HOME_HOUSES.filter((h) => h.doorstep !== false).map((h) => h.id)).toEqual(['christmas', 'hanukkah', 'kwanzaa', 'house']);
  });
});
