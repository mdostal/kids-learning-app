import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openJeweler } from '../../ui/jeweler';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.jeweler-sign';
const W = 170;
const H = 130;

/**
 * The Charm Jeweler sign (PANT-2840): a string of beads hangs in the Tide Pools beach hut's
 * middle window, above the toy boat's star, and opens the bead shop over the hut.
 */
export function addJewelerSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.strokeStyle = '#8a5a35';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(30, 0);
      g.lineTo(30, 20);
      g.moveTo(W - 30, 0);
      g.lineTo(W - 30, 20);
      g.stroke();
      g.fillStyle = '#fff3d6';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 18, W - 10, H - 24, 22);
      g.fill();
      g.stroke();
      g.font = '54px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('📿🐚', W / 2, 72);
      tex.refresh();
    }
  }
  const sign = scene.add.image(590, 230, KEY).setDepth(1).setName('jeweler');
  addSpot(sign, { x: 590, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the studio.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'jeweler');
    const dismiss = openJeweler(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
