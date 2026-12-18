import Phaser from 'phaser';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';

export interface Spot { x: number; y: number }

/** 124 design pixels stay above 88 CSS pixels on a 1024×768 tablet. */
export const TILE = 124;

export function card(panel: Phaser.GameObjects.Container, at: Spot, key: string, selected = false) {
  const { x, y } = at;
  const scene = panel.scene;
  const g = scene.add.graphics({ x, y });
  g.fillStyle(Palette.wood).fillRoundedRect(-62, -57, TILE, TILE, 26);
  g.fillStyle(selected ? Palette.star : Palette.white).fillRoundedRect(-62, -62, TILE, TILE, 26);
  g.lineStyle(4, selected ? Palette.goldDark : Palette.potato).strokeRoundedRect(-62, -62, TILE, TILE, 26);
  const icon = scene.add.image(x, y, key);
  icon.setScale(112 / Math.max(icon.width, icon.height));
  panel.add([g, icon]);
  return g.setInteractive(new Phaser.Geom.Rectangle(-62, -62, TILE, TILE), Phaser.Geom.Rectangle.Contains);
}

/** A tap snaps automatically. Dragging anywhere into the portrait's margin works too. */
export function rackPiece(panel: Phaser.GameObjects.Container, at: Spot, key: string, selected: boolean,
  accepts: (p: Spot) => boolean, pick: () => void) {
  const tile = card(panel, at, key, selected);
  const scene = panel.scene;
  scene.input.setDraggable(tile);
  let ghost: Phaser.GameObjects.Image | undefined;
  tile.on('dragstart', () => {
    ghost = scene.add.image(at.x, at.y, key).setDisplaySize(TILE, TILE).setAlpha(0.85);
    panel.add(ghost);
  });
  tile.on('drag', (p: Phaser.Input.Pointer) => ghost?.setPosition(p.x, p.y));
  tile.on('dragend', (p: Phaser.Input.Pointer) => {
    ghost?.destroy();
    ghost = undefined;
    if (accepts(p) || Math.hypot(p.x - at.x, p.y - at.y) < TILE * 0.7) pick();
  });
}

export function demonstrate(panel: Phaser.GameObjects.Container, from: Spot, to: Spot, calm: boolean) {
  const hand = panel.scene.add.image(from.x + 16, from.y + 32, Tex.Hand).setName('tutorial').setDisplaySize(98, 68);
  panel.add(hand);
  if (!calm) panel.scene.tweens.add({
    targets: hand, x: to.x, y: to.y, duration: 1150, delay: 350, ease: 'Sine.easeInOut',
    onComplete: () => hand.destroy(),
  });
}
