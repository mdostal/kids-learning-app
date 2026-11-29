import Phaser from 'phaser';
import { PaletteHex } from '../../core/palette';

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Big bold numbers (the only text a child sees; they are learning them). */
export function numberStyle(size: number): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color: PaletteHex.ink };
}

/** Make an invisible touch area (at least 64 px, README) that calls `fn` on tap. */
export function tapZone(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fn: (p: Phaser.Input.Pointer) => void): Phaser.GameObjects.Zone {
  const zone = scene.add.zone(x, y, Math.max(64, w), Math.max(64, h)).setInteractive({ useHandCursor: true });
  zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, fn);
  return zone;
}
