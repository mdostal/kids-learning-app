import Phaser from 'phaser';
import { GARLANDS, HOUSE, STAGE, TABLE, TREE, WINDOW, type Backdrop } from '../../../core/activities/maker/levels';
import { Palette } from '../../../core/palette';
import { KWANZAA_COLOR } from '../shapes';
import { BLOCK_HOUSE, type Block } from '../../../core/activities/maker/house';
import { ROOM } from '../../../core/activities/maker/room';
import { SEASON_TREE, type Season } from '../../../core/activities/maker/season';

/**
 * The big scenes the decorating activities happen on, drawn in palette
 * colors (docs/art/palette.json). Each fills the STAGE on the left of the
 * panel; the decorate engine's tray sits to the right.
 */

const W = STAGE.right - STAGE.left;
const H = STAGE.bottom - STAGE.top;

function sky(g: Phaser.GameObjects.Graphics, top: number, bottom: number): void {
  g.fillStyle(top, 1).fillRoundedRect(STAGE.left, STAGE.top, W, H, 24);
  g.fillStyle(bottom, 1).fillRect(STAGE.left, STAGE.top + H * 0.55, W, H * 0.45 - 24).fillRoundedRect(STAGE.left, STAGE.bottom - 48, W, 48, 24);
}

/** BD-01: the big tree, with three garlands to hang a pattern along. */
export function drawTreeStage(g: Phaser.GameObjects.Graphics): void {
  sky(g, Palette.winterSky, Palette.snow);
  g.fillStyle(Palette.woodDark, 1).fillRect(TREE.cx - 34, TREE.bottom - 10, 68, 70);
  const tiers = 4;
  const tierH = (TREE.bottom - TREE.top) / tiers;
  for (let i = tiers - 1; i >= 0; i--) {
    const top = TREE.top + i * tierH * 0.85;
    const bottom = TREE.top + (i + 1) * tierH + 10;
    const half = (TREE.half * (bottom - TREE.top)) / (TREE.bottom - TREE.top);
    g.fillStyle(Palette.firDark, 1).fillTriangle(TREE.cx, top - 6, TREE.cx - half - 8, bottom + 6, TREE.cx + half + 8, bottom + 6);
    g.fillStyle(Palette.fir, 1).fillTriangle(TREE.cx, top, TREE.cx - half, bottom, TREE.cx + half, bottom);
  }
  for (const gy of GARLANDS) {
    const half = (TREE.half * (gy - TREE.top)) / (TREE.bottom - TREE.top) - 12;
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(TREE.cx - half, gy - 14), new Phaser.Math.Vector2(TREE.cx, gy + 26), new Phaser.Math.Vector2(TREE.cx + half, gy - 14));
    g.lineStyle(8, Palette.gold, 1);
    curve.draw(g, 32);
  }
}

/** BD-02: the gingerbread house; while building, only the parts made so far. */
export function drawHouseStage(g: Phaser.GameObjects.Graphics, parts: { walls: boolean; roof: boolean; door: boolean }): void {
  sky(g, Palette.winterSky, Palette.snow);
  const left = HOUSE.cx - HOUSE.wall / 2;
  const top = HOUSE.base - HOUSE.wall;
  if (!parts.walls) {
    // A dotted outline where the house goes.
    g.lineStyle(5, Palette.woodDark, 0.5);
    g.strokeRect(left, top, HOUSE.wall, HOUSE.wall);
    g.strokeTriangle(HOUSE.cx, top - HOUSE.roof, left - 40, top, left + HOUSE.wall + 40, top);
  } else {
    g.fillStyle(Palette.latke, 1).fillRect(left, top, HOUSE.wall, HOUSE.wall);
    g.lineStyle(6, Palette.latkeDark, 1).strokeRect(left, top, HOUSE.wall, HOUSE.wall);
    g.fillStyle(Palette.white, 1).fillRoundedRect(left + 30, top + 40, 70, 60, 10).fillRoundedRect(left + HOUSE.wall - 100, top + 40, 70, 60, 10);
    g.lineStyle(5, Palette.latkeDark, 1).strokeRoundedRect(left + 30, top + 40, 70, 60, 10).strokeRoundedRect(left + HOUSE.wall - 100, top + 40, 70, 60, 10);
  }
  if (parts.roof) {
    g.fillStyle(Palette.latkeDark, 1).fillTriangle(HOUSE.cx, top - HOUSE.roof, left - 40, top + 6, left + HOUSE.wall + 40, top + 6);
    g.lineStyle(12, Palette.white, 1).lineBetween(left - 40, top + 6, HOUSE.cx, top - HOUSE.roof).lineBetween(HOUSE.cx, top - HOUSE.roof, left + HOUSE.wall + 40, top + 6);
  }
  if (parts.door) {
    g.fillStyle(Palette.woodDark, 1).fillRoundedRect(HOUSE.cx - 45, HOUSE.base - 140, 90, 140, { tl: 30, tr: 30, bl: 0, br: 0 });
    g.fillStyle(Palette.sun, 1).fillCircle(HOUSE.cx + 25, HOUSE.base - 70, 8);
  }
}

