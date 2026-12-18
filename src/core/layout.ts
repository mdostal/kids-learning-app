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

/**
 * Always-on-screen buttons (UiScene), in design pixels. Kept clear of the walkable ground.
 *
 * Interface redo (ui-redo slice 1, .pHive/epics/ui-redo): play things top left (the
 * book carries the star jar, then the map carries the heart jar), grown-up things
 * top right on one cream corner, and nothing in between: the middle of the bar
 * belongs to an open game's name plate.
 */
export const HUD = {
  /** Sticker book button, top left. */
  book: { x: 72, y: 70 },
  /** The star jar's star, on the chip hanging from the book's lower-right corner; earned stars fly here. */
  stars: { x: 95, y: 106 },
  /** The map button, right after the book (the mockup's spacing: a 30 px gap between the hit areas). */
  map: { x: 214, y: 70 },
  /** In the hub only: the cloud button that opens the breathing buddy (CA-08). */
  breathe: { x: 470, y: 70 },
  /** The heart jar's heart, on the chip hanging from the map's lower-right corner (PANT-2640). Hidden with one jar or no hearts yet. */
  hearts: { x: 237, y: 106 },
  /** Grown-ups padlock, beside the mute button. Opens the gate, never the settings directly. */
  grownUp: { x: GAME_WIDTH - 170, y: 64 },
  mute: { x: GAME_WIDTH - 64, y: 64 },
} as const;

/** The smallest hit area for a kid's button in the top bar, in design pixels (#177). */
export const KID_HUD_TARGET = 112;

/**
 * How big each top bar button is drawn and how big its hit area is, in design
 * pixels (PANT-2661, #177). Kid buttons get at least `KID_HUD_TARGET`; the
 * grown-ups padlock stays at the plain `MIN_TOUCH_TARGET` so it doesn't invite
 * play. The star and heart jars only show (they are chips on the book and the
 * map), so they have no hit area: a tap on a chip reaches the button under it.
 */
export const HUD_SIZE = {
  book: { art: 112, hit: KID_HUD_TARGET },
  stars: { art: 34, hit: 0 },
  map: { art: 112, hit: KID_HUD_TARGET },
  hearts: { art: 34, hit: 0 },
  grownUp: { art: 64, hit: MIN_TOUCH_TARGET },
  mute: { art: 112, hit: KID_HUD_TARGET },
} as const;

export type HudButton = keyof typeof HUD_SIZE;

/** The top bar's tappable buttons (the jars are chips on them, not buttons). */
export const HUD_BUTTONS = ['book', 'map', 'grownUp', 'mute'] as const satisfies readonly HudButton[];

/**
 * The jar chips: a cream pill with the jar's picture and its count, hanging
 * from a button's lower-right corner (the mockup's `.jar`). The chip's right
 * edge is fixed `right` px past the button's middle and it grows to the left as
 * the count gets more digits, so it never reaches the next button.
 */
export const HUD_CHIP = {
  /** Which button each jar hangs on. */
  on: { stars: 'book', hearts: 'map' },
  right: 70,
  /** The chip's middle, this far below the button's middle. */
  dy: 36,
  height: 44,
  padLeft: 6,
  padRight: 12,
  gap: 2,
  font: 26,
  /** About how wide one bold digit is at `font`. */
  digit: 16,
} as const;

/** The box a jar chip covers when it shows a count of `digits` digits. */
export function hudChipBox(jar: 'stars' | 'hearts', digits: number): { left: number; right: number; top: number; bottom: number } {
  const c = HUD_CHIP;
  const on = HUD[c.on[jar]];
  const right = on.x + c.right;
  const width = c.padLeft + HUD_SIZE[jar].art + c.gap + digits * c.digit + c.padRight;
  const y = on.y + c.dy;
  return { left: right - width, right, top: y - c.height / 2, bottom: y + c.height / 2 };
}

