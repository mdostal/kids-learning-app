import { describe, expect, it } from 'vitest';
import { MAP_ARROW, MAP_LANTERN, MAP_SHEET, mapCaptionBox, mapChipBox, type Box } from '../../src/core/layout';
import { HOME_SPOTS, TRAIL_NODES, type HomeSpot } from '../../src/core/lantern/homeMap';
import { allPins, childSide, guideMarkerAt, guideSpots, MAP_ARROW_GAP, MAP_PIN_GAP, mapToPainting, paintingToMap, sideTowards, SIGN_PINS, stopArrows, stopPins } from '../../src/core/lantern/mapPins';
import { dragAxis, dragGive, dragTo, hintSeen, SLIDE, settleMs, stopAfterDrag, stopStep, wantsHint } from '../../src/core/lantern/mapSlide';
import { mapStops, nearestStop, nextStop } from '../../src/core/lantern/mapStops';
import { signCaption } from '../../src/core/lantern/signRooms';
import { OPEN_BLOCK } from '../../src/core/lantern/worldMap';

/** Today's three stops (ow-22): the lake and the village, the village and the coast, the islands. */
const stops = mapStops(OPEN_BLOCK);
type Stop = (typeof stops)[0];
const [west, east, isles] = stops as [Stop, Stop, Stop];
/** The sign of the coast (ow-18). */
const beach = HOME_SPOTS.find((s) => s.id === 'huts')!;
/** The sign of the islands (ow-22). */
const pier = HOME_SPOTS.find((s) => s.id === 'pier')!;
const SIGNS: readonly HomeSpot[] = HOME_SPOTS;
const square = (p: { x: number; y: number }, r: number): Box => ({ left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r });
const gapOf = (a: Box, b: Box): number => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
const lanternBox = (p: { x: number; y: number }): Box => square({ x: p.x + MAP_LANTERN.pin.dx, y: p.y + MAP_LANTERN.pin.dy }, MAP_LANTERN.pin.r);

