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

/**
 * The small padlock on the speaker's lower-right corner while a grown-up has locked the sound: where its
 * middle sits from the speaker's middle, and how big it is drawn, in design pixels. It only shows; a tap
 * on it reaches the speaker under it.
 */
export const MUTE_LOCK_BADGE = { dx: 30, dy: 28, size: 44 } as const;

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

/**
 * The cocoa delivery's "put the sled back" button (founder triage t-036: "there
 * needs to be a way to stop"): a round picture button just right of the guide
 * medallion, bottom left, shown only while the guide pulls the sled.
 */
export const COCOA_STOP = { x: WALKER_SWITCH.main.x + 112, y: WALKER_SWITCH.main.y, size: 88 } as const;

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

/** The painted guide's touch box at full size (src/puppet/phaser/PuppetView.ts): as wide as this about its feet, and from `below` them up. */
export const PUPPET_TOUCH = { width: 190, height: 260, below: 10 } as const;

/** Where the guide appears after walking through an archway: at the edge it came in by. */
export const ENTER_AT = { fromLeft: { x: 170, y: 690 }, fromRight: { x: GAME_WIDTH - 170, y: 690 } } as const;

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

/**
 * The sticker book (StickerBookScene, ui-redo slice 2): a paper sheet with a
 * wooden rim under the top bar, a strip of tabs across its top (one per place,
 * then home, then the finds basket), and a two-page spread under them: the
 * open place on the left, its stickers on the right. Tests tap these spots.
 */
/** How many play pages the sticker book has (content/stickers.json `pages`; tests/unit/stickerPlay.test.ts keeps them equal). */
export const PLAY_PAGE_COUNT = 3;

export const BOOK = (() => {
  const sheet = { left: 16, top: 132, right: GAME_WIDTH - 16, bottom: GAME_HEIGHT - 14, rim: 10, radius: 34 };
  const paper = { left: sheet.left + sheet.rim, top: sheet.top + sheet.rim, right: sheet.right - sheet.rim, bottom: sheet.bottom - sheet.rim };
  // 13 tabs: the play pages' tab first, then a tab per place, then home, then the finds basket.
  const tab = { width: 84, height: 76, pitch: 86, y: paper.top + 8 + 38, count: 13 };
  const stripLeft = paper.left + (paper.right - paper.left - (tab.count * tab.pitch - (tab.pitch - tab.width))) / 2;
  const slot = (i: number) => ({ x: stripLeft + tab.width / 2 + i * tab.pitch, y: tab.y });
  const pages = { top: tab.y + tab.height / 2 + 10, bottom: paper.bottom - 14, left: paper.left + 20, right: paper.right - 20 };
  const middle = (pages.left + pages.right) / 2;
  return {
    sheet,
    paper,
    tab,
    /** The middle of tab `i` (places first, then home, then the finds basket last; the play pages' tab is before them). */
    tabAt: (i: number) => slot(i + 1),
    /** The play pages' tab: first on the strip, and first in the play pages' own column, at the same spot. */
    playTab: slot(0),
    /** Home's tab, after the places. */
    homeTab: slot(tab.count - 2),
    /** The finds basket's tab, last on the strip. */
    findsTab: slot(tab.count - 1),
    /** On the play pages, the column's "my stickers" tab (after the play tab and a tab per page). */
    mineTab: { x: slot(0).x, y: tab.y + (PLAY_PAGE_COUNT + 1) * tab.pitch },
    play: (() => {
      const column = slot(0).x;
      const page = { left: column + tab.width / 2 + 12, top: paper.top + 8, right: paper.right - 14, bottom: paper.top + 8 + 450 };
      const trayTab = { width: 76, height: 64, pitch: 82 };
      const tray = { top: page.bottom + 4 + trayTab.height + 4, bottom: paper.bottom - 8, cell: 104, sticker: 92 };
      return {
        /** The column down the left: the play pages' tab, then a tab per page, then "my stickers". */
        columnTab: (i: number) => ({ x: column, y: tab.y + i * tab.pitch }),
        /** Where stickers go (the painted page). Saved spots are 0..1 across and down it. */
        page,
        /** A placed sticker's size on the page. */
        sticker: 116,
        /** The tray of stickers along the bottom, between the sheet's lower corners (the close chevron takes one). */
        tray: { ...tray, x: { right: { left: paper.left + 6, right: paper.right - 100 }, left: { left: paper.left + 100, right: paper.right - 6 } } },
        /** The place tabs on the tray's top edge. */
        trayTab: { ...trayTab, y: page.bottom + 4 + trayTab.height / 2 },
      };
    })(),
    pages,
    left: { left: pages.left, right: middle - 8 },
    right: { left: middle + 8, right: pages.right },
    middle,
    /** Sticker cells, biggest first: a place's stickers take the biggest size whose grid fits the right page. */
    cells: [128, 112, 100, 88, 80] as const,
    /** The finds side's frame (the shelves, daily finds, critters, treasures and stories pages keep their old layout inside it). */
    finds: { left: 100, top: 116, width: 940, height: 660 },
    /** Page arrows on the finds side, on the sheet's side edges. */
    prev: { x: 84, y: 470 },
    next: { x: 1096, y: 470 },
    /** The "put it away" chevron: on the sheet's lower corner, on the child's hand side (`right` by default). */
    close: { right: { x: GAME_WIDTH - 56, y: GAME_HEIGHT - 54 }, left: { x: 56, y: GAME_HEIGHT - 54 }, size: 88 },
  } as const;
})();

