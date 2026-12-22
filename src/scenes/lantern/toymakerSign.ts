import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openToymaker } from '../../ui/toymaker';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.toymaker-sign';
const W = 170;
const H = 130;

/**
 * The Pine Woods Carpenter Shed sign (PANT-2839): it hangs in the sky gap between the pines on
 * Leafy Trail, high above the foraging basket, and opens the Wooden Toymaker & Sled-Carver Bench.
 */
export function addToymakerSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#5a3a22';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#e8c48e';
      g.strokeStyle = '#7a4a2a';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🪵🛷', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(600, 165, KEY).setDepth(1).setName('toymaker');
  addSpot(sign, { x: 600, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the bench.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'toymaker');
    const dismiss = openToymaker(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
