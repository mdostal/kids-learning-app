import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openWeatherConductor } from '../../ui/weather';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.weather-sign';
const W = 170;
const H = 104;
/** In Cloud Meadow's open sky above the pinwheel perch, below the name plate and clear of every game's box. */
export const WEATHER_SIGN = { x: 600, y: 195 } as const;

/**
 * The Sky Deck Weather Conductor sign (PANT-2844): a little cloud-blue board floats on a
 * kite string over Cloud Meadow and opens the weather conductor over the sky deck.
 */
export function addWeatherSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      // The kite string it floats on.
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(W / 2, 0);
      g.lineTo(W / 2, 10);
      g.stroke();
      g.fillStyle = '#eaf4ff';
      g.strokeStyle = '#6f84b4';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(5, 8, W - 10, 92, 22);
      g.fill();
      g.stroke();
      g.font = '58px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🌈❄️', W / 2, 56);
      tex.refresh();
    }
  }
  const sign = scene.add.image(WEATHER_SIGN.x, WEATHER_SIGN.y, KEY).setDepth(1).setName('weather-conductor');
  addSpot(sign, { x: WEATHER_SIGN.x, y: 745 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the conductor.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'weather');
    const dismiss = openWeatherConductor(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
