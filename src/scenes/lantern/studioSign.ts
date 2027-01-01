import Phaser from 'phaser';
import type { StudioDef } from '../../core/lantern/studioList';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { createCanvasTexture } from '../canvasTexture';
import { pauseNow } from '../pauseNow';

export type AddSpot = (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void;

/**
 * One studio's sign in a Lantern place: how it looks, where it stands and what it opens. Which
 * studio it is, its sign's name and the place it stands in are in the one list of studios
 * (src/core/lantern/studioList.ts); the signs themselves are in studioSigns.ts.
 */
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

/** The sign's picture, drawn the first time it is asked for (the place and the map's card both show it). */
export function studioSignTexture(scene: Phaser.Scene, s: StudioSign): string {
  const { key, w = 170, h = 130 } = s;
  if (!scene.textures.exists(key)) {
    const tex = createCanvasTexture(scene, key, w, h);
    if (tex) {
      s.draw(tex.getContext(), w, h);
      tex.refresh();
    }
  }
  return key;
}

/**
 * Put up a studio sign. Tapping it walks there, pauses the world and opens the studio over it;
 * closing the studio (or leaving the scene) resumes the world.
 *
 * Returns what the sign does once the walker is there, so a child sent straight to the studio (the
 * map's card, the grown-ups' Jump list) gets it opened, and closed again, by the very same steps.
 */
export function addStudioSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot, studio: Pick<StudioDef, 'id' | 'sign'>, s: StudioSign): () => void {
  const sign = scene.add.image(s.at.x, s.at.y, studioSignTexture(scene, s)).setDepth(1).setName(studio.sign);
  const open = (): void => openStudioOver(scene, svc, studio.id, s);
  addSpot(sign, { x: s.standX ?? s.at.x, y: s.standY }, open);
  return open;
}

/**
 * The top bar runs in its own scene and hears every tap on the page, also one on a studio that lies over it.
 * It rests from here until the returned function is called, when the studio is closed, or the scene is left.
 */
export function restHud(scene: Phaser.Scene): () => void {
  const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
  const enabled = hud?.enabled ?? false;
  if (hud) hud.enabled = false;
  const wake = (): void => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, wake);
    if (hud) hud.enabled = enabled;
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, wake);
  return wake;
}

/**
 * Open a studio over a scene: the scene waits under it, and takes up again when the studio closes
 * (or is itself left). A sign does this once the walker is there; the browser tests and tools do
 * the very same through `__klaOpenStudio` (src/main.ts), so they open what a child opens.
 */
export function openStudioOver(scene: Phaser.Scene, svc: Services, id: string, s: Pick<StudioSign, 'open'>): void {
  const wakeHud = restHud(scene);
  svc.sound.play(Tones.tap);
  pauseNow(scene);
  markState('studio', id);
  const dismiss = s.open(svc, () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    markState('studio', 'none');
    wakeHud();
    // The pause above waits for the next step, so a studio closed in the same frame finds the scene still
    // running; the resume is queued behind it (found 12-28: the place stayed paused). Not once it is shut down.
    if (scene.scene.isPaused() || scene.scene.isActive()) scene.scene.resume();
  });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
}
