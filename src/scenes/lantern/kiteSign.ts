import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openKiteWorkshop } from '../../ui/kites';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.kite-sign';
const W = 170;
const H = 130;
/**
 * On Breeze Ridge, Cloud Meadow's open sky to the right: above the high kite's game and the
 * hammock, left of the rainbow kite tether, and clear of the train sign (far left) and the
 * weather conductor's sign planned for the middle (#300).
 */
export const KITE_SIGN = { x: 900, y: 175 } as const;

/**
 * The Kite Workshop sign (PANT-2846): a sky-blue board on a post opens the Kite & Wind-Spinner
 * Workshop over Cloud Meadow.
 */
export function addKiteSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#c9a26b';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#e6f6ff';
      g.strokeStyle = '#e8574c';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🪁💨', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(KITE_SIGN.x, KITE_SIGN.y, KEY).setDepth(1).setName('kite-workshop');
  addSpot(sign, { x: KITE_SIGN.x, y: 745 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the sky.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'kites');
    const dismiss = openKiteWorkshop(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