/** BD-03: a window at night with a sill for the menorah. */
export function drawWindowStage(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(Palette.cream, 1).fillRoundedRect(STAGE.left, STAGE.top, W, H, 24);
  g.fillStyle(Palette.wood, 1).fillRoundedRect(WINDOW.left - 30, WINDOW.top - 30, WINDOW.right - WINDOW.left + 60, WINDOW.bottom - WINDOW.top + 60, 20);
  g.fillStyle(Palette.night, 1).fillRect(WINDOW.left, WINDOW.top, WINDOW.right - WINDOW.left, WINDOW.bottom - WINDOW.top);
  g.fillStyle(Palette.star, 1);
  for (const [x, y] of [
    [220, 300],
    [340, 330],
    [700, 300],
    [600, 350],
    [260, 400],
  ])
    g.fillCircle(x, y, 4);
  g.fillStyle(Palette.woodDark, 1).fillRoundedRect(WINDOW.left - 60, WINDOW.sill - 70, WINDOW.right - WINDOW.left + 120, 34, 10);
  g.fillStyle(Palette.wood, 1).fillRect(WINDOW.left - 30, WINDOW.sill - 36, WINDOW.right - WINDOW.left + 60, STAGE.bottom - WINDOW.sill + 12);
}

/** BD-04: a low table against a warm wall. */
export function drawTableStage(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(Palette.harvestSky, 1).fillRoundedRect(STAGE.left, STAGE.top, W, H, 24);
  // A border of the three Kwanzaa colors along the wall.
  const band = (W - 40) / 3;
  [KWANZAA_COLOR.red, KWANZAA_COLOR.black, KWANZAA_COLOR.green].forEach((c, i) => g.fillStyle(c, 1).fillRect(STAGE.left + 20 + i * band, STAGE.top + 30, band, 18));
  g.fillStyle(Palette.woodDark, 1).fillRect(TABLE.left + 30, TABLE.bottom - 10, 30, STAGE.bottom - TABLE.bottom).fillRect(TABLE.right - 60, TABLE.bottom - 10, 30, STAGE.bottom - TABLE.bottom);
  g.fillStyle(Palette.wood, 1).fillRoundedRect(TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top, 18);
  g.lineStyle(6, Palette.woodDark, 1).strokeRoundedRect(TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top, 18);
}

/** BD-05: the four places to make a sticker scene in. */
export function drawBackdrop(g: Phaser.GameObjects.Graphics, b: Backdrop): void {
  g.clear();
  switch (b) {
    case 'snow':
      sky(g, Palette.winterSky, Palette.snow);
      g.fillStyle(Palette.snowShade, 1).fillEllipse(260, 560, 380, 120).fillEllipse(690, 590, 360, 110);
      break;
    case 'beach':
      sky(g, Palette.sky, Palette.applesauce);
      g.fillStyle(Palette.blue, 1).fillRect(STAGE.left, STAGE.top + H * 0.42, W, H * 0.13);
      g.fillStyle(Palette.sun, 1).fillCircle(760, 320, 46);
      break;
    case 'woods':
      sky(g, Palette.sky, Palette.grass);
      for (const x of [140, 300, 640, 800]) {
        g.fillStyle(Palette.woodDark, 1).fillRect(x - 12, 470, 24, 70);
        g.fillStyle(Palette.firDark, 1).fillTriangle(x, 300, x - 70, 490, x + 70, 490);
      }
      break;
    case 'space':
      g.fillStyle(Palette.nightHigh, 1).fillRoundedRect(STAGE.left, STAGE.top, W, H, 24);
      g.fillStyle(Palette.star, 1);
      for (let i = 0; i < 40; i++) g.fillCircle(STAGE.left + 20 + ((i * 197) % (W - 40)), STAGE.top + 20 + ((i * 131) % (H - 40)), i % 5 === 0 ? 4 : 2);
      g.fillStyle(Palette.lilac, 1).fillCircle(740, 340, 56);
      g.lineStyle(8, Palette.portal, 1).strokeEllipse(740, 340, 170, 40);
      break;
  }
}

/** BD-08: the snow yard. */
export function drawSnowYard(g: Phaser.GameObjects.Graphics): void {
  sky(g, Palette.winterSky, Palette.snow);
  g.fillStyle(Palette.snowShade, 1).fillEllipse(470, 740, 700, 70);
  g.fillStyle(Palette.firDark, 1).fillTriangle(130, 330, 80, 470, 180, 470).fillTriangle(820, 340, 770, 480, 870, 480);
}

