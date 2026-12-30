import { guideScale } from '../lantern/guidePortrait';
import Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import type { Find } from '../../core/activities/finds/collect';
import { dailyRng, FIELD_START, FINDS_FIELD, type FieldPoint } from '../../core/activities/finds/daily';
import {
  LANDMARK_SPOTS,
  MOUND_SIZE,
  LANDMARKS,
  letterLeafSetup,
  MAP_PLACES,
  RHYME_WORDS,
  rhymeSetup,
  ScavengerHunt,
  SEASON_THINGS,
  seasonSetup,
  shapeWalkSetup,
  SHAPE_THINGS,
  SOUND_WORDS,
  soundHuntSetup,
  TreasureHunt,
  type HuntPlace,
  type MapPlace,
  type RhymeKind,
  type Season,
  type WalkShape,
} from '../../core/activities/finds/walks';
import { shelfItem } from '../../core/finds';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { CollectView, fit, type Rect } from './CollectView';
import { tapZone } from './common';
import { artImage } from './FindsViews';
import { drawLetter } from './letters/draw';
import { addPicture, nameLine, sayThenRun, soundLine, spelledLines, wordLine } from './letters/kit';
import { COLOR } from './shapes';
import { drawLeaf, family } from './WoodsShoreViews';
import { notAnAnswer } from './cueMarks';

/*
 * The learning walks (plan 5.4, CO-09, CO-14 to CO-17, CO-19 and CO-20, story
 * K15). Five are the walk-and-collect engine with their own items, bins and
 * lines; the scavenger list and the treasure map walk between places, so they
 * have their own small views here. The rules are in src/core/activities/finds/walks.ts.
 */

const INK = Palette.ink;
const STROKE = 5;

/** The middle of a card. */
const mid = (r: Rect): FieldPoint => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** A big basket card picture with something above it (a word picture, a letter). */
function basketWithTop(s: ActivityScene, r: Rect): { top: FieldPoint; size: number } {
  artImage(s, Tex.LeafBasket, { ...r, y: r.y + r.h * 0.45, h: r.h * 0.55 }, 0.9);
  return { top: { x: r.x + r.w / 2, y: r.y + r.h * 0.25 }, size: Math.min(r.w * 0.55, r.h * 0.42) };
}

// CO-09 Letter leaves ------------------------------------------------------

/** A leaf with a lowercase letter on it. */
function letterLeaf(s: ActivityScene, letter: string, size: number): Phaser.GameObjects.Graphics {
  const fill = letter.charCodeAt(0) % 2 ? COLOR.green : COLOR.orange;
  const g = drawLeaf(s.add.graphics(), 'round', fill, size);
  // A pale middle so the letter reads on either color.
  g.fillStyle(Palette.cream, 1).fillCircle(0, -size * 0.06, size * 0.26);
  drawLetter(g, letter, 0, -size * 0.06, size / 210);
  return g;
}

export function letterLeavesView(s: ActivityScene): CollectView<string> {
  const setup = letterLeafSetup(s.level, s.rng);
  const word = setup.word;
  const n = setup.bins.length;
  const slotGap = (r: Rect) => Math.min(56, (r.w - 30) / n);
  const slotY = (r: Rect) => r.y + r.h - 80;
  let picArea: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let mystery: Phaser.GameObjects.GameObject | null = null;
  return new CollectView(s, {
    setup,
    ground: Palette.grass,
    patch: Palette.grassDark,
    item: (kind, _look, size) => [letterLeaf(s, kind, size)],
    shared: true,
    slots: (_i, r) => Array.from({ length: n }, (_, k) => ({ x: r.x + r.w / 2 + (k - (n - 1) / 2) * slotGap(r), y: slotY(r) })),
    slotSize: 52,
    slotDots: false,
    binArt: (_i, r) => {
      // The sign: the word's picture (L3: a question mark until the word is spelled), then a line for each letter.
      picArea = { x: r.x + 20, y: r.y + 24, w: r.w - 40, h: r.h - 160 };
      const c = mid(picArea);
      if (setup.picture) addPicture(s, word.picture, c.x, c.y, picArea.w, picArea.h);
      else {
        const g = s.add.graphics();
        g.fillStyle(Palette.cream, 1).fillCircle(c.x, c.y, 70).lineStyle(STROKE, INK, 0.5).strokeCircle(c.x, c.y, 70);
        // A question mark drawn in code (the letter set has no '?'): a hook, a stem and a dot.
        g.lineStyle(14, Palette.woodDark, 1).beginPath();
        g.arc(c.x, c.y - 18, 22, Math.PI * 1.05, Math.PI * 2.45, false);
        g.strokePath();
        g.lineBetween(c.x, c.y + 4, c.x, c.y + 18);
        g.fillStyle(Palette.woodDark, 1).fillCircle(c.x, c.y + 40, 8);
        mystery = g;
      }
      const g = s.add.graphics().lineStyle(6, INK, 0.7);
      for (let k = 0; k < n; k++) {
        const x = r.x + r.w / 2 + (k - (n - 1) / 2) * slotGap(r);
        g.lineBetween(x - slotGap(r) * 0.4, slotY(r) + 36, x + slotGap(r) * 0.4, slotY(r) + 36);
      }
    },
    intro: [line('woods.letter-leaves.intro')],
    ask: (i) => (i === 0 ? [line('woods.letter-leaves.spell'), wordLine(word.word)] : []),
    hint: (f, want) => [line('woods.letter-leaves.again'), soundLine(want ?? f.kind)],
    afterRight: (f) => [nameLine(f.kind)],
    done: line('woods.letter-leaves.done'),
    shelf: (f) => shelfItem('letter-leaves', f.kind, f.look),
    // The word is spelled: the picture shows (L3), and Nubbin reads it out letter by letter.
    finale: (finish) => {
      if (mystery) {
        (mystery as Phaser.GameObjects.Graphics).destroy();
        const c = mid(picArea);
        const pic = addPicture(s, word.picture, c.x, c.y, picArea.w, picArea.h);
        s.pop(pic);
      }
      sayThenRun(s, spelledLines(word.word), finish);
    },
  });
}

// CO-14 Shape walk -----------------------------------------------------------

