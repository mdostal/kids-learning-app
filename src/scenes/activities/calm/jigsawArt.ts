import Phaser from 'phaser';
import { TAB_DEPTH, type JigsawCut, type Pt } from '../../../core/activities/calm/jigsaw';
import { PUZZLE_CROP } from '../../../core/activities/calm/jigsawPictures';
import type { Piece } from '../../../core/activities/maker/board';
import { Palette } from '../../../core/palette';
import { createCanvasTexture } from '../../canvasTexture';
import { makePiece } from '../maker/pieces';

/*
 * The jigsaw's pictures, cut by code (founder, 2026-12-26: "we need to procedurally go through, draw
 * puzzle piece cuts where they fit together"). No picture file is added: the finished picture is
 * drawn once into a texture, read back once, and cut on 2D canvases with the outlines the rules
 * give (JigsawCut, src/core/activities/calm/jigsaw.ts). All of it happens when a puzzle opens;
 * after that a piece is one picture to draw, like any sticker.
 *
 * Four textures, all painted on 2D canvases and all removed with `dropArt`:
 * - `<key>`: the finished picture (the button's small picture and the big one it opens), a copy of
 *   the read-back.
 * - `<key>-board`: the board, with the faint picture (levels 1 and 2) and the cut as faint lines.
 * - `<key>-face`: one frame a piece: its part of the picture, knobs and all, with its outline
 *   drawn across the cut (half inside the piece, half outside). Two placed pieces overlap by that
 *   half line, so they meet in one solid line: no gap, no board showing through, no doubled outline.
 * - `<key>-under`: one frame a piece: a soft shadow and a slightly wider rim, drawn under a loose
 *   piece so its shape reads against the panel. A placed piece does not show it.
 *
 * A lost GPU context (a tablet that slept, a tab left for a while): what the GPU drew into is gone
 * when the context comes back, but a canvas is not, and Phaser fills its textures again from their
 * canvases. So nothing here is kept in a texture the GPU painted: `<key>-paint` lives only for the
 * moment between the painting and the read-back. A read-back made while the context is lost comes
 * back empty; it is tried once more on the next frame, and after that the puzzle is not made.
 *
 * An error while the picture is painted is another thing, and is never swallowed: `makeJigsawArt`
 * hands it to whoever asked (JigsawView puts one of the game's own pictures in the place of a
 * picture of hers that cannot be painted, and writes a console warning).
 */

/** What a puzzle is cut from: a scene and the things standing on it, in stage design pixels. */
export interface PuzzleSource {
  draw: (g: Phaser.GameObjects.Graphics) => void;
  pieces: readonly Pick<Piece, 'kind' | 'x' | 'y' | 'scale' | 'angle'>[];
}

export interface JigsawArt {
  picture: string;
  board: string;
  face: string;
  under: string;
  /** Canvas pixels to a design pixel: show a frame at `1 / res`. */
  res: number;
}

/** What `makeJigsawArt` is asked for. */
export interface ArtOrder {
  /** The textures' name: `<key>`, `<key>-board`, `<key>-face`, `<key>-under`. */
  key: string;
  pic: PuzzleSource;
  cut: JigsawCut;
  /** Canvas pixels to a design pixel (the screen's own, so pieces are sharp). */
  res: number;
  /** The board shows the faint picture under its lines. */
  faint: boolean;
  /** False once whoever asked is gone (the panel closed or began again): nothing more is made, and what was made is removed. */
  alive: () => boolean;
}

/** Room round a piece's cell in its frame, past the knobs: for the shadow and the outline. */
const MARGIN = 14;
/** The outline's width on a piece; half of it lies inside the piece and half outside. */
const EDGE = 3;
const RIM = 5;
const SHADOW = { blur: 7, drop: 5, alpha: 0.35 } as const;
/** The picture under the board's lines on levels 1 and 2. */
const FAINT = 0.28;

export const pieceFrame = (id: number): string => `p${id}`;

