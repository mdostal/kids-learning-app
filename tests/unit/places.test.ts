import { describe, expect, it } from 'vitest';
import { doorStarsHalfWidth, GAME_WIDTH, HUB_DOOR } from '../../src/core/layout';
import { Palette } from '../../src/core/palette';
import { CLOSED_DOOR, doorStand, findPlace, HUB_WIDTH, hubStart, isOpen, isWinterSeason, LEARNING_LANE_X, PLACES, starTotal, type PlaceDef } from '../../src/core/places';
import { allActivities, findWorld, WORLDS } from '../../src/core/worlds';

const glowWidth = (p: PlaceDef) => (isOpen(p) ? HUB_DOOR.glowWidth : CLOSED_DOOR.glowWidth);
const half = (p: PlaceDef) => Math.max(glowWidth(p) / 2, isOpen(p) ? doorStarsHalfWidth(starTotal(p)) : 0);

describe('places (plan section 2)', () => {
  it('every place has its own picture for the map, and no two are the same', () => {
    const pictures = PLACES.map((p) => ('art' in p.picture ? p.picture.art : `numeral ${p.picture.numeral}`));
    expect(new Set(pictures).size).toBe(PLACES.length);
    // The place's picture is a sticker a child can earn there, so it belongs to that place.
    for (const p of PLACES) {
      if (!('art' in p.picture)) continue;
      const art = p.picture.art;
      const world = findWorld(p.id);
      expect(world, p.id).toBeDefined();
      const own = allActivities(world!).some((a) => a.sticker === art);
      expect(own, `${p.id}: ${art}`).toBe(true);
    }
  });

  it("a door's picture sits inside the door's opening, clear of its frame, sill and stars", () => {
    // docs/art/door.svg, measured from the door's foot: the opening is 92 px wide inside a 5 px
    // outline, its sill is 18 px up, and its arch starts to close in 136 px up.
    const { dy, radius, ring } = HUB_DOOR.picture;
    const outer = radius + ring / 2;
    expect(outer * 2).toBeLessThanOrEqual(92 - 5);
    expect(dy - outer).toBeGreaterThanOrEqual(18);
    expect(dy + outer).toBeLessThanOrEqual(136);
    // The lowest row of door stars is 250 px above the door's foot.
    expect(dy + outer).toBeLessThan(250 - HUB_DOOR.starWidth / 2);
  });

  it('lists every built world; with the Maker Barn built (K16) no place is still to come', () => {
    for (const w of WORLDS) expect(findPlace(w.id), w.id).toBeDefined();
    expect(PLACES.filter((p) => !isOpen(p)).map((p) => p.id)).toEqual([]);
    // A place without a world (none today) stays shut.
    expect(isOpen({ id: 'not-built', name: 'Not built', skill: 'Nothing yet', lane: 'learning', color: Palette.ink, picture: { art: 'star' }, doorX: 0 })).toBe(false);
  });

  it('puts the three holiday doors on Winter Lane (Kwanzaa first) and the Letter Garden first on Learning Lane', () => {
    expect(PLACES.filter((p) => p.lane === 'winter').map((p) => p.id)).toEqual(['kwanzaa', 'christmas', 'hanukkah']);
    expect(PLACES.filter((p) => p.lane === 'learning')[0]?.id).toBe('letters');
  });

  it('keeps each lane on its own screen', () => {
    for (const p of PLACES) {
      const [left, right] = p.lane === 'winter' ? [0, LEARNING_LANE_X] : [LEARNING_LANE_X, HUB_WIDTH];
      expect(p.doorX - glowWidth(p) / 2, p.id).toBeGreaterThanOrEqual(left);
      expect(p.doorX + glowWidth(p) / 2, p.id).toBeLessThanOrEqual(right);
    }
  });

  it('keeps door glows and star rows apart, so each place reads as its own door', () => {
    const doors = [...PLACES].sort((a, b) => a.doorX - b.doorX);
    for (let i = 1; i < doors.length; i++) {
      const [a, b] = [doors[i - 1]!, doors[i]!];
      expect(b.doorX - half(b), `${a.id} and ${b.id}`).toBeGreaterThan(a.doorX + half(a));
    }
  });

  it('gives every place its own palette color', () => {
    const colors = PLACES.map((p) => p.color);
    expect(new Set(colors).size).toBe(colors.length);
    for (const c of colors) expect(Object.values(Palette)).toContain(c);
  });

  it('counts one star per activity in a built place, none in a closed one', () => {
    for (const w of WORLDS) expect(starTotal(findPlace(w.id)!)).toBe(allActivities(w).length);
    expect(starTotal({ id: 'not-built', name: 'Not built', skill: 'Nothing yet', lane: 'learning', color: Palette.ink, picture: { art: 'star' }, doorX: 0 })).toBe(0);
  });

  it('stands Nubbin in front of the door', () => {
    const p = findPlace('letters')!;
    expect(doorStand(p).x).toBe(p.doorX);
  });
});

describe('winter season (Dec 1 to Jan 6, device date)', () => {
  it.each([
    ['2026-11-30', false],
    ['2026-12-01', true],
    ['2026-12-25', true],
    ['2027-01-06', true],
    ['2027-01-07', false],
    ['2027-07-04', false],
  ])('%s is winter: %s', (day, winter) => {
    expect(isWinterSeason(new Date(`${day}T12:00:00`))).toBe(winter);
  });

  it('starts Nubbin on Winter Lane in the season and on Learning Lane the rest of the year', () => {
    expect(hubStart(new Date('2026-12-10T12:00:00')).x).toBeLessThan(LEARNING_LANE_X);
    expect(hubStart(new Date('2027-03-10T12:00:00')).x).toBeGreaterThan(LEARNING_LANE_X);
    expect(hubStart(new Date('2027-03-10T12:00:00')).x).toBeLessThan(LEARNING_LANE_X + GAME_WIDTH);
  });
});
