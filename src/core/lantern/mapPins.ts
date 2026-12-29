/**
 * The picture map's pins, worked out from the signs (ow-02): a sign that is added, moved or renamed takes its
 * pin along. Each pin starts where its sign's board is on the small painting (MAP_SHEET.world) and is moved
 * only as far as it must to be read and pressed: signs are closer together on the small map than a pin is wide.
 *
 * Pure data and maths (no Phaser). MapScene puts the places in `data-map-pins` for the tests and the tools.
 * The classic look has no signs: it keeps its own pins (MAP_PINS in src/core/layout.ts).
 */

import { GEO } from '../geography';
import { MAP_SHEET, mapCaptionBox, mapChipBox, type Box } from '../layout';
import { HOME_SPOTS, type HomeSpot, type Pt } from './homeMap';
import { signCaption } from './signRooms';
import { blockCells, OPEN_BLOCK, worldBounds } from './worldMap';

/** Two pins, with their name plates and stars, keep at least this far apart. */
export const MAP_PIN_GAP = 4;
/** They keep this far from the map's round buttons, and `EDGE` from the paper's edge. */
const BUTTON_GAP = 8;
const EDGE = 6;
/** A pin keeps this far on its own sign's side of the line halfway to any other sign. */
const OWN_SIDE = 2;
/** How much further from the middle of the land than its sign a pin starts. */
const SPREAD = 1.05;
/** A sign's board is about this far above its foot (painting px). */
const BOARD = 67;

/** The part of the world the picture map shows: the whole open land, and no more of it with `?world=all` (the sheet is cut to these tiles). */
const SHOWN = worldBounds(blockCells(OPEN_BLOCK));

/** A point of the painting on the picture map. */
export function paintingToMap(pt: Pt): Pt {
  const { x, y, width, height } = MAP_SHEET.world;
  return { x: x + ((pt.x - SHOWN.x) / SHOWN.width) * width, y: y + ((pt.y - SHOWN.y) / SHOWN.height) * height };
}

/** A point of the picture map back in the painting. */
export function mapToPainting(pt: Pt): Pt {
  const { x, y, width, height } = MAP_SHEET.world;
  return { x: ((pt.x - x) / width) * SHOWN.width + SHOWN.x, y: ((pt.y - y) / height) * SHOWN.height + SHOWN.y };
}

/** Where a sign's board is on the picture map. */
export function signOnMap(spot: HomeSpot): Pt {
  return paintingToMap({ x: spot.sign.x, y: spot.sign.y - BOARD });
}

function square(p: Pt, r: number): Box {
  return { left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r };
}

/** Everything drawn at a pin: the disc, its name plate and its stars (room for two digits). */
function pinBoxes(p: Pt, name: string): Box[] {
  return [square(p, MAP_SHEET.pin), mapCaptionBox(p, name.length), mapChipBox(p, 2)];
}

/** The shortest move that takes `a` clear of `b` by `gap`, or null when it is clear. */
function clearBy(a: Box, b: Box, gap: number): Pt | null {
  const left = b.left - gap - a.right;
  const right = b.right + gap - a.left;
  const up = b.top - gap - a.bottom;
  const down = b.bottom + gap - a.top;
  if (left >= 0 || right <= 0 || up >= 0 || down <= 0) return null;
  const x = -left < right ? left : right;
  const y = -up < down ? up : down;
  return Math.abs(x) < Math.abs(y) ? { x, y: 0 } : { x: 0, y };
}

/** The shortest move that takes a pin back to its own sign's side of the line halfway to another sign, or null when it is there. */
function backToOwn(at: Pt, own: Pt, other: Pt): Pt | null {
  const d = Math.hypot(own.x - other.x, own.y - other.y);
  const u = { x: (own.x - other.x) / d, y: (own.y - other.y) / d };
  const past = OWN_SIDE - ((at.x - (own.x + other.x) / 2) * u.x + (at.y - (own.y + other.y) / 2) * u.y);
  return past > 0 ? { x: u.x * past, y: u.y * past } : null;
}

/**
 * Settle the pins: again and again, every two that touch move apart by half each, off the buttons and the edges,
 * and back when one has gone past another sign. They start a little spread from the middle: the paper has room
 * at the sides of the land and the signs crowd in its middle.
 */
function settle(spots: readonly HomeSpot[]): Record<string, Pt> {
  const P = MAP_SHEET.paper;
  const mid = MAP_SHEET.world.x + MAP_SHEET.world.width / 2;
  const spread = (at: Pt): Pt => ({ x: mid + (at.x - mid) * SPREAD, y: at.y });
  const pins = spots.map((spot) => ({ id: spot.id, name: signCaption(spot), sign: signOnMap(spot), at: spread(signOnMap(spot)) }));
  const buttons = [
    square(MAP_SHEET.close.left, MAP_SHEET.close.size / 2),
    square(MAP_SHEET.close.right, MAP_SHEET.close.size / 2),
    square(GEO.open, GEO.open.r),
  ];
  // A pixel more than asked, so rounding at the end cannot take it away.
  const gap = MAP_PIN_GAP + 1;
  for (let round = 0; round < 500; round++) {
    let moved = false;
    const move = (pin: (typeof pins)[number], by: Pt, share = 1): void => {
      pin.at = { x: pin.at.x + by.x * share, y: pin.at.y + by.y * share };
      moved = true;
    };
    pins.forEach((a, i) => {
      for (const b of pins.slice(i + 1)) {
        for (const [m, n] of [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => [x, y] as const))) {
          const by = clearBy(pinBoxes(a.at, a.name)[m]!, pinBoxes(b.at, b.name)[n]!, gap);
          if (!by) continue;
          move(a, by, 0.5);
          move(b, by, -0.5);
        }
      }
      for (let k = 0; k < 3; k++) {
        for (const button of buttons) {
          const by = clearBy(pinBoxes(a.at, a.name)[k]!, button, BUTTON_GAP);
          if (by) move(a, by);
        }
        const box = pinBoxes(a.at, a.name)[k]!;
        const x = Math.max(0, P.left + EDGE - box.left) + Math.min(0, P.right - EDGE - box.right);
        const y = Math.max(0, P.top + EDGE - box.top) + Math.min(0, P.bottom - EDGE - box.bottom);
        if (x || y) move(a, { x, y });
      }
      for (const b of pins) {
        const by = b === a ? null : backToOwn(a.at, a.sign, b.sign);
        if (by) move(a, by);
      }
    });
    if (!moved) break;
  }
  return Object.fromEntries(pins.map((p) => [p.id, { x: Math.round(p.at.x), y: Math.round(p.at.y) }]));
}

/** Each sign's pin on the picture map, by the sign's id. */
export const SIGN_PINS: Readonly<Record<string, Pt>> = settle(HOME_SPOTS);
