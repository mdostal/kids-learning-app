import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openFloatCart } from '../../ui/floatCart';
import { createCanvasTexture } from '../canvasTexture';
import { pauseNow } from '../pauseNow';

const KEY = 'lantern.float-cart-sign';
const W = 170;
const H = 130;

/**
 * The Float Cart sign (PANT-2842): it hangs on the Shape Shop's plank wall above the round sea
 * window, between the middle and right lanterns and clear of every game's box, and opens the
 * Ice Cream & Hot Cocoa Float Cart over the shop.
 */
export function addFloatCartSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#7a4a2a';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#fde4ec';
      g.strokeStyle = '#9a4a6a';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍦☕', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(767, 170, KEY).setDepth(1).setName('float-cart');
  addSpot(sign, { x: 767, y: 785 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the cart.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    pauseNow(scene);
    markState('studio', 'float-cart');
    const dismiss = openFloatCart(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