describe('the pins of each stop (ow-16)', () => {
  const closes = (['left', 'right'] as const).map((h) => square(MAP_SHEET.close[h], MAP_SHEET.close.size / 2));
  const lit = [null, ...SIGNS.map((s) => s.id)];
  it.each([['west', west, ['right']], ['east', east, ['left', 'right']], ['isles', isles, ['left']]] as const)('stop %s: no pin touches another, an arrow or the way out, whichever pin has the lantern', (_n, stop, sides) => {
    for (const lantern of lit) {
      const pins = allPins(stops, { spots: SIGNS, lantern })[stop.id]!;
      const boxes = Object.entries(pins).map(([id, p]) => {
        const name = signCaption(SIGNS.find((s) => s.id === id)!);
        return { id, parts: [square(p, MAP_SHEET.pin), mapCaptionBox(p, name.length), mapChipBox(p, 2), ...(id === lantern ? [lanternBox(p)] : [])] };
      });
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) for (const x of a.parts) for (const y of b.parts) expect(gapOf(x, y), `${a.id} and ${b.id}, lantern on ${lantern}`).toBeGreaterThanOrEqual(MAP_PIN_GAP);
        for (const x of a.parts) {
          for (const side of sides) expect(gapOf(x, MAP_ARROW.box[side]), `${a.id} and the ${side} arrow, lantern on ${lantern}`).toBeGreaterThanOrEqual(MAP_ARROW_GAP);
          for (const c of closes) expect(gapOf(x, c), `${a.id} and the way out`).toBeGreaterThanOrEqual(8);
          const P = MAP_SHEET.paper;
          expect(x.left >= P.left && x.right <= P.right && x.top >= P.top && x.bottom <= P.bottom, `${a.id} on the paper`).toBe(true);
        }
      });
    }
  });

  it('a pin on both stops moves with the land, not over it (only Whisper Woods makes room for the arrow)', () => {
    const pins = allPins(stops, { spots: SIGNS });
    const drift = Object.entries(pins[east.id]!).flatMap(([id, p]) => {
      const was = pins[west.id]![id];
      return was ? [{ id, by: Math.hypot(was.x - 564 - p.x, was.y - p.y) }] : [];
    });
    expect(drift.filter((d) => d.by > 30).map((d) => d.id)).toEqual(['woods']);
    expect(drift.filter((d) => d.by < 1).length).toBeGreaterThanOrEqual(3);
  });

  it('knows which way a place lies', () => {
    expect(sideTowards(west, beach.sign)).toBe('right');
    expect(sideTowards(east, beach.sign)).toBeNull();
    expect(sideTowards(east, pier.sign)).toBe('right');
    expect(sideTowards(isles, pier.sign)).toBeNull();
    expect(sideTowards(isles, beach.sign)).toBe(beach.sign.x < 3 * 1376 ? 'left' : null);
    expect(sideTowards(east, HOME_SPOTS.find((s) => s.id === 'painting')!.sign)).toBe('left');
  });

  it('a stop has the pins of its own land only', () => {
    expect(Object.keys(stopPins(west, { spots: SIGNS, arrows: ['right'] })).sort()).toEqual(HOME_SPOTS.filter((s) => s !== beach && s !== pier).map((s) => s.id).sort());
    const there = Object.keys(stopPins(east, { spots: SIGNS, arrows: ['left', 'right'] }));
    expect(there).toContain('huts');
    expect(there).toContain('christmas');
    for (const id of ['painting', 'calm', 'sounds', 'letters', 'words', 'writing', 'mail', 'pier']) expect(there).not.toContain(id);
    const far = Object.keys(stopPins(isles));
    expect(far).toContain('pier');
    expect(far).not.toContain('christmas');
  });

  it('the first of the stops has the pins release 1.2.0 had, but where the arrow needs room', () => {
    const [first] = mapStops(OPEN_BLOCK);
    expect(stopPins(first!)).toEqual(SIGN_PINS);
    // Where they stood before the map had stops (release 1.2.0).
    expect(stopPins(first!, { arrows: [] })).toEqual({
      christmas: { x: 636, y: 360 },
      hanukkah: { x: 770, y: 365 },
      kwanzaa: { x: 878, y: 398 },
      letters: { x: 468, y: 548 },
      sounds: { x: 302, y: 553 },
      words: { x: 467, y: 697 },
      writing: { x: 468, y: 398 },
      mail: { x: 602, y: 509 },
      numbers: { x: 725, y: 548 },
      shapes: { x: 750, y: 697 },
      woods: { x: 719, y: 211 },
      shore: { x: 1052, y: 408 },
      maker: { x: 875, y: 547 },
      calm: { x: 340, y: 354 },
      house: { x: 1063, y: 569 },
      painting: { x: 135, y: 523 },
    });
  });

  it('every name can be read at 1024 x 768', () => {
    expect(MAP_SHEET.caption.font * (1024 / 1180)).toBeGreaterThanOrEqual(15);
  });

  it('a point of the painting and back, on each stop', () => {
    const p = { x: 1000, y: 700 };
    for (const stop of stops) {
      const back = mapToPainting(paintingToMap(p, stop), stop);
      expect(back.x).toBeCloseTo(p.x);
      expect(back.y).toBeCloseTo(p.y);
    }
    expect(paintingToMap(p, west).x - paintingToMap(p, east).x).toBeCloseTo(stopStep(west, east).x);
  });

  it('the guide’s marker keeps off the arrow', () => {
    for (const [stop, side] of [[west, 'right'], [east, 'left'], [east, 'right'], [isles, 'left']] as const) {
      const pins = stopPins(stop, { spots: SIGNS });
      const box = MAP_ARROW.box[side];
      const at = mapToPainting({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }, stop);
      const marker = guideMarkerAt(at, { stop, pins, arrows: stopArrows(stop), spots: SIGNS });
      expect(gapOf(square(marker, 0), box)).toBeGreaterThanOrEqual(MAP_SHEET.here.size / 2);
    }
  });
});

describe('the child on a map that slides (ow-16)', () => {
  it('is never lost under a name: at most the rim of the marker lies under one', () => {
    const settled = allPins(stops);
    for (const [id, at] of Object.entries(TRAIL_NODES)) {
      const spots = guideSpots(at, stops, (s) => settled[s.id]!);
      expect(spots.has(nearestStop(stops, at).id), `${id}: the map opens where the child is seen`).toBe(true);
      for (const stop of stops) {
        const pins = settled[stop.id]!;
        const m = spots.get(stop.id);
        // Every stop shows the marker, or the arrow that leads to it wears the child's face.
        expect(childSide(stop, at, stops, spots), `${id} on ${stop.id}`).toBe(m ? null : (sideTowards(stop, at) ?? stopArrows(stop).find((side) => spots.has(nextStop(stops, stop, side)!.id))));
        if (!m) expect(stopArrows(stop), `${id} on ${stop.id}: an arrow there`).toContain(childSide(stop, at, stops, spots));
        if (!m) continue;
        for (const spot of HOME_SPOTS) {
          const pin = pins[spot.id];
          if (pin) expect(gapOf(square(m, 0), mapCaptionBox(pin, signCaption(spot).length)), `${id} on ${stop.id}, ${spot.id}`).toBeGreaterThanOrEqual(MAP_SHEET.here.size / 2 - 8);
        }
      }
    }
  });
});