/** One of the everyday shaped things, centred on (0, 0), about `size` across. */
export function drawShapeThing(g: Phaser.GameObjects.Graphics, thing: string, size: number): Phaser.GameObjects.Graphics {
  const s = size;
  const w = Math.max(3, Math.round(s / 22));
  const poly = (fill: number, pts: [number, number][]) => {
    const v = pts.map(([x, y]) => ({ x: x * s, y: y * s }));
    g.fillStyle(fill, 1).lineStyle(w, INK, 1).fillPoints(v, true).strokePoints(v, true);
  };
  const box = (fill: number, x: number, y: number, bw: number, bh: number) => {
    g.fillStyle(fill, 1).lineStyle(w, INK, 1).fillRect(x * s, y * s, bw * s, bh * s).strokeRect(x * s, y * s, bw * s, bh * s);
  };
  const r = s * 0.42;
  switch (thing) {
    case 'wheel':
      g.fillStyle(Palette.candleBlack, 1).lineStyle(w, INK, 1).fillCircle(0, 0, r).strokeCircle(0, 0, r);
      g.fillStyle(Palette.silver, 1).fillCircle(0, 0, r * 0.62);
      g.lineStyle(w, INK, 0.8);
      for (let k = 0; k < 6; k++) g.lineBetween(0, 0, Math.cos((k * Math.PI) / 3) * r * 0.62, Math.sin((k * Math.PI) / 3) * r * 0.62);
      g.fillStyle(INK, 1).fillCircle(0, 0, r * 0.12);
      break;
    case 'clock':
      g.fillStyle(Palette.white, 1).lineStyle(w * 1.4, Palette.berry, 1).fillCircle(0, 0, r).strokeCircle(0, 0, r);
      g.fillStyle(INK, 1);
      for (let k = 0; k < 12; k++) g.fillCircle(Math.cos((k * Math.PI) / 6) * r * 0.8, Math.sin((k * Math.PI) / 6) * r * 0.8, w * 0.5);
      g.lineStyle(w, INK, 1).lineBetween(0, 0, 0, -r * 0.6).lineBetween(0, 0, r * 0.42, 0);
      break;
    case 'cookie':
      g.fillStyle(Palette.latke, 1).lineStyle(w, INK, 1).fillCircle(0, 0, r).strokeCircle(0, 0, r);
      g.fillStyle(Palette.woodDark, 1);
      for (const [x, y] of [
        [-0.18, -0.16],
        [0.14, -0.2],
        [0.2, 0.1],
        [-0.12, 0.18],
        [0.0, 0.0],
      ])
        g.fillCircle(x * s, y * s, s * 0.045);
      break;
    case 'window':
      box(Palette.skyHigh, -0.4, -0.4, 0.8, 0.8);
      g.lineStyle(w * 1.4, Palette.wood, 1).lineBetween(0, -s * 0.4, 0, s * 0.4).lineBetween(-s * 0.4, 0, s * 0.4, 0);
      g.lineStyle(w, INK, 1).strokeRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
      break;
    case 'crate':
      box(Palette.wood, -0.4, -0.4, 0.8, 0.8);
      g.lineStyle(w, Palette.woodDark, 1).lineBetween(-s * 0.4, -s * 0.4, s * 0.4, s * 0.4).lineBetween(-s * 0.4, s * 0.13, s * 0.4, s * 0.13).lineBetween(-s * 0.4, -s * 0.13, s * 0.4, -s * 0.13);
      g.lineStyle(w, INK, 1).strokeRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
      break;
    case 'cracker':
      box(Palette.sun, -0.38, -0.38, 0.76, 0.76);
      g.fillStyle(Palette.sunDark, 1);
      for (const x of [-0.2, 0, 0.2]) for (const y of [-0.2, 0, 0.2]) g.fillCircle(x * s, y * s, s * 0.035);
      break;
    case 'tent':
      poly(Palette.coral, [
        [0, -0.42],
        [0.46, 0.38],
        [-0.46, 0.38],
      ]);
      poly(Palette.woodDark, [
        [0, -0.05],
        [0.14, 0.38],
        [-0.14, 0.38],
      ]);
      break;
    case 'slice':
      poly(Palette.sun, [
        [0, 0.44],
        [0.4, -0.36],
        [-0.4, -0.36],
      ]);
      g.fillStyle(Palette.wood, 1).lineStyle(w, INK, 1).fillRect(-s * 0.42, -s * 0.44, s * 0.84, s * 0.1).strokeRect(-s * 0.42, -s * 0.44, s * 0.84, s * 0.1);
      g.fillStyle(Palette.berry, 1);
      for (const [x, y] of [
        [-0.14, -0.2],
        [0.14, -0.18],
        [0.0, 0.08],
      ])
        g.fillCircle(x * s, y * s, s * 0.06);
      break;
    case 'pennant':
      box(Palette.wood, -0.4, -0.46, 0.07, 0.92);
      poly(Palette.blue, [
        [-0.33, -0.42],
        [0.44, -0.18],
        [-0.33, 0.06],
      ]);
      break;
    case 'door':
      box(Palette.wood, -0.27, -0.45, 0.54, 0.9);
      g.lineStyle(w, Palette.woodDark, 1).strokeRect(-s * 0.18, -s * 0.36, s * 0.36, s * 0.28).strokeRect(-s * 0.18, s * 0.02, s * 0.36, s * 0.3);
      g.fillStyle(Palette.gold, 1).lineStyle(w * 0.6, INK, 1).fillCircle(s * 0.17, s * 0.0, s * 0.045).strokeCircle(s * 0.17, s * 0.0, s * 0.045);
      break;
    case 'book':
      box(Palette.blue, -0.3, -0.42, 0.6, 0.84);
      box(Palette.white, 0.16, -0.38, 0.1, 0.76);
      g.fillStyle(Palette.sun, 1).fillRect(-s * 0.18, -s * 0.2, s * 0.26, s * 0.12);
      break;
    default:
      // brick
      box(Palette.berry, -0.45, -0.22, 0.9, 0.44);
      g.lineStyle(w * 0.7, Palette.cream, 1).lineBetween(-s * 0.45, 0, s * 0.45, 0).lineBetween(-s * 0.1, -s * 0.22, -s * 0.1, 0).lineBetween(s * 0.2, 0, s * 0.2, s * 0.22);
      g.lineStyle(w, INK, 1).strokeRect(-s * 0.45, -s * 0.22, s * 0.9, s * 0.44);
  }
  return g;
}

