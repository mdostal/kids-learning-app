import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openKitchen } from '../../ui/kitchen';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.kitchen-sign';
const W = 170;
const H = 130;

/**
 * The Garden Kitchen sign (PANT-2838): it hangs on the potting shed's plank wall above the
 * right-hand snowy window, clear of the greenhouse sign and the lantern, and opens the Cozy
 * Soup & Bento Lunchbox Kitchen over the shed.
 */
export function addKitchenSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#7a4a2a';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#f7d9a8';
      g.strokeStyle = '#b2392f';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍱🍲', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(770, 170, KEY).setDepth(1).setName('garden-kitchen');
  addSpot(sign, { x: 770, y: 720 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the kitchen.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'kitchen');
    const dismiss = openKitchen(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
