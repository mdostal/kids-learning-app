/**
 * The pictures in a "how to play" sample, made by the same painters the games use, so a sample looks
 * like the game it explains (founder, 2026-12-22: the sample is the real game, not a simpler one).
 *
 * `makeArt` turns a SampleArt (src/core/tutorials.ts) into one container centred on (0, 0) that fits a
 * square box. Nothing here is new art: it calls the games' own draw functions and loaded pictures.
 */

import Phaser from 'phaser';
import { STAGE } from '../../core/activities/maker/levels';
import { Palette, PaletteHex } from '../../core/palette';
import type { SampleArt, WalkSample } from '../../core/tutorials';
import { STICKER_TEX } from '../stickers';
import { Tex } from '../textures';
import { FONT } from './common';
import { drawLetter } from './letters/draw';
import { makePiece, pieceBox } from './maker/pieces';
import {
  drawBackdrop,
  drawBlockHouseStage,
  drawHouseStage,
  drawRoomStage,
  drawSeasonTreeStage,
  drawSnowYard,
  drawSnowball,
  drawTableStage,
  drawTreeStage,
  drawWindowStage,
} from './maker/stages';
import { COLOR, drawOrnament } from './shapes';
import { drawSeasonTree, drawShapeThing } from './WalksViews';
import { drawLeaf, drawThing } from './WoodsShoreViews';

/** Resolve a StickerArt id or raw Tex key into a loaded Phaser texture key, or null. */
export function resolveTex(scene: Phaser.Scene, art?: string | null): string | null {
  if (!art) return null;
  const mapped = (STICKER_TEX as Record<string, string>)[art];
  if (mapped && scene.textures.exists(mapped)) return mapped;
  if (scene.textures.exists(art)) return art;
  return null;
}

/** A loaded picture fitted into a box (its longer side fills it). */
export function fitImage(scene: Phaser.Scene, key: string, box: number): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key);
  return img.setScale(box / Math.max(img.width, img.height));
}

/** A walking game's ground and its darker patches, as the game paints its field. */
export const WALK_GROUND: Readonly<Record<WalkSample['ground'], readonly [number, number]>> = {
  grass: [Palette.grass, Palette.grassDark],
  snow: [Palette.snow, Palette.snowShade],
  sand: [Palette.applesauce, Palette.cream],
  night: [Palette.night, Palette.nightHigh],
  dusk: [Palette.lilac, Palette.night],
  earth: [Palette.earth, Palette.earthDark],
  rocks: [Palette.snowShade, Palette.silver],
};

const LEAF_FILL = { green: COLOR.green, orange: COLOR.orange, cream: Palette.cream } as const;
const SNOWBALL = { big: 0.5, middle: 0.38, small: 0.27 } as const;
const STAGE_W = STAGE.right - STAGE.left;
const STAGE_H = STAGE.bottom - STAGE.top;

/** How tall a maker stage is when it is `width` wide. */
export const stageHeight = (width: number): number => (width * STAGE_H) / STAGE_W;

function paintStage(g: Phaser.GameObjects.Graphics, stage: Extract<SampleArt, { art: 'stage' }>['stage']): void {
  switch (stage) {
    case 'tree':
      return drawTreeStage(g);
    case 'gingerbread':
      return drawHouseStage(g, { walls: true, roof: true, door: true });
    case 'window':
      return drawWindowStage(g);
    case 'table':
      return drawTableStage(g);
    case 'room':
      return drawRoomStage(g);
    case 'block-house':
      return drawBlockHouseStage(g, 'house');
    case 'season-tree':
      return drawSeasonTreeStage(g, 'winter');
    case 'snow-yard':
      return drawSnowYard(g);
    case 'backdrop':
      return drawBackdrop(g, 'beach');
  }
}

