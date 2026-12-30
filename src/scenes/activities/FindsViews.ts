import { line } from '../../content';
import type { XmasColor } from '../../core/activities/rules';
import { shuffle } from '../../core/activities/rules';
import {
  cornForEach,
  dreidelLetters,
  geltHunt,
  harvestWalk,
  LETTER_LEVELS,
  ORNAMENT_LEVELS,
  ornamentHunt,
  WREATH_LEVELS,
  wreathWalk,
  type DreidelLetter,
  type Produce,
} from '../../core/activities/finds/holiday';
import type { FieldPoint } from '../../core/activities/finds/daily';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene } from './ActivityScene';
import { CollectView, fit, type Rect } from './CollectView';
import { COLOR, drawOrnament } from './shapes';
import { shelfItem } from '../../core/finds';
import { thereAndBack } from '../steady';

/*
 * The six holiday finds (plan 5.4, CO-01 to CO-06): each is the walk-and-collect
 * engine with its own items, bins and lines. The rules are in
 * src/core/activities/finds/holiday.ts.
 */

/** A texture key. */
type TexKey = string;

export const centre = (r: Rect): FieldPoint => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** An image centred in the art area, as big as fits (at most `max` of its own size). */
export function artImage(s: ActivityScene, key: TexKey, r: Rect, max = 1): Phaser.GameObjects.Image {
  const img = s.add.image(0, 0, key);
  const scale = Math.min(max, (r.w - 40) / img.width, (r.h - 24) / img.height);
  const c = centre(r);
  return img.setPosition(c.x, c.y).setScale(scale);
}

function ornament(s: ActivityScene, color: XmasColor, size: number): Phaser.GameObjects.Graphics {
  const g = s.add.graphics();
  const r = size / 2.5;
  drawOrnament(g, 0, r * 0.25, r, COLOR[color]);
  return g;
}

// CO-01 Ornament hunt.
const ORNAMENT_ASK: Record<XmasColor, string> = {
  red: line('christmas.ornament-hunt.ask.red'),
  blue: line('christmas.ornament-hunt.ask.blue'),
  yellow: line('christmas.ornament-hunt.ask.yellow'),
  purple: line('christmas.ornament-hunt.ask.purple'),
  orange: line('christmas.ornament-hunt.ask.orange'),
};
const COLOR_HINT: Record<XmasColor, string> = {
  red: line('christmas.tree.again.red'),
  blue: line('christmas.tree.again.blue'),
  yellow: line('christmas.tree.again.yellow'),
  purple: line('christmas.tree.again.purple'),
  orange: line('christmas.tree.again.orange'),
};

export function ornamentHuntView(s: ActivityScene): CollectView<XmasColor> {
  const level = s.level;
  const setup = ornamentHunt(level, s.rng);
  return new CollectView(s, {
    setup,
    ground: Palette.snow,
    patch: Palette.snowShade,
    item: (kind, _look, size) => [ornament(s, kind, size)],
    binArt: (i, r) => {
      const basket = artImage(s, Tex.CollectBasket, r);
      // The basket wears the color it wants, so no reading or color words are needed.
      const g = ornament(s, setup.bins[i].kind, 54);
      g.setPosition(basket.x, basket.y + 4);
    },
    intro: [line('christmas.ornament-hunt.intro')],
    ask: (i) => (ORNAMENT_LEVELS[level].spare ? [ORNAMENT_ASK[setup.bins[i].kind], countLine(setup.bins[i].need)] : [ORNAMENT_ASK[setup.bins[i].kind]]),
    hint: (_f, want) => COLOR_HINT[want ?? 'red'],
    count: ORNAMENT_LEVELS[level].spare > 0,
    done: line('christmas.ornament-hunt.done'),
    shelf: (f) => shelfItem('ornament-hunt', f.kind, f.look),
  });
}

const COUNT: Record<number, string> = {
  3: line('numbers.3'),
  4: line('numbers.4'),
};
function countLine(n: number): string {
  return COUNT[n] ?? COUNT[3];
}