/** A shape's outline, centred on (x, y), about `size` across. */
function drawShape(g: Phaser.GameObjects.Graphics, shape: WalkShape, x: number, y: number, size: number): void {
  const h = size / 2;
  g.fillStyle(Palette.sun, 1).lineStyle(8, INK, 1);
  if (shape === 'circle') g.fillCircle(x, y, h).strokeCircle(x, y, h);
  else if (shape === 'square') g.fillRect(x - h * 0.85, y - h * 0.85, h * 1.7, h * 1.7).strokeRect(x - h * 0.85, y - h * 0.85, h * 1.7, h * 1.7);
  else if (shape === 'rectangle') g.fillRect(x - h, y - h * 0.6, h * 2, h * 1.2).strokeRect(x - h, y - h * 0.6, h * 2, h * 1.2);
  else {
    const v = [
      { x, y: y - h },
      { x: x + h, y: y + h * 0.8 },
      { x: x - h, y: y + h * 0.8 },
    ];
    g.fillPoints(v, true).strokePoints(v, true);
  }
}

export function shapeWalkView(s: ActivityScene): CollectView<WalkShape> {
  const setup = shapeWalkSetup(s.level, s.rng);
  const shapeLine = family('activity.shape.', lineGroup('activity.shape.'));
  const find = family('woods.shape-walk.find.', lineGroup('woods.shape-walk.find.'));
  const inTurn = setup.style === 'in-turn';
  return new CollectView(s, {
    setup,
    ground: Palette.grass,
    patch: Palette.grassDark,
    item: (kind, look, size) => [drawShapeThing(s.add.graphics(), SHAPE_THINGS[kind][look % 3], size)],
    binArt: (i, r) => {
      // A wooden sign on a post, the shape painted on it.
      const c = mid(r);
      const g = s.add.graphics();
      const sw = Math.min(r.w - 40, 170);
      const sh = Math.min(r.h - 40, 150);
      g.fillStyle(Palette.wood, 1).fillRect(c.x - 8, c.y, 16, sh / 2 + 14);
      g.fillStyle(Palette.cream, 1).lineStyle(STROKE, Palette.woodDark, 1).fillRoundedRect(c.x - sw / 2, c.y - sh / 2, sw, sh, 14).strokeRoundedRect(c.x - sw / 2, c.y - sh / 2, sw, sh, 14);
      drawShape(g, setup.bins[i].kind, c.x, c.y, Math.min(sw, sh) * 0.62);
    },
    intro: inTurn ? [line('woods.shape-walk.intro')] : [line('woods.shape-walk.intro'), line('woods.shape-walk.intro-two')],
    ask: (i) => [find(setup.bins[i].kind)],
    hint: (f, want) => (want ? [shapeLine(f.kind), find(want)] : [shapeLine(f.kind), line('woods.shape-walk.which')]),
    count: inTurn,
    done: line('woods.shape-walk.done'),
    shelf: (f) => shelfItem('shape-walk', f.kind, f.look),
  });
}

// CO-15 Rhyme basket ---------------------------------------------------------

export function rhymeBasketView(s: ActivityScene): CollectView<RhymeKind> {
  const setup = rhymeSetup(s.level, s.rng);
  const inTurn = setup.style === 'in-turn';
  const wordOf = (f: Find<RhymeKind>) => RHYME_WORDS[f.look].word;
  const basketOf = (kind: RhymeKind) => setup.basketWords[Math.max(0, setup.bins.findIndex((b) => b.kind === kind))];
  return new CollectView(s, {
    setup,
    ground: Palette.applesauce,
    patch: Palette.cream,
    item: (_kind, look, size) => [fit(s.add.image(0, 0, RHYME_WORDS[look].picture), size * 0.95)],
    binArt: (i, r) => {
      // The basket shows its word's picture.
      const { top, size } = basketWithTop(s, r);
      const pic = RHYME_WORDS.find((w) => w.word === setup.basketWords[i])!.picture;
      addPicture(s, pic, top.x, top.y, size, size);
    },
    intro: inTurn ? [line('shore.rhyme-basket.intro')] : [line('shore.rhyme-basket.intro'), line('shore.rhyme-basket.intro-two')],
    ask: (i) => [line('shore.rhyme-basket.find'), wordLine(setup.basketWords[i])],
    hint: (f, want) => (want ? [wordLine(wordOf(f)), line('shore.rhyme-basket.again'), wordLine(basketOf(want))] : [wordLine(wordOf(f)), line('shore.rhyme-basket.which')]),
    // Said together, the rhyme is easy to hear: "Log. Dog."
    afterRight: (f) => [wordLine(wordOf(f)), wordLine(basketOf(f.kind))],
    done: line('shore.rhyme-basket.done'),
    shelf: (f) => shelfItem('rhyme-basket', f.kind, f.look),
  });
}

// CO-16 Sound hunt -----------------------------------------------------------

export function firstSoundHuntView(s: ActivityScene): CollectView<string> {
  const setup = soundHuntSetup(s.level, s.rng);
  const inTurn = setup.style === 'in-turn';
  const wordOf = (f: Find<string>) => SOUND_WORDS[f.look].word;
  return new CollectView(s, {
    setup,
    ground: Palette.grass,
    patch: Palette.grassDark,
    item: (_kind, look, size) => [fit(s.add.image(0, 0, SOUND_WORDS[look].picture), size * 0.95)],
    binArt: (i, r) => {
      // The basket shows its letter, big, on a cream tag.
      const { top, size } = basketWithTop(s, r);
      const g = s.add.graphics();
      g.fillStyle(Palette.cream, 1).lineStyle(STROKE, INK, 0.6).fillCircle(top.x, top.y, size * 0.5).strokeCircle(top.x, top.y, size * 0.5);
      drawLetter(g, setup.bins[i].kind, top.x, top.y, size / 110);
    },
    intro: inTurn ? [line('woods.first-sound-hunt.intro')] : [line('woods.first-sound-hunt.intro'), line('woods.first-sound-hunt.intro-two')],
    ask: (i) => [line('woods.first-sound-hunt.find'), soundLine(setup.bins[i].kind)],
    hint: (f, want) => (want ? [wordLine(wordOf(f)), line('woods.first-sound-hunt.again'), soundLine(want)] : [wordLine(wordOf(f)), line('woods.first-sound-hunt.which')]),
    afterRight: (f) => [wordLine(wordOf(f))],
    done: line('woods.first-sound-hunt.done'),
    shelf: (f) => shelfItem('first-sound-hunt', f.kind, f.look),
  });
}

