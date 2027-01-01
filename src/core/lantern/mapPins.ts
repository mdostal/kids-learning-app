/**
 * The picture map's pins, worked out from the signs (ow-02): a sign that is added, moved or renamed takes its
 * pin along. Each pin starts where its sign's board is on the small painting (MAP_SHEET.world) and is moved
 * only as far as it must to be read and pressed: signs are closer together on the small map than a pin is wide.
 *
 * Pure data and maths (no Phaser). MapScene puts the places in `data-map-pins` for the tests and the tools.
 * The classic look has no signs: it keeps its own pins (MAP_PINS in src/core/layout.ts).
 */

import { GEO } from '../geography';
import { MAP_ARROW, MAP_LANTERN, MAP_SHEET, mapCaptionBox, mapChipBox, type Box } from '../layout';
import { HOME_SPOTS, type HomeSpot, type Pt } from './homeMap';
import { signCaption } from './signRooms';
import { stopStep } from './mapSlide';
import { mapStops, nearestStop, nextStop, type MapSide, type MapStop } from './mapStops';
import { blockCells, OPEN_BLOCK, worldBounds } from './worldMap';

/** Two pins, with their name plates and stars, keep at least this far apart. */
export const MAP_PIN_GAP = 4;
/** Pins keep this far from an arrow to the next stop (ow-16): a small thumb beside it must not press a pin. */
export const MAP_ARROW_GAP = 16;
/** They keep this far from the map's round buttons, and `EDGE` from the paper's edge. */
const BUTTON_GAP = 8;
const EDGE = 6;
/** A pin keeps this far on its own sign's side of the line halfway to any other sign. */
const OWN_SIDE = 2;
/**
 * How much further from the middle of the land than its sign a pin starts: a little out to the sides, where there is
 * room, and a little in from the top and bottom. In the middle of the values that settle well for the 4 x 4 land.
 */
const SPREAD = { x: 1.05, y: 0.93 };
/** A sign's board is about this far above its foot (painting px). */
const BOARD = 67;

/** The map's stops, and the one it is about when none is named (the first; today the only one: the whole open land). */
export const MAP_STOPS: readonly MapStop[] = mapStops(OPEN_BLOCK);
const FIRST = MAP_STOPS[0]!;

/** The arrows a stop has: one for each side where there is another stop. */
export function stopArrows(stop: MapStop, stops: readonly MapStop[] = MAP_STOPS): MapSide[] {
  return (['left', 'right', 'up', 'down'] as const).filter((side) => nextStop(stops, stop, side));
}

/** A point of the painting on the picture map, when it rests on `stop`. */
export function paintingToMap(pt: Pt, stop: MapStop = FIRST): Pt {
  const { x, y, width, height } = MAP_SHEET.world;
  const shown = worldBounds(blockCells(stop));
  return { x: x + ((pt.x - shown.x) / shown.width) * width, y: y + ((pt.y - shown.y) / shown.height) * height };
}

/** A point of the picture map back in the painting. */
export function mapToPainting(pt: Pt, stop: MapStop = FIRST): Pt {
  const { x, y, width, height } = MAP_SHEET.world;
  const shown = worldBounds(blockCells(stop));
  return { x: ((pt.x - x) / width) * shown.width + shown.x, y: ((pt.y - y) / height) * shown.height + shown.y };
}

/** Where a sign's board is on the picture map. */
export function signOnMap(spot: HomeSpot, stop: MapStop = FIRST): Pt {
  return paintingToMap({ x: spot.sign.x, y: spot.sign.y - BOARD }, stop);
}

/** Whether a sign stands on the land a stop shows. */
function onStop(spot: HomeSpot, stop: MapStop): boolean {
  return sideTowards(stop, spot.sign) === null;
}

function square(p: Pt, r: number): Box {
  return { left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r };
}

/** Everything drawn at a pin: the disc, its name plate, its stars (room for two digits) and, on today's place, the lantern. */
function pinBoxes(p: Pt, name: string, lantern = false): Box[] {
  const L = MAP_LANTERN.pin;
  return [square(p, MAP_SHEET.pin), mapCaptionBox(p, name.length), mapChipBox(p, 2), ...(lantern ? [square({ x: p.x + L.dx, y: p.y + L.dy }, L.r)] : [])];
}

/** A move smaller than this is none: tiny fractions could push two pins to and fro for ever. */
const STILL = 0.02;

