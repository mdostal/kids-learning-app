import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openBandJam } from '../../ui/bandJam';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.band-sign';
const W = 170;
const H = 130;

/**
 * The Chime Bridge Pavilion sign (PANT-2833): it stands on the far bank of the Music Pond,
 * clear of the painted xylophone, shell, frog drum and cloud, and opens the Music Box &
 * Forest Band Jam Studio over the pond.
 */
export function addBandSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#7a4a2a';
      g.fillRect(78, 90, 14, 40);
      g.fillStyle = '#e2ab6c';
      g.strokeStyle = '#8a5a35';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 5, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🎶🔔', W / 2, 54);
      tex.refresh();
    }
  }
  const sign = scene.add.image(600, 300, KEY).setDepth(1).setName('band-jam');
  addSpot(sign, { x: 600, y: 700 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the studio.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'band');
    const dismiss = openBandJam(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