/** The cream corner behind the grown-ups padlock and the sound button (the mockup's `.grownup-cluster`). */
export const GROWN_UP_CORNER = { left: GAME_WIDTH - 214, top: 14, right: GAME_WIDTH - 4, bottom: 114, radius: 50, alpha: 0.55 } as const;

/** The box a top bar button covers on screen: its art or its hit area, whichever is bigger. */
export function hudBox(key: HudButton): { left: number; right: number; top: number; bottom: number } {
  const half = Math.max(HUD_SIZE[key].art, HUD_SIZE[key].hit) / 2;
  const { x, y } = HUD[key];
  return { left: x - half, right: x + half, top: y - half, bottom: y + half };
}

/**
 * The guide switcher (src/scenes/lantern/walkerSwitch.ts): one medallion bottom
 * left with a gold "opens" badge, and a tray of choices that opens upward in a
 * column, `perColumn` to a column, so it never covers the market art along the
 * bottom edge or reaches the top bar.
 */
export const WALKER_SWITCH = {
  main: { x: 70, y: GAME_HEIGHT - 70, size: 96 },
  /** The gold badge on the medallion's upper-right edge. */
  badge: { dx: 34, dy: -34, radius: 16 },
  choice: 80,
  /** The first choice's middle sits this far above the medallion's middle. */
  firstDy: 108,
  step: 92,
  perColumn: 5,
} as const;

/** Where choice `i` of the guide tray sits (its middle). */
export function walkerTraySpot(i: number): { x: number; y: number } {
  const w = WALKER_SWITCH;
  const col = Math.floor(i / w.perColumn);
  const row = i % w.perColumn;
  return { x: w.main.x + col * w.step, y: w.main.y - w.firstDy - row * w.step };
}

/** Where the guide can walk (the ground), in design pixels. */
/**
 * Hub doors: the glow behind each door is this wide, and its stars (one per
 * activity, in every zone) sit this far apart, at most `perRow` to a row; more
 * rows stack upwards `rowGap` apart.
 *
 * `picture`: the place's own picture sits on the pale round window of the door
 * art (docs/art/door.svg: a circle of radius 36, its middle 92 px above the
 * door's foot), so no two doors look alike. `ring` is the disc's outline.
 */
export const HUB_DOOR = { glowWidth: 196, starGap: 46, starWidth: 40, perRow: 4, rowGap: 40, picture: { dy: 92, radius: 40, ring: 4 } } as const;

/** Where door star `i` of `total` sits, relative to the bottom row's centre. Rows fill bottom up, each one centred. */
export function doorStarAt(i: number, total: number): { dx: number; dy: number } {
  const row = Math.floor(i / HUB_DOOR.perRow);
  const inRow = Math.min(HUB_DOOR.perRow, total - row * HUB_DOOR.perRow);
  const col = i % HUB_DOOR.perRow;
  return { dx: (col - (inRow - 1) / 2) * HUB_DOOR.starGap, dy: -row * HUB_DOOR.rowGap };
}

/** Half the width of the widest row of `total` door stars. */
export function doorStarsHalfWidth(total: number): number {
  return ((Math.min(total, HUB_DOOR.perRow) - 1) / 2) * HUB_DOOR.starGap + HUB_DOOR.starWidth / 2;
}

export const WALK_AREA = { x: 80, y: 430, width: GAME_WIDTH - 160, height: 330 } as const;

/** The guide's picture (design pixels) and how far down it the feet are: what it hides when it stands still. */
export const GUIDE = { width: 140, height: 170, feet: 0.92 } as const;

/** The arrow signs on a zone's edges (bottom centre), and where the guide stands to use them. */
export const ZONE_SIGN = {
  width: 110,
  height: 150,
  next: { x: GAME_WIDTH - 70, y: 795, standAt: { x: GAME_WIDTH - 90, y: 740 } },
  back: { x: 70, y: 795, standAt: { x: 90, y: 740 } },
} as const;

/** The door home in a world's first zone (bottom centre), and where the guide stands to use it. */
export const HOME_DOOR = { x: 140, y: 620, width: 140, height: 150, standAt: { x: 170, y: 660 } } as const;

