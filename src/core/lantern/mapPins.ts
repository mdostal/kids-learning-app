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
import { HOME_MAP, HOME_SPOTS, type HomeSpot, type Pt } from './homeMap';
import { signCaption } from './signRooms';

/** Two pins, with their name plates and stars, keep at least this far apart. */
export const MAP_PIN_GAP = 4;
/** They keep this far from the map's round buttons, and `EDGE` from the paper's edge. */
const BUTTON_GAP = 8;
const EDGE = 6;
/** A sign's board is about this far above its foot (painting px). */
const BOARD = 67;

/** The part of the world the picture map shows: 3 x 3 tiles, the village in the middle. */
const SHOWN = { x: -HOME_MAP.image.width, y: -HOME_MAP.image.height, width: HOME_MAP.image.width * 3, height: HOME_MAP.image.height * 3 } as const;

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

/** Settle the pins: again and again, every two that touch move apart by half each, and off the buttons and the edges. */
function settle(spots: readonly HomeSpot[]): Record<string, Pt> {
  const P = MAP_SHEET.paper;
  const pins = spots.map((spot) => ({ id: spot.id, name: signCaption(spot), at: signOnMap(spot) }));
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
    });
    if (!moved) break;
  }
  return Object.fromEntries(pins.map((p) => [p.id, { x: Math.round(p.at.x), y: Math.round(p.at.y) }]));
}

/** Each sign's pin on the picture map, by the sign's id. */
export const SIGN_PINS: Readonly<Record<string, Pt>> = settle(HOME_SPOTS);
