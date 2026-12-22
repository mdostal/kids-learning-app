import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openBouquet } from '../../ui/bouquet';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.bouquet-sign';
const W = 170;
const H = 104;

/**
 * The Bouquet Bar sign (PANT-2843): it hangs in the Little Letters glass garden room's upper
 * left window, between the wall lantern and the framed hills, clear of the snail's game, and
 * opens the Flower Crown & Botanical Bouquet Bar over the room.
 */
export function addBouquetSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      // The twine it hangs by from the window frame.
      g.strokeStyle = '#8a6a3a';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(40, 8);
      g.lineTo(W / 2, 0);
      g.lineTo(W - 40, 8);
      g.stroke();
      g.fillStyle = '#f4fbe8';
      g.strokeStyle = '#d0548a';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 8, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('👑💐', W / 2, 56);
      tex.refresh();
    }
  }
  const sign = scene.add.image(390, 175, KEY).setDepth(1).setName('bouquet-bar');
  addSpot(sign, { x: 390, y: 690 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the bouquet bar.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'bouquet');
    const dismiss = openBouquet(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
