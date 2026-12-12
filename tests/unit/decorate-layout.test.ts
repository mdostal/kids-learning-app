import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Board, rectArea } from '../../src/core/activities/maker/board';
import { sceneTray, SCENE_STARTERS } from '../../src/core/activities/maker/levels';
import { BALL_SIZES, KWANZAA_SYMBOLS } from '../../src/core/activities/maker/steps';
import { ACTIVITY_AREA, ACTIVITY_BAR, GAME_HEIGHT, GAME_WIDTH, isTouchTargetOk } from '../../src/core/layout';
import {
  BACKDROP_AT,
  BACKDROP_SIZE,
  BALL_R,
  DONE_AT,
  FRIEND_TAP_WIDTH,
  GROUND_TAP,
  groundAt,
  LOOK_AT,
  LOOK_SIZE,
  PAGE_AT,
  PAGE_TAP,
  PICTURES_SCALE,
  shapeAt,
  SHAPE_BUTTON,
  SNOW_GROUND,
  stackY,
  symbolAt,
  SYMBOL_BUTTON,
  TELL_AT,
  TELL_SIZE,
  TOOL_SIZE,
  TOOLS,
  TRAY,
  TRAY_CARD,
  TRAY_FOOT,
  WINDOW_HOLDERS,
  WINDOW_SHAMASH_TAP,
  WINDOW_TAP_SIZE,
  windowHolderTap,
} from '../../src/scenes/activities/maker/layout';

const sq = (n: number) => ({ width: n, height: n });
const onScreen = (p: { x: number; y: number }) => p.x > 0 && p.x < GAME_WIDTH && p.y > 0 && p.y < GAME_HEIGHT;

describe('decorating touch targets (README: at least 64 px)', () => {
  it('every button and tap area is big enough', () => {
    const targets = {
      trayCard: sq(TRAY_CARD),
      pageArrow: sq(PAGE_TAP),
      tool: sq(TOOL_SIZE),
      pictures: { width: 130 * PICTURES_SCALE, height: 120 * PICTURES_SCALE },
      shape: sq(SHAPE_BUTTON),
      windowHolder: WINDOW_TAP_SIZE,
      menorahLook: LOOK_SIZE,
      symbol: sq(SYMBOL_BUTTON),
      backdrop: BACKDROP_SIZE,
      tell: sq(TELL_SIZE),
      snowball: sq(GROUND_TAP),
      friend: { width: FRIEND_TAP_WIDTH, height: 2 * BALL_R.small },
    };
    for (const [name, size] of Object.entries(targets)) expect(isTouchTargetOk(size), `${name} is ${size.width} x ${size.height}`).toBe(true);
  });

  it('the toolbar buttons do not overlap', () => {
    const xs = [TOOLS.undo, TOOLS.camera, TOOLS.pictures, TOOLS.shrink, TOOLS.grow, TOOLS.turn];
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(TOOL_SIZE);
    // Nor the buttons either side of them in the bar: Play on the left (it used to sit under Undo), close on the right.
    expect(xs[0] - ACTIVITY_BAR.play.x).toBeGreaterThanOrEqual(TOOL_SIZE);
    expect(ACTIVITY_BAR.close.x - xs[xs.length - 1]).toBeGreaterThanOrEqual(TOOL_SIZE);
  });

  it('tray cards, page arrows and done fit the tray without overlapping', () => {
    // 96 px cards 24 px apart (story K16), and 24 px between cards, arrows and done.
    const GAP = 24;
    expect(TRAY.cols[1] - TRAY.cols[0]).toBeGreaterThanOrEqual(TRAY_CARD + GAP);
    for (let r = 1; r < TRAY.rows.length; r++) expect(TRAY.rows[r] - TRAY.rows[r - 1]).toBeGreaterThanOrEqual(TRAY_CARD + GAP);
    expect(PAGE_AT.next.x - PAGE_AT.prev.x).toBeGreaterThanOrEqual(PAGE_TAP + GAP);
    const lastRow = TRAY.rows[TRAY.rows.length - 1];
    expect(PAGE_AT.prev.y - lastRow).toBeGreaterThanOrEqual((PAGE_TAP + TRAY_CARD) / 2 + GAP);
    expect(DONE_AT.y - PAGE_AT.prev.y).toBeGreaterThanOrEqual((PAGE_TAP + TOOL_SIZE) / 2 + GAP);
    // The tray's card holds the done button and ends inside the panel's play area (it used to run onto the panel's border).
    expect(DONE_AT.y + TOOL_SIZE / 2).toBeLessThanOrEqual(TRAY.bottom + TRAY_FOOT);
    expect(TRAY.bottom + TRAY_FOOT).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
    expect(TRAY.cols[0] - TRAY_CARD / 2).toBeGreaterThanOrEqual(TRAY.left);
    expect(TRAY.cols[1] + TRAY_CARD / 2).toBeLessThanOrEqual(TRAY.right);
  });

  it('the window menorah holders are each a separate target', () => {
    const xs = [...Array.from({ length: WINDOW_HOLDERS }, (_, h) => windowHolderTap(h).x), WINDOW_SHAMASH_TAP.x].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(WINDOW_TAP_SIZE.width);
    expect(xs.every((x) => x > 0 && x < TRAY.left)).toBe(true);
  });

  it('the side-column buttons do not overlap and stay on screen', () => {
    const column = (n: number, at: (i: number) => { x: number; y: number }, h: number) => {
      for (let i = 0; i < n; i++) expect(onScreen(at(i))).toBe(true);
      for (let i = 1; i < n; i++) {
        const a = at(i - 1);
        const b = at(i);
        if (a.x === b.x) expect(b.y - a.y).toBeGreaterThanOrEqual(h);
      }
    };
    column(4, BACKDROP_AT, BACKDROP_SIZE.height);
    column(3, groundAt, GROUND_TAP);
    column(KWANZAA_SYMBOLS.length, symbolAt, SYMBOL_BUTTON);
    column(8, shapeAt, SHAPE_BUTTON);
    expect(LOOK_AT.silver.y - LOOK_AT.gold.y).toBeGreaterThanOrEqual(LOOK_SIZE.height);
    expect(onScreen(TELL_AT)).toBe(true);
  });
});

