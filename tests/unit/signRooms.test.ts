import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import type { AreaLock } from '../../src/core/areaLock';
import { LANTERN_ASSETS, signKey } from '../../src/core/lantern/assets';
import { HOME_SPOTS, livesAtDoor, spotCritterNode, SPOT_CRITTERS, spotFor, spotNode, TRAIL_NODES, trailNode, type HomeSpot } from '../../src/core/lantern/homeMap';
import { allPins, guideMarkerAt, guideSpots, MAP_PIN_GAP, paintingToMap, SIGN_PINS, signOnMap } from '../../src/core/lantern/mapPins';
import { mapStops, type MapStop } from '../../src/core/lantern/mapStops';
import { placeGames, signActivities, signCaption, signRooms, signSkill, signStars, spotForActivity } from '../../src/core/lantern/signRooms';
import { OPEN_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { GEO } from '../../src/core/geography';
import { paintedPlace } from '../../src/core/lantern/places';
import { MAP_SHEET, mapCaptionBox, mapChipBox, type Box } from '../../src/core/layout';
import { archway, Navigator, roomWays, type Place } from '../../src/core/navigation';
import { PLACES } from '../../src/core/places';
import { findWorld, SceneKey, WORLDS, zonesOf } from '../../src/core/worlds';

/*
 * A sign names its rooms (ow-02, .pHive/epics/open-world): the book house and the red letter box have signs of
 * their own, and a chain of rooms is cut only where the next room has another sign.
 */

const rooms = (placeId: string): string[] => zonesOf(findWorld(placeId)!).map((z) => z.id);
const zoneAt = (placeId: string, zoneId: string): number => rooms(placeId).indexOf(zoneId);
const sign = (id: string): HomeSpot => HOME_SPOTS.find((s) => s.id === id)!;
const SPLIT = ['letters', 'numbers', 'writing'];
const wholeLock = (worldId: string): AreaLock => ({ kind: 'world', worldId });
/** A child in the painted look whom no grown-up has locked in: the one who walks the map (ow-14). */
const WALKS = { painted: true, locked: false };
/** The two stops of the picture map, each with its pins (ow-16, ow-18). */
const STOPS = mapStops(OPEN_BLOCK);
const PINS = allPins(STOPS);
const pinned = (stop: MapStop): HomeSpot[] => HOME_SPOTS.filter((s) => PINS[stop.id]![s.id]);

describe('every room has one sign', () => {
  it.each(PLACES.map((p) => p.id))('%s: each room is behind exactly one sign, and the sign opens one of its own rooms', (id) => {
    for (const room of rooms(id)) expect(HOME_SPOTS.filter((s) => s.placeId === id && s.zoneIds?.includes(room)).map((s) => s.id), room).toHaveLength(1);
    for (const s of HOME_SPOTS.filter((x) => x.placeId === id)) {
      expect(s.zoneIds, s.id).toContain(s.zoneId);
      // In the order they stand in, side by side, so each is reached from the one before it.
      const at = s.zoneIds!.map((z) => zoneAt(id, z));
      expect(at, s.id).toEqual(at.map((_, i) => at[0]! + i));
      expect(at[0], s.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('a sign has a room or doors, never both and never neither (ow-10)', () => {
    for (const s of HOME_SPOTS) {
      const room = s.room === true || (s.zoneId !== undefined && signRooms(s).length > 0);
      expect(room !== (s.doors ?? []).length > 0, `${s.id}: ${room ? 'a room' : 'no room'}, doors [${(s.doors ?? []).join(', ')}]`).toBe(true);
      // Nor a place whose rooms are elsewhere.
      if (s.doors) expect([s.placeId, s.zoneId, s.zoneIds], s.id).toEqual([undefined, undefined, undefined]);
    }
    expect(HOME_SPOTS.filter((s) => s.doors).map((s) => s.id)).toEqual(['painting', 'huts', 'pier']);
  });

  it('the book house opens the Reading Cabin, the toy blocks the Sprout Patch, the letter box the Paper Porch', () => {
    expect(sign('sounds')).toMatchObject({ placeId: 'letters', zoneId: 'main', zoneIds: ['main'] });
    expect(sign('letters')).toMatchObject({ zoneId: 'sprout-patch', zoneIds: ['sprout-patch', 'block-bridge'], sign: { x: -460, y: 1140 } });
    expect(sign('writing')).toMatchObject({ zoneId: 'main', zoneIds: ['main', 'little-letters'] });
    expect(sign('mail')).toMatchObject({ placeId: 'writing', zoneId: 'paper-porch', zoneIds: ['loop-lane', 'paper-porch'] });
    expect(sign('numbers')).toMatchObject({ zoneId: 'main', zoneIds: ['main', 'hop-dock'] });
  });

  it('spotFor finds the sign of a room, and the place\'s own first sign when the room is not known', () => {
    expect(spotFor('letters', 'main')?.id).toBe('sounds');
    expect(spotFor('letters', 'word-tree')?.id).toBe('words');
    expect(spotFor('letters')?.id).toBe('letters');
    expect(spotFor('writing', 'loop-lane')?.id).toBe('mail');
    expect(spotFor('writing')?.id).toBe('writing');
    expect(spotFor('writing', 'no-such-room')?.id).toBe('writing');
    expect(spotFor('nowhere')).toBeUndefined();
  });

  it('a game\'s sign is the sign of its room', () => {
    expect(spotForActivity('letters', 'sound-bee', WALKS)?.id).toBe('sounds');
    expect(spotForActivity('letters', 'find-letter', WALKS)?.id).toBe('letters');
    expect(spotForActivity('writing', 'greeting-card', WALKS)?.id).toBe('mail');
    // But for a game that lives at a door on the map (ow-14; tests/unit/drawingInOrchard.test.ts).
    for (const w of WORLDS) for (const z of zonesOf(w)) for (const a of z.activities) if (!livesAtDoor(w.id, a.id, WALKS)) expect(spotForActivity(w.id, a.id, WALKS), `${w.id}/${a.id}`).toBe(spotFor(w.id, z.id));
  });

  it('a sign opens two rooms at most (ow-04); Christmas, with three, is the one known exception', () => {
    expect(Math.max(...SPLIT.map((id) => rooms(id).length))).toBe(5);
    const over = HOME_SPOTS.filter((s) => (s.zoneIds?.length ?? 0) > 2).map((s) => `${s.id}: ${s.zoneIds!.join(', ')}`);
    expect(over).toEqual([`christmas: ${rooms('christmas').join(', ')}`]);
    expect(rooms('christmas')).toHaveLength(3);
  });
});

describe('"you are here" on the picture map', () => {
  it('hides no pin\'s picture, wherever the guide stands, and is never far from that spot', () => {
    let furthest = 0;
    for (const [id, at] of Object.entries(TRAIL_NODES)) {
      const spots = guideSpots(at, STOPS, (stop) => PINS[stop.id]!);
      expect(spots.size, id).toBeGreaterThan(0);
      for (const stop of STOPS) {
        const marker = spots.get(stop.id);
        if (!marker) continue;
        for (const pin of Object.values(PINS[stop.id]!)) {
          // The marker is 64 px across, the picture on a pin 84.
          expect(Math.hypot(pin.x - marker.x, pin.y - marker.y), `${id} on ${stop.id}`).toBeGreaterThanOrEqual(32 + 42);
        }
        const own = paintingToMap(at, stop);
        furthest = Math.max(furthest, Math.hypot(marker.x - own.x, marker.y - own.y));
      }
    }
    // 90 while the map was one sheet; a little more beside an arrow, and further than that the arrow wears the child's face (ow-18).
    expect(furthest).toBeLessThanOrEqual(120);
  });

  it('at the farm shop it stands off the Shape Shop pin, closer to it than to any other', () => {
    const marker = guideMarkerAt(TRAIL_NODES.shapes);
    const nearest = Object.entries(SIGN_PINS).sort(([, a], [, b]) => Math.hypot(a.x - marker.x, a.y - marker.y) - Math.hypot(b.x - marker.x, b.y - marker.y))[0]!;
    expect(nearest[0]).toBe('shapes');
  });
});

describe('where an archway leads', () => {
  it('joined: to the next room; cut: outside, at the sign of the room it is in', () => {
    expect(archway('letters', 0, 'next', null)).toEqual({ to: 'map', sign: 'sounds' });
    expect(archway('letters', 1, 'back', null)).toEqual({ to: 'map', sign: 'letters' });
    expect(archway('letters', 1, 'next', null)).toEqual({ to: 'room', zone: 2 });
    expect(archway('writing', 1, 'next', null)).toEqual({ to: 'map', sign: 'writing' });
    expect(archway('writing', 2, 'back', null)).toEqual({ to: 'map', sign: 'mail' });
    expect(archway('writing', 2, 'next', null)).toEqual({ to: 'room', zone: 3 });
    expect(archway('writing', 3, 'back', null)).toEqual({ to: 'room', zone: 2 });
  });

  it('Block Bridge and Hop Dock lead outside where Picture Pond and Number Pier have a sign of their own (ow-04)', () => {
    expect(archway('letters', zoneAt('letters', 'block-bridge'), 'next', null)).toEqual({ to: 'map', sign: 'letters' });
    expect(archway('numbers', zoneAt('numbers', 'hop-dock'), 'next', null)).toEqual({ to: 'map', sign: 'numbers' });
  });

  it('from every room behind a sign a child can go straight outside, to that sign (t-135; by its door since ow-06)', () => {
    for (const s of HOME_SPOTS.filter((x) => x.placeId && x.zoneIds)) {
      // Maker Barn and Shell Shore are played on the map itself: they have no painted room.
      for (const id of s.zoneIds!.filter((z) => paintedPlace(s.placeId!, z))) {
        const zone = zoneAt(s.placeId!, id);
        const out = roomWays(s.placeId!, zone, null).filter((w) => w.to.to === 'map');
        expect(out.length, `${s.id}/${id}`).toBeGreaterThan(0);
        for (const w of out) expect(w.to, `${s.id}/${id}`).toEqual({ to: 'map', sign: s.id });
        // A locked child has no map to go out to.
        expect(roomWays(s.placeId!, zone, wholeLock(s.placeId!)).filter((w) => w.to.to === 'map'), `${s.id}/${id}`).toEqual([]);
      }
    }
  });

  it('the first room\'s door leads home, and there is nothing past the last room', () => {
    for (const w of WORLDS) {
      expect(archway(w.id, 0, 'back', null)?.to, w.id).toBe('map');
      expect(archway(w.id, zonesOf(w).length - 1, 'next', null), w.id).toBeNull();
    }
    expect(archway('nowhere', 0, 'next', null)).toBeNull();
  });

  it('from every room a child can get outside', () => {
    for (const w of WORLDS) {
      zonesOf(w).forEach((_, from) => {
        const seen = new Set([from]);
        let out = false;
        for (const zone of seen) for (const side of ['back', 'next'] as const) {
          const a = archway(w.id, zone, side, null);
          if (a?.to === 'map') out = true;
          else if (a) seen.add(a.zone);
        }
        expect(out, `${w.id} ${from}`).toBe(true);
      });
    }
  });

  it.each(SPLIT)('a child locked to the whole of %s walks through every archway to every room, and never outside', (id) => {
    const last = rooms(id).length - 1;
    for (let zone = 0; zone <= last; zone++) {
      expect(archway(id, zone, 'next', wholeLock(id))).toEqual(zone === last ? null : { to: 'room', zone: zone + 1 });
      expect(archway(id, zone, 'back', wholeLock(id))).toEqual(zone === 0 ? null : { to: 'room', zone: zone - 1 });
    }
  });

  it('a lock on one room, one game or the learning path shows no way out, as before', () => {
    const locks: AreaLock[] = [{ kind: 'world', worldId: 'letters', zoneId: 'sprout-patch' }, { kind: 'activity', worldId: 'letters', activityId: 'find-letter' }, { kind: 'learning', presetId: 'auto-mix' }];
    for (const lock of locks) for (const side of ['back', 'next'] as const) expect(archway('letters', 1, side, lock)).toBeNull();
  });

  it('the classic look has no signs that name rooms: every archway is joined', () => {
    for (const id of SPLIT) for (let zone = 0; zone < rooms(id).length - 1; zone++) expect(archway(id, zone, 'next', null, false)).toEqual({ to: 'room', zone: zone + 1 });
    expect(archway('letters', 0, 'back', null, false)).toEqual({ to: 'map' });
  });
});

describe('out of a room, the guide is at the sign of that room', () => {
  it.each(SPLIT)('%s', (id) => {
    for (const room of rooms(id)) {
      const started: Place[] = [];
      const nav = new Navigator((p) => started.push(p));
      expect(nav.enterZone(id, room)).toBe(true);
      nav.arrived();
      expect(nav.goHome()).toBe(true);
      const home = started.at(-1)!;
      expect(home).toEqual({ scene: SceneKey.Hub, at: id, from: room });
      const spot = spotFor(id, room)!;
      expect(spot.zoneIds).toContain(room);
      // An archway at a cut names the same sign.
      for (const side of ['back', 'next'] as const) {
        const a = archway(id, zoneAt(id, room), side, null);
        if (a?.to === 'map') expect(a.sign).toBe(spot.id);
      }
    }
  });

  it('a place\'s critter is looked for from the sign of its own room', () => {
    for (const c of SPOT_CRITTERS) {
      if (c.node) continue;
      const room = c.id.slice(`critter-${c.placeId}-`.length);
      expect(rooms(c.placeId), c.id).toContain(room);
      expect(spotCritterNode(c), c.id).toBe(spotNode(spotFor(c.placeId, room)!));
    }
  });
});

describe('what a sign says', () => {
  it('has its own word, label, name, question and picture', () => {
    const places = HOME_SPOTS.filter((s) => s.placeId);
    for (const list of [places.map((s) => s.word), places.map(signSkill), HOME_SPOTS.map(signCaption)]) expect(new Set(list).size).toBe(list.length);
    for (const s of places) {
      expect(signSkill(s).length, s.id).toBeLessThanOrEqual(24);
      expect(signSkill(s).split(' ').length, s.id).toBeLessThanOrEqual(4);
      expect(LANTERN_ASSETS.some((a) => a.key === signKey(s.id)), s.id).toBe(true);
    }
    expect(LINES.get('lantern.ask.sounds')?.text).toContain('Reading Cabin');
    expect(LINES.get('lantern.ask.mail')?.text).toContain('Paper Porch');
  });

  it('counts the stars of its own rooms, and all the signs of a place count all its stars', () => {
    // 'christmas/decorate' is a star from a game that is gone (saved by an early version): it still counts.
    const done = ['letters/sound-bee', 'letters/find-letter', 'letters/letter-pairs', 'writing/greeting-card', 'christmas/decorate', 'letters/a-game-that-is-gone'];
    const isDone = { isDone: (w: string, a: string) => done.includes(`${w}/${a}`), starsIn: (w: string) => done.filter((d) => d.startsWith(`${w}/`)).length };
    expect(signStars(sign('sounds'), isDone, WALKS)).toBe(1);
    expect(signStars(sign('letters'), isDone, WALKS)).toBe(3);
    expect(signStars(sign('christmas'), isDone, WALKS)).toBe(1);
    expect(signStars(sign('house'), isDone, WALKS)).toBe(0);
    expect(signStars(sign('mail'), isDone, WALKS)).toBe(1);
    expect(signStars(sign('writing'), isDone, WALKS)).toBe(0);
    expect(signRooms(sign('mail')).map((z) => z.id)).toEqual(['loop-lane', 'paper-porch']);
    for (const w of WORLDS) {
      const all = HOME_SPOTS.filter((s) => s.placeId === w.id).flatMap((s) => signActivities(s, WALKS)).map((a) => a.id);
      expect(all.sort(), w.id).toEqual(placeGames(w, WALKS).map((a) => a.id).sort());
    }
  });
});

describe('the two new signs on the land', () => {
  it('stand by the book house and the red letter box, none in the village', () => {
    expect(tileAt(sign('sounds').sign)).toMatchObject({ col: -1, row: 1 });
    expect(tileAt(sign('mail').sign)).toMatchObject({ col: -1, row: 1 });
    expect(HOME_SPOTS.filter((s) => tileAt(s.sign).col === 0 && tileAt(s.sign).row === 0).map((s) => s.id).sort()).toEqual(['christmas', 'hanukkah', 'kwanzaa']);
  });

  it('a junction saved by 1.1.6 is still a junction', () => {
    for (const id of ['letters', 'writing', 'numbers', 's1p6', 's1p8', 's9p2', 's9p4', 'plaza']) expect(trailNode(id), id).toBe(id);
    expect(TRAIL_NODES.letters).toEqual({ x: -370, y: 1019 });
    expect(TRAIL_NODES.writing).toEqual({ x: -606, y: 688 });
  });
});

describe('the picture map\'s pins come from the signs', () => {
  const overlap = (a: Box, b: Box, gap: number) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
  const boxes = (stop: MapStop, id: string): Box[] => {
    const p = PINS[stop.id]![id]!;
    const r = MAP_SHEET.pin;
    return [{ left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r }, mapCaptionBox(p, signCaption(sign(id)).length), mapChipBox(p, 2)];
  };

  it('a pin for every sign, on each stop whose land it stands on', () => {
    for (const stop of STOPS) {
      const there = HOME_SPOTS.filter((s) => tileAt(s.sign).col >= stop.cols[0] && tileAt(s.sign).col <= stop.cols[1]);
      expect(pinned(stop).map((s) => s.id), stop.id).toEqual(there.map((s) => s.id));
    }
    expect(new Set(STOPS.flatMap(pinned))).toEqual(new Set(HOME_SPOTS));
  });

  it('each stays by its sign: nearer to it than to any other, and never far', () => {
    for (const stop of STOPS) for (const s of pinned(stop)) {
      const pin = PINS[stop.id]![s.id]!;
      const far = (o: HomeSpot) => Math.hypot(signOnMap(o, stop).x - pin.x, signOnMap(o, stop).y - pin.y);
      expect(far(s), s.id).toBeLessThanOrEqual(115);
      for (const o of pinned(stop)) if (o !== s) expect(far(o), `${s.id} pin by the ${o.id} sign`).toBeGreaterThan(far(s));
    }
  });

  it('no pin, plate or stars chip covers another, leaves the paper, or lies under the chevron or the globe', () => {
    const P = MAP_SHEET.paper;
    const at = (x: number, y: number, r: number): Box => ({ left: x - r, right: x + r, top: y - r, bottom: y + r });
    const others = [...(['left', 'right'] as const).map((h) => at(MAP_SHEET.close[h].x, MAP_SHEET.close[h].y, MAP_SHEET.close.size / 2)), at(GEO.open.x, GEO.open.y, GEO.open.r)];
    for (const stop of STOPS) pinned(stop).forEach((s, i) => {
      for (const b of boxes(stop, s.id)) {
        expect(b.left >= P.left + 4 && b.right <= P.right - 4 && b.top >= P.top + 4 && b.bottom <= P.bottom - 4, `${s.id} on the paper`).toBe(true);
        for (const o of stop === STOPS[0] ? others : others.slice(0, 2)) expect(overlap(b, o, 6), `${s.id} under a button`).toBe(false);
        for (const t of pinned(stop).slice(i + 1)) for (const c of boxes(stop, t.id)) expect(overlap(b, c, MAP_PIN_GAP), `${s.id} and ${t.id}`).toBe(false);
      }
    });
  });
});