const css = (color: number, alpha = 1): string => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`;

function trace(ctx: CanvasRenderingContext2D, pts: readonly Pt[], close: boolean): void {
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}

const paintKey = (key: string): string => `${key}-paint`;

/**
 * Draw the finished picture, `size` design px square, into the GPU's texture `<key>-paint` at `res`
 * pixels a design pixel. Whatever it made on the way is removed again, also when it throws.
 */
function paint(scene: Phaser.Scene, key: string, size: number, res: number, pic: PuzzleSource): Phaser.Textures.DynamicTexture | null {
  const px = Math.round(size * res);
  if (scene.textures.exists(paintKey(key))) scene.textures.remove(paintKey(key));
  const tex = scene.textures.addDynamicTexture(paintKey(key), px, px);
  if (!tex) return null;
  const k = (size / PUZZLE_CROP.size) * res;
  const made: Phaser.GameObjects.GameObject[] = [];
  try {
    const g = scene.make.graphics({}, false);
    made.push(g);
    pic.draw(g);
    g.setScale(k);
    tex.draw(g, -PUZZLE_CROP.left * k, -PUZZLE_CROP.top * k);
    for (const p of pic.pieces) {
      const c = makePiece(scene, p.kind, 0, 0);
      made.push(c);
      c.setScale(p.scale * k).setAngle(p.angle);
      tex.draw(c, (p.x - PUZZLE_CROP.left) * k, (p.y - PUZZLE_CROP.top) * k);
    }
  } catch (error) {
    if (scene.textures.exists(paintKey(key))) scene.textures.remove(paintKey(key));
    throw error;
  } finally {
    for (const thing of made) thing.destroy();
  }
  return tex;
}

/** Whether the GPU's context is lost now (never, where a 2D canvas draws the game). */
function contextLost(scene: Phaser.Scene): boolean {
  const gl = (scene.renderer as Partial<Phaser.Renderer.WebGL.WebGLRenderer>).gl;
  return !!gl && gl.isContextLost();
}

/** Whether a read-back has nothing in it: a scene fills its whole picture, so a lost context is the only way to an empty one. */
function empty(ctx: CanvasRenderingContext2D, px: number): boolean {
  const data = ctx.getImageData(0, 0, px, px).data;
  const step = Math.max(1, Math.floor(px / 24));
  for (let y = Math.floor(step / 2); y < px; y += step)
    for (let x = Math.floor(step / 2); x < px; x += step) if (data[(y * px + x) * 4 + 3] !== 0) return false;
  return true;
}

/**
 * Make a puzzle's textures: paint the finished picture, read it back, and cut it into the board
 * and the pieces. The read-back takes a moment, so the art comes by `done`: null when the picture
 * could not be made, and whatever was made for a null is removed again. A null alone is an empty
 * read-back (the GPU's context is lost and a second try a frame later was empty too) or an asker
 * who is gone. A null with `error` is a picture that could not be painted: the error the painting
 * threw, with the GPU's context in place (with it lost, anything may throw, and that is the empty
 * read-back).
 */
export function makeJigsawArt(scene: Phaser.Scene, order: ArtOrder, done: (art: JigsawArt | null, error?: unknown) => void): void {
  const { key, cut, res, alive } = order;
  const size = cut.grid * cut.cell;
  const px = Math.round(size * res);
  const fail = (error?: unknown): void => {
    dropArt(scene, key);
    done(null, error);
  };
  // Nothing to read: once more on the next frame (a context that was only just restored paints again by then), then not at all.
  const nothing = (again: boolean): void => {
    if (!again || !alive()) return fail();
    scene.events.once(Phaser.Scenes.Events.POST_UPDATE, () => attempt(false));
  };
  const attempt = (again: boolean): void => {
    if (!alive()) return fail();
    let painted: Phaser.Textures.DynamicTexture | null;
    try {
      painted = paint(scene, key, size, res, order.pic);
    } catch (error) {
      if (!contextLost(scene)) return fail(error ?? new Error('the picture could not be painted'));
      painted = null;
    }
    if (!painted) return nothing(again);
    painted.snapshot((shot) => {
      if (scene.textures.exists(paintKey(key))) scene.textures.remove(paintKey(key));
      if (!alive()) return fail();
      if (!(shot instanceof HTMLImageElement)) return nothing(again);
      // The picture from here on is this canvas, not anything the GPU holds.
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const picture = createCanvasTexture(scene, key, px, px);
      if (!picture) return fail();
      picture.context.drawImage(shot, 0, 0, px, px);
      if (empty(picture.context, px)) {
        scene.textures.remove(key);
        return nothing(again);
      }
      picture.refresh();
      const art = cutArt(scene, key, picture.getSourceImage() as HTMLCanvasElement, px, cut, res, order.faint);
      if (!art) return fail();
      done(art);
    });
  };
  attempt(true);
}

/** Cut the finished picture (the top left `px` x `px` of a canvas, `res` pixels a design pixel) into the board and the pieces. */
function cutArt(scene: Phaser.Scene, key: string, shot: HTMLCanvasElement, px: number, cut: JigsawCut, res: number, faint: boolean): JigsawArt | null {
  const art: JigsawArt = { picture: key, board: `${key}-board`, face: `${key}-face`, under: `${key}-under`, res };
  const size = cut.grid * cut.cell;
  // An even number of pixels: a frame is shown from its middle, and an odd one would put every
  // pixel of the piece half a pixel off the screen's and blur its outline.
  const slot = 2 * Math.ceil(((cut.cell * (1 + 2 * TAB_DEPTH) + 2 * MARGIN) * res) / 2);
  const board = createCanvasTexture(scene, art.board, Math.round(size * res), Math.round(size * res));
  const face = createCanvasTexture(scene, art.face, slot * cut.grid, slot * cut.grid);
  const under = createCanvasTexture(scene, art.under, slot * cut.grid, slot * cut.grid);
  if (!board || !face || !under) return null;

  // The board: cream, the faint picture where the level shows it, and every inside cut as one faint line.
  const b = board.context;
  b.save();
  b.scale(res, res);
  b.fillStyle = css(Palette.cream);
  b.fillRect(0, 0, size, size);
  if (faint) {
    b.globalAlpha = FAINT;
    b.drawImage(shot, 0, 0, px, px, 0, 0, size, size);
    b.globalAlpha = 1;
  }
  // One path for all the cuts, so where four meet the line is not darker.
  b.beginPath();
  for (const line of cut.lines()) trace(b, line, false);
  b.strokeStyle = css(Palette.woodDark, 0.5);
  b.lineWidth = 3;
  b.lineJoin = 'round';
  b.lineCap = 'round';
  b.stroke();
  b.restore();
  board.refresh();

  for (let id = 0; id < cut.grid * cut.grid; id++) {
    const x = (id % cut.grid) * slot;
    const y = Math.floor(id / cut.grid) * slot;
    const outline = cut.outline(id);
    // The picture's top left corner, from the middle of this piece's cell.
    const corner = { x: -((id % cut.grid) + 0.5) * cut.cell, y: -(Math.floor(id / cut.grid) + 0.5) * cut.cell };

    const f = face.context;
    f.save();
    f.translate(x + slot / 2, y + slot / 2);
    f.scale(res, res);
    f.save();
    f.beginPath();
    trace(f, outline, true);
    f.clip();
    // Cream first: a picture with an empty corner still makes a whole piece.
    f.fillStyle = css(Palette.cream);
    f.fillRect(corner.x, corner.y, size, size);
    f.drawImage(shot, 0, 0, px, px, corner.x, corner.y, size, size);
    f.restore();
    // The outline is not cut off at the piece's edge: a soft-edged cut would let the board show
    // as a light thread between two placed pieces.
    f.beginPath();
    trace(f, outline, true);
    f.strokeStyle = css(Palette.ink);
    f.lineWidth = EDGE;
    f.lineJoin = 'round';
    f.stroke();
    f.restore();
    face.add(pieceFrame(id), 0, x, y, slot, slot);

    const u = under.context;
    u.save();
    u.translate(x + slot / 2, y + slot / 2);
    u.scale(res, res);
    u.beginPath();
    trace(u, outline, true);
    // A shadow's blur and drop are in canvas pixels whatever the scale.
    u.shadowColor = css(Palette.ink, SHADOW.alpha);
    u.shadowBlur = SHADOW.blur * res;
    u.shadowOffsetY = SHADOW.drop * res;
    u.fillStyle = css(Palette.ink);
    u.fill();
    u.shadowColor = 'rgba(0, 0, 0, 0)';
    u.strokeStyle = css(Palette.ink);
    u.lineWidth = RIM;
    u.lineJoin = 'round';
    u.stroke();
    u.restore();
    under.add(pieceFrame(id), 0, x, y, slot, slot);
  }
  face.refresh();
  under.refresh();
  return art;
}

/** Remove a puzzle's textures (made by `makeJigsawArt` under `key`). */
export function dropArt(scene: Phaser.Scene, key: string): void {
  for (const k of [key, paintKey(key), `${key}-board`, `${key}-face`, `${key}-under`]) if (scene.textures.exists(k)) scene.textures.remove(k);
}
