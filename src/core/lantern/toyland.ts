/**
 * Toy Land: the toys painted into the home map that answer a tap (founder, triage t-038, 2026-12-19:
 * "toy land and the little wooden dogs and stuff should be semi interactive"; t-032 "more to click on").
 *
 * The little wooden dogs in the market meadow, the peg toy by the Writing bookcase, the music box at
 * the west edge, the big yellow letter block and the market stalls' awnings are part of the painted
 * tiles. Each is cut out of the 2x tiles into one small sheet (tools/lantern/toyland/build.py writes
 * public/assets/lantern/props/toyland.webp and toylandSheet.json) and drawn over the painting exactly
 * where it is painted, so at rest nothing changes. A tap plays a short sound at once and a small
 * move (src/scenes/lantern/homeToyland.ts): the dog wags and hops with a squeak, the peg spins like a
 * top, the block wobbles with a wooden tock, the music box plays a little tune, a stall's awning
 * flutters with a shop bell. Under Calm or reduced motion it is the sound and a soft glow, no move.
 *
 * Pure data (no Phaser). Points are in painting pixels, like `homeMap.ts`. Every toy is a Dev Mode
 * prop (`toy-<id>`): it can be moved, turned and resized, and the bake puts it in devMapBaked.json.
 */

import { bakedAt } from './bakedProps';
import { HOME_MAP, type Pt, type TrailNode } from './homeMap';
import SHEET from './toylandSheet.json' with { type: 'json' };
import { MIN_TOUCH_TARGET } from '../layout';
import type { Tone } from '../sound';

/** What a tap does. */
export type ToyMove = 'hop' | 'spin' | 'wobble' | 'tune' | 'flutter';

export interface MapToy {
  /** Frame id in the toyland sheet, and the Dev Mode prop id after `toy-`. */
  id: string;
  /** Dev Mode's name for it. */
  label: string;
  move: ToyMove;
  /** A stall: its awning flutters and the shop bell rings. */
  shop?: boolean;
  /** Where the toy is painted (the middle of its cut-out). */
  painted: Pt;
  /** Where it stands now: the painted spot, or where the Dev Mode bake moved it. */
  at: Pt;
  /** The middle of its touch area (painting px): the picture's middle unless a sign stands at one side. */
  hit: Pt;
  /** The touch area (painting px) before the smallest-finger minimum (`toyTouch`). */
  touch: { width: number; height: number };
  /** The trail junction a guide stands on to see it (the tests check it is in view from there). */
  node: TrailNode;
}

interface SheetFrame {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  res: number;
}

export const TOYLAND_SHEET = SHEET as { file: string; cell: number; cols: number; frames: Record<string, SheetFrame> };
export const TOYLAND_KEY = 'lantern.props.toyland';

/** A frame of the sheet (`<id>` or `<id>.patch`), if the sheet has it. */
export function toyFrame(id: string): SheetFrame | undefined {
  return TOYLAND_SHEET.frames[id];
}

interface ToySpec {
  id: string;
  label: string;
  move: ToyMove;
  shop?: boolean;
  node: TrailNode;
  /** Touch area size in painting px; defaults to the cut-out's box. */
  touch?: { width: number; height: number };
  /** Touch area middle, from the picture's middle (painting px). */
  hitOffset?: Pt;
}

