import { describe, expect, it } from 'vitest';
import { GEO } from '../../src/core/geography';
import { HOME_MAP } from '../../src/core/lantern/homeMap';
import {
  roomLabelLines,
  mapPinBottom,
  BOOK,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_PINS,
  MAP_SHEET,
  mapCaptionBox,
  mapChipBox,
  MIN_TOUCH_TARGET,
  PATH_LANTERN,
  pathStoneX,
  PLACE_CARD,
  placeCardLayout,
  WALKER_SWITCH,
  type Box,
} from '../../src/core/layout';
import { zoneLabel } from '../../src/core/areaLock';
import { MAIN_ROOM_NAMES, MAP, mapSpot, PLACES, placeCaption } from '../../src/core/places';
import { findWorld, WORLDS, zonesOf } from '../../src/core/worlds';
import { studiosOf } from '../../src/core/lantern/studioList';

const overlap = (a: Box, b: Box, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
const inside = (a: Box, b: Box) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
const pinBox = (p: { x: number; y: number }): Box => ({ left: p.x - MAP_SHEET.pin, right: p.x + MAP_SHEET.pin, top: p.y - MAP_SHEET.pin, bottom: p.y + MAP_SHEET.pin });
const closeBox = (hand: 'left' | 'right'): Box => {
  const c = MAP_SHEET.close[hand];
  const r = MAP_SHEET.close.size / 2;
  return { left: c.x - r, right: c.x + r, top: c.y - r, bottom: c.y + r };
};
const PINS = Object.keys(MAP_PINS) as (keyof typeof MAP_PINS)[];

describe('picture map (ui-redo slice 3)', () => {
  it('is the book sheet; the open land stands whole in its middle, and the first look\'s land covers it', () => {
    expect(MAP_SHEET.sheet).toEqual(BOOK.sheet);
    const W = MAP_SHEET.world;
    const P = MAP_SHEET.paper;
    // Four tiles wide and four high (ow-10), as painted: as wide as the paper, whole, and in its middle.
    expect(W.width / W.height).toBeCloseTo((HOME_MAP.image.width * 4) / (HOME_MAP.image.height * 4), 2);
    expect(W.width).toBe(P.right - P.left);
    expect(W.x).toBe(P.left);
    expect(W.y).toBeGreaterThanOrEqual(P.top);
    expect(W.y + W.height).toBeLessThanOrEqual(P.bottom);
    expect(Math.abs(W.y - P.top - (P.bottom - W.y - W.height))).toBeLessThanOrEqual(1);
    // The first look's drawn land is as it was: at a tile's shape, its sides cropped by the paper's edge.
    const C = MAP_SHEET.classicWorld;
    expect(C.width / C.height).toBeCloseTo(HOME_MAP.image.width / HOME_MAP.image.height, 2);
    expect(C.x).toBeLessThanOrEqual(P.left);
    expect(C.x + C.width).toBeGreaterThanOrEqual(P.right);
    expect(C.y).toBe(P.top);
    expect(C.y + C.height).toBe(P.bottom);
    expect(MAP.world).toBe(W);
  });

  it('has one 96 px pin per place, plus the Dress-Up House, read by MapScene and the tests from MAP_PINS', () => {
    expect(MAP_SHEET.pin * 2).toBeGreaterThanOrEqual(96);
    for (const p of PLACES) expect(mapSpot(p.id)).toEqual(MAP_PINS[p.id as keyof typeof MAP_PINS]);
    expect(PINS.sort()).toEqual([...PLACES.map((p) => p.id), 'house'].sort());
  });

  it('keeps every pin, name plate and stars chip on the paper, clear of the chevron (either hand), the globe and each other', () => {
    const P: Box = MAP_SHEET.paper;
    const boxes: { id: string; box: Box }[] = [];
    for (const id of PINS) {
      const at = MAP_PINS[id];
      const pin = pinBox(at);
      const plate = mapCaptionBox(at, placeCaption(id).length);
      const chip = mapChipBox(at, 2);
      for (const [what, b] of [['pin', pin], ['plate', plate], ['chip', chip]] as const) {
        expect(inside(b, { left: P.left + 4, right: P.right - 4, top: P.top + 4, bottom: P.bottom - 4 }), `${id} ${what} on the paper`).toBe(true);
        for (const hand of ['left', 'right'] as const) expect(overlap(b, closeBox(hand), 6), `${id} ${what} vs ${hand} chevron`).toBe(false);
        const g = GEO.open;
        expect(overlap(b, { left: g.x - g.r, right: g.x + g.r, top: g.y - g.r, bottom: g.y + g.r }, 12), `${id} ${what} vs globe`).toBe(false);
        boxes.push({ id: `${id} ${what}`, box: b });
      }
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        if (boxes[i]!.id.split(' ')[0] === boxes[j]!.id.split(' ')[0]) continue;
        expect(overlap(boxes[i]!.box, boxes[j]!.box, 4), `${boxes[i]!.id} vs ${boxes[j]!.id}`).toBe(false);
      }
  });

  it('writes no word under 18 px: plates, chips, card names, room names', () => {
    expect(MAP_SHEET.caption.font).toBeGreaterThanOrEqual(18);
    expect(MAP_SHEET.chip.font).toBeGreaterThanOrEqual(18);
    expect(PLACE_CARD.tile.font).toBeGreaterThanOrEqual(18);
    expect(PLACE_CARD.room.font).toBeGreaterThanOrEqual(18);
  });

  it('names places without " world"', () => {
    expect(placeCaption('kwanzaa')).toBe('Kwanzaa');
    expect(placeCaption('letters')).toBe('Letter Garden');
    expect(placeCaption('house')).toBe('Dress-Up House');
  });
});

describe('place card (ui-redo slice 3)', () => {
  it("a pin's bottom is the foot of its plate, so the card hides any pin it would cut", () => {
    for (const [id, pin] of Object.entries(MAP_PINS)) {
      const plate = mapCaptionBox(pin, placeCaption(id).length);
      expect(mapPinBottom(pin), id).toBeGreaterThan(plate.bottom);
      expect(mapPinBottom(pin) - plate.bottom, id).toBeLessThanOrEqual(4);
    }
  });

  it('every room name fits its tab at 18 px in at most two lines, never cut off', () => {
    expect(roomLabelLines('Gingerbread Lane', 132)).toBe(2);
    expect(roomLabelLines('Living Room', 132)).toBe(1);
    for (const w of WORLDS) {
      const zones = zonesOf(w);
      if (zones.length < 2) continue; // one room: no tabs
      const L = placeCardLayout('right', zones.length, zones[0]!.activities.length);
      zones.forEach((z, i) => {
        const name = z.id === 'main' ? (MAIN_ROOM_NAMES[w.id] ?? 'Main Room') : zoneLabel(z.id);
        const b = L.rooms[i]!;
        expect(roomLabelLines(name, b.right - b.left - 8), `${w.id}/${z.id} "${name}"`).toBeLessThanOrEqual(2);
      });
    }
  });

  it("puts a room's studios on its picture: big tiles between the name band and the go button, for either hand (triage t-110)", () => {
    const S = PLACE_CARD.studio;
    expect(S.size).toBeGreaterThanOrEqual(PLACE_CARD.tile.height);
    expect(placeCardLayout('right', 2, 3).studios).toEqual([]);
    for (const hand of ['left', 'right'] as const) {
      for (let n = 1; n <= S.max + 2; n++) {
        const L = placeCardLayout(hand, 2, 3, n);
        // Never more than there is room for.
        expect(L.studios, `${hand} ${n}`).toHaveLength(Math.min(n, S.max));
        const band: Box = { left: L.panel.left, right: L.panel.right, top: L.panel.top, bottom: L.panel.top + PLACE_CARD.band.inset + PLACE_CARD.band.height };
        L.studios.forEach((b, i) => {
          const what = `${hand} ${n} studio ${i}`;
          expect(b.right - b.left, what).toBe(S.size);
          expect(b.bottom - b.top, what).toBe(S.size);
          expect(inside(b, L.panel), `${what} on the picture`).toBe(true);
          expect(overlap(b, band), `${what} vs the name band`).toBe(false);
          expect(overlap(b, L.go), `${what} vs the go button`).toBe(false);
          expect(overlap(b, closeBox(hand), 8), `${what} vs chevron`).toBe(false);
          for (const t of L.tiles) expect(overlap(b, t.tile), `${what} vs a game`).toBe(false);
          for (const r of L.rooms) expect(overlap(b, r), `${what} vs a room tab`).toBe(false);
          for (let j = i + 1; j < L.studios.length; j++) expect(overlap(b, L.studios[j]!), `${what} vs studio ${j}`).toBe(false);
        });
        // One studio sits in the middle of the picture.
        if (n === 1) expect((L.studios[0]!.left + L.studios[0]!.right) / 2).toBe((L.panel.left + L.panel.right) / 2);
      }
    }
    // Every room that has studios today has room for them all.
    for (const w of WORLDS) for (const z of zonesOf(w)) expect(studiosOf(w.id, z.id).length, `${w.id}/${z.id}`).toBeLessThanOrEqual(S.max);
  });

  const worlds = [...WORLDS.map((w) => ({ id: w.id, zones: zonesOf(w).map((z) => z.activities.length) })), { id: 'house', zones: [1] }];
  it('the Dress-Up House is a world', () => expect(findWorld('house')).toBeDefined());

  for (const hand of ['left', 'right'] as const) {
    it(`fits every room of every place for a ${hand}-handed child: big tiles, separate hear buttons, the chevron column kept free`, () => {
      for (const w of worlds) {
        for (const games of w.zones) {
          const L = placeCardLayout(hand, w.zones.length, games);
          const close = closeBox(hand);
          expect(inside(L.inner, L.card), w.id).toBe(true);
          expect(inside(L.go, L.panel), `${w.id} go`).toBe(true);
          expect(L.go.bottom - L.go.top).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
          // The go button is round (the sign card's green play button), in the middle of the picture, clear of the name band above it.
          expect(L.go.right - L.go.left, `${w.id} go is round`).toBe(L.go.bottom - L.go.top);
          expect((L.go.left + L.go.right) / 2, `${w.id} go is centred`).toBe((L.panel.left + L.panel.right) / 2);
          expect(L.go.top, `${w.id} go clears the name band`).toBeGreaterThan(L.panel.top + 8 + 104 + 12);
          expect(overlap(L.panel, close, 8), `${w.id} panel vs chevron`).toBe(false);
          for (const r of L.rooms) {
            expect(inside(r, L.inner), `${w.id} room`).toBe(true);
            expect(r.bottom - r.top).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
            expect(r.right - r.left).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
          }
          if (w.zones.length > 1) expect(L.rooms).toHaveLength(w.zones.length);
          for (const t of L.tiles) {
            expect(inside(t.tile, L.inner), `${w.id} tile in the card`).toBe(true);
            expect(t.tile.bottom - t.tile.top).toBeGreaterThanOrEqual(120);
            expect(overlap(t.tile, close, 8), `${w.id} tile vs chevron`).toBe(false);
            for (const r of L.rooms) expect(overlap(t.tile, r), `${w.id} tile vs room tab`).toBe(false);
            // The hear button: 72 px, outside the play area, at least 12 px from it.
            expect(t.hear.right - t.hear.left).toBe(72);
            expect(t.hear.bottom - t.hear.top).toBe(72);
            expect(t.hear.left - t.play.right).toBeGreaterThanOrEqual(12);
            expect(inside(t.hear, t.tile)).toBe(true);
            expect(t.play.right - t.play.left).toBeGreaterThanOrEqual(200);
          }
          for (let i = 0; i < L.tiles.length; i++) for (let j = i + 1; j < L.tiles.length; j++) expect(overlap(L.tiles[i]!.tile, L.tiles[j]!.tile)).toBe(false);
        }
      }
    });
  }

  it('leaves the map in view above the card', () => {
    expect(PLACE_CARD.top - MAP_SHEET.paper.top).toBeGreaterThanOrEqual(96);
  });
});

describe("today's path lantern", () => {
  it('sits on screen bottom right, a big target, clear of the guide medallion', () => {
    const L = PATH_LANTERN;
    expect(L.x + L.width / 2).toBeLessThanOrEqual(GAME_WIDTH);
    expect(L.y + L.height / 2).toBeLessThanOrEqual(GAME_HEIGHT);
    expect(L.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    const w = WALKER_SWITCH.main;
    expect(L.x - L.width / 2).toBeGreaterThan(w.x + w.size / 2 + 100);
    // Three to five stones (5- to 15-minute days) fit inside the pill, clear of the lantern and of each other.
    for (const goal of [3, 4, 5]) {
      expect(pathStoneX(goal - 1, goal) + L.stone.r).toBeLessThanOrEqual(L.width / 2 - 12);
      expect(pathStoneX(0, goal) - L.stone.r).toBeGreaterThan(L.lantern.dx + 26);
      expect(pathStoneX(1, goal) - pathStoneX(0, goal)).toBeGreaterThanOrEqual(L.stone.r * 2 + 4);
    }
  });
});
