/** Design size: tablet landscape (about an 11" iPad in points). Phaser scales this to fit. */
export const GAME_WIDTH = 1180;
export const GAME_HEIGHT = 820;

/** Smallest touch target allowed anywhere in kid screens, in design pixels (README: at least 64 px). */
export const MIN_TOUCH_TARGET = 64;

export interface Size {
  width: number;
  height: number;
}

/** Grow a visual size so its hit area is never below the minimum touch target. */
export function touchTargetSize(visual: Size): Size {
  return {
    width: Math.max(visual.width, MIN_TOUCH_TARGET),
    height: Math.max(visual.height, MIN_TOUCH_TARGET),
  };
}

export function isTouchTargetOk(size: Size): boolean {
  return size.width >= MIN_TOUCH_TARGET && size.height >= MIN_TOUCH_TARGET;
}