/**
 * The finds basket's shelves (StickerBookScene), in px from the finds frame's left edge (BOOK.finds.left):
 * each world's sign, then a plank with that world's finds spread over it. The first and last find sit `pad`
 * in from the plank's ends, so the row is centred on its plank (the layout sweep found it 15 px right, t-016).
 */
export const FINDS_SHELF = (() => {
  const plank = { left: 130, width: BOOK.finds.width - 170 };
  const pad = 30;
  return {
    /** The middle of the world's sign. */
    sign: 70,
    plank,
    pad,
    /** The middle of find `k` of `n` on its plank. */
    itemX(k: number, n: number): number {
      if (n <= 1) return plank.left + plank.width / 2;
      return plank.left + pad + (k * (plank.width - 2 * pad)) / (n - 1);
    },
  };
})();

/** How many columns and rows of `cell` px fit the book's right page under its header. */
export function bookGrid(count: number, cell: number): { cols: number; rows: number; fits: boolean } {
  const width = BOOK.right.right - BOOK.right.left;
  const height = BOOK.pages.bottom - BOOK.pages.top - BOOK_PAGE_HEADER;
  const cols = Math.max(1, Math.floor(width / cell));
  const rows = Math.ceil(count / cols);
  return { cols, rows, fits: rows * cell <= height };
}

/** The height of a page's header (the place's sign and name on the left, the stickers' row of stars on the right). */
export const BOOK_PAGE_HEADER = 64;

/** The biggest sticker cell whose grid of `count` fits the right page. */
export function bookCell(count: number): number {
  return BOOK.cells.find((c) => bookGrid(count, c).fits) ?? BOOK.cells[BOOK.cells.length - 1];
}

/**
 * The picture map (MapScene, ui-redo slice 3): the same paper sheet as the
 * book, with the whole open land painted on it, 3 tiles wide and 4 high, with each place as a
 * 96 px pin (its signpost picture on a white disc), its name on a plate under
 * it and its stars as a star-and-number chip on its shoulder. Tests tap these spots.
 */
export const MAP_SHEET = (() => {
  const sheet = BOOK.sheet;
  const paper = BOOK.paper;
  const height = paper.bottom - paper.top;
  /** A tile's shape (1376x768, src/core/lantern/homeMap.ts HOME_MAP.image). The open land is 4x4 of them, so it has that shape too. */
  const aspect = 1376 / 768;
  const landWidth = paper.right - paper.left;
  const landHeight = Math.round(landWidth / aspect);
  const world = { x: paper.left, y: Math.round((paper.top + paper.bottom - landHeight) / 2), width: landWidth, height: landHeight };
  const classicWidth = Math.round(height * aspect);
  return {
    sheet,
    paper,
    /** The painting, whole: as wide as the paper and in its middle; the narrow strips above and below show the land beyond, pale. */
    world,
    /** The first look's drawn land: as tall as the paper, a little wider, so its sides are cropped by the paper's edge. */
    classicWorld: { x: Math.round((paper.left + paper.right - classicWidth) / 2), y: paper.top, width: classicWidth, height },
    /** A pin's radius (96 px across, at least the 64 px touch target). */
    pin: 48,
    /** The white disc the signpost picture sits on is this much smaller than the pin. */
    pictureInset: 6,
    /** The name plate under a pin: its gap below the pin, height, font and side padding. */
    caption: { gap: 6, height: 34, font: 18, pad: 12 },
    /** The stars chip on a pin's upper right shoulder: its middle relative to the pin's middle, and its height. */
    chip: { dx: 44, dy: -38, height: 36, font: 22, star: 24 },
    /** The "you are here" medallion. */
    here: { size: 64 },
    /** The "put it away" chevron, the book's spot (on the child's hand side). */
    close: BOOK.close,
  } as const;
})();

