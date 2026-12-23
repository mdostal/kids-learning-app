import type Phaser from 'phaser';
import { openKiteWorkshop } from '../../ui/kites';
import type { Services } from '../../services';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/**
 * On Breeze Ridge, Cloud Meadow's open sky to the right: above the high kite's game and the
 * hammock, left of the rainbow kite tether, and clear of the train sign (far left) and the
 * weather conductor's sign (middle).
 */
export const KITE_SIGN = { x: 900, y: 175 } as const;

/**
 * The Kite Workshop sign (PANT-2846): a sky-blue board on a post opens the Kite & Wind-Spinner
 * Workshop over Cloud Meadow.
 */
export function addKiteSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.kite-sign',
    draw: postBoard('#c9a26b', '#e6f6ff', '#e8574c', '🪁💨'),
    at: KITE_SIGN,
    standY: 745,
    name: 'kite-workshop',
    studio: 'kites',
    open: openKiteWorkshop,
  });
}