describe('snow friend stacking', () => {
  it('stacks biggest to smallest, each ball resting on the one below', () => {
    expect(stackY(0)).toBe(SNOW_GROUND - BALL_R.big);
    for (let i = 1; i < BALL_SIZES.length; i++) {
      expect(stackY(i)).toBeLessThan(stackY(i - 1));
      expect(BALL_R[BALL_SIZES[i]]).toBeLessThan(BALL_R[BALL_SIZES[i - 1]]);
      // They touch (a little squashed), never float apart.
      expect(stackY(i - 1) - stackY(i)).toBeLessThan(BALL_R[BALL_SIZES[i]] + BALL_R[BALL_SIZES[i - 1]]);
    }
    expect(stackY(BALL_SIZES.length - 1) - BALL_R.small).toBeGreaterThan(240);
  });
});

describe('sticker scene tray', () => {
  it('offers each earned sticker once', () => {
    expect(sceneTray(['bell', 'star-blue', 'bell'])).toEqual({ kinds: ['bell', 'star-blue'], earned: true });
  });
  it('offers the starter stars while nothing is earned', () => {
    expect(sceneTray([])).toEqual({ kinds: [...SCENE_STARTERS], earned: false });
  });
});

describe('board set-up pieces', () => {
  it('places the starting pieces without anything to undo', () => {
    const b = new Board('easy', rectArea(0, 0, 500, 500));
    b.place('star', 10, 10);
    b.setUp([
      { kind: 'kinara', x: 100, y: 100 },
      { kind: 'mkeka', x: 200, y: 200 },
    ]);
    expect(b.pieces.map((p) => p.kind)).toEqual(['kinara', 'mkeka']);
    expect(b.canUndo).toBe(false);
    b.place('star', 50, 50);
    expect(b.undo()).toBe(true);
    expect(b.count).toBe(2);
  });
});

describe('decorating art', () => {
  it('the maker scenes draw only palette colors (no raw hex colors)', () => {
    const dir = 'src/scenes/activities/maker';
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const src = readFileSync(`${dir}/${f}`, 'utf8');
      expect(src.match(/0x[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{6}\b/g), `${f} uses a raw color`).toBeNull();
    }
  });
});