// CO-02 Wreath walk.
type WreathPart = 'pinecone' | 'holly';
export function wreathWalkView(s: ActivityScene): CollectView<WreathPart> {
  const level = s.level;
  const setup = wreathWalk(level);
  const pairs = WREATH_LEVELS[level].pairs;
  const part = (kind: WreathPart, size: number) => fit(s.add.image(0, 0, kind === 'pinecone' ? Tex.Pinecone : Tex.Holly), size);
  return new CollectView(s, {
    setup,
    ground: Palette.snow,
    patch: Palette.snowShade,
    item: (kind, _look, size) => (kind === 'pinecone' && pairs && size > 50 ? [part(kind, size * 0.8).setX(-16), part(kind, size * 0.8).setX(18).setAngle(12)] : [part(kind, size)]),
    binArt: (i, r) => {
      const w = artImage(s, Tex.Wreath, r, 0.8);
      part(setup.bins[i].kind, 46).setPosition(w.x, w.y);
    },
    intro: [line('christmas.wreath-walk.intro')],
    ask: (i) => [pairs ? line('christmas.wreath-walk.ask.pairs') : setup.bins[i].kind === 'pinecone' ? line('christmas.wreath-walk.ask.pinecone') : line('christmas.wreath-walk.ask.holly')],
    hint: (_f, want) => (want === 'holly' ? line('christmas.wreath-walk.hint.holly') : line('christmas.wreath-walk.hint.pinecone')),
    perRow: 5,
    count: true,
    done: line('christmas.wreath-walk.done'),
    shelf: (f) => shelfItem('wreath-walk', f.kind, f.look),
  });
}

// CO-03 Gelt hunt.
type GeltFind = 'gelt' | 'dreidel';
export function geltHuntView(s: ActivityScene): CollectView<GeltFind> {
  const level = s.level;
  return new CollectView(s, {
    setup: geltHunt(level),
    ground: Palette.lilac,
    patch: Palette.night,
    item: (kind, _look, size) => [kind === 'gelt' ? fit(s.add.image(0, 0, Tex.Gelt), size * 0.75) : fit(s.add.image(0, 0, Tex.Dreidel), size)],
    binArt: (_i, r) => artImage(s, Tex.Pouch, r, 0.9),
    // Counted out in fives: the pouch's dots are rows of five.
    perRow: 5,
    intro: [line('hanukkah.gelt-hunt.intro')],
    hint: () => line('hanukkah.gelt-hunt.hint'),
    count: true,
    done: line('hanukkah.gelt-hunt.done'),
    shelf: (f) => shelfItem('gelt-hunt', f.kind, f.look),
  });
}

// CO-04 Dreidel letter hunt.
const LETTER_TEX: Record<DreidelLetter, TexKey> = { nun: Tex.LetterNun, gimel: Tex.LetterGimel, hei: Tex.LetterHei, shin: Tex.LetterShin };
const LETTER_NAME: Record<DreidelLetter, string> = {
  nun: line('hanukkah.dreidel.letter.nun'),
  gimel: line('hanukkah.dreidel.letter.gimel'),
  hei: line('hanukkah.dreidel.letter.hei'),
  shin: line('hanukkah.dreidel.letter.shin'),
};
const LETTER_HINT: Record<DreidelLetter, string> = {
  nun: line('hanukkah.dreidel-letters.hint.nun'),
  gimel: line('hanukkah.dreidel-letters.hint.gimel'),
  hei: line('hanukkah.dreidel-letters.hint.hei'),
  shin: line('hanukkah.dreidel-letters.hint.shin'),
};
const LETTER_MEANS: Record<DreidelLetter, string> = {
  nun: line('hanukkah.dreidel-letters.means.nun'),
  gimel: line('hanukkah.dreidel-letters.means.gimel'),
  hei: line('hanukkah.dreidel-letters.means.hei'),
  shin: line('hanukkah.dreidel-letters.means.shin'),
};

/** A dreidel letter's round tile and the letter on it, as shares of the item's size (the tile stays under MIN_FIND_GAP across). */
const LETTER_TILE = { r: 0.56, letter: 0.72 } as const;

