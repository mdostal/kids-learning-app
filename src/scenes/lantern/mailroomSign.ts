import type Phaser from 'phaser';
import { openMailroom } from '../../ui/mailroom';
import type { Services } from '../../services';
import { addStudioSign, board, emoji, type AddSpot } from './studioSign';

/**
 * The Village Post Office sign (PANT-2848): it hangs on two ropes from the Paper Porch's top beam
 * over the right-hand window, above the mailbox and clear of the name sign and the lanterns, and
 * opens the Postcard & Wax-Seal Mailroom over the porch.
 */
export function addMailroomSign(scene: Phaser.Scene, svc: Services, addSpot: AddSpot): void {
  addStudioSign(scene, svc, addSpot, {
    key: 'lantern.mailroom-sign',
    draw: (g, w) => {
      g.strokeStyle = '#7a4a2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(36, 0);
      g.lineTo(44, 36);
      g.moveTo(134, 0);
      g.lineTo(126, 36);
      g.stroke();
      board(g, w, 34, 90, '#f7d9a8', '#b2392f');
      emoji(g, '💌📮', 56, w / 2, 81);
    },
    at: { x: 780, y: 130 },
    standX: 800,
    standY: 700,
    name: 'post-office',
    studio: 'mailroom',
    open: openMailroom,
  });
}