/** The shortest move that takes `a` clear of `b` by `gap`, or null when it is clear. */
function clearBy(a: Box, b: Box, gap: number): Pt | null {
  const left = b.left - gap - a.right;
  const right = b.right + gap - a.left;
  const up = b.top - gap - a.bottom;
  const down = b.bottom + gap - a.top;
  if (left >= -STILL || right <= STILL || up >= -STILL || down <= STILL) return null;
  const x = -left < right ? left : right;
  const y = -up < down ? up : down;
  return Math.abs(x) < Math.abs(y) ? { x, y: 0 } : { x: 0, y };
}

/** The shortest move that takes a pin back to its own sign's side of the line halfway to another sign, or null when it is there. */
function backToOwn(at: Pt, own: Pt, other: Pt): Pt | null {
  const d = Math.hypot(own.x - other.x, own.y - other.y);
  const u = { x: (own.x - other.x) / d, y: (own.y - other.y) / d };
  const past = OWN_SIDE - ((at.x - (own.x + other.x) / 2) * u.x + (at.y - (own.y + other.y) / 2) * u.y);
  return past > STILL ? { x: u.x * past, y: u.y * past } : null;
}

/**
 * Settle the pins: again and again, every two that touch move apart by half each, off the buttons and the edges,
 * and back when one has gone past another sign. They start a little spread from the middle (SPREAD): the signs
 * crowd there.
 */