/**
 * The picture map's arrows to the next stop (ow-16, .pHive/design/picture-map-slides/brief.md): a knitted round window
 * hung from the sheet's frame, with a piece of the land over there in it and a cream arrow pointing off the sheet.
 * The box is what a finger presses. Left and right sit high because there is no other room between the pins.
 */
export const MAP_ARROW = {
  box: {
    right: { left: 1030, top: 178, right: 1166, bottom: 294 },
    left: { left: 14, top: 178, right: 150, bottom: 294 },
    up: { left: 502, top: 146, right: 618, bottom: 282 },
    down: { left: 872, top: 658, right: 988, bottom: 794 },
  },
  /** The ring picture (and the land picture in it), its size, and the middle of it, the tab, the lantern and the child's own face in the box. */
  ring: 140,
  parts: {
    right: { ring: { x: 57, y: 58 }, tab: { x: 110, y: 58 }, lantern: { x: 24, y: 92 }, child: { x: 24, y: 24 } },
    left: { ring: { x: 79, y: 58 }, tab: { x: 26, y: 58 }, lantern: { x: 112, y: 92 }, child: { x: 112, y: 24 } },
    up: { ring: { x: 58, y: 78 }, tab: { x: 58, y: 26 }, lantern: { x: 24, y: 112 }, child: { x: 92, y: 112 } },
    down: { ring: { x: 58, y: 58 }, tab: { x: 58, y: 110 }, lantern: { x: 24, y: 24 }, child: { x: 92, y: 24 } },
  },
  /** Where the cord hangs from the frame (left and right only). */
  peg: { right: { x: 1087, y: 138 }, left: { x: 93, y: 138 } },
} as const;

/** The lantern that marks today's place: on its pin (from the pin's middle), or on the arrow that leads to it. */
export const MAP_LANTERN = { pin: { dx: -26, dy: -42, r: 22, height: 34 }, arrow: { r: 24, height: 37 } } as const;

/**
 * Each place's pin on the picture map, on its landmark in the drawn land
 * (MAP_SHEET.classicWorld). `house` is the Dress-Up House on the farm, kept clear of
 * the chevron at the lower right. The first look's pins: the painted map has a pin for each
 * sign, read off the painting (src/core/lantern/mapPins.ts).
 */
export const MAP_PINS = {
  woods: { x: 584, y: 233 },
  hanukkah: { x: 590, y: 385 },
  christmas: { x: 433, y: 469 },
  kwanzaa: { x: 747, y: 469 },
  calm: { x: 191, y: 284 },
  writing: { x: 253, y: 491 },
  letters: { x: 197, y: 671 },
  numbers: { x: 528, y: 660 },
  maker: { x: 742, y: 654 },
  shore: { x: 1000, y: 447 },
  house: { x: 974, y: 640 },
} as const;

export type MapPinId = keyof typeof MAP_PINS;

/**
 * How many lines a room tab's name takes when wrapped to `width` at bold 18 px
 * (about 10.5 px a character), or Infinity when one word is wider than the tab.
 */
export function roomLabelLines(name: string, width: number): number {
  const fit = Math.floor(width / 10.5);
  let lines = 1;
  let used = 0;
  for (const word of name.split(/\s+/)) {
    if (word.length > fit) return Number.POSITIVE_INFINITY;
    const need = used === 0 ? word.length : used + 1 + word.length;
    if (need > fit) {
      lines += 1;
      used = word.length;
    } else used = need;
  }
  return lines;
}

/** Where a pin ends at the bottom: the foot of its name plate, with the plate's shadow. */
export function mapPinBottom(pin: { y: number }): number {
  const c = MAP_SHEET.caption;
  return pin.y + MAP_SHEET.pin + c.gap + c.height + 3;
}

