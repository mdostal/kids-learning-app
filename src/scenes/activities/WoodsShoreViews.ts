import type Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import type { Find } from '../../core/activities/finds/collect';
import type { FieldPoint } from '../../core/activities/finds/daily';
import { COLOR_MARK, HUNT_THINGS, huntSetup, MostPool, poolCounts, shellScale, shellSetup, SHELL_LEVELS, tideSetup, TIDE_POOL, TIDE_POOLS, type HuntColor, type ShellKind, type TideKind } from '../../core/activities/finds/shore';
import { FIREFLY_LEVELS, fireflySetup, LEAF_LEVELS, leafOf, leafSetup, type LeafColor, type LeafShape } from '../../core/activities/finds/woods';
import { shelfItem } from '../../core/finds';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene } from './ActivityScene';
import { CollectView, fit, NUMBER, type Rect } from './CollectView';
import { numberStyle, tapZone } from './common';
import { artImage, centre } from './FindsViews';
import { COLOR } from './shapes';

/*
 * Whisper Woods and Shell Shore (plan 5.4, CO-10 to CO-13 and CO-18, story K14):
 * each is the walk-and-collect engine with its own items, bins and lines. The
 * rules are in src/core/activities/finds/woods.ts and shore.ts.
 */

const INK = Palette.ink;

// Line families looked up by key. Each caller passes lineGroup('<prefix>') with a literal prefix, which marks the whole family as spoken for the line test.
export function family(prefix: string, group: readonly string[]): (key: string | number) => string {
  const ids = new Set(group);
  return (key) => {
    const id = `${prefix}${key}`;
    if (!ids.has(id)) throw new Error(`No line "${id}"`);
    return id;
  };
}

// CO-10 Firefly numbers -----------------------------------------------------

/**
 * A firefly and its number, as shares of the item's size: the firefly a little
 * smaller and lifted, and under it a pale round light with the number in it.
 */
const FIREFLY_NUMBER = { body: 0.78, lift: 0.2, dy: 0.24, r: 0.25, one: 0.4, two: 0.32 } as const;

export function fireflyNumbersView(s: ActivityScene): CollectView<string> {
  const level = s.level;
  const l = FIREFLY_LEVELS[level];
  const after = family('woods.firefly-numbers.after.', lineGroup('woods.firefly-numbers.after.'));
  const twos = family('woods.firefly-numbers.twos.', lineGroup('woods.firefly-numbers.twos.'));
  const setup = fireflySetup(level);
  // The number rides on a pale light under the firefly: ink on its dark body, in the dark field, could not be read.
  const firefly = (n: string, size: number): (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Arc)[] => {
    const img = fit(s.add.image(0, -size * FIREFLY_NUMBER.lift, Tex.Firefly), size * FIREFLY_NUMBER.body);
    const light = s.add.circle(0, size * FIREFLY_NUMBER.dy, size * FIREFLY_NUMBER.r, Palette.star).setStrokeStyle(Math.max(2, size * 0.04), Palette.ink);
    const num = s.add.text(0, size * FIREFLY_NUMBER.dy, n, numberStyle(Math.round(size * (n.length > 1 ? FIREFLY_NUMBER.two : FIREFLY_NUMBER.one)))).setOrigin(0.5);
    return [img, light, num];
  };
  let jar: FieldPoint = { x: 0, y: 0 };
  return new CollectView(s, {
    setup,
    ground: Palette.night,
    patch: Palette.nightHigh,
    item: (kind, _look, size) => firefly(kind, size),
    shared: true,
    perRow: 5,
    binArt: (_i, r) => {
      const img = artImage(s, Tex.FireflyJar, r, 1.4);
      jar = { x: img.x, y: img.y };
    },
    intro: [l.step === 2 ? line('woods.firefly-numbers.intro-twos') : line('woods.firefly-numbers.intro')],
    // Each firefly is its own question: "What comes after three?", said and heard before the next catch.
    ask: (i) => {
      const prev = Number(setup.bins[i]?.kind) - l.step;
      if (i === 0 || !(prev >= l.from)) return [line('woods.firefly-numbers.first')];
      return [l.step === 2 ? twos(prev) : after(prev)];
    },
    hint: (_f, want) => {
      const prev = Number(want) - l.step;
      if (prev < l.from) return line('woods.firefly-numbers.first');
      return l.step === 2 ? twos(prev) : after(prev);
    },
    afterRight: (f) => [NUMBER[Number(f.kind)]],
    done: line('woods.firefly-numbers.done'),
    shelf: (f) => shelfItem('firefly-numbers', f.kind, f.look),
    // The jar opens and the fireflies fly off, back home to the night (none are kept).
    finale: (finish) => {
      for (let k = 0; k < 6; k++) {
        const f = fit(s.add.image(jar.x, jar.y, Tex.Firefly), 40).setDepth(20);
        s.tweens.add({ targets: f, x: jar.x - 300 + k * 110, y: -60, alpha: 0.2, angle: 30 - k * 12, duration: 1100, delay: k * 90, ease: 'Sine.easeIn', onComplete: () => f.destroy() });
      }
      s.time.delayedCall(700, finish);
    },
  });
}