/** A snowball of the given radius (the stacking step of BD-08). */
export function drawSnowball(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.fillStyle(Palette.snowShade, 1).fillCircle(x + 4, y + 5, r);
  g.fillStyle(Palette.snow, 1).fillCircle(x, y, r);
  g.lineStyle(4, Palette.ink, 0.5).strokeCircle(x, y, r);
}

// Story K16 -------------------------------------------------------------------------

/** BD-07: a room with a wall, a floor and a window (the bed is a piece on the board). */
export function drawRoomStage(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(Palette.woodDark, 1).fillRoundedRect(STAGE.left, STAGE.top, W, H, 24);
  g.fillStyle(Palette.cream, 1).fillRect(ROOM.left - 30, ROOM.top - 20, ROOM.right - ROOM.left + 60, ROOM.floor - ROOM.top + 20);
  g.fillStyle(Palette.wood, 1).fillRect(ROOM.left - 30, ROOM.floor, ROOM.right - ROOM.left + 60, STAGE.bottom - 20 - ROOM.floor);
  g.fillStyle(Palette.woodDark, 1).fillRect(ROOM.left - 30, ROOM.floor - 10, ROOM.right - ROOM.left + 60, 14);
  // The window, top right of the wall.
  g.fillStyle(Palette.white, 1).fillRoundedRect(620, 300, 170, 150, 12);
  g.fillStyle(Palette.sky, 1).fillRect(632, 312, 146, 126);
  g.fillStyle(Palette.cloud, 1).fillCircle(680, 360, 18).fillCircle(704, 352, 22).fillCircle(728, 362, 16);
  g.lineStyle(8, Palette.white, 1).lineBetween(705, 312, 705, 438).lineBetween(632, 375, 778, 375);
}

/** The colors of the four shape blocks (also on their buttons, with their shapes). */
export const BLOCK_COLOR: Readonly<Record<Block, number>> = {
  square: Palette.wood,
  triangle: Palette.woodDark,
  rectangle: Palette.berry,
  circle: Palette.sun,
};

/** How big a block is drawn on the stage: the bottom one full size, the ones above at 0.6. */
const BLOCK_SIZE: Readonly<Record<Block, { w: number; h: number }>> = {
  square: { w: 220, h: 220 },
  rectangle: { w: 340, h: 170 },
  triangle: { w: 340, h: 200 },
  circle: { w: 200, h: 200 },
};

function drawBlock(g: Phaser.GameObjects.Graphics, b: Block, cx: number, bottom: number, scale: number): number {
  const { w, h } = BLOCK_SIZE[b];
  const bw = w * scale;
  const bh = h * scale;
  g.lineStyle(6, Palette.ink, 1).fillStyle(BLOCK_COLOR[b], 1);
  if (b === 'triangle') g.fillTriangle(cx, bottom - bh, cx - bw / 2, bottom, cx + bw / 2, bottom).strokeTriangle(cx, bottom - bh, cx - bw / 2, bottom, cx + bw / 2, bottom);
  else if (b === 'circle') g.fillCircle(cx, bottom - bh / 2, bw / 2).strokeCircle(cx, bottom - bh / 2, bw / 2);
  else g.fillRect(cx - bw / 2, bottom - bh, bw, bh).strokeRect(cx - bw / 2, bottom - bh, bw, bh);
  return bottom - bh;
}

/** BD-06: a garden; while copying the card, the blocks stacked so far; then the built house. */
export function drawBlockHouseStage(g: Phaser.GameObjects.Graphics, blocks: readonly Block[] | 'house'): void {
  sky(g, Palette.sky, Palette.grassLight);
  const h = BLOCK_HOUSE;
  if (blocks === 'house') {
    const left = h.cx - h.wall / 2;
    const top = h.base - h.height;
    g.lineStyle(6, Palette.ink, 1).fillStyle(Palette.latke, 1).fillRect(left, top, h.wall, h.height).strokeRect(left, top, h.wall, h.height);
    g.fillStyle(Palette.woodDark, 1).fillTriangle(h.cx, top - h.roof, left - 20, top, left + h.wall + 20, top).strokeTriangle(h.cx, top - h.roof, left - 20, top, left + h.wall + 20, top);
    // The round window the position words talk about.
    g.fillStyle(Palette.sun, 1).fillCircle(h.cx, top + 45, 30).strokeCircle(h.cx, top + 45, 30);
    g.lineStyle(4, Palette.ink, 1).lineBetween(h.cx - 30, top + 45, h.cx + 30, top + 45).lineBetween(h.cx, top + 15, h.cx, top + 75);
    return;
  }
  let bottom: number = h.base;
  blocks.forEach((b, i) => (bottom = drawBlock(g, b, h.cx, bottom, i === 0 ? 1 : 0.6)));
}