/** A pin's name plate box for a name `chars` long (about 10.5 px a character in bold 18 px). */
export function mapCaptionBox(pin: { x: number; y: number }, chars: number): { left: number; right: number; top: number; bottom: number } {
  const c = MAP_SHEET.caption;
  const half = (Math.ceil(chars * 10.5) + c.pad * 2) / 2;
  const top = pin.y + MAP_SHEET.pin + c.gap;
  return { left: pin.x - half, right: pin.x + half, top, bottom: top + c.height };
}

/** A pin's stars chip box for a count of `digits` digits. */
export function mapChipBox(pin: { x: number; y: number }, digits: number): { left: number; right: number; top: number; bottom: number } {
  const c = MAP_SHEET.chip;
  const width = 8 + c.star + 4 + digits * 14 + 10;
  const x = pin.x + c.dx;
  const y = pin.y + c.dy;
  return { left: x - width / 2, right: x + width / 2, top: y - c.height / 2, bottom: y + c.height / 2 };
}

/**
 * The place card (ui-redo slice 3): a sheet that rises from the bottom of
 * the map when a pin is tapped. The top of the map stays in view above it (a
 * tap there puts the card away). On the left, the room's picture with the
 * place's sign and one round green "go there" button (the sign card's play button); on the right, the place's
 * rooms as a row of picture tabs, and the open room's games as two columns
 * of tiles. Each tile plays its game when tapped; its hear-the-name button
 * is a separate 72 px target with a 12 px gap. The column on the child's
 * hand side is kept free for the chevron.
 */
export const PLACE_CARD = {
  top: 250,
  pad: 16,
  panelWidth: 260,
  gap: 16,
  room: { maxWidth: 140, height: 88, gap: 12, picture: 52, pictureSmall: 34, font: 18 },
  tile: { height: 120, gapX: 16, gapY: 12, picture: 96, pad: 12, font: 20 },
  hear: { size: 72, gap: 12 },
  /** The round green go button, in the bottom middle of the room's picture: this far across (the sign card's is 164; that would hide half of this picture). */
  go: { size: 124 },
  sign: 96,
  /** The cream band across the top of the room's picture (the place's sign, name and skill): this far in from the picture's edge, this tall. */
  band: { inset: 8, height: 104 },
  /**
   * A studio of the room (the train table, the band jam: src/core/lantern/studioList.ts), as a tile on the
   * room's picture between the band and the go button: this big (a game's tile is as tall), this far apart,
   * and at most this many (two rows of two).
   */
  studio: { size: 120, gap: 6, max: 4 },
} as const;

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where everything on the place card goes for a child's hand, `rooms` room tabs, `games` tiles and `studios` studio tiles. */
export function placeCardLayout(hand: 'left' | 'right', rooms: number, games: number, studios = 0) {
  const C = PLACE_CARD;
  const paper = BOOK.paper;
  const close = BOOK.close[hand];
  const closeEdge = BOOK.close.size / 2 + 12;
  const card: Box = { left: paper.left, top: C.top, right: paper.right, bottom: paper.bottom };
  const inner: Box = {
    left: hand === 'left' ? close.x + closeEdge : card.left + C.pad,
    right: hand === 'right' ? close.x - closeEdge : card.right - C.pad,
    top: card.top + 14,
    bottom: card.bottom - 14,
  };
  const panel: Box = { left: inner.left, top: inner.top, right: inner.left + C.panelWidth, bottom: inner.bottom };
  const goMid = (panel.left + panel.right) / 2;
  const go: Box = { left: goMid - C.go.size / 2, right: goMid + C.go.size / 2, bottom: panel.bottom - 16, top: panel.bottom - 16 - C.go.size };
  const area = { left: panel.right + C.gap, right: inner.right };
  const roomWidth = Math.min(C.room.maxWidth, (area.right - area.left - C.room.gap * Math.max(0, rooms - 1)) / Math.max(1, rooms));
  const roomBoxes: Box[] =
    rooms > 1
      ? Array.from({ length: rooms }, (_, i) => {
          const left = area.left + i * (roomWidth + C.room.gap);
          return { left, right: left + roomWidth, top: inner.top, bottom: inner.top + C.room.height };
        })
      : [];
  const tilesTop = roomBoxes.length ? inner.top + C.room.height + 14 : inner.top;
  const tileWidth = (area.right - area.left - C.tile.gapX) / 2;
  const tiles = Array.from({ length: games }, (_, i) => {
    const left = area.left + (i % 2) * (tileWidth + C.tile.gapX);
    const top = tilesTop + Math.floor(i / 2) * (C.tile.height + C.tile.gapY);
    const tile: Box = { left, right: left + tileWidth, top, bottom: top + C.tile.height };
    const hx = tile.right - C.tile.pad / 2 - C.hear.size / 2;
    const hy = (tile.top + tile.bottom) / 2;
    const hear: Box = { left: hx - C.hear.size / 2, right: hx + C.hear.size / 2, top: hy - C.hear.size / 2, bottom: hy + C.hear.size / 2 };
    const play: Box = { left: tile.left, right: hear.left - C.hear.gap, top: tile.top, bottom: tile.bottom };
    return { tile, play, hear };
  });
  return { card, inner, panel, go, rooms: roomBoxes, tiles, close, area, studios: placeCardStudios(panel, go, studios) };
}