// CO-19 Four seasons ---------------------------------------------------------

/** A tree dressed for its season, its trunk's foot at (0, size / 2). */
export function drawSeasonTree(g: Phaser.GameObjects.Graphics, season: Season, size: number): Phaser.GameObjects.Graphics {
  const s = size;
  const w = Math.max(3, Math.round(s / 24));
  g.fillStyle(Palette.wood, 1).lineStyle(w, INK, 1).fillRect(-s * 0.07, s * 0.05, s * 0.14, s * 0.45).strokeRect(-s * 0.07, s * 0.05, s * 0.14, s * 0.45);
  const crown = (fill: number) => g.fillStyle(fill, 1).lineStyle(w, INK, 1).fillCircle(0, -s * 0.14, s * 0.32).strokeCircle(0, -s * 0.14, s * 0.32);
  const dots = (fill: number, r: number) => {
    g.fillStyle(fill, 1);
    for (const [x, y] of [
      [-0.16, -0.26],
      [0.12, -0.3],
      [0.18, -0.06],
      [-0.06, -0.1],
      [-0.2, 0.0],
      [0.02, -0.36],
    ])
      g.fillCircle(x * s, y * s, r * s);
  };
  if (season === 'spring') {
    crown(Palette.grassLight);
    dots(Palette.cheek, 0.05);
  } else if (season === 'summer') {
    crown(Palette.leafDark);
    dots(Palette.berry, 0.035);
    g.fillStyle(Palette.sun, 1).lineStyle(w, INK, 1).fillCircle(s * 0.38, -s * 0.4, s * 0.1).strokeCircle(s * 0.38, -s * 0.4, s * 0.1);
  } else if (season === 'fall') {
    crown(Palette.coral);
    dots(Palette.sun, 0.045);
    drawLeaf(g, 'pointy', COLOR.orange, s * 0.18);
  } else {
    // Bare branches with snow on them.
    g.lineStyle(w * 1.3, Palette.woodDark, 1);
    for (const [x, y] of [
      [-0.26, -0.3],
      [0.24, -0.34],
      [0, -0.44],
      [-0.3, -0.06],
      [0.3, -0.1],
    ])
      g.lineBetween(0, s * 0.06, x * s, y * s);
    g.fillStyle(Palette.snow, 1);
    for (const [x, y] of [
      [-0.26, -0.32],
      [0.24, -0.36],
      [0, -0.46],
      [-0.3, -0.08],
      [0.3, -0.12],
    ])
      g.fillEllipse(x * s, y * s, s * 0.16, s * 0.07);
    g.fillStyle(Palette.snow, 1).fillEllipse(0, s * 0.5, s * 0.6, s * 0.08);
  }
  return g;
}

const SEASON_TEX: Readonly<Record<string, string>> = {
  flower: Tex.Flower,
  kite: Tex.Kite,
  butterfly: Tex.Butterfly,
  bucket: Tex.Bucket,
  shell: Tex.Shell,
  acorn: Tex.Acorn,
  apple: Tex.Apple,
  snowman: Tex.Snowman,
  sled: Tex.Sled,
};

/** One season thing, centred on (0, 0): a picture, or drawn in code (an ice pop, an orange leaf, a mitten). */
function seasonThing(s: ActivityScene, item: string, size: number): Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform {
  const tex = SEASON_TEX[item];
  if (tex) return fit(s.add.image(0, 0, tex), size * 0.9);
  const g = s.add.graphics();
  const w = Math.max(3, Math.round(size / 22));
  if (item === 'orange-leaf') return drawLeaf(g, 'pointy', COLOR.orange, size);
  if (item === 'ice-pop') {
    g.fillStyle(Palette.wood, 1).lineStyle(w, INK, 1).fillRect(-size * 0.05, size * 0.12, size * 0.1, size * 0.34).strokeRect(-size * 0.05, size * 0.12, size * 0.1, size * 0.34);
    g.fillStyle(Palette.berry, 1).fillRoundedRect(-size * 0.2, -size * 0.44, size * 0.4, size * 0.6, size * 0.16).strokeRoundedRect(-size * 0.2, -size * 0.44, size * 0.4, size * 0.6, size * 0.16);
    g.fillStyle(Palette.coral, 1).fillRect(-size * 0.2, -size * 0.14, size * 0.4, size * 0.1);
    return g;
  }
  // mitten
  g.fillStyle(Palette.blue, 1).lineStyle(w, INK, 1);
  g.fillRoundedRect(-size * 0.22, -size * 0.36, size * 0.42, size * 0.58, size * 0.2).strokeRoundedRect(-size * 0.22, -size * 0.36, size * 0.42, size * 0.58, size * 0.2);
  g.fillEllipse(-size * 0.27, -size * 0.02, size * 0.18, size * 0.3).strokeEllipse(-size * 0.27, -size * 0.02, size * 0.18, size * 0.3);
  g.fillStyle(Palette.white, 1).fillRect(-size * 0.24, size * 0.2, size * 0.46, size * 0.18).strokeRect(-size * 0.24, size * 0.2, size * 0.46, size * 0.18);
  return g;
}

export function seasonSortView(s: ActivityScene): CollectView<Season> {
  const setup = seasonSetup(s.level, s.rng);
  const is = family('woods.season-sort.is.', lineGroup('woods.season-sort.is.'));
  const season = family('woods.season-sort.season.', lineGroup('woods.season-sort.season.'));
  const itemOf = (f: Find<Season>) => SEASON_THINGS[f.kind][f.look % 3];
  return new CollectView(s, {
    setup,
    ground: Palette.grass,
    patch: Palette.grassDark,
    item: (kind, look, size) => [seasonThing(s, SEASON_THINGS[kind][look % 3], size)],
    binArt: (i, r) => {
      const c = mid(r);
      const size = Math.min(r.w * 0.6, r.h - 16);
      drawSeasonTree(s.add.graphics(), setup.bins[i].kind, size).setPosition(c.x, c.y);
    },
    intro: setup.year ? [line('woods.season-sort.intro-year')] : [line('woods.season-sort.intro')],
    ask: (i) => [season(setup.bins[i].kind)],
    hint: (f, want) => (want ? [line('woods.season-sort.again'), season(want)] : is(itemOf(f))),
    done: line('woods.season-sort.done'),
    shelf: (f) => shelfItem('season-sort', f.kind, f.look),
  });
}

