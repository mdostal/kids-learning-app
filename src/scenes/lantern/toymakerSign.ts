import type Phaser from 'phaser';
import { openToymaker } from '../../ui/toymaker';
import type { Services } from '../../services';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/**
 * The Pine Woods Carpenter Shed sign (PANT-2839): it hangs in the sky gap between the pines on
 * Leafy Trail, high above the foraging basket, and opens the Wooden Toymaker & Sled-Carver Bench.
 */
export function addToymakerSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.toymaker-sign',
    draw: postBoard('#5a3a22', '#e8c48e', '#7a4a2a', '🪵🛷'),
    at: { x: 600, y: 165 },
    standY: 700,
    name: 'toymaker',
    studio: 'toymaker',
    open: openToymaker,
  });
}