/**
 * The studio tiles on the room's picture: in the room left between the cream band and the go button,
 * one row for one or two, two rows for three or four, each row centred.
 */
function placeCardStudios(panel: Box, go: Box, count: number): Box[] {
  const { size, gap, max } = PLACE_CARD.studio;
  const n = Math.min(Math.max(0, count), max);
  if (!n) return [];
  const top = panel.top + PLACE_CARD.band.inset + PLACE_CARD.band.height + gap;
  const bottom = go.top - gap;
  const rows = n > 2 ? 2 : 1;
  const firstRow = Math.ceil(n / rows);
  const midX = (panel.left + panel.right) / 2;
  const rowsTop = (top + bottom) / 2 - (rows * size + (rows - 1) * gap) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = i < firstRow ? 0 : 1;
    const inRow = row === 0 ? firstRow : n - firstRow;
    const col = row === 0 ? i : i - firstRow;
    const left = midX - (inRow * size + (inRow - 1) * gap) / 2 + col * (size + gap);
    const y = rowsTop + row * (size + gap);
    return { left, right: left + size, top: y, bottom: y + size };
  });
}

/** The middle of a box. */
export function boxMiddle(b: Box): { x: number; y: number } {
  return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

/**
 * Today's path's lantern (ui-redo slices 3 and 4): a gold pill at the bottom
 * right of the home map with a lantern and one stone per step of today's
 * path, the done ones lit. It opens today's path. Its whole pill is the hit area.
 */
export const PATH_LANTERN = {
  x: GAME_WIDTH - 142,
  y: GAME_HEIGHT - 66,
  width: 248,
  height: 96,
  /** The stones: this big, at most `pitch` apart, between `from` and `to` (relative to the pill's middle). */
  stone: { r: 13, pitch: 36, from: -42, to: 96 },
  lantern: { dx: -88 },
} as const;

/** Where stone `i` of `goal` sits on the lantern pill (x relative to its middle): spread over the room, at most `pitch` apart. */
export function pathStoneX(i: number, goal: number): number {
  const S = PATH_LANTERN.stone;
  const pitch = goal > 1 ? Math.min(S.pitch, (S.to - S.from) / (goal - 1)) : 0;
  return S.from + i * pitch;
}

/**
 * The reading path board (epic reading-path, design section 2): the Sound Bench's first screen. A ribbon of
 * the 5 stages near the top (each segment fills with its own stones at 2 stars), then 7 stones on a gentle
 * wave, left to right: 2 before the glowing one, the glowing one, and 4 after. Each stone has 3 star slots
 * under it. Stones are 124 px across, above the Reading Cabin's 96 px band, and everything sits inside
 * ACTIVITY_AREA (tests/unit/readingPathLayout.test.ts).
 */
export const PATH_BOARD = {
  ribbon: { left: 150, right: GAME_WIDTH - 150, y: 300, height: 40, gap: 12 },
  stone: { radius: 62 },
  /** Star slots: centred under the stone, `gap` apart, each about `size` px across. */
  stars: { dy: 94, gap: 38, size: 34 },
  stones: [
    { x: 180, y: 470 },
    { x: 317, y: 550 },
    { x: 454, y: 470 },
    { x: 590, y: 550 },
    { x: 726, y: 470 },
    { x: 863, y: 550 },
    { x: 1000, y: 470 },
  ],
} as const;

/** Where star slot `k` (0 to 2) of the stone at `at` sits. */
export function pathStarAt(at: { x: number; y: number }, k: number): { x: number; y: number } {
  return { x: at.x + (k - 1) * PATH_BOARD.stars.gap, y: at.y + PATH_BOARD.stars.dy };
}
