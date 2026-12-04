import Phaser from 'phaser';
import { PUZZLE_CROP, type PuzzleScene } from '../../../core/activities/calm/jigsawPictures';
import { Palette } from '../../../core/palette';

type G = Phaser.GameObjects.Graphics;

/*
 * Backgrounds for the jigsaw's own pictures, in stage design pixels over the
 * puzzle's square (PUZZLE_CROP: x 200-740, y 240-780; a 4 x 4 cell is 135 px).
 * Each has big shapes that run across cell lines (a sun in the corner, a
 * shoreline, a path, a rug), so a piece shows where it goes by what carries
 * on from its neighbours, not only by its sticker. Flat fills only: the tests
 * draw with the Canvas renderer.
 */
const C = PUZZLE_CROP;
const RIGHT = C.left + C.size;
const BOTTOM = C.top + C.size;

function fill(g: G, color: number, top: number = C.top, bottom: number = BOTTOM): void {
  g.fillStyle(color, 1).fillRect(C.left, top, C.size, bottom - top);
}

/** A soft cloud, three puffs wide. */
function cloud(g: G, x: number, y: number, w: number): void {
  g.fillStyle(Palette.cloud, 1)
    .fillEllipse(x, y, w, w * 0.3)
    .fillCircle(x - w * 0.18, y - w * 0.1, w * 0.17)
    .fillCircle(x + w * 0.12, y - w * 0.14, w * 0.21);
}

function beach(g: G): void {
  fill(g, Palette.sky);
  // The sun fills the top right corner and reaches into the cells beside and below it.
  g.fillStyle(Palette.sun, 1).fillCircle(RIGHT, C.top, 150);
  g.lineStyle(10, Palette.sunDark, 1).strokeCircle(RIGHT, C.top, 150);
  cloud(g, 335, 318, 150);
  cloud(g, 470, 276, 110);
  // The sea, from a flat horizon down to a wavy shoreline that sits at a different height in every column.
  fill(g, Palette.blue, 395);
  g.lineStyle(6, Palette.skyHigh, 1);
  for (const [x, y] of [[335, 452], [470, 428], [605, 468], [250, 480], [700, 420]] as const) g.lineBetween(x - 34, y, x + 34, y);
  const shore: Phaser.Math.Vector2[] = [];
  for (let x = C.left; x <= RIGHT; x += 15) shore.push(new Phaser.Math.Vector2(x, 524 + 24 * Math.sin(((x - C.left) / C.size) * Math.PI * 3)));
  g.fillStyle(Palette.applesauce, 1).fillPoints([...shore, new Phaser.Math.Vector2(RIGHT, BOTTOM), new Phaser.Math.Vector2(C.left, BOTTOM)], true);
  g.lineStyle(10, Palette.white, 1).strokePoints(shore, false);
  // A striped towel where four pieces meet, and two sand hills across the bottom.
  g.fillStyle(Palette.earth, 1).fillEllipse(335, 762, 220, 70).fillEllipse(650, 700, 170, 50);
  g.fillStyle(Palette.coral, 1).fillRoundedRect(395, 612, 150, 66, 10);
  g.fillStyle(Palette.white, 1).fillRect(425, 612, 16, 66).fillRect(462, 612, 16, 66).fillRect(499, 612, 16, 66);
  g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(395, 612, 150, 66, 10);
}

function woods(g: G): void {
  fill(g, Palette.sky);
  cloud(g, 335, 300, 150);
  cloud(g, 610, 280, 130);
  // Two far hills in different greens, then the meadow in front of them.
  g.fillStyle(Palette.grassLight, 1).fillEllipse(330, 480, 580, 250);
  g.fillStyle(Palette.leaf, 1).fillEllipse(670, 500, 430, 230);
  fill(g, Palette.grass, 540);
  g.fillStyle(Palette.grass, 1).fillEllipse(470, 545, 760, 70);
  // A sandy path winds up from the bottom left to the far hill, narrower as it goes.
  const path = new Phaser.Curves.CubicBezier(new Phaser.Math.Vector2(230, 790), new Phaser.Math.Vector2(330, 620), new Phaser.Math.Vector2(560, 640), new Phaser.Math.Vector2(700, 520));
  g.fillStyle(Palette.applesauce, 1);
  for (let t = 0; t <= 1; t += 0.02) {
    const p = path.getPoint(t);
    g.fillCircle(p.x, p.y, 36 - 20 * t);
  }
  // A pond across two pieces at the bottom right, and tufts of grass on the lines between pieces.
  g.fillStyle(Palette.blue, 1).fillEllipse(640, 742, 200, 76);
  g.fillStyle(Palette.skyHigh, 1).fillEllipse(610, 730, 80, 22);
  g.lineStyle(5, Palette.ink, 0.6).strokeEllipse(640, 742, 200, 76);
  g.fillStyle(Palette.leafDark, 1);
  for (const [x, y] of [[335, 600], [200, 660], [470, 760], [605, 610], [740, 650]] as const) g.fillTriangle(x - 16, y, x - 6, y - 26, x, y).fillTriangle(x - 4, y, x + 4, y - 34, x + 10, y).fillTriangle(x + 6, y, x + 16, y - 24, x + 20, y);
}

function playroom(g: G): void {
  // Wallpaper in stripes that do not line up with the pieces, so every column of pieces has its own.
  const stripes = [Palette.guideBelly, Palette.harvestSky, Palette.portalLight, Palette.star];
  for (let i = 0; C.left + i * 90 < RIGHT; i++) g.fillStyle(stripes[i % stripes.length], 1).fillRect(C.left + i * 90, C.top, 90, 300);
  // The floor: boards, a skirting board, and a round rug under the middle of the room.
  fill(g, Palette.wood, 530);
  g.lineStyle(4, Palette.woodDark, 1);
  for (const x of [262, 398, 536, 672]) g.lineBetween(x, 536, x, BOTTOM);
  fill(g, Palette.woodDark, 522, 536);
  g.fillStyle(Palette.coral, 1).fillEllipse(470, 668, 440, 180);
  g.fillStyle(Palette.cream, 1).fillEllipse(470, 668, 340, 124);
  g.fillStyle(Palette.lilac, 1).fillEllipse(470, 668, 230, 70);
  // Two shelves for the toys in the top two rows to stand on.
  for (const y of [362, 497]) {
    g.fillStyle(Palette.woodDark, 1).fillRect(C.left, y, C.size, 14);
    g.fillStyle(Palette.wood, 1).fillRect(C.left, y, C.size, 6);
  }
}

const SCENES: Readonly<Record<PuzzleScene, (g: G) => void>> = { beach, woods, playroom };

/** Draw a puzzle picture's background over the puzzle's square of the stage. */
export function drawPuzzleScene(g: G, scene: PuzzleScene): void {
  g.clear();
  SCENES[scene](g);
}
