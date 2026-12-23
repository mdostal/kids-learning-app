import type Phaser from 'phaser';
import { openBandJam } from '../../ui/bandJam';
import type { Services } from '../../services';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/**
 * The Chime Bridge Pavilion sign (PANT-2833): it stands on the far bank of the Music Pond,
 * clear of the painted xylophone, shell, frog drum and cloud, and opens the Music Box &
 * Forest Band Jam Studio over the pond.
 */
export function addBandSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.band-sign',
    draw: postBoard('#7a4a2a', '#e2ab6c', '#8a5a35', '🎶🔔'),
    at: { x: 600, y: 300 },
    standY: 700,
    name: 'band-jam',
    studio: 'band',
    open: openBandJam,
  });
}