// The two walks between places ---------------------------------------------

const ITEM = 92;
const WALK_SPEED = 950;
const NUBBIN_SCALE = 0.55;
/** The right column: a card on top, the place buttons under it. */
const COLUMN = { left: 880, right: 1110 } as const;
const CARD: Rect = { x: COLUMN.left, y: FINDS_FIELD.top, w: COLUMN.right - COLUMN.left, h: 300 };
/** A place button; `below` is its gap under the card, small enough that two rows end inside the panel's play area. */
const BUTTON = { w: 100, h: 96, gap: 24, below: 24 } as const;

/** The place buttons, two to a row under the card. */
function buttonAt(i: number): FieldPoint {
  const x0 = COLUMN.left + (COLUMN.right - COLUMN.left - (2 * BUTTON.w + BUTTON.gap)) / 2 + BUTTON.w / 2;
  return { x: x0 + (i % 2) * (BUTTON.w + BUTTON.gap), y: CARD.y + CARD.h + BUTTON.below + BUTTON.h / 2 + Math.floor(i / 2) * (BUTTON.h + BUTTON.gap) };
}

/** The field and Nubbin, shared by the two walks; the ground changes with the place. */
class Walk {
  readonly nubbin: Phaser.GameObjects.Image;
  private readonly ground: Phaser.GameObjects.Graphics;

  constructor(private readonly s: ActivityScene) {
    this.ground = s.add.graphics().setDepth(0);
    this.nubbin = s.add.image(FIELD_START.x, FIELD_START.y, Tex.Guide).setOrigin(0.5, 1).setScale(NUBBIN_SCALE * guideScale(s)).setDepth(5);
  }

  paint(ground: number, patch: number): void {
    const f = FINDS_FIELD;
    const g = this.ground.clear();
    g.fillStyle(ground, 1).fillRoundedRect(f.left, f.top, f.right - f.left, f.bottom - f.top, 30);
    g.lineStyle(5, INK, 0.25).strokeRoundedRect(f.left, f.top, f.right - f.left, f.bottom - f.top, 30);
    g.fillStyle(patch, 0.6);
    for (const [x, y, w] of [
      [180, 300, 150],
      [520, 280, 190],
      [780, 420, 120],
      [330, 520, 170],
      [640, 610, 200],
      [260, 720, 140],
    ])
      g.fillEllipse(x, y, w, w * 0.32);
  }

  /** Nubbin walks to stand beside a point; taps wait meanwhile. */
  walkTo(p: FieldPoint, then: () => void): void {
    const to = { x: Phaser.Math.Clamp(p.x - 60, FINDS_FIELD.left + 40, FINDS_FIELD.right - 40), y: Phaser.Math.Clamp(p.y + 60, FINDS_FIELD.top + 100, FINDS_FIELD.bottom - 4) };
    const d = Phaser.Math.Distance.Between(this.nubbin.x, this.nubbin.y, to.x, to.y);
    this.nubbin.setFlipX(to.x < this.nubbin.x);
    this.s.locked = true;
    this.s.tweens.add({
      targets: this.nubbin,
      x: to.x,
      y: to.y,
      duration: Math.max(120, (d / WALK_SPEED) * 1000),
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.s.locked = false;
        then();
      },
    });
  }

  /** Arrive in a new place: Nubbin steps in from the corner. */
  arrive(): void {
    this.nubbin.setPosition(FIELD_START.x - 40, FIELD_START.y);
    this.s.tweens.add({ targets: this.nubbin, x: FIELD_START.x, duration: 250 });
  }
}

/** A place button: a white tile with the place's picture; the place you are in is ringed. */
function placeButton(s: ActivityScene, at: FieldPoint, icon: string, name: string, tap: () => void): Phaser.GameObjects.Graphics {
  s.add.graphics().fillStyle(Palette.white, 1).fillRoundedRect(at.x - BUTTON.w / 2, at.y - BUTTON.h / 2, BUTTON.w, BUTTON.h, 18);
  artImage(s, icon, { x: at.x - BUTTON.w / 2 + 6, y: at.y - BUTTON.h / 2, w: BUTTON.w + 28, h: BUTTON.h + 12 }).setX(at.x);
  const ring = s.add.graphics().setDepth(1);
  tapZone(s, at.x, at.y, BUTTON.w, BUTTON.h, tap).setName(`place-${name}`);
  return ring;
}

function ringButton(ring: Phaser.GameObjects.Graphics, at: FieldPoint, on: boolean): void {
  ring.clear().lineStyle(on ? 8 : 4, on ? Palette.sun : INK, on ? 1 : 0.35).strokeRoundedRect(at.x - BUTTON.w / 2, at.y - BUTTON.h / 2, BUTTON.w, BUTTON.h, 18);
}

// CO-17 Scavenger list -------------------------------------------------------

const HUNT_GROUND: Record<HuntPlace, [number, number]> = {
  trail: [Palette.grass, Palette.grassDark],
  glen: [Palette.night, Palette.nightHigh],
  bay: [Palette.applesauce, Palette.cream],
  rocks: [Palette.snowShade, Palette.silver],
};
const HUNT_ICON: Record<HuntPlace, string> = { trail: Tex.Tree, glen: Tex.Firefly, bay: Tex.TenBoat, rocks: Tex.RockPool };
/** On the hardest level the list shows this long at the start, and this long when tapped. */
const LIST_FIRST_MS = 9000;
const LIST_PEEK_MS = 3000;

export class ScavengerListView implements ActivityView {
  private readonly hunt: ScavengerHunt;
  private readonly walk: Walk;
  private readonly pieces = new Map<number, Phaser.GameObjects.Image>();
  private readonly zones = new Map<number, Phaser.GameObjects.Zone>();
  private readonly ticks = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly rings = new Map<HuntPlace, Phaser.GameObjects.Graphics>();
  private cover: Phaser.GameObjects.Container | null = null;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private readonly go = family('woods.scavenger-list.go.', lineGroup('woods.scavenger-list.go.'));
  private readonly found = family('woods.scavenger-list.found.', lineGroup('woods.scavenger-list.found.'));