function settle(spots: readonly HomeSpot[], stop: MapStop, arrows: readonly MapSide[], lantern: string | null, from: Readonly<Record<string, Pt>>): Record<string, Pt> {
  const P = MAP_SHEET.paper;
  const W = MAP_SHEET.world;
  const mid = { x: W.x + W.width / 2, y: W.y + W.height / 2 };
  const spread = (at: Pt): Pt => ({ x: mid.x + (at.x - mid.x) * SPREAD.x, y: mid.y + (at.y - mid.y) * SPREAD.y });
  const pins = spots.map((spot) => ({ id: spot.id, name: signCaption(spot), lit: spot.id === lantern, sign: signOnMap(spot, stop), at: { ...(from[spot.id] ?? spread(signOnMap(spot, stop))) } }));
  const buttons: { box: Box; gap: number }[] = [
    { box: square(MAP_SHEET.close.left, MAP_SHEET.close.size / 2), gap: BUTTON_GAP },
    { box: square(MAP_SHEET.close.right, MAP_SHEET.close.size / 2), gap: BUTTON_GAP },
    // The world globe is not shown to children yet, and the left arrow hangs where it would be.
    ...(arrows.includes('left') ? [] : [{ box: square(GEO.open, GEO.open.r), gap: BUTTON_GAP }]),
    ...arrows.map((side) => ({ box: MAP_ARROW.box[side], gap: MAP_ARROW_GAP + 1 })),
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
        for (let m = 0; m < (a.lit ? 4 : 3); m++) {
          for (let n = 0; n < (b.lit ? 4 : 3); n++) {
            const by = clearBy(pinBoxes(a.at, a.name, a.lit)[m]!, pinBoxes(b.at, b.name, b.lit)[n]!, gap);
            if (!by) continue;
            move(a, by, 0.5);
            move(b, by, -0.5);
          }
        }
      }
      for (let k = 0; k < (a.lit ? 4 : 3); k++) {
        for (const button of buttons) {
          const by = clearBy(pinBoxes(a.at, a.name, a.lit)[k]!, button.box, button.gap);
          if (by) move(a, by);
        }
        const box = pinBoxes(a.at, a.name, a.lit)[k]!;
        const x = Math.max(0, P.left + EDGE - box.left) + Math.min(0, P.right - EDGE - box.right);
        const y = Math.max(0, P.top + EDGE - box.top) + Math.min(0, P.bottom - EDGE - box.bottom);
        if (Math.abs(x) > STILL || Math.abs(y) > STILL) move(a, { x, y });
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

/** The side of a stop a place of the painting lies on, or null when it is on that stop's land. */
export function sideTowards(stop: MapStop, at: Pt): MapSide | null {
  const { x, y, width, height } = worldBounds(blockCells(stop));
  if (at.x < x) return 'left';
  if (at.x >= x + width) return 'right';
  return at.y < y ? 'up' : at.y >= y + height ? 'down' : null;
}

/** What a stop's pins are settled round. */
export interface StopSetup {
  /** The signs of the map (HOME_SPOTS); a test may add one. */
  readonly spots?: readonly HomeSpot[];
  readonly arrows?: readonly MapSide[];
  /** The sign that wears today's lantern on this stop. */
  readonly lantern?: string | null;
  /** Where the settling starts for a sign that has a pin on the stop before (see `allPins`). */
  readonly from?: Readonly<Record<string, Pt>>;
}

/** The pins of one stop, by the sign's id: the signs that stand on its land, settled round its own arrows. */
export function stopPins(stop: MapStop, { spots = HOME_SPOTS, arrows = stopArrows(stop), lantern = null, from = {} }: StopSetup = {}): Record<string, Pt> {
  return settle(spots.filter((s) => onStop(s, stop)), stop, arrows, lantern, from);
}

/**
 * The pins of every stop, by the stop's id. Each stop starts from where the stop before it put them, so a pin that is
 * on both moves with the land as it slides and not over it.
 */
export function allPins(stops: readonly MapStop[], setup: Pick<StopSetup, 'spots' | 'lantern'> = {}): Record<string, Record<string, Pt>> {
  const out: Record<string, Record<string, Pt>> = {};
  for (const stop of stops) {
    const before = nextStop(stops, stop, 'left') ?? nextStop(stops, stop, 'up');
    const step = before && stopStep(before, stop);
    const from = before && step ? Object.fromEntries(Object.entries(out[before.id]!).map(([id, p]) => [id, { x: p.x - step.x, y: p.y - step.y }])) : {};
    out[stop.id] = stopPins(stop, { ...setup, arrows: stopArrows(stop, stops), from });
  }
  return out;
}

/** Each sign's pin on the first stop, by the sign's id. With one stop, as today, that is every sign. */
export const SIGN_PINS: Readonly<Record<string, Pt>> = stopPins(FIRST);

/** A stop as it is drawn, for the guide's marker. */
export interface ShownStop {
  readonly stop: MapStop;
  readonly pins: Readonly<Record<string, Pt>>;
  readonly arrows: readonly MapSide[];
  readonly spots: readonly HomeSpot[];
}
const SHOWN: ShownStop = { stop: FIRST, pins: SIGN_PINS, arrows: stopArrows(FIRST), spots: HOME_SPOTS };

/** The guide's marker, its gold ring's light included, and how far it bobs up. */
const MARKER = MAP_SHEET.here.size / 2 + 4;
const MARKER_BOB = 7;
/** It goes at most this far from where the guide stands to keep off a name. */
const MARKER_REACH = 88;
/** Where the map slides a stop that can only show it further off than this leaves it to another stop. */
const MARKER_FAR = 120;
/** Where the map slides it may go further, rather than lie deeper than this under a name: there the pins stand closer. */
const NAME_EDGE = 8;

/** Whether the marker with its middle at `at` lies on the round picture of any pin, at rest or at the top of its bob. */
export function markerOnPicture(at: Pt, pins: Readonly<Record<string, Pt>> = SIGN_PINS): boolean {
  const picture = MAP_SHEET.pin - MAP_SHEET.pictureInset;
  return Object.values(pins).some((pin) => {
    const y = Math.min(Math.max(pin.y, at.y - MARKER_BOB), at.y);
    return Math.hypot(pin.x - at.x, pin.y - y) < picture + MARKER;
  });
}

/** How deep the marker reaches into the name plates it lies on (0: every name is clear). */
function markerOnNames(at: Pt, { pins, spots }: ShownStop): number {
  return spots.reduce((sum, spot) => {
    const pin = pins[spot.id];
    if (!pin) return sum;
    const plate = mapCaptionBox(pin, signCaption(spot).length);
    const y = Math.min(Math.max(at.y, plate.top), plate.bottom);
    const x = Math.min(Math.max(at.x, plate.left), plate.right);
    return sum + Math.max(0, MAP_SHEET.here.size / 2 - Math.hypot(x - at.x, y - at.y));
  }, 0);
}

/**
 * Where the "you are here" marker goes when the guide stands at `pt` in the painting: there, or, when that
 * would hide a pin's picture or its name (the guide stands right by a sign), the best spot near by: it hides no
 * picture and no round button, and as little of a name as it can without going far.
 */
export function guideMarkerAt(pt: Pt, shown: ShownStop = SHOWN): Pt {
  const P = MAP_SHEET.paper;
  const pad = MAP_SHEET.here.size / 2 + 10;
  const keep = (p: Pt): Pt => ({ x: Math.min(Math.max(p.x, P.left + pad), P.right - pad), y: Math.min(Math.max(p.y, P.top + pad), P.bottom - pad) });
  const buttons = [
    { ...MAP_SHEET.close.left, r: MAP_SHEET.close.size / 2 },
    { ...MAP_SHEET.close.right, r: MAP_SHEET.close.size / 2 },
    ...(shown.arrows.includes('left') ? [] : [GEO.open]),
  ];
  const offArrows = (p: Pt): boolean =>
    shown.arrows.every((side) => {
      const b = MAP_ARROW.box[side];
      return Math.hypot(p.x - Math.min(Math.max(p.x, b.left), b.right), p.y - Math.min(Math.max(p.y, b.top), b.bottom)) >= MARKER;
    });
  const clear = (p: Pt): boolean => !markerOnPicture(p, shown.pins) && buttons.every((b) => Math.hypot(b.x - p.x, b.y - p.y) >= b.r + MARKER) && offArrows(p);
  const own = keep(paintingToMap(pt, shown.stop));
  return (shown.arrows.length ? bestSpot(own, keep, clear, shown, NAME_EDGE) : null) ?? bestSpot(own, keep, clear, shown) ?? own;
}

/**
 * The guide's marker on every stop that shows where the child stands. A stop has none when they are off its land, or so
 * near its edge that the marker would lie under a name or an arrow, or far from where they stand, while another stop shows them well: there the arrow
 * that leads to them wears their face (`childSide`). At least one stop has one, if the child is on the map at all.
 */
export function guideSpots(pt: Pt, stops: readonly MapStop[], pins: (stop: MapStop) => Readonly<Record<string, Pt>>, spots: readonly HomeSpot[] = HOME_SPOTS): ReadonlyMap<string, Pt> {
  const on = stops.filter((stop) => sideTowards(stop, pt) === null);
  const all = (on.length ? on : [nearestStop(stops, pt)]).map((stop) => {
    const shown: ShownStop = { stop, pins: pins(stop), arrows: stopArrows(stop, stops), spots };
    const at = guideMarkerAt(pt, shown);
    const own = paintingToMap(pt, stop);
    return { id: stop.id, at, well: stops.length === 1 || (markerOnNames(at, shown) <= NAME_EDGE && Math.hypot(at.x - own.x, at.y - own.y) <= MARKER_FAR) };
  });
  const well = all.filter((s) => s.well);
  return new Map((well.length ? well : all).map((s) => [s.id, s.at]));
}

/** The side of a stop the child is on, or null when the stop shows their marker. */
export function childSide(stop: MapStop, pt: Pt, stops: readonly MapStop[], spots: ReadonlyMap<string, Pt>): MapSide | null {
  if (spots.has(stop.id)) return null;
  return sideTowards(stop, pt) ?? stopArrows(stop, stops).find((side) => spots.has(nextStop(stops, stop, side)!.id)) ?? null;
}

/** The nearest spot round `own` that is `clear` and lies least on names, at most `edge` deep; null when there is none. */
function bestSpot(own: Pt, keep: (p: Pt) => Pt, clear: (p: Pt) => boolean, shown: ShownStop, edge = Infinity): Pt | null {
  let best: Pt | null = null;
  let least = Infinity;
  for (let away = 0; away <= 240; away += 2) {
    // Too far from the guide to say "you are here", or no better than what is found: the best so far will do.
    if (best && (away > MARKER_REACH || away / 10 >= least)) break;
    // Round it from straight below, so of two spots as near the lower one is taken: the guide stands in front of its sign.
    for (let turn = 0; turn < (away ? 48 : 1); turn++) {
      const a = Math.PI / 2 + (turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * (Math.PI / 24);
      const p = keep({ x: own.x + Math.cos(a) * away, y: own.y + Math.sin(a) * away });
      if (!clear(p)) continue;
      // The edge of a plate has no letters: a step further is worth it only for a good deal less of the name.
      const deep = markerOnNames(p, shown);
      if (deep > edge) continue;
      const cost = deep + away / 10;
      if (cost >= least) continue;
      best = p;
      least = cost;
    }
  }
  return best;
}
