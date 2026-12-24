import type Phaser from 'phaser';
import { openPuppetTheater } from '../../ui/theater';
import type { Services } from '../../services';
import { addStudioSign, board, emoji, type AddSpot } from './studioSign';

/**
 * The Puppet Theater sign (PANT-2841): a little painted theater with velvet curtains on the
 * Reading Cabin's upper wall, above its left window, the other side from the quilt corner.
 * It opens the Shadow Puppet & Storybook Theater over the cabin.
 */
export function addTheaterSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.theater-sign',
    w: 150,
    h: 124,
    draw: (g, W, H) => {
      // A wooden frame, a gold stage, and red curtains drawn back from a bunny actor.
      board(g, W, 5, H - 10, '#8a5a2e', '#4a2e18', 18);
      g.fillStyle = '#f6e2b0';
      g.fillRect(20, 22, W - 40, H - 50);
      g.fillStyle = '#b3243b';
      g.beginPath();
      g.moveTo(20, 22);
      g.lineTo(50, 22);
      g.quadraticCurveTo(34, 60, 20, H - 28);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(W - 20, 22);
      g.lineTo(W - 50, 22);
      g.quadraticCurveTo(W - 34, 60, W - 20, H - 28);
      g.closePath();
      g.fill();
      g.fillStyle = '#e8b84a';
      g.fillRect(14, H - 30, W - 28, 12);
      emoji(g, '🐰', 44, W / 2, 62);
    },
    at: { x: 420, y: 165 },
    standY: 700,
    name: 'theater',
    studio: 'theater',
    open: openPuppetTheater,
  });
}