export function dreidelLettersView(s: ActivityScene): CollectView<DreidelLetter> {
  const level = s.level;
  const l = LETTER_LEVELS[level];
  const setup = dreidelLetters(level, s.rng);
  const slot = (r: Rect): FieldPoint => ({ x: r.x + r.w - 70, y: r.y + r.h / 2 });
  return new CollectView(s, {
    setup,
    ground: Palette.lilac,
    patch: Palette.night,
    // Each letter lies on a pale round tile: on the bare ground its ink ran into the dark patches.
    item: (kind, _look, size) => [s.add.circle(0, 0, size * LETTER_TILE.r, Palette.cream).setStrokeStyle(Math.max(2, size * 0.045), Palette.ink), fit(s.add.image(0, 0, LETTER_TEX[kind]), size * LETTER_TILE.letter)],
    // Each card is one side of the big dreidel: a small dreidel, then the side's face where the letter goes.
    binArt: (i, r) => {
      const c = centre(r);
      fit(s.add.image(r.x + 50, c.y, Tex.Dreidel), Math.min(100, r.h - 16));
      const p = slot(r);
      const g = s.add.graphics();
      g.fillStyle(Palette.gold, 1).fillRoundedRect(p.x - 46, p.y - 48, 92, 96, 16);
      g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(p.x - 46, p.y - 48, 92, 96, 16);
      // L1: the side shows the letter to match, faintly.
      if (l.show) fit(s.add.image(p.x, p.y, LETTER_TEX[setup.bins[i].kind]), 70).setAlpha(0.35);
    },
    slots: (_i, r) => [slot(r)],
    slotSize: 72,
    slotDots: false,
    intro: [line('hanukkah.dreidel-letters.intro')],
    ask: (i) => [line('hanukkah.dreidel-letters.find'), LETTER_NAME[setup.bins[i].kind]],
    hint: (_f, want) => LETTER_HINT[want ?? 'nun'],
    afterRight: (f) => (l.means ? [LETTER_NAME[f.kind], LETTER_MEANS[f.kind]] : [LETTER_NAME[f.kind]]),
    done: line('hanukkah.dreidel-letters.done'),
    shelf: (f) => shelfItem('dreidel-letters', f.kind, f.look),
  });
}

// CO-05 Harvest walk.
const PRODUCE_TEX: Record<Produce, readonly TexKey[]> = { fruit: [Tex.Apple, Tex.Banana], vegetable: [Tex.Carrot, Tex.Greens], grain: [Tex.Wheat] };
const PRODUCE_IS: Record<Produce, string> = {
  fruit: line('kwanzaa.harvest-walk.is.fruit'),
  vegetable: line('kwanzaa.harvest-walk.is.vegetable'),
  grain: line('kwanzaa.harvest-walk.is.grain'),
};

export function harvestWalkView(s: ActivityScene): CollectView<Produce> {
  const level = s.level;
  const setup = harvestWalk(level);
  const produce = (kind: Produce, look: number, size: number) => fit(s.add.image(0, 0, PRODUCE_TEX[kind][look % PRODUCE_TEX[kind].length]), size);
  return new CollectView(s, {
    setup,
    ground: Palette.earth,
    patch: Palette.earthDark,
    item: (kind, look, size) => [produce(kind, look, size)],
    binArt: (i, r) => {
      const b = artImage(s, Tex.CollectBasket, r);
      // The basket shows what goes in it: an apple, a carrot, the wheat.
      produce(setup.bins[i].kind, 0, Math.min(60, b.displayHeight * 0.7)).setPosition(b.x, b.y - b.displayHeight * 0.2);
    },
    intro: setup.style === 'sort' ? [line('kwanzaa.harvest-walk.intro'), line('kwanzaa.harvest-walk.sort')] : [line('kwanzaa.harvest-walk.intro')],
    ask: () => [line('kwanzaa.harvest-walk.ask.fruit')],
    hint: (f, want) => (want ? line('kwanzaa.harvest-walk.again') : PRODUCE_IS[f.kind]),
    done: line('kwanzaa.harvest-walk.done'),
    shelf: (f) => shelfItem('harvest-walk', f.kind, f.look),
  });
}

// CO-06 Corn for each child.
type CornFind = 'corn' | 'fruit';
const CHILDREN = [Tex.ChildA, Tex.ChildB, Tex.ChildC, Tex.ChildD] as const;
const PARENTS = [Tex.ParentA, Tex.ParentB] as const;
/** How long the family picture shows before it hides (L3). */
const LOOK_MS = 3500;