// CO-11 Leaf collector -------------------------------------------------------

const LEAF_FILL: Record<LeafColor, number> = { green: COLOR.green, orange: COLOR.orange };

/** A leaf centred on (0, 0) about `size` tall, in code so its color can change (no tint). */
export function drawLeaf(g: Phaser.GameObjects.Graphics, shape: LeafShape, fill: number, size: number): Phaser.GameObjects.Graphics {
  const s = size;
  const w = Math.max(3, Math.round(s / 22));
  g.lineStyle(w, INK, 1);
  // The stem first, so the leaf covers its top.
  g.lineBetween(0, s * 0.18, 0, s * 0.48);
  g.fillStyle(fill, 1);
  if (shape === 'round') {
    g.fillCircle(0, -s * 0.06, s * 0.34).strokeCircle(0, -s * 0.06, s * 0.34);
  } else if (shape === 'pointy') {
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    for (let k = 0; k <= 32; k++) {
      const t = (k / 32) * Math.PI * 2;
      const sin = Math.sin(t);
      pts.push({ x: s * 0.26 * sin * Math.abs(sin) ** 0.3, y: -s * 0.06 - s * 0.4 * Math.cos(t) });
    }
    g.fillPoints(pts, true).strokePoints(pts, true);
  } else {
    for (const [x, y] of [
      [0, -0.24],
      [-0.2, 0.0],
      [0.2, 0.0],
    ])
      g.fillCircle(x * s, y * s, s * 0.2).strokeCircle(x * s, y * s, s * 0.2);
    g.fillCircle(0, -s * 0.06, s * 0.14);
  }
  // The middle vein.
  g.lineStyle(Math.max(2, w - 1), INK, 0.5).lineBetween(0, s * 0.18, 0, -s * 0.28);
  return g;
}

/** A leaf basket's cue leaf: at most this big, this far inside the card's art area top and bottom, its middle this share of the way across. */
const LEAF_CUE = { max: 110, pad: 18, at: 0.28 } as const;

export function leafSortView(s: ActivityScene): CollectView<string> {
  const level = s.level;
  const l = LEAF_LEVELS[level];
  const is = family('woods.leaf-sort.is.', lineGroup('woods.leaf-sort.is.'));
  const setup = leafSetup(level, s.rng);
  return new CollectView(s, {
    setup,
    ground: Palette.grass,
    patch: Palette.grassDark,
    item: (kind, look, size) => {
      const { shape, color } = leafOf(kind, look);
      return [drawLeaf(s.add.graphics(), shape, LEAF_FILL[color], size)];
    },
    binArt: (i, r) => {
      const { shape, color } = leafOf(setup.bins[i].kind);
      // The leaf this basket wants stands big beside the basket: its shape, and its color too when color matters (L3).
      // It used to be a small tag on top of the basket's own painted leaves, and with four baskets it could not be told apart.
      const size = Math.min(LEAF_CUE.max, r.h - LEAF_CUE.pad);
      drawLeaf(s.add.graphics(), shape, l.byColor ? LEAF_FILL[color] : Palette.cream, size).setPosition(r.x + r.w * LEAF_CUE.at, centre(r).y);
      artImage(s, Tex.LeafBasket, { x: r.x + r.w / 2, y: r.y, w: r.w / 2, h: r.h });
    },
    intro: [l.byColor ? line('woods.leaf-sort.intro-color') : line('woods.leaf-sort.intro')],
    hint: (f) => {
      const { shape, color } = leafOf(f.kind, f.look);
      return l.byColor ? is(`${shape}-${color}`) : is(shape);
    },
    done: line('woods.leaf-sort.done'),
    shelf: (f) => shelfItem('leaf-sort', f.kind, f.look),
  });
}

