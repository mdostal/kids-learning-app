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

/** Always-on-screen buttons (UiScene), in design pixels. Kept clear of the walkable ground. */
export const HUD = {
  /** Sticker book button, top left. */
  book: { x: 72, y: 70 },
  /** Star counter next to it; earned stars fly here. */
  stars: { x: 168, y: 70 },
  /** Grown-ups padlock, beside the mute button. Opens the gate, never the settings directly. */
  grownUp: { x: GAME_WIDTH - 170, y: 64 },
  mute: { x: GAME_WIDTH - 64, y: 64 },
} as const;

/** Where the guide can walk (the ground), in design pixels. */
export const WALK_AREA = { x: 80, y: 430, width: GAME_WIDTH - 160, height: 330 } as const;
