/**
 * Cloud Meadow's picture book (CA-01): 20 coloring pages in the paint
 * engine's page format (src/core/activities/paint.ts), drawn from simple
 * shapes. Coordinates are page pixels on a PAGE.w x PAGE.h sheet; the view
 * places the sheet on screen. Parts are back to front (later parts win a tap).
 *
 * The level data (content/calm/levels.json) says which pages each level has:
 * L1 big parts (a band A finger, 96 px), L2 medium (80 px), L3 detailed
 * pages (64 px). A unit test checks every part against its level's size.
 */

import { starPoints, type PaintRegion } from '../paint';
import type { Crayon } from '../coloring';

export const PAGE = { w: 600, h: 500 } as const;

/** Cloud Meadow's crayon box: ten colors. */
export type PaintColor = Crayon | 'pink';
export const PAINT_COLORS: readonly PaintColor[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown', 'black', 'white'];

export type PageRegion = PaintRegion<PaintColor>;

export interface CalmPage {
  id: string;
  /** What it is, for the grown-up's My pictures list. */
  name: string;
  regions: readonly PageRegion[];
}

type At = { x: number; y: number };
const rect = (id: string, x: number, y: number, w: number, h: number, point?: At): PageRegion => ({ id, shape: { kind: 'rect', x, y, w, h }, point });
const circ = (id: string, cx: number, cy: number, r: number, point?: At): PageRegion => ({ id, shape: { kind: 'circle', cx, cy, r }, point });
const poly = (id: string, points: number[], point?: At): PageRegion => ({ id, shape: { kind: 'poly', points }, point });
const preset = (r: PageRegion, c: PaintColor): PageRegion => ({ ...r, preset: c });
/** The sky behind a picture: the whole sheet, tapped in its top-left corner. */
const sky = (point: At = { x: 40, y: 40 }): PageRegion => rect('sky', 0, 0, PAGE.w, PAGE.h, point);
/** Ground along the bottom of the sheet from y. */
const ground = (y: number, point: At = { x: 40, y: (y + PAGE.h) / 2 }): PageRegion => rect('ground', 0, y, PAGE.w, PAGE.h - y, point);

export const CALM_PAGES: readonly CalmPage[] = [
  // ---- L1: big parts.
  {
    id: 'balloon',
    name: 'Balloon',
    regions: [sky(), circ('cloud', 500, 100, 60), poly('strings', [240, 290, 360, 290, 330, 390, 270, 390], { x: 300, y: 330 }), circ('balloon', 300, 170, 130), rect('basket', 245, 380, 110, 100)],
  },
  {
    id: 'fish',
    name: 'Fish',
    regions: [sky({ x: 40, y: 460 }), poly('tail', [380, 250, 560, 110, 560, 390], { x: 500, y: 250 }), circ('body', 250, 250, 150), preset(circ('eye', 180, 220, 18), 'black'), circ('bubble', 70, 80, 50)],
  },
  {
    id: 'house',
    name: 'House',
    regions: [sky(), ground(400), circ('sun', 520, 80, 60), rect('wall', 150, 220, 300, 250, { x: 200, y: 300 }), poly('roof', [120, 230, 300, 60, 480, 230]), rect('door', 255, 330, 100, 140)],
  },
  {
    id: 'apple',
    name: 'Apple',
    regions: [sky(), preset(rect('stem', 290, 70, 20, 60), 'brown'), circ('apple', 300, 300, 180), poly('leaf', [320, 120, 460, 20, 450, 140], { x: 420, y: 100 })],
  },
  {
    id: 'boat',
    name: 'Sailboat',
    regions: [sky(), rect('sea', 0, 360, PAGE.w, 140, { x: 40, y: 440 }), poly('sail-back', [290, 100, 290, 320, 130, 320], { x: 240, y: 270 }), poly('sail', [310, 50, 310, 320, 490, 320], { x: 360, y: 260 }), poly('hull', [90, 330, 510, 330, 430, 450, 170, 450])],
  },
  {
    id: 'caterpillar',
    name: 'Caterpillar',
    regions: [sky(), ground(400), circ('body-1', 110, 330, 62), circ('body-2', 220, 300, 62, { x: 220, y: 280 }), circ('body-3', 330, 330, 62, { x: 335, y: 350 }), circ('head', 460, 270, 75)],
  },
  {
    id: 'cloud-sun',
    name: 'Sun and cloud',
    regions: [sky({ x: 40, y: 460 }), poly('rays', starPoints(380, 190, 190, 120), { x: 380, y: 30 }), circ('sun', 380, 190, 110), circ('cloud', 190, 340, 100), circ('cloud-2', 330, 380, 80, { x: 360, y: 420 })],
  },

  // ---- L2: medium parts.
  {
    id: 'flower',
    name: 'Flower',
    regions: [
      sky(),
      ground(420),
      rect('stem', 260, 250, 80, 200, { x: 300, y: 380 }),
      poly('leaf', [300, 400, 440, 300, 470, 380], { x: 420, y: 360 }),
      circ('petal-1', 300, 80, 55),
      circ('petal-2', 405, 156, 55),
      circ('petal-3', 365, 280, 55, { x: 380, y: 300 }),
      circ('petal-4', 235, 280, 55, { x: 220, y: 300 }),
      circ('petal-5', 195, 156, 55),
      circ('middle', 300, 190, 60),
    ],
  },
  {
    id: 'car',
    name: 'Car',
    regions: [
      sky(),
      ground(400),
      poly('top', [170, 140, 400, 140, 460, 240, 120, 240], { x: 160, y: 220 }),
      rect('window', 200, 160, 90, 80),
      rect('window-2', 300, 160, 90, 80),
      rect('body', 60, 240, 480, 120, { x: 300, y: 270 }),
      circ('wheel', 160, 370, 55),
      circ('wheel-2', 440, 370, 55),
      rect('light', 460, 260, 80, 80),
    ],
  },
  {
    id: 'rocket',
    name: 'Rocket',
    regions: [
      sky(),
      poly('fin', [200, 300, 240, 300, 240, 440, 140, 440], { x: 200, y: 410 }),
      poly('fin-2', [360, 300, 400, 300, 460, 440, 360, 440], { x: 400, y: 410 }),
      poly('flame', [240, 420, 360, 420, 300, 500], { x: 300, y: 462 }),
      rect('body', 220, 140, 160, 300, { x: 300, y: 380 }),
      poly('nose', [220, 150, 300, 20, 380, 150]),
      circ('window', 300, 230, 50),
      poly('star', starPoints(500, 120, 70, 30)),
      poly('star-2', starPoints(90, 160, 60, 26)),
    ],
  },
  {
    id: 'turtle',
    name: 'Turtle',
    regions: [
      sky(),
      ground(380),
      circ('head', 500, 280, 55),
      rect('leg', 150, 330, 80, 100),
      rect('leg-2', 350, 330, 80, 100),
      poly('shell', [100, 340, 160, 200, 290, 150, 420, 200, 480, 340], { x: 160, y: 300 }),
      poly('spot', [230, 260, 290, 210, 350, 260, 320, 320, 260, 320], { x: 290, y: 270 }),
      circ('sun', 80, 80, 50),
    ],
  },
  {
    id: 'train',
    name: 'Train',
    regions: [
      sky(),
      ground(420),
      rect('cab', 330, 140, 170, 220, { x: 360, y: 320 }),
      rect('window', 370, 170, 90, 90),
      rect('boiler', 90, 220, 240, 140),
      rect('chimney', 120, 120, 80, 100),
      circ('smoke', 160, 60, 45),
      circ('wheel', 170, 380, 50),
      circ('wheel-2', 290, 380, 50),
      circ('wheel-3', 430, 380, 50),
    ],
  },
  {
    id: 'snail',
    name: 'Snail',
    regions: [
      sky(),
      ground(400),
      poly('foot', [60, 400, 520, 400, 560, 320, 480, 320, 460, 360, 80, 360], { x: 300, y: 385 }),
      circ('shell', 250, 250, 130, { x: 160, y: 250 }),
      circ('swirl', 260, 250, 55),
      rect('neck', 450, 220, 80, 140, { x: 490, y: 300 }),
      circ('head', 480, 200, 45),
      poly('leaf', [40, 120, 160, 40, 180, 140], { x: 130, y: 100 }),
    ],
  },
  {
    id: 'owl',
    name: 'Owl',
    regions: [
      sky(),
      rect('branch', 0, 420, PAGE.w, 80, { x: 40, y: 465 }),
      poly('ear', [160, 160, 180, 40, 260, 120], { x: 190, y: 110 }),
      poly('ear-2', [440, 160, 420, 40, 340, 120], { x: 410, y: 110 }),
      circ('body', 300, 290, 170, { x: 180, y: 330 }),
      circ('eye', 230, 220, 55),
      circ('eye-2', 370, 220, 55),
      poly('beak', [260, 290, 340, 290, 300, 370], { x: 300, y: 315 }),
      poly('belly', [210, 360, 390, 360, 360, 440, 240, 440], { x: 300, y: 395 }),
    ],
  },

  // ---- L3: detailed pages.
  {
    id: 'butterfly',
    name: 'Butterfly',
    regions: [
      sky(),
      circ('wing', 170, 160, 120, { x: 110, y: 120 }),
      circ('wing-2', 430, 160, 120, { x: 490, y: 120 }),
      circ('wing-3', 190, 350, 90, { x: 150, y: 380 }),
      circ('wing-4', 410, 350, 90, { x: 450, y: 380 }),
      circ('dot', 170, 160, 40),
      circ('dot-2', 430, 160, 40),
      circ('dot-3', 190, 350, 34),
      circ('dot-4', 410, 350, 34),
      rect('body', 268, 120, 64, 320, { x: 300, y: 300 }),
      circ('head', 300, 90, 40),
      circ('flower', 540, 450, 40),
    ],
  },
  {
    id: 'castle',
    name: 'Castle',
    regions: [
      sky(),
      ground(430),
      rect('wall', 140, 200, 320, 240, { x: 200, y: 360 }),
      rect('tower', 60, 140, 100, 300, { x: 110, y: 300 }),
      rect('tower-2', 440, 140, 100, 300, { x: 490, y: 300 }),
      poly('roof', [50, 150, 110, 40, 170, 150], { x: 110, y: 120 }),
      poly('roof-2', [430, 150, 490, 40, 550, 150], { x: 490, y: 120 }),
      rect('door', 250, 330, 100, 110),
      rect('window', 190, 240, 70, 70),
      rect('window-2', 340, 240, 70, 70),
      poly('flag', [300, 50, 390, 85, 300, 120], { x: 325, y: 85 }),
      preset(rect('pole', 290, 60, 10, 140), 'brown'),
    ],
  },
  {
    id: 'robot',
    name: 'Robot',
    regions: [
      sky(),
      rect('head', 200, 50, 200, 140, { x: 300, y: 170 }),
      circ('eye', 255, 110, 34),
      circ('eye-2', 345, 110, 34),
      rect('body', 170, 200, 260, 190, { x: 210, y: 360 }),
      rect('panel', 230, 230, 140, 90),
      circ('button', 260, 355, 32),
      circ('button-2', 340, 355, 32),
      rect('arm', 80, 220, 80, 150),
      rect('arm-2', 440, 220, 80, 150),
      rect('leg', 200, 390, 80, 100),
      rect('leg-2', 320, 390, 80, 100),
    ],
  },
  {
    id: 'bus',
    name: 'Bus',
    regions: [
      sky(),
      ground(420),
      rect('body', 40, 160, 520, 220, { x: 530, y: 300 }),
      rect('window', 70, 190, 90, 80),
      rect('window-2', 180, 190, 90, 80),
      rect('window-3', 290, 190, 90, 80),
      rect('door', 410, 190, 90, 170),
      rect('stripe', 40, 280, 360, 70, { x: 220, y: 315 }),
      circ('wheel', 150, 390, 50),
      circ('wheel-2', 430, 390, 50),
      circ('sun', 530, 70, 50),
    ],
  },
  {
    id: 'garden',
    name: 'Letter Garden',
    regions: [
      sky(),
      ground(380),
      circ('sun', 520, 80, 60),
      circ('cloud', 140, 80, 60),
      rect('trunk', 65, 230, 70, 160, { x: 100, y: 330 }),
      circ('treetop', 100, 180, 90),
      rect('stem', 260, 260, 70, 160, { x: 295, y: 400 }),
      circ('petal', 295, 200, 70, { x: 295, y: 145 }),
      circ('middle', 295, 210, 36),
      rect('stem-2', 430, 290, 70, 130, { x: 465, y: 410 }),
      circ('petal-2', 465, 250, 60, { x: 465, y: 205 }),
      circ('middle-2', 465, 255, 33),
      poly('bush', [170, 450, 220, 370, 270, 450], { x: 220, y: 425 }),
    ],
  },
  {
    id: 'beach',
    name: 'Counting Cove',
    regions: [
      sky(),
      rect('sea', 0, 220, PAGE.w, 120, { x: 40, y: 280 }),
      rect('sand', 0, 340, PAGE.w, 160, { x: 40, y: 470 }),
      circ('sun', 500, 90, 60),
      poly('sail', [200, 80, 200, 200, 290, 200], { x: 225, y: 175 }),
      poly('hull', [140, 200, 320, 200, 290, 270, 170, 270], { x: 230, y: 235 }),
      circ('crab', 140, 400, 50),
      poly('shell', [380, 450, 430, 380, 480, 450], { x: 430, y: 430 }),
      circ('ball', 300, 400, 45),
      poly('star', starPoints(520, 420, 55, 25)),
      poly('wave', [0, 340, 150, 270, 300, 340], { x: 150, y: 320 }),
      poly('wave-2', [300, 340, 450, 270, 600, 340], { x: 450, y: 320 }),
    ],
  },
];

export function findPage(id: string): CalmPage {
  const p = CALM_PAGES.find((x) => x.id === id);
  if (!p) throw new Error(`No coloring page "${id}"`);
  return p;
}