  constructor(private readonly s: ActivityScene) {
    this.hunt = new ScavengerHunt(s.mode, s.level, s.rng, dailyRng(`${s.launch.worldId}/${s.launch.activityId}`));
    this.walk = new Walk(s);
    for (const t of this.hunt.things) {
      const img = fit(s.add.image(t.at.x, t.at.y, t.item), ITEM).setDepth(2);
      this.pieces.set(t.id, img);
      this.zones.set(t.id, tapZone(s, t.at.x, t.at.y, 116, 116, () => this.tapThing(t.id)).setName(`thing-${t.id}`));
    }
    this.drawList();
    this.hunt.places.forEach((place, i) => {
      const at = buttonAt(i);
      this.rings.set(place, placeButton(s, at, HUNT_ICON[place], place, () => this.tapPlace(place)));
    });
    s.setInstruction(line('woods.scavenger-list.intro'));
    this.show();
  }

  intro(): string[] {
    const lines = [line('woods.scavenger-list.intro')];
    if (this.hunt.places.length > 1) lines.push(line('woods.scavenger-list.intro-places'));
    if (!this.hunt.listAlways) lines.push(line('woods.scavenger-list.intro-remember'));
    return lines;
  }

  /** Say the intro (a view with start() says its own), and on the hardest level put the list away after a look. */
  start(): void {
    this.s.sayChain(this.intro());
    if (!this.hunt.listAlways) this.hideTimer = this.s.time.delayedCall(LIST_FIRST_MS, () => this.hideList());
  }

  /** The picture list card: two columns of pictures, each ticked when found. */
  private drawList(): void {
    const r = CARD;
    const g = this.s.add.graphics();
    g.fillStyle(Palette.cream, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 24).lineStyle(STROKE, Palette.woodDark, 1).strokeRoundedRect(r.x, r.y, r.w, r.h, 24);
    const list = this.hunt.list;
    const rows = Math.ceil(list.length / 2);
    const rowH = Math.min(96, (r.h - 30) / rows);
    list.forEach((t, k) => {
      const x = r.x + r.w * (k % 2 ? 0.7 : 0.3);
      const y = r.y + 15 + rowH * (Math.floor(k / 2) + 0.5) + (r.h - 30 - rowH * rows) / 2;
      fit(this.s.add.image(x, y, t.item), Math.min(72, rowH - 10)).setDepth(1);
      // The place it is in, as a little dot of its ground color.
      this.s.add.graphics().setDepth(1).fillStyle(HUNT_GROUND[t.place][0], 1).lineStyle(2, INK, 0.5).fillCircle(x - 46, y + 26, 9).strokeCircle(x - 46, y + 26, 9);
      this.ticks.set(t.id, this.s.add.graphics().setDepth(2));
    });
    notAnAnswer(tapZone(this.s, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, () => this.peekList()).setName('list'));
  }

  private tick(id: number): void {
    const k = this.hunt.list.findIndex((t) => t.id === id);
    const rows = Math.ceil(this.hunt.list.length / 2);
    const rowH = Math.min(96, (CARD.h - 30) / rows);
    const x = CARD.x + CARD.w * (k % 2 ? 0.7 : 0.3) + 30;
    const y = CARD.y + 15 + rowH * (Math.floor(k / 2) + 0.5) + (CARD.h - 30 - rowH * rows) / 2 + 18;
    const g = this.ticks.get(id)!;
    g.lineStyle(10, Palette.leafDark, 1).beginPath().moveTo(x - 16, y).lineTo(x - 4, y + 12).lineTo(x + 18, y - 16).strokePath();
  }

  private hideList(): void {
    if (this.cover || this.hunt.done) return;
    const r = CARD;
    const g = this.s.add.graphics().fillStyle(Palette.wood, 1).fillRoundedRect(-r.w / 2, -r.h / 2, r.w, r.h, 24).lineStyle(STROKE, Palette.woodDark, 1).strokeRoundedRect(-r.w / 2, -r.h / 2, r.w, r.h, 24);
    // A rolled-up list: tap it to look again.
    g.fillStyle(Palette.cream, 1).fillRoundedRect(-50, -70, 100, 140, 14);
    g.lineStyle(5, Palette.woodDark, 0.6);
    for (const y of [-40, -10, 20, 50]) g.lineBetween(-32, y, 32, y);
    this.cover = this.s.add.container(r.x + r.w / 2, r.y + r.h / 2, [g]).setDepth(4);
  }

  private peekList(): void {
    if (!this.cover) return;
    this.cover.destroy();
    this.cover = null;
    this.hideTimer?.remove();
    this.hideTimer = this.s.time.delayedCall(LIST_PEEK_MS, () => this.hideList());
  }

  /** Show the place on screen: its ground and its things. */
  private show(): void {
    const [ground, patch] = HUNT_GROUND[this.hunt.place];
    this.walk.paint(ground, patch);
    // Only this place's things take taps: another place's thing may share a spot and would sit on top.
    for (const t of this.hunt.things) {
      const here = t.place === this.hunt.place;
      this.pieces.get(t.id)!.setVisible(here);
      this.zones.get(t.id)!.input!.enabled = here;
    }
    for (const [place, ring] of this.rings) ringButton(ring, buttonAt(this.hunt.places.indexOf(place)), place === this.hunt.place);
    this.retarget();
  }

  private retarget(): void {
    const n = this.hunt.next();
    if (!n) this.s.clearTarget();
    else if ('thing' in n) this.s.setTarget(n.thing.at.x, n.thing.at.y);
    else {
      const at = buttonAt(this.hunt.places.indexOf(n.place));
      this.s.setTarget(at.x, at.y);
    }
  }

  private glowNext(): void {
    const n = this.hunt.next();
    if (!n) return;
    const at = 'thing' in n ? n.thing.at : buttonAt(this.hunt.places.indexOf(n.place));
    this.s.glow(at.x, at.y, 70);
  }

  private tapPlace(place: HuntPlace): void {
    if (this.s.locked || !this.hunt.go(place)) return;
    this.walk.arrive();
    this.show();
    this.s.say(this.go(place));
  }