// CO-12 Shell sizes ----------------------------------------------------------

export function shellSortView(s: ActivityScene): CollectView<ShellKind> {
  const level = s.level;
  const order = SHELL_LEVELS[level].order;
  const is = family('shore.shell-sort.is.', lineGroup('shore.shell-sort.is.'));
  const setup = shellSetup(level);
  const shell = (kind: ShellKind, size: number) => fit(s.add.image(0, 0, Tex.Shell), size * shellScale(kind));
  const MINI = 46;
  const rowAt = (k: number, r: Rect): FieldPoint => ({ x: r.x + 30 + (k * (r.w - 60)) / 4, y: r.y + r.h * 0.62 });
  return new CollectView(s, {
    setup,
    ground: Palette.applesauce,
    patch: Palette.cream,
    item: (kind, _look, size) => [shell(kind, size)],
    ...(order
      ? {
          // L3: one plank on the sand with a faint outline for each shell, smallest on the left.
          shared: true,
          slots: (_i: number, r: Rect) => [0, 1, 2, 3, 4].map((k) => rowAt(k, r)),
          slotSize: MINI,
          slotDots: false,
          binArt: (_i: number, r: Rect) => {
            const g = s.add.graphics();
            const y = rowAt(0, r).y + 28;
            g.fillStyle(Palette.wood, 1).fillRoundedRect(r.x + 10, y, r.w - 20, 20, 8);
            g.lineStyle(4, INK, 1).strokeRoundedRect(r.x + 10, y, r.w - 20, 20, 8);
            setup.bins.forEach((b, k) => {
              const p = rowAt(k, r);
              shell(b.kind, MINI).setPosition(p.x, p.y).setAlpha(0.28);
            });
            artImage(s, Tex.Bucket, { ...r, h: r.h * 0.45 }, 0.5);
          },
        }
      : {
          binArt: (i: number, r: Rect) => {
            const b = artImage(s, Tex.Bucket, r, 0.9);
            // The bucket shows the size of shell it wants.
            shell(setup.bins[i].kind, Math.min(70, b.displayHeight * 0.6)).setPosition(b.x, b.y + b.displayHeight * 0.08);
          },
        }),
    intro: [order ? line('shore.shell-sort.intro-order') : line('shore.shell-sort.intro')],
    hint: (f) => (order ? line('shore.shell-sort.again-order') : is(f.kind)),
    done: line('shore.shell-sort.done'),
    shelf: (f) => shelfItem('shell-sort', f.kind, f.look),
  });
}

// CO-13 Tide pool count ------------------------------------------------------

const TIDE_TEX: Record<TideKind, string> = { starfish: Tex.Starfish, crab: Tex.Crab, snail: Tex.Snail };
const TIDE_ASK: Record<TideKind, string> = {
  starfish: line('shore.tide-pool-count.ask.starfish'),
  crab: line('shore.tide-pool-count.ask.crab'),
  snail: line('shore.tide-pool-count.ask.snail'),
};
const TIDE_AGAIN: Record<TideKind, string> = {
  starfish: line('shore.tide-pool-count.again.starfish'),
  crab: line('shore.tide-pool-count.again.crab'),
  snail: line('shore.tide-pool-count.again.snail'),
};
const { w: POOL_W, h: POOL_H, rim: POOL_RIM, rimDrop: POOL_RIM_DROP } = TIDE_POOL;