const SPECS: readonly ToySpec[] = [
  // The little wooden dogs in the market meadow, south of the plaza (tile c0r1).
  // dog-1 and dog-2 stand either side of the Counting signpost: their touch areas keep to their far sides.
  { id: 'dog-1', label: 'Wooden dog (by the Counting sign path)', move: 'hop', node: 'numbers', touch: { width: 52, height: 62 }, hitOffset: { x: -8, y: 0 } },
  { id: 'dog-2', label: 'Wooden dog (sitting, by the benches)', move: 'hop', node: 'numbers', touch: { width: 52, height: 60 }, hitOffset: { x: 0, y: 6 } },
  { id: 'dog-3', label: 'Wooden dog (by the Maker Barn stop)', move: 'hop', node: 'maker' },
  { id: 'dog-4', label: 'Wooden dog (by the bakery barrel)', move: 'hop', node: 'maker' },
  { id: 'dog-5', label: 'Wooden puppy (by the stepping stones)', move: 'hop', node: 'numbers', hitOffset: { x: 10, y: 0 } },
  // By the Writing bookcase and the Letter Garden's books (tiles c-1r0, c-1r1).
  // The peg's touch area is its red cap, above the Writing signpost's reach.
  { id: 'peg-top', label: 'Peg top (by the Writing bookcase)', move: 'spin', node: 'writing', touch: { width: 52, height: 52 }, hitOffset: { x: 2, y: -35 } },
  // The music box's touch area keeps to its left, clear of the caterpillar that sits by it.
  { id: 'music-box', label: 'Music box (west edge, by the red book)', move: 'tune', node: 'swMeadow', touch: { width: 96, height: 100 }, hitOffset: { x: -28, y: -15 } },
  // The big yellow block: its touch area keeps to the right, clear of the Letters signpost beside it.
  { id: 'block-yellow', label: 'Yellow letter block', move: 'wobble', node: 'letters', touch: { width: 120, height: 150 }, hitOffset: { x: 25, y: 5 } },
  // The market stalls: a tap on the awning.
  { id: 'awning-red', label: 'Market stall awning (red)', move: 'flutter', shop: true, node: 'plazaS', touch: { width: 140, height: 80 }, hitOffset: { x: 0, y: -4 } },
  { id: 'awning-blue', label: 'Market stall awning (blue)', move: 'flutter', shop: true, node: 'southWestBend', touch: { width: 110, height: 80 }, hitOffset: { x: 0, y: 8 } },
  { id: 'awning-yellow', label: 'Market stall awning (yellow)', move: 'flutter', shop: true, node: 'numbers', touch: { width: 120, height: 100 }, hitOffset: { x: 0, y: -12 } },
  { id: 'awning-green', label: 'Market stall awning (green)', move: 'flutter', shop: true, node: 'plazaS', touch: { width: 140, height: 76 } },
];

/** Every toy on the map that answers a tap, where the baked layout puts it. */
export const MAP_TOYS: readonly MapToy[] = SPECS.flatMap((s): MapToy[] => {
  const f = toyFrame(s.id);
  if (!f) return [];
  const painted = { x: f.x, y: f.y };
  const at = bakedAt(`toy-${s.id}`, painted);
  const off = s.hitOffset ?? { x: 0, y: 0 };
  return [
    {
      id: s.id,
      label: s.label,
      move: s.move,
      shop: s.shop,
      painted,
      at,
      hit: { x: at.x + off.x, y: at.y + off.y },
      touch: s.touch ?? { width: f.width, height: f.height },
      node: s.node,
    },
  ];
});

/** A toy's touch area on screen (design px), never under the smallest finger size. */
export function toyTouch(t: Pick<MapToy, 'touch'>, scale = 1): { width: number; height: number } {
  return {
    width: Math.max(MIN_TOUCH_TARGET, t.touch.width * HOME_MAP.scale * scale),
    height: Math.max(MIN_TOUCH_TARGET, t.touch.height * HOME_MAP.scale * scale),
  };
}

/** How long each move lasts (ms): a toy is not started again before it is over, but its sound still answers. */
export const TOY_MS: Record<ToyMove, number> = { hop: 650, spin: 900, wobble: 700, tune: 1300, flutter: 800 };

/** Each toy's sound, played as soon as it is tapped (soft: never startling). The dog's squeak-squeak, the top's whirr and ting, the block's tock-tock, the music box's tune, the shop bell. */
export const TOY_SOUNDS: Record<ToyMove, readonly Tone[]> = {
  hop: [
    { freq: 1180, ms: 70, to: 1660, wave: 'triangle', vol: 0.55 },
    { freq: 0, ms: 40 },
    { freq: 1240, ms: 80, to: 1760, wave: 'triangle', vol: 0.55 },
  ],
  spin: [
    { freq: 420, ms: 520, to: 980, wave: 'triangle', vol: 0.35 },
    { freq: 1568, ms: 160, wave: 'sine', vol: 0.5 },
  ],
  wobble: [
    { freq: 300, ms: 60, to: 240, wave: 'sine', vol: 0.8 },
    { freq: 0, ms: 90 },
    { freq: 250, ms: 70, to: 200, wave: 'sine', vol: 0.7 },
  ],
  // A music box: C6 E6 G6 A6 G6 (the pentatonic of the map's other toys).
  tune: [
    { freq: 1047, ms: 170, wave: 'sine', vol: 0.45 },
    { freq: 1319, ms: 170, wave: 'sine', vol: 0.45 },
    { freq: 1568, ms: 170, wave: 'sine', vol: 0.45 },
    { freq: 1760, ms: 220, wave: 'sine', vol: 0.45 },
    { freq: 1568, ms: 360, wave: 'sine', vol: 0.4 },
  ],
  // The shop bell over the stall: ding-a-ling.
  flutter: [
    { freq: 1760, ms: 120, wave: 'sine', vol: 0.5 },
    { freq: 2093, ms: 220, wave: 'sine', vol: 0.45 },
  ],
};
