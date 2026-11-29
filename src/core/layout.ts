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
/** Hub doors: the glow behind each door is this wide, and its row of stars sits this far apart (one star per activity). */
export const HUB_DOOR = { glowWidth: 210, starGap: 46, starWidth: 40 } as const;

export const WALK_AREA = { x: 80, y: 430, width: GAME_WIDTH - 160, height: 330 } as const;

/** The activity panel (ActivityScene): drawn over a world, under the always-on HUD. */
export const ACTIVITY_PANEL = { x: 40, y: 120, width: GAME_WIDTH - 80, height: GAME_HEIGHT - 140 } as const;

/** Where activities draw their play, inside the panel and below its top bar. */
export const ACTIVITY_AREA = { left: 60, top: 230, right: GAME_WIDTH - 60, bottom: GAME_HEIGHT - 30 } as const;

/** The panel's top bar: replay the instruction, Easy / Hard, close. */
export const ACTIVITY_BAR = {
  guide: { x: 120, y: 178 },
  easy: { x: 230, y: 178 },
  hard: { x: 330, y: 178 },
  close: { x: GAME_WIDTH - 105, y: 178 },
} as const;
