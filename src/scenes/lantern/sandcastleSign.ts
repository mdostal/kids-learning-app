import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openSandcastle } from '../../ui/sandcastle';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.sandcastle-sign';
const W = 170;
const H = 130;

/**
 * The Sand Beach sign (PANT-2845): it hangs on the Tide Pools beach hut's right-hand window,
 * clear of the net and the turtle below and of the jeweler's middle window, and opens the
 * Sandcastle & Driftwood Beach Architect over the hut.
 */
export function addSandcastleSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#a89580';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#f7dfa8';
      g.strokeStyle = '#3e9cc4';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🏰🐚', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(830, 240, KEY).setDepth(1).setName('sandcastle');
  addSpot(sign, { x: 830, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the beach.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'sandcastle');
    const dismiss = openSandcastle(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