  private tapThing(id: number): void {
    const t = this.hunt.things[id];
    if (this.s.locked || this.hunt.done || t.place !== this.hunt.place || this.hunt.isFound(id)) return;
    this.walk.walkTo(t.at, () => {
      const out = this.hunt.tap(id);
      this.s.feedback(out, { say: line('woods.scavenger-list.again'), show: () => this.glowNext() });
      if (out.verdict === 'wrong') this.s.shake(this.pieces.get(id)!);
      if (out.verdict !== 'right') return;
      const img = this.pieces.get(id)!;
      this.s.pop(img);
      img.setAlpha(0.45);
      this.tick(id);
      const shelfId = shelfItem('scavenger-list', t.item);
      if (shelfId) this.s.svc.progress.addFind(shelfId);
      // The whole list, not one thing on it: every find ends a round, and the game ended on the first (a list of four, one tick).
      if (out.done) {
        this.peekList();
        this.hideTimer?.remove();
        this.s.locked = true;
        this.s.clearTarget();
        this.s.sayThen(this.found(t.item), () => this.s.finish(line('woods.scavenger-list.done')));
        return;
      }
      this.s.say(this.found(t.item));
      this.retarget();
    });
  }
}

export const scavengerListView = (s: ActivityScene): ActivityView => new ScavengerListView(s);

// CO-20 Treasure map ---------------------------------------------------------

const MAP_GROUND: Record<MapPlace, [number, number]> = {
  bay: [Palette.applesauce, Palette.cream],
  rocks: [Palette.snowShade, Palette.silver],
};
const MAP_ICON: Record<MapPlace, string> = { bay: Tex.TenBoat, rocks: Tex.RockPool };
const LANDMARK_TEX: Readonly<Record<string, string>> = {
  boat: Tex.TenBoat,
  bucket: Tex.Bucket,
  kite: Tex.Kite,
  flag: Tex.WordFlag,
  dock: Tex.Dock,
  pool: Tex.RockPool,
  crab: Tex.Crab,
  starfish: Tex.Starfish,
};
const LANDMARK_SIZE = 130;
/** Landmarks stand a little above their spot, so the mounds beside them sit clear. */
const LANDMARK_LIFT = 30;

export class TreasureMapView implements ActivityView {
  private readonly hunt: TreasureHunt;
  private readonly walk: Walk;
  private readonly landmarks: Phaser.GameObjects.Image[] = [];
  private readonly mounds = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly moundZones = new Map<number, Phaser.GameObjects.Zone>();
  private readonly rings = new Map<MapPlace, Phaser.GameObjects.Graphics>();
  private mapArt: Phaser.GameObjects.GameObject[] = [];
  private readonly stepLine = family('shore.treasure-map.step.', lineGroup('shore.treasure-map.step.'));
  private readonly sideLine = family('shore.treasure-map.side.', lineGroup('shore.treasure-map.side.'));
  private readonly goLine = family('shore.treasure-map.go.', lineGroup('shore.treasure-map.go.'));

  constructor(private readonly s: ActivityScene) {
    this.hunt = new TreasureHunt(s.mode, s.level, s.rng);
    // With no map the steps are only said: a question for the ear (src/core/listen.ts).
    s.askByEar(!this.hunt.map);
    this.walk = new Walk(s);
    LANDMARK_SPOTS.forEach((p) => this.landmarks.push(s.add.image(p.x, p.y - LANDMARK_LIFT, Tex.TenBoat).setDepth(1)));
    for (const m of this.hunt.mounds) {
      this.mounds.set(m.id, s.add.graphics().setDepth(2));
      this.moundZones.set(m.id, tapZone(s, m.at.x, m.at.y, 116, 100, () => this.tapMound(m.id)).setName(`mound-${m.id}`));
    }
    const card = s.add.graphics();
    card.fillStyle(Palette.cream, 1).fillRoundedRect(CARD.x, CARD.y, CARD.w, CARD.h, 24).lineStyle(STROKE, Palette.woodDark, 1).strokeRoundedRect(CARD.x, CARD.y, CARD.w, CARD.h, 24);
    notAnAnswer(tapZone(s, CARD.x + CARD.w / 2, CARD.y + CARD.h / 2, CARD.w, CARD.h, () => this.sayStep()).setName('map'));
    MAP_PLACES.forEach((place, i) => {
      const at = buttonAt(i);
      this.rings.set(place, placeButton(s, at, MAP_ICON[place], place, () => this.tapPlace(place)));
    });
    this.show();
    this.drawMap();
    this.repeat(this.stepLines());
  }

  /** The guide says the whole step again: with no map (L3) "go to the crab" is the clue, not only "dig on the left". */
  private repeat(lines: readonly string[]): void {
    if (!lines.length) return;
    this.s.setInstruction(lines[0]);
    this.s.setAsk(lines.slice(1));
    this.s.setQuestion(lines);
  }

  intro(): string[] {
    return [line('shore.treasure-map.intro'), this.hunt.map ? line('shore.treasure-map.look') : line('shore.treasure-map.intro-listen'), ...this.stepLines()];
  }

  /** The step said out loud: "Go to the boat." (and "Dig on the left side.") */
  private stepLines(): string[] {
    const st = this.hunt.current;
    if (!st) return [];
    return this.hunt.sides ? [this.stepLine(st.landmark), this.sideLine(st.side)] : [this.stepLine(st.landmark)];
  }

  private sayStep(): void {
    const lines = this.stepLines();
    if (lines.length) this.s.sayChain(lines);
  }

  /** Paint the screen: ground, landmarks, mounds (dug ones show a hole). */
  private show(): void {
    const place = this.hunt.place;
    const [ground, patch] = MAP_GROUND[place];
    this.walk.paint(ground, patch);
    LANDMARKS[place].forEach((name, i) => fit(this.landmarks[i].setTexture(LANDMARK_TEX[name]), LANDMARK_SIZE));
    for (const m of this.hunt.mounds) {
      const g = this.mounds.get(m.id)!.clear();
      // The other screen's mound may sit on the same spot; only this screen's take taps.
      this.moundZones.get(m.id)!.input!.enabled = m.place === place;
      if (m.place !== place) continue;
      if (this.hunt.isDug(m.id)) {
        const pile = MOUND_SIZE.pile;
        g.fillStyle(Palette.earthDark, 1).fillEllipse(m.at.x, m.at.y, MOUND_SIZE.w, MOUND_SIZE.h - 4);
        g.fillStyle(Palette.latkeDark, 1).fillEllipse(m.at.x + pile.dx, m.at.y + pile.dy, pile.w, pile.h);
      } else {
        g.fillStyle(Palette.latke, 1).lineStyle(4, Palette.latkeDark, 1).fillEllipse(m.at.x, m.at.y, MOUND_SIZE.w, MOUND_SIZE.h).strokeEllipse(m.at.x, m.at.y, MOUND_SIZE.w, MOUND_SIZE.h);
        g.fillStyle(Palette.applesauce, 0.7).fillEllipse(m.at.x - 14, m.at.y - 8, 40, 14);
      }
    }
    for (const [p, ring] of this.rings) ringButton(ring, buttonAt(MAP_PLACES.indexOf(p)), p === place);
    this.retarget();
  }

