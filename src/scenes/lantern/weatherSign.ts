import type Phaser from 'phaser';
import { openWeatherConductor } from '../../ui/weather';
import type { Services } from '../../services';
import { addStudioSign, board, emoji, type AddSpot } from './studioSign';

/** In Cloud Meadow's open sky above the pinwheel perch, below the name plate and clear of every game's box. */
export const WEATHER_SIGN = { x: 600, y: 195 } as const;

/**
 * The Sky Deck Weather Conductor sign (PANT-2844): a little cloud-blue board floats on a
 * kite string over Cloud Meadow and opens the weather conductor over the sky deck.
 */
export function addWeatherSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.weather-sign',
    h: 104,
    draw: (g, w) => {
      // The kite string it floats on.
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, 10);
      g.stroke();
      board(g, w, 8, 92, '#eaf4ff', '#6f84b4');
      emoji(g, '🌈❄️', 58, w / 2, 56);
    },
    at: WEATHER_SIGN,
    standY: 745,
    name: 'weather-conductor',
    studio: 'weather',
    open: openWeatherConductor,
  });
}
