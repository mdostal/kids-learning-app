import Phaser from 'phaser';
import { onPageChange, pagePoint, pageRect, pageTurn } from '../ui/stayWide';

/**
 * Phaser on a turned page (backlog t-125, src/ui/stayWide.ts). It reads its box, its canvas and every
 * finger from the browser's numbers, which count from the glass and not from the turned page. These
 * three methods are the only doors those numbers come through. On a page that is not turned, Phaser's own
 * run, unchanged.
 */
export function installTurnedInput(): void {
  const scale = Phaser.Scale.ScaleManager.prototype;
  const input = Phaser.Input.InputManager.prototype;
  const { getParentBounds, updateBounds } = scale;
  const { transformPointer } = input;

  scale.getParentBounds = function (this: Phaser.Scale.ScaleManager): boolean {
    if (pageTurn() === 0 || !this.parent) return getParentBounds.call(this);
    const box = pageRect(this.parent as HTMLElement);
    if (this.parentSize.width !== box.width || this.parentSize.height !== box.height) {
      this.parentSize.setSize(box.width, box.height);
      return true;
    }
    if (!this.canvas) return false;
    const at = pageRect(this.canvas);
    return at.x !== this.canvasBounds.x || at.y !== this.canvasBounds.y;
  };

  scale.updateBounds = function (this: Phaser.Scale.ScaleManager): void {
    if (pageTurn() === 0) return updateBounds.call(this);
    const { x, y, width, height } = pageRect(this.canvas);
    this.canvasBounds.setTo(x, y, width, height);
  };

  // The page never scrolls, so Phaser's pageX and pageY are the glass's clientX and clientY.
  input.transformPointer = function (this: Phaser.Input.InputManager, pointer, pageX, pageY, wasMove): void {
    const at = pagePoint({ clientX: pageX, clientY: pageY });
    transformPointer.call(this, pointer, at.x, at.y, wasMove);
  };
}

/** Measure the game again at once when the page turns, so no finger is read against the old box. */
export function followPage(game: Phaser.Game): void {
  onPageChange(() => {
    if (!game.canvas) return;
    game.scale.getParentBounds();
    game.scale.refresh();
  });
}
