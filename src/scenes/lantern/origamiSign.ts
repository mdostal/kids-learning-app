import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openOrigami } from '../../ui/origami';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.origami-sign';
const W = 150;
const H = 120;

/**
 * The Brookside Pavilion's Folding Bench (PANT-2847): a big paper boat floats on Hop Dock's
 * open water, between the parrot's post and the balance scale and above every game's box,
 * and opens the origami bench over the dock.
 */
export function addOrigamiSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      // The ripple it floats on.
      g.fillStyle = '#bfe6ff';
      g.beginPath();
      g.ellipse(W / 2, H - 16, 68, 12, 0, 0, Math.PI * 2);
      g.fill();
      // The folded hull: a coral washi boat with a sky sail, crease lines in cream.
      g.fillStyle = '#f28b7d';
      g.strokeStyle = '#fffbee';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(12, 64);
      g.lineTo(W - 12, 64);
      g.lineTo(W - 38, H - 20);
      g.lineTo(38, H - 20);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#7cc4ef';
      g.beginPath();
      g.moveTo(W / 2, 6);
      g.lineTo(W / 2 + 40, 62);
      g.lineTo(W / 2 - 40, 62);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(W / 2, 6);
      g.lineTo(W / 2, 62);
      g.stroke();
      tex.refresh();
    }
  }
  const sign = scene.add.image(720, 170, KEY).setDepth(1).setName('origami-bench');
  addSpot(sign, { x: 720, y: 690 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the bench.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'origami');
    const dismiss = openOrigami(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
