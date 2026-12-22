import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openStargazer } from '../../ui/stargazer';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.star-sign';
const W = 170;
const H = 130;
/**
 * Twilight Observatory Hill: in Music Pond's open dusk sky, up and right of the band jam sign,
 * left of the far shore's trees, high above the shell and drum games.
 */
export const STAR_SIGN = { x: 720, y: 110 } as const;

/**
 * The Stargazer sign (PANT-2849): a little star chart on a post opens the Stargazer
 * Constellation & Sky-Quilt Studio over Music Pond.
 */
export function addStarSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#2d2a6e';
      g.strokeStyle = '#ffd166';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, H - 10, 22);
      g.fill();
      g.stroke();
      // A little kite of stars, joined.
      const stars: [number, number][] = [[85, 24], [120, 62], [85, 104], [50, 62]];
      g.strokeStyle = '#fff6c2';
      g.lineWidth = 3;
      g.beginPath();
      stars.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
      g.fillStyle = '#ffe58a';
      for (const [x, y] of stars) {
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
      }
      g.font = '30px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🌙', 140, 28);
      tex.refresh();
    }
  }
  const sign = scene.add.image(STAR_SIGN.x, STAR_SIGN.y, KEY).setDepth(1).setName('stargazer');
  addSpot(sign, { x: STAR_SIGN.x, y: 715 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the sky.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'stargazer');
    const dismiss = openStargazer(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