export function cornForEachView(s: ActivityScene): CollectView<CornFind> {
  const level = s.level;
  const setup = cornForEach(level, s.rng);
  const order = shuffle(s.rng, CHILDREN);
  const kids = Array.from({ length: setup.children }, (_, i) => order[i % order.length]);
  const parents = s.rng() < 0.5 ? [...PARENTS] : [PARENTS[Math.floor(s.rng() * 2)]];
  // The parents at the back, the children in rows of three in front, and the mkeka below
  // where each child's ear of corn is laid, in the same place as the child stands.
  const rows = Math.ceil(setup.children / 3);
  const column = (k: number, r: Rect): number => {
    const inRow = Math.floor(k / 3) === 0 ? Math.min(3, setup.children) : setup.children - 3;
    return r.x + r.w / 2 + ((k % 3) - (inRow - 1) / 2) * 68;
  };
  const kidAt = (k: number, r: Rect): FieldPoint => ({ x: column(k, r), y: r.y + 280 + Math.floor(k / 3) * 100 });
  const matAt = (r: Rect): FieldPoint => ({ x: r.x + r.w / 2, y: r.y + r.h - 78 });
  const slotAt = (k: number, r: Rect): FieldPoint => ({ x: column(k, r), y: matAt(r).y + (rows === 1 ? 0 : Math.floor(k / 3) === 0 ? -28 : 28) });
  let cover: Phaser.GameObjects.Graphics | null = null;
  let peeking = false;
  const corn = (size: number) => fit(s.add.image(0, 0, Tex.Corn), size);
  const fruit = (size: number) => fit(s.add.image(0, 0, Tex.Apple), size * 0.8);
  return new CollectView(s, {
    setup,
    ground: Palette.earth,
    patch: Palette.earthDark,
    item: (kind, _look, size) => [kind === 'corn' ? corn(size) : fruit(size)],
    binArt: (_i, r) => {
      const c = centre(r);
      parents.forEach((p, k) => s.add.image(c.x + (k - (parents.length - 1) / 2) * 84, r.y + 172, p).setOrigin(0.5, 1).setScale(0.7));
      const m = matAt(r);
      s.add.image(m.x, m.y, Tex.Mkeka).setScale(1.2);
      kids.forEach((t, k) => {
        const at = kidAt(k, r);
        s.add.image(at.x, at.y, t).setOrigin(0.5, 1).setScale(0.62);
      });
    },
    tall: true,
    slots: (_i, r) => kids.map((_, k) => slotAt(k, r)),
    intro: [line('kwanzaa.corn-for-each.intro')],
    hint: () => line('kwanzaa.corn-for-each.again'),
    count: true,
    done: line('kwanzaa.corn-for-each.done'),
    shelf: (f) => shelfItem('corn-for-each', f.kind, f.look),
    ready: (view) => {
      if (!setup.hide) return;
      // L3: a cloth covers the children after a look; tapping the picture peeks.
      const r = view.cards[0];
      const g = s.add.graphics().setDepth(6).setAlpha(0);
      g.fillStyle(Palette.kwanzaaGreen, 1).fillRoundedRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12, 20);
      g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12, 20);
      g.fillStyle(Palette.kwanzaaRed, 1).fillRect(r.x + 6, r.y + 60, r.w - 12, 22);
      g.fillStyle(Palette.candleBlack, 1).fillRect(r.x + 6, r.y + 82, r.w - 12, 22);
      cover = g.setName('family-cover');
      s.time.delayedCall(LOOK_MS, () => {
        s.tweens.add({ targets: g, alpha: 1, duration: 400 });
        s.setInstruction(line('kwanzaa.corn-for-each.remember'));
        // The look may end while the opening is still being said: the new question waits its turn.
        s.afterOpening(() => s.hear([line('kwanzaa.corn-for-each.remember')]));
      });
    },
    binTap: () => {
      if (!cover || peeking || cover.alpha < 1) return;
      peeking = true;
      const g = cover;
      thereAndBack(s, g, { alpha: 0 }, { duration: 250, hold: 2000, onComplete: () => (peeking = false) });
    },
  });
}