/** The activity panel (ActivityScene): drawn over a world, under the always-on HUD. */
export const ACTIVITY_PANEL = { x: 40, y: 120, width: GAME_WIDTH - 80, height: GAME_HEIGHT - 140 } as const;

/** Where activities draw their play, inside the panel and below its top bar. */
export const ACTIVITY_AREA = { left: 60, top: 230, right: GAME_WIDTH - 60, bottom: GAME_HEIGHT - 30 } as const;

/**
 * The game's name plate: its picture and name on the panel's top edge, between
 * the HUD's map button and lock, so every game says what it is (PANT-1829).
 */
export const ACTIVITY_NAME = {
  x: GAME_WIDTH / 2 + 38,
  /** In the hub (the season tree) the plate sits further right, clear of the hub's cloud button. */
  hubX: GAME_WIDTH / 2 + 150,
  /** The plate's middle. It has two lines: the name, and under it what the game asks. Its bottom edge stays above the panel's bar row. */
  y: 88,
  height: 72,
  art: 48,
  /** The radius of the game kind's badge at the picture's corner. */
  badge: 15,
  font: 26,
  askFont: 19,
  /** How far the two lines sit above and below the middle. */
  nameDy: -15,
  askDy: 17,
  maxWidth: 420,
  border: 6,
} as const;

/** The panel's top bar: replay the instruction, Easy / Hard, close. */
export const ACTIVITY_BAR = {
  guide: { x: 120, y: 178 },
  easy: { x: 230, y: 178 },
  hard: { x: 330, y: 178 },
  /** Play sits beside Hard, clear of the "how many?" note. */
  play: { x: 430, y: 178 },
  /** "?" tutorial replay button: sits on the top edge beside the name plate, clear of every y=178 game bar and the grown-up lock. */
  help: { x: 916, y: 88 },
  close: { x: GAME_WIDTH - 105, y: 178 },
} as const;

/**
 * The "how many?" note (src/scenes/activities/questionNote.ts): a card with a
 * picture of what is counted, an "is" sign and an answer box. `big` sits
 * beside the play (the counting tree, the harvest mat); `bar` is the smaller
 * one for games whose play fills the panel, in the bar row between Easy /
 * Hard and the points.
 */
export const QUESTION_NOTE = {
  big: { w: 236, h: 104, box: 80 },
  bar: { w: 220, h: 84, box: 68 },
  /** Under the game's name plate, on the same middle line. */
  barAt: { x: ACTIVITY_NAME.x, y: 184 },
  border: 6,
  /**
   * Inside the card at full size (`big`; the bar note scales these by its
   * width): the picture's middle is `pictureDx` left of the card's middle and
   * the picture is at most `picture` across; the two "is" bars start `barsDx`
   * left of the middle and are `barsW` long; the box's middle is `boxDx` right.
   */
  pictureDx: 62,
  picture: 56,
  barsDx: 28,
  barsW: 30,
  boxDx: 56,
  /** Drawn over the play (a bird flying off passes behind it), under the hint glow. */
  depth: 10,
} as const;

/**
 * Count the harvest (Kwanzaa): the mat the crops lie on, and where the number
 * cards go beside it. Three cards stand in a row; four (Hard) stand two by
 * two, because four in a row reached over the mat's edge.
 */
export const HARVEST_MAT = {
  mat: { x: 90, y: 250, w: 500, h: 520 },
  note: { x: 830, y: 315 },
  /** A card is drawn from `top` above its number down `h` (`dotsH` with the dots under the number on Easy). */
  card: { w: 120, h: 140, dotsH: 210, top: 70 },
  cardAt(i: number, n: number): { x: number; y: number } {
    if (n <= 3) return { x: 830 + (i - (n - 1) / 2) * 166, y: 500 };
    return { x: 830 + ((i % 2) - 0.5) * 164, y: 478 + Math.floor(i / 2) * 170 };
  },
} as const;
