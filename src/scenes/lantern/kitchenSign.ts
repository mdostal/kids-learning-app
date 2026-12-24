import type Phaser from 'phaser';
import { openKitchen } from '../../ui/kitchen';
import type { Services } from '../../services';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/**
 * The Garden Kitchen sign (PANT-2838): it hangs on the potting shed's plank wall above the
 * right-hand snowy window, clear of the greenhouse sign and the lantern, and opens the Cozy
 * Soup & Bento Lunchbox Kitchen over the shed.
 */
export function addKitchenSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.kitchen-sign',
    draw: postBoard('#7a4a2a', '#f7d9a8', '#b2392f', '🍱🍲'),
    at: { x: 770, y: 170 },
    standY: 720,
    name: 'garden-kitchen',
    studio: 'kitchen',
    open: openKitchen,
  });
}
