import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openPuppetTheater } from '../../ui/theater';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.theater-sign';
const W = 150;
const H = 124;
/** Above the Reading Cabin's left window, the other side from the quilt corner. */
const AT = { x: 420, y: 165 };

/**
 * The Puppet Theater sign (PANT-2841): a little painted theater with velvet curtains on the
 * Reading Cabin's upper wall. It opens the Shadow Puppet & Storybook Theater over the cabin.
 */
export function addTheaterSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      // A wooden frame, a gold stage, and red curtains drawn back from a bunny actor.
      g.fillStyle = '#8a5a2e';
      g.strokeStyle = '#4a2e18';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, H - 10, 18);
      g.fill();
      g.stroke();
      g.fillStyle = '#f6e2b0';
      g.fillRect(20, 22, W - 40, H - 50);
      g.fillStyle = '#b3243b';
      g.beginPath();
      g.moveTo(20, 22);
      g.lineTo(50, 22);
      g.quadraticCurveTo(34, 60, 20, H - 28);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(W - 20, 22);
      g.lineTo(W - 50, 22);
      g.quadraticCurveTo(W - 34, 60, W - 20, H - 28);
      g.closePath();
      g.fill();
      g.fillStyle = '#e8b84a';
      g.fillRect(14, H - 30, W - 28, 12);
      g.font = '44px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🐰', W / 2, 62);
      tex.refresh();
    }
  }
  const sign = scene.add.image(AT.x, AT.y, KEY).setDepth(1).setName('theater');
  addSpot(sign, { x: AT.x, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the theater.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'theater');
    const dismiss = openPuppetTheater(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
