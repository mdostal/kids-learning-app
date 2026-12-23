import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { createCanvasTexture } from '../canvasTexture';

export type AddSpot = (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void;

/** One studio's sign in a Lantern place: how it looks, where it stands and what it opens. */
export interface StudioSign {
  /** The texture key, drawn once per game. */
  key: string;
  /** The texture's size in pixels (default 170×130). */
  w?: number;
  h?: number;
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  /** Where the sign hangs, and where the walker stands below it (`standX` defaults to the sign's x). */
  at: Point;
  standY: number;
  standX?: number;
  /** The image's name (e2e and debug tools find signs by it). */
  name: string;
  /** The `data-studio` value while the studio is open. */
  studio: string;
  /** Open the studio; it calls `resume` once closed and returns a function that closes it. */
  open: (svc: Services, resume: () => void) => () => void;
}

/**
 * The common sign: a rounded board on a wooden post with a picture on it.
 * `post` colours the post, `fill` and `stroke` the board.
 */
export function postBoard(post: string, fill: string, stroke: string, picture: string) {
  return (g: CanvasRenderingContext2D, w: number) => {
    g.fillStyle = post;
    g.fillRect(78, 90, 14, 40);
    board(g, w, 5, 92, fill, stroke);
    emoji(g, picture, 58, w / 2, 54);
  };
}

/** A rounded board, `w` wide, with a 6-pixel border. */
export function board(g: CanvasRenderingContext2D, w: number, y: number, h: number, fill: string, stroke: string, r = 22): void {
  g.fillStyle = fill;
  g.strokeStyle = stroke;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(5, y, w - 10, h, r);
  g.fill();
  g.stroke();
}

export function emoji(g: CanvasRenderingContext2D, text: string, size: number, x: number, y: number): void {
  g.font = `${size}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

/**
 * Put up a studio sign. Tapping it walks there, pauses the world and opens the studio over it;
 * closing the studio (or leaving the scene) resumes the world.
 */
export function addStudioSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot, s: StudioSign): void {
  const { key, w = 170, h = 130, at } = s;
  if (!scene.textures.exists(key)) {
    const tex = createCanvasTexture(scene, key, w, h);
    if (tex) {
      s.draw(tex.getContext(), w, h);
      tex.refresh();
    }
  }
  const sign = scene.add.image(at.x, at.y, key).setDepth(1).setName(s.name);
  addSpot(sign, { x: s.standX ?? at.x, y: s.standY }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the studio.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', s.studio);
    const dismiss = s.open(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