/** One sample picture, centred on (0, 0), fitted into a `box` by `box` square (a stage: `box` wide). */
export function makeArt(scene: Phaser.Scene, art: SampleArt, box: number): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = (): Phaser.GameObjects.Graphics => {
    const made = scene.add.graphics();
    c.add(made);
    return made;
  };
  switch (art.art) {
    case 'tex': {
      const key = resolveTex(scene, art.key);
      if (key) c.add(fitImage(scene, key, box * (art.size ?? 1)));
      break;
    }
    case 'leaf':
      drawLeaf(g(), art.shape, LEAF_FILL[art.color], box);
      break;
    case 'ornament':
      drawOrnament(g(), 0, box * 0.08, box * 0.38, COLOR[art.color]);
      break;
    case 'thing':
      drawThing(g(), art.thing, art.color, box * (art.size ?? 1));
      break;
    case 'shape-thing':
      drawShapeThing(g(), art.thing, box);
      break;
    case 'shape-sign': {
      // A wooden sign on a post, the shape painted on it (the shape walk's cards).
      const sign = g();
      const w = box * 0.9;
      const h = box * 0.72;
      sign.fillStyle(Palette.wood, 1).fillRect(-4, 0, 8, box / 2);
      sign.fillStyle(Palette.cream, 1).lineStyle(3, Palette.woodDark, 1).fillRoundedRect(-w / 2, -box * 0.46, w, h, 8).strokeRoundedRect(-w / 2, -box * 0.46, w, h, 8);
      const y = -box * 0.46 + h / 2;
      const r = h * 0.31;
      sign.fillStyle(Palette.sun, 1).lineStyle(3, Palette.ink, 1);
      if (art.shape === 'circle') sign.fillCircle(0, y, r).strokeCircle(0, y, r);
      else if (art.shape === 'square') sign.fillRect(-r * 0.85, y - r * 0.85, r * 1.7, r * 1.7).strokeRect(-r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
      else if (art.shape === 'rectangle') sign.fillRect(-r * 1.2, y - r * 0.7, r * 2.4, r * 1.4).strokeRect(-r * 1.2, y - r * 0.7, r * 2.4, r * 1.4);
      else sign.fillTriangle(0, y - r, r, y + r * 0.8, -r, y + r * 0.8).strokeTriangle(0, y - r, r, y + r * 0.8, -r, y + r * 0.8);
      break;
    }
    case 'letter-leaf': {
      // A leaf with a pale middle and its letter (the letter leaves).
      const leaf = drawLeaf(g(), 'round', art.letter.charCodeAt(0) % 2 ? COLOR.green : COLOR.orange, box);
      leaf.fillStyle(Palette.cream, 1).fillCircle(0, -box * 0.06, box * 0.26);
      drawLetter(leaf, art.letter, 0, -box * 0.06, box / 210);
      break;
    }
    case 'letter-tag': {
      const tag = g();
      tag.fillStyle(Palette.cream, 1).lineStyle(3, Palette.ink, 0.6).fillCircle(0, 0, box * 0.46).strokeCircle(0, 0, box * 0.46);
      drawLetter(tag, art.letter, 0, 0, (box * 0.92) / 110);
      break;
    }
    case 'round-tile': {
      c.add(scene.add.circle(0, 0, box * 0.46, Palette.cream).setStrokeStyle(Math.max(2, box * 0.045), Palette.ink));
      const key = resolveTex(scene, art.key);
      if (key) c.add(fitImage(scene, key, box * 0.6));
      break;
    }
    case 'firefly': {
      // The number rides on a pale light under the firefly, as in the game.
      c.add(fitImage(scene, Tex.Firefly, box * 0.7).setY(-box * 0.16));
      c.add(scene.add.circle(0, box * 0.24, box * 0.24, Palette.star).setStrokeStyle(2, Palette.ink));
      c.add(scene.add.text(0, box * 0.24, art.n, { fontFamily: FONT, fontSize: `${Math.round(box * 0.34)}px`, fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5));
      break;
    }
    case 'season-tree':
      drawSeasonTree(g(), art.season, box);
      break;
    case 'mound': {
      const mound = g();
      mound.fillStyle(Palette.latke, 1).lineStyle(3, Palette.latkeDark, 1).fillEllipse(0, 0, box, box * 0.55).strokeEllipse(0, 0, box, box * 0.55);
      mound.fillStyle(Palette.applesauce, 0.7).fillEllipse(-box * 0.14, -box * 0.08, box * 0.36, box * 0.12);
      break;
    }
    case 'stage': {
      // The whole scene, shrunk: its middle on (0, 0), `box` wide.
      const k = box / STAGE_W;
      const scene_ = g().setScale(k);
      scene_.setPosition(-((STAGE.left + STAGE.right) / 2) * k, -((STAGE.top + STAGE.bottom) / 2) * k);
      paintStage(scene_, art.stage);
      break;
    }
    case 'piece':
      c.add(makePiece(scene, art.kind, 0, 0).setScale(Math.min(1.2, box / pieceBox(art.kind))));
      break;
    case 'snowball':
      drawSnowball(g(), 0, 0, box * SNOWBALL[art.size]);
      break;
  }
  return c;
}