describe('the map’s arrows (ow-16)', () => {
  it('are big enough for a small thumb on the smallest screen, and inside it', () => {
    for (const [side, b] of Object.entries(MAP_ARROW.box)) {
      expect(Math.min(b.right - b.left, b.bottom - b.top) * (1024 / 1180), side).toBeGreaterThanOrEqual(96);
      expect(b.left >= 14 && b.right <= 1180 - 14, side).toBe(true);
    }
  });
});

describe("today's lantern and the child's face on an arrow (ow-16)", () => {
  it('is wholly inside what a finger presses', () => {
    for (const side of ['left', 'right', 'up', 'down'] as const) {
      const box = MAP_ARROW.box[side];
      const { lantern, child } = MAP_ARROW.parts[side];
      const r = MAP_LANTERN.arrow.r;
      for (const d of [lantern, child]) expect(d.x - r >= 0 && d.x + r <= box.right - box.left && d.y - r >= 0 && d.y + r <= box.bottom - box.top, side).toBe(true);
      expect(Math.hypot(lantern.x - child.x, lantern.y - child.y), side).toBeGreaterThan(2 * r);
    }
  });
});

describe('dragging the map (ow-16)', () => {
  it('a press that stays within 28 px is a tap; past it the larger direction wins', () => {
    expect(dragAxis(20, -19)).toBeNull();
    expect(dragAxis(28, 0)).toBeNull();
    expect(dragAxis(-30, 12)).toBe('x');
    expect(dragAxis(10, 31)).toBe('y');
  });

  it('the land follows the finger one to one, without a jump at the start', () => {
    expect(dragTo({ from: 0, moved: -29, back: 0, on: 564 })).toBe(-1);
    expect(dragTo({ from: 0, moved: -300, back: 0, on: 564 })).toBe(-272);
  });

  it('at the end of the land it gives a little and never more than 24 px', () => {
    expect(dragTo({ from: 0, moved: 328, back: 0, on: 564 })).toBeCloseTo(dragGive(300));
    for (const d of [10, 200, 5000]) expect(dragGive(d)).toBeLessThan(SLIDE.give);
    // One drag reaches the next stop at most.
    expect(dragTo({ from: 0, moved: -5000, back: 0, on: 564 })).toBeGreaterThan(-564 - SLIDE.give);
  });

  it('140 px goes on, less goes back, and where the finger ends is what counts', () => {
    expect(stopAfterDrag(stops, west, 'x', -140)).toBe(east);
    expect(stopAfterDrag(stops, west, 'x', -139)).toBe(west);
    expect(stopAfterDrag(stops, west, 'x', 400)).toBe(west);
    expect(stopAfterDrag(stops, east, 'x', 200)).toBe(west);
    expect(stopAfterDrag(stops, east, 'x', -140)).toBe(isles);
    expect(stopAfterDrag(stops, isles, 'x', -400)).toBe(isles);
    expect(stopAfterDrag(stops, west, 'y', -400)).toBe(west);
    expect(nextStop(stops, west, 'right')).toBe(east);
  });

  it('settles in at most 320 ms', () => {
    expect(settleMs(20)).toBe(180);
    expect(settleMs(200)).toBe(230);
    expect(settleMs(564)).toBe(320);
  });
});

describe('the hint that the land moves (ow-16)', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it('is over after three openings, or after the first drag', () => {
    const a = store();
    for (let i = 0; i < 3; i++) {
      expect(wantsHint(a)).toBe(true);
      hintSeen(a);
    }
    expect(wantsHint(a)).toBe(false);
    const b = store();
    hintSeen(b, true);
    expect(wantsHint(b)).toBe(false);
    expect(wantsHint(null)).toBe(false);
  });
});
