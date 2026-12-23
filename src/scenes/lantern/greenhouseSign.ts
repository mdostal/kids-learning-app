import type Phaser from 'phaser';
import { openGreenhouse } from '../../ui/greenhouse';
import type { Services } from '../../services';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/**
 * The Sunny South Greenhouse sign (PANT-2834): it hangs on the potting shed's plank wall,
 * above the painted pots and clear of the snowy window, and opens the Garden Greenhouse &
 * Pollinator Patch over the shed.
 */
export function addGreenhouseSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.greenhouse-sign',
    draw: postBoard('#7a4a2a', '#cfe9a8', '#4f7a3a', '🌻🦋'),
    at: { x: 560, y: 170 },
    standY: 700,
    name: 'greenhouse',
    studio: 'greenhouse',
    open: openGreenhouse,
  });
}