export function tidePoolCountView(s: ActivityScene): CollectView<TideKind> {
  const level = s.level;
  const setup = tideSetup(level, s.rng);
  return new CollectView(s, {
    setup,
    ground: Palette.snowShade,
    patch: Palette.silver,
    field: () => {
      const g = s.add.graphics();
      for (const p of TIDE_POOLS) {
        g.fillStyle(Palette.silver, 1).fillEllipse(p.x, p.y + POOL_RIM_DROP, POOL_W + POOL_RIM, POOL_H + POOL_RIM);
        g.fillStyle(Palette.blue, 0.75).fillEllipse(p.x, p.y, POOL_W, POOL_H);
        g.fillStyle(Palette.skyHigh, 0.5).fillEllipse(p.x - 30, p.y - 40, POOL_W * 0.5, POOL_H * 0.3);
        g.lineStyle(5, INK, 0.6).strokeEllipse(p.x, p.y, POOL_W, POOL_H);
      }
    },
    photo: true,
    item: (kind, _look, size) => [fit(s.add.image(0, 0, TIDE_TEX[kind]), size * 0.85)],
    binArt: (i, r) => {
      const b = artImage(s, Tex.FieldBook, r, 0.9);
      fit(s.add.image(b.x + b.displayWidth * 0.12, b.y, TIDE_TEX[setup.bins[i].kind]), Math.min(56, b.displayHeight * 0.5));
    },
    perRow: 5,
    intro: [line('shore.tide-pool-count.intro')],
    ask: (i) => [TIDE_ASK[setup.bins[i].kind]],
    hint: (_f, want) => TIDE_AGAIN[want ?? 'starfish'],
    count: true,
    done: line('shore.tide-pool-count.done'),
    shelf: (f) => shelfItem('tide-pool-count', f.kind, f.look),
    // L3: then "which pool had the most?"
    finaleAsks: setup.most,
    finale: setup.most
      ? (finish) => {
          const q = new MostPool(s.mode, poolCounts(setup.finds));
          const ask = line('shore.tide-pool-count.most');
          const answer = TIDE_POOLS[q.answer];
          s.setInstruction(ask);
          s.hear([ask]);
          s.locked = false;
          s.setTarget(answer.x, answer.y);
          TIDE_POOLS.forEach((p, i) =>
            tapZone(s, p.x, p.y, POOL_W, POOL_H, () => {
              if (s.locked) return;
              const out = q.pick(i);
              s.feedback(out, { say: line('shore.tide-pool-count.most-again'), show: () => s.glow(answer.x, answer.y, 150) });
              if (out.verdict === 'right') {
                s.locked = true;
                finish();
              }
            })
              .setName(`pool-${i}`)
              .setDepth(30),
          );
        }
      : undefined,
  });
}

// CO-18 Color hunt -----------------------------------------------------------

const HUNT_FILL: Record<HuntColor, number> = { red: COLOR.red, blue: COLOR.blue, yellow: COLOR.yellow, green: COLOR.green, orange: COLOR.orange, purple: COLOR.purple };

/** A color's white pattern mark centred on (x, y), about 2r across. */
export function drawMark(g: Phaser.GameObjects.Graphics, color: HuntColor, x: number, y: number, r: number): void {
  g.fillStyle(Palette.white, 1).lineStyle(Math.max(2, r / 5), INK, 0.8);
  const poly = (pts: [number, number][]) => {
    const v = pts.map(([px, py]) => ({ x: x + px * r, y: y + py * r }));
    g.fillPoints(v, true).strokePoints(v, true);
  };
  switch (COLOR_MARK[color]) {
    case 'dot':
      g.fillCircle(x, y, r * 0.7).strokeCircle(x, y, r * 0.7);
      break;
    case 'triangle':
      poly([
        [0, -0.9],
        [0.9, 0.7],
        [-0.9, 0.7],
      ]);
      break;
    case 'square':
      poly([
        [-0.7, -0.7],
        [0.7, -0.7],
        [0.7, 0.7],
        [-0.7, 0.7],
      ]);
      break;
    case 'cross':
      poly([
        [-0.3, -0.9],
        [0.3, -0.9],
        [0.3, -0.3],
        [0.9, -0.3],
        [0.9, 0.3],
        [0.3, 0.3],
        [0.3, 0.9],
        [-0.3, 0.9],
        [-0.3, 0.3],
        [-0.9, 0.3],
        [-0.9, -0.3],
        [-0.3, -0.3],
      ]);
      break;
    case 'diamond':
      poly([
        [0, -0.95],
        [0.75, 0],
        [0, 0.95],
        [-0.75, 0],
      ]);
      break;
    case 'star':
      poly(Array.from({ length: 10 }, (_, k): [number, number] => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const d = k % 2 ? 0.42 : 1;
        return [Math.cos(a) * d, Math.sin(a) * d];
      }));
      break;
  }
}