/** BD-06 L2, L3: the picture card of blocks to copy, top left of the scene (bottom block at the bottom). */
export function drawBlockCard(g: Phaser.GameObjects.Graphics, card: readonly Block[]): void {
  g.fillStyle(Palette.white, 1).fillRoundedRect(90, 260, 150, 250, 18);
  g.lineStyle(5, Palette.woodDark, 1).strokeRoundedRect(90, 260, 150, 250, 18);
  let bottom = 490;
  card.forEach((b, i) => (bottom = drawBlock(g, b, 165, bottom, i === 0 ? 0.36 : 0.22)));
}

const SEASON_LOOK: Readonly<Record<Season, { sky: number; ground: number; crown: number }>> = {
  winter: { sky: Palette.winterSky, ground: Palette.snow, crown: Palette.snowShade },
  spring: { sky: Palette.sky, ground: Palette.grassLight, crown: Palette.grassLight },
  summer: { sky: Palette.skyHigh, ground: Palette.grass, crown: Palette.leaf },
  autumn: { sky: Palette.harvestSky, ground: Palette.earth, crown: Palette.applesauce },
};

/** BD-10: the bare tree for the season, a round crown over a trunk. */
export function drawSeasonTreeStage(g: Phaser.GameObjects.Graphics, season: Season): void {
  const look = SEASON_LOOK[season];
  const t = SEASON_TREE;
  sky(g, look.sky, look.ground);
  g.fillStyle(Palette.woodDark, 1).fillRect(t.cx - 40, t.trunkTop - 60, 80, t.ground - t.trunkTop + 40);
  g.fillStyle(look.crown, 1).fillEllipse(t.cx, t.cy, t.rx * 2, t.ry * 2);
  g.lineStyle(6, Palette.leafDark, 1).strokeEllipse(t.cx, t.cy, t.rx * 2, t.ry * 2);
}

/** The hub tree's picture (Nubbin's corner): its size, and where its trunk stands. */
export const HUB_TREE = { width: 260, height: 300, foot: { x: 130, y: 300 } } as const;

/**
 * BD-10 in the hub: the seasonal tree in Nubbin's corner, drawn into a
 * HUB_TREE-sized picture. Each season has its own shapes as well as colors:
 * a snow cap (winter), blossoms (spring), round fruit (summer), falling
 * leaves (autumn).
 */
export function drawHubTree(g: Phaser.GameObjects.Graphics, season: Season): void {
  const look = SEASON_LOOK[season];
  const { foot } = HUB_TREE;
  g.fillStyle(Palette.woodDark, 1).fillRect(foot.x - 22, 150, 44, foot.y - 150);
  g.lineStyle(5, Palette.ink, 1).strokeRect(foot.x - 22, 150, 44, foot.y - 150);
  g.fillStyle(look.crown, 1).fillEllipse(foot.x, 110, 230, 170);
  g.lineStyle(5, Palette.ink, 1).strokeEllipse(foot.x, 110, 230, 170);
  if (season === 'winter') {
    g.fillStyle(Palette.white, 1).fillEllipse(foot.x, 50, 170, 50);
    g.fillStyle(Palette.snow, 1).fillEllipse(foot.x, foot.y - 6, 220, 26);
  } else if (season === 'spring') {
    g.fillStyle(Palette.white, 1);
    for (const [dx, dy] of [[-70, 90], [-20, 60], [40, 80], [75, 120], [-50, 140], [10, 130], [-85, 115], [55, 50]]) g.fillCircle(foot.x + dx, dy, 11);
    g.fillStyle(Palette.coral, 1);
    for (const [dx, dy] of [[-70, 90], [-20, 60], [40, 80], [75, 120], [-50, 140], [10, 130], [-85, 115], [55, 50]]) g.fillCircle(foot.x + dx, dy, 4);
  } else if (season === 'summer') {
    for (const [dx, dy] of [[-60, 95], [0, 70], [55, 105], [-20, 140], [70, 60]]) {
      g.fillStyle(Palette.berry, 1).fillCircle(foot.x + dx, dy, 13);
      g.lineStyle(3, Palette.ink, 1).strokeCircle(foot.x + dx, dy, 13);
    }
  } else {
    for (const [dx, dy, a] of [[-95, 230, 0.6], [80, 250, -0.5], [-40, 285, 0.2], [100, 290, 1]]) {
      g.fillStyle(Palette.flame, 1).fillEllipse(foot.x + dx, dy, 30, 16);
      g.lineStyle(3, Palette.earthDark, 1).lineBetween(foot.x + dx - 12 * Math.cos(a), dy - 12 * Math.sin(a), foot.x + dx + 12 * Math.cos(a), dy + 12 * Math.sin(a));
    }
  }
}
