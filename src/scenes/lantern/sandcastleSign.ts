import type Phaser from 'phaser';
import type { Services } from '../../services';
import { openSandcastle } from '../../ui/sandcastle';
import { addStudioSign, postBoard, type AddSpot } from './studioSign';

/** On the Tide Pools hut's right window, clear of the net and turtle below. */
export function addSandcastleSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.sandcastle-sign',
    draw: postBoard('#a89580', '#f7dfa8', '#3e9cc4', '🏰🐚'),
    at: { x: 830, y: 240 },
    standY: 700,
    name: 'sandcastle',
    studio: 'sandcastle',
    open: openSandcastle,
  });
}
