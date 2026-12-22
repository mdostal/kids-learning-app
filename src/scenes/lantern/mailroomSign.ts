import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openMailroom } from '../../ui/mailroom';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.mailroom-sign';
const W = 170;
const H = 130;

/**
 * The Village Post Office sign (PANT-2848): it hangs on two ropes from the Paper Porch's top beam
 * over the right-hand window, above the mailbox and clear of the name sign and the lanterns, and
 * opens the Postcard & Wax-Seal Mailroom over the porch.
 */
export function addMailroomSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.strokeStyle = '#7a4a2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(36, 0);
      g.lineTo(44, 36);
      g.moveTo(134, 0);
      g.lineTo(126, 36);
      g.stroke();
      g.fillStyle = '#f7d9a8';
      g.strokeStyle = '#b2392f';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 34, W - 10, 90, 22);
      g.fill();
      g.stroke();
      g.font = '56px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('💌📮', W / 2, 81);
      tex.refresh();
    }
  }
  const sign = scene.add.image(780, 130, KEY).setDepth(1).setName('post-office');
  addSpot(sign, { x: 800, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the mailroom.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'mailroom');
    const dismiss = openMailroom(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