/** A ball, a flag or a spade in a color, with that color's mark on it. */
export function drawThing(g: Phaser.GameObjects.Graphics, thing: (typeof HUNT_THINGS)[number], color: HuntColor, size: number): Phaser.GameObjects.Graphics {
  const s = size;
  const w = Math.max(3, Math.round(s / 22));
  const fill = HUNT_FILL[color];
  if (thing === 'ball') {
    g.fillStyle(fill, 1).lineStyle(w, INK, 1).fillCircle(0, 0, s * 0.38).strokeCircle(0, 0, s * 0.38);
    drawMark(g, color, 0, 0, s * 0.15);
  } else if (thing === 'flag') {
    g.fillStyle(Palette.wood, 1).lineStyle(w, INK, 1).fillRect(-s * 0.34, -s * 0.46, s * 0.07, s * 0.92).strokeRect(-s * 0.34, -s * 0.46, s * 0.07, s * 0.92);
    const v = [
      { x: -s * 0.27, y: -s * 0.44 },
      { x: s * 0.42, y: -s * 0.2 },
      { x: -s * 0.27, y: s * 0.06 },
    ];
    g.fillStyle(fill, 1).fillPoints(v, true).strokePoints(v, true);
    drawMark(g, color, -s * 0.06, -s * 0.19, s * 0.11);
  } else {
    g.fillStyle(Palette.wood, 1).lineStyle(w, INK, 1).fillRect(-s * 0.05, -s * 0.47, s * 0.1, s * 0.45).strokeRect(-s * 0.05, -s * 0.47, s * 0.1, s * 0.45);
    const v = [
      { x: -s * 0.24, y: -s * 0.04 },
      { x: s * 0.24, y: -s * 0.04 },
      { x: s * 0.18, y: s * 0.3 },
      { x: 0, y: s * 0.46 },
      { x: -s * 0.18, y: s * 0.3 },
    ];
    g.fillStyle(fill, 1).fillPoints(v, true).strokePoints(v, true);
    drawMark(g, color, 0, s * 0.17, s * 0.12);
  }
  return g;
}

export function colorHuntView(s: ActivityScene): CollectView<HuntColor> {
  const level = s.level;
  const setup = huntSetup(level, s.rng);
  const find = family('colors.find.', lineGroup('colors.find.'));
  const look = family('colors.look.', lineGroup('colors.look.'));
  const thisOne = family('colors.this.', lineGroup('colors.this.'));
  return new CollectView(s, {
    setup,
    ground: Palette.applesauce,
    patch: Palette.cream,
    item: (kind, l, size) => [drawThing(s.add.graphics(), HUNT_THINGS[l % HUNT_THINGS.length], kind, size)],
    binArt: (i, r) => {
      const b = artImage(s, Tex.ColorBucket, r, 1.2);
      // The bucket wears its color and mark, so no color words are needed.
      const kind = setup.bins[i].kind;
      const g = s.add.graphics();
      const rr = Math.min(28, b.displayHeight * 0.22);
      g.fillStyle(HUNT_FILL[kind], 1).lineStyle(4, INK, 1).fillCircle(b.x, b.y + b.displayHeight * 0.1, rr).strokeCircle(b.x, b.y + b.displayHeight * 0.1, rr);
      drawMark(g, kind, b.x, b.y + b.displayHeight * 0.1, rr * 0.5);
    },
    intro: setup.style === 'sort' ? [line('shore.color-hunt.intro'), line('shore.color-hunt.intro-two')] : [line('shore.color-hunt.intro')],
    ask: (i) => [find(setup.bins[i].kind)],
    hint: (f: Find<HuntColor>, want) => (want ? look(want) : thisOne(f.kind)),
    count: setup.style === 'in-turn',
    done: line('shore.color-hunt.done'),
    shelf: (f) => shelfItem('color-hunt', f.kind, f.look),
  });
}

