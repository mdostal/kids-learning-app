import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openGreenhouse } from '../../ui/greenhouse';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.greenhouse-sign';
const W = 170;
const H = 130;

/**
 * The Sunny South Greenhouse sign (PANT-2834): it hangs on the potting shed's plank wall,
 * above the painted pots and clear of the snowy window, and opens the Garden Greenhouse &
 * Pollinator Patch over the shed.
 */
export function addGreenhouseSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#7a4a2a';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#cfe9a8';
      g.strokeStyle = '#4f7a3a';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🌻🦋', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(560, 170, KEY).setDepth(1).setName('greenhouse');
  addSpot(sign, { x: 560, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the greenhouse.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'greenhouse');
    const dismiss = openGreenhouse(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