  /** The map card for the current step: a little picture of its screen with an X (or, listening, a hand and the landmark). */
  private drawMap(): void {
    for (const o of this.mapArt) o.destroy();
    this.mapArt = [];
    const st = this.hunt.current;
    if (!st) return;
    const c = mid(CARD);
    if (this.hunt.map) {
      const f = FINDS_FIELD;
      const k = (CARD.w - 30) / (f.right - f.left);
      const ox = CARD.x + 15;
      const oy = c.y - ((f.bottom - f.top) * k) / 2;
      const at = (p: FieldPoint) => ({ x: ox + (p.x - f.left) * k, y: oy + (p.y - f.top) * k });
      const g = this.s.add.graphics().setDepth(1);
      g.fillStyle(MAP_GROUND[st.place][0], 1).lineStyle(4, Palette.woodDark, 1);
      g.fillRoundedRect(ox, oy, (f.right - f.left) * k, (f.bottom - f.top) * k, 12).strokeRoundedRect(ox, oy, (f.right - f.left) * k, (f.bottom - f.top) * k, 12);
      this.mapArt.push(g);
      LANDMARKS[st.place].forEach((name, i) => {
        const p = at({ x: LANDMARK_SPOTS[i].x, y: LANDMARK_SPOTS[i].y - LANDMARK_LIFT });
        this.mapArt.push(fit(this.s.add.image(p.x, p.y, LANDMARK_TEX[name]), 48).setDepth(1));
      });
      const i = LANDMARKS[st.place].indexOf(st.landmark);
      const lm = LANDMARK_SPOTS[i];
      const x = at({ x: lm.x + (st.side === 'left' ? -105 : 105), y: lm.y + 55 });
      const cross = this.s.add.graphics().setDepth(2).lineStyle(9, Palette.berry, 1);
      cross.lineBetween(x.x - 13, x.y - 13, x.x + 13, x.y + 13).lineBetween(x.x - 13, x.y + 13, x.x + 13, x.y - 13);
      this.mapArt.push(cross);
      // The step number, when there are two.
      if (this.hunt.steps.length > 1) {
        const dots = this.s.add.graphics().setDepth(1);
        this.hunt.steps.forEach((_, n) => {
          dots.fillStyle(n === this.hunt.step ? Palette.berry : Palette.snowShade, 1).lineStyle(3, INK, 0.5);
          dots.fillCircle(c.x + (n - 0.5) * 34, CARD.y + 26, 11).strokeCircle(c.x + (n - 0.5) * 34, CARD.y + 26, 11);
        });
        this.mapArt.push(dots);
      }
    } else {
      // Listening: the landmark, and a hand showing which side.
      const lm = fit(this.s.add.image(c.x, c.y - 50, LANDMARK_TEX[st.landmark]), 120).setDepth(1);
      const hand = fit(this.s.add.image(c.x, c.y + 80, Tex.Hand), 110).setDepth(1).setFlipX(st.side === 'left');
      this.mapArt.push(lm, hand);
    }
  }

  private retarget(): void {
    const n = this.hunt.next();
    if (!n) this.s.clearTarget();
    else if ('mound' in n) this.s.setTarget(n.mound.at.x, n.mound.at.y);
    else {
      const at = buttonAt(MAP_PLACES.indexOf(n.place));
      this.s.setTarget(at.x, at.y);
    }
  }

  private glowNext(): void {
    const n = this.hunt.next();
    if (!n) return;
    const at = 'mound' in n ? n.mound.at : buttonAt(MAP_PLACES.indexOf(n.place));
    this.s.glow(at.x, at.y, 64);
  }

  private tapPlace(place: MapPlace): void {
    if (this.s.locked || !this.hunt.go(place)) return;
    this.walk.arrive();
    this.show();
    this.s.say(this.goLine(place));
  }

  private tapMound(id: number): void {
    const m = this.hunt.mounds[id];
    if (this.s.locked || this.hunt.done || m.place !== this.hunt.place || this.hunt.isDug(id)) return;
    this.walk.walkTo(m.at, () => {
      const out = this.hunt.dig(id);
      this.s.feedback(out, { say: [line('shore.treasure-map.again'), ...this.stepLines()], show: () => this.glowNext() });
      if (out.verdict === 'wrong') this.s.shake(this.mounds.get(id)!);
      if (out.verdict !== 'right') return;
      this.show();
      // The last step, not the first: every dig ends a round, and a two-step map ended at its first mound.
      if (out.done) {
        this.s.locked = true;
        this.s.clearTarget();
        // A child who digs before the note's clue has been read out: the clue stops, the treasure is found.
        this.s.hush();
        const chest = this.s.add.image(m.at.x, m.at.y - 30, Tex.TreasureChest).setDepth(6).setScale(0);
        this.s.tweens.add({ targets: chest, scale: 1, y: m.at.y - 60, duration: 450, ease: 'Back.easeOut' });
        const shelfId = shelfItem('treasure-map', '');
        if (shelfId) this.s.svc.progress.addFind(shelfId);
        // The chest pops up (450 ms); the "all done" cue is already showing.
        this.s.time.delayedCall(450, () => this.s.finish(line('shore.treasure-map.done')));
        return;
      }
      // A note in the hole: the next step.
      this.drawMap();
      const lines = this.stepLines();
      this.repeat(lines);
      // The note's clue is the next question: heard before the next dig.
      this.s.hear([line('shore.treasure-map.clue'), ...lines]);
      this.s.setQuestion(lines);
    });
  }
}

export const treasureMapView = (s: ActivityScene): ActivityView => new TreasureMapView(s);
