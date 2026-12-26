/**
 * The little films inside the "how to play" card: one per way of playing (DemoKind in
 * src/core/tutorials.ts), each fed by its game's own sample.
 *
 * The rule (founder, 2026-12-22): a film shows the real way to play, with the game's own pictures. A
 * game played by walking the guide shows the guide walking; a game played by tapping never shows a drag.
 *
 * A film is built once at time 0 and only ever asks the clock (`after`, `tween`) for time, so the card
 * can play it, jump to a step, or run it again (src/core/tutorialClock.ts). Step 1 fills the first
 * `step` milliseconds, step 2 the next; the star comes at twice that.
 */

import Phaser from 'phaser';
import { JigsawCut } from '../../core/activities/calm/jigsaw';
import { PUZZLE_PICTURES, puzzlePieces } from '../../core/activities/calm/jigsawPictures';
import { CANDLES, LIGHTING_ORDER } from '../../core/activities/kinara';
import { seededRng } from '../../core/activities/rules';
import { glyphStrokes, shapeStrokes, warmUpPath } from '../../core/activities/writing/geometry';
import { GRATE_TAPS } from '../../core/hanukkah/latkes';
import { HOLDERS } from '../../core/hanukkah/menorah';
import { Palette, PaletteHex } from '../../core/palette';
import type { ClockTween, TutorialClock } from '../../core/tutorialClock';
import type { SampleArt, TutorialSpec } from '../../core/tutorials';
import { DPR } from '../hiDpi';
import { Tex } from '../textures';
import { dropArt, makeJigsawArt, pieceFrame, type JigsawArt } from './calm/jigsawArt';
import { drawPuzzleScene } from './calm/puzzleScenes';
import { FONT } from './common';
import { movePicture } from './DreidelView';
import { CANDLE_HEIGHT, CUP_Y, holderX, SHAMASH_CUP_Y, SHAMASH_X } from './layout';
import { pieceBox } from './maker/pieces';
import { COLOR, drawBead, drawCandle, drawCrayon, drawFlame, drawOrnament, drawPresent, KWANZAA_COLOR } from './shapes';
import { fitImage, makeArt, resolveTex, stageHeight, WALK_GROUND } from './tutorialArt';

/**
 * The how-to card's jigsaw: the beach picture cut two by two, small. The cut is the first one whose
 * waiting pieces (0 and 3) each show a knob, and piece 0 a hollow too, so the film shows both.
 */
const HOW_TO_JIGSAW = (() => {
  const size = 156;
  for (let seed = 1; ; seed++) {
    const cut = new JigsawCut(2, size / 2, seededRng(seed));
    if (cut.kind(0, 'e') === 'tab' && cut.kind(0, 's') === 'blank' && cut.kind(3, 'n') === 'tab') return { cut, size, key: 'jigsaw-how-to' };
  }
})();
/** The card's cut picture: made the first time the card shows it and kept (it is small), so a replay has it at once. */
let howToArt: { art: JigsawArt | null; waiting: ((art: JigsawArt) => void)[] } | null = null;

function howToJigsawArt(scene: Phaser.Scene, then: (art: JigsawArt) => void): void {
  const { cut, key } = HOW_TO_JIGSAW;
  if (howToArt?.art && scene.textures.exists(howToArt.art.face)) return then(howToArt.art);
  if (howToArt && !howToArt.art) {
    howToArt.waiting.push(then);
    return;
  }
  const picture = PUZZLE_PICTURES[0];
  dropArt(scene, key);
  const made = (howToArt = { art: null as JigsawArt | null, waiting: [then] });
  // Kept for the next time the card opens, so it is made whoever is still looking.
  makeJigsawArt(scene, { key, pic: { draw: (g) => drawPuzzleScene(g, picture.scene), pieces: puzzlePieces(picture) }, cut, res: DPR, faint: true, alive: () => true }, (art) => {
    if (!art) {
      howToArt = null;
      return;
    }
    made.art = art;
    for (const fn of made.waiting.splice(0)) fn(art);
  });
}

type Hand = Phaser.GameObjects.Image;
type Graphics = Phaser.GameObjects.Graphics;
type Movable = Phaser.GameObjects.GameObject & { x: number; y: number };
interface Point {
  x: number;
  y: number;
}

/** Games where something rides the traced path to a goal, as in the game itself. */
const RIDES: Partial<Record<string, { rider: string; goal: string }>> = {
  maze: { rider: Tex.Sled, goal: Tex.Present },
  'warm-up-lines': { rider: Tex.Ladybug, goal: Tex.BugHome },
  'cursive-warm-up': { rider: Tex.Kite, goal: Tex.Cloud },
};

/** How big a placed piece is drawn on a shrunken scene (a little bigger than true, so it can be seen). */
function placedBox(art: SampleArt): number {
  if (art.art === 'piece') return Phaser.Math.Clamp(pieceBox(art.kind) * 0.45, 28, 110);
  if (art.art === 'snowball') return 68;
  return 40;
}

export class TutorialDemo {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly stage: Phaser.GameObjects.Container,
    private readonly clock: TutorialClock,
    private readonly spec: TutorialSpec,
    private readonly calm: boolean,
    /** How long one step lasts. */
    private readonly S: number,
  ) {}

  /** Put the sample on the stage and book its moves (call at clock time 0). */
  build(): void {
    switch (this.spec.demo) {
      case 'holiday':
        return this.demoHoliday();
      case 'picture-pair':
        return this.demoPicturePair();
      case 'drag-match':
        return this.demoDragMatch();
      case 'spell-blocks':
        return this.demoSpellBlocks();
      case 'tap-choice':
        return this.demoTapChoice();
      case 'count-tap':
        return this.demoCountTap();
      case 'trace-stroke':
        return this.demoTraceStroke();
      case 'sort-bins':
        return this.demoSortBins();
      case 'pattern-next':
        return this.demoPatternNext();
      case 'build-place':
        return this.demoBuildPlace();
      case 'paint-tap':
        return this.demoPaintTap();
      case 'memory-flip':
        return this.demoMemoryFlip();
      case 'music-tap':
        return this.demoMusicTap();
      case 'calm-breathe':
        return this.demoCalmBreathe();
      case 'hunt-find':
        return this.demoHuntFind();
      case 'walk':
        return this.demoWalk();
      case 'slide-word':
        return this.demoSlideWord();
    }
  }

  /** The last step: the star, over the finished sample. */
  star(): void {
    const veil = this.gfx();
    veil.fillStyle(Palette.white, 0.72).fillRoundedRect(-286, -99, 572, 198, 20);
    const glow = this.add(this.scene.add.circle(0, 0, 74, Palette.sun, 0.25));
    const star = this.add(this.scene.add.image(0, -6, Tex.Star).setScale(this.calm ? 1.05 : 0.2));
    const banner = this.gfx();
    banner.fillStyle(Palette.sun, 1).fillRoundedRect(-92, 48, 184, 34, 17);
    banner.lineStyle(3, Palette.sunDark, 1).strokeRoundedRect(-92, 48, 184, 34, 17);
    this.text(0, 65, 'You earned a star!', 18);
    if (!this.calm) {
      this.tween({ targets: star, scale: 1.15, angle: 12, duration: 360, ease: 'Back.easeOut' });
      this.tween({ targets: glow, scale: 1.25, alpha: 0.42, duration: 600, yoyo: true, repeat: 1 });
    }
  }

  // ---- The parts every film is made of ----

  private after(ms: number, fn: () => void): void {
    this.clock.after(ms, fn);
  }

  private tween(cfg: ClockTween): void {
    this.clock.tween(cfg);
  }

  private add<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.stage.add(obj);
    return obj;
  }

  private gfx(): Graphics {
    return this.add(this.scene.add.graphics());
  }

  private text(x: number, y: number, words: string, px: number, color: string = PaletteHex.ink): Phaser.GameObjects.Text {
    return this.add(this.scene.add.text(x, y, words, { fontFamily: FONT, fontSize: `${px}px`, fontStyle: 'bold', color }).setOrigin(0.5));
  }

  /** A loaded picture fitted into a box; a star stands in for one that is not loaded. */
  private image(key: string | undefined | null, x: number, y: number, box: number): Phaser.GameObjects.Image {
    return this.add(fitImage(this.scene, resolveTex(this.scene, key) ?? Tex.Star, box).setPosition(x, y));
  }

  private art(art: SampleArt, x: number, y: number, box: number): Phaser.GameObjects.Container {
    return this.add(makeArt(this.scene, art, box).setPosition(x, y));
  }

  /** A rounded card centred on (x, y). */
  private panel(g: Graphics, x: number, y: number, w: number, h: number, fill: number, stroke: number, r = 14, line = 3.5, fillAlpha = 1): Graphics {
    g.fillStyle(fill, fillAlpha).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
    g.lineStyle(line, stroke, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
    return g;
  }

  /** A cream tile with a word or letter on it, in its own container. */
  private tile(x: number, y: number, w: number, h: number, words: string, px: number): { box: Phaser.GameObjects.Container; bg: Graphics; label: Phaser.GameObjects.Text } {
    const box = this.add(this.scene.add.container(x, y));
    const bg = this.panel(this.scene.add.graphics(), 0, 0, w, h, Palette.cream, Palette.wood, 12);
    const label = this.scene.add.text(0, 0, words, { fontFamily: FONT, fontSize: `${px}px`, fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5);
    box.add([bg, label]);
    return { box, bg, label };
  }

  /** The hand that shows where a finger goes. It waits low on the stage, never hanging out of it. */
  private hand(x: number, y: number): Hand {
    return this.add(this.scene.add.image(Phaser.Math.Clamp(x, -262, 250), Math.min(y, 62), Tex.Hand).setScale(0.56).setOrigin(0.32, 0.15));
  }

  private ripple(x: number, y: number, color: number = Palette.sun): void {
    const ring = this.add(this.scene.add.circle(x, y, 12, color, 0));
    ring.setStrokeStyle(4, color, 0.95);
    this.tween({ targets: ring, scale: 2.8, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  }

  private check(x: number, y: number): Phaser.GameObjects.Container {
    const g = this.add(this.scene.add.container(x, y));
    const circle = this.scene.add.circle(0, 0, 17, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 1);
    const tick = this.scene.add.graphics();
    tick.lineStyle(5, Palette.white, 1).beginPath();
    tick.moveTo(-8, 0).lineTo(-2, 7).lineTo(9, -7);
    tick.strokePath();
    g.add([circle, tick]);
    if (!this.calm) {
      g.setScale(0.2);
      this.tween({ targets: g, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
    return g;
  }

  /** A quick grow and shrink, to say "this one". */
  private pulse(target: object, by = 1.15, times = 1): void {
    const o = target as { scaleX: number; scaleY: number };
    this.tween({ targets: o, scaleX: o.scaleX * by, scaleY: o.scaleY * by, duration: 160, yoyo: true, repeat: times - 1 });
  }

  /** The hand goes to a spot and taps it; `act` is what the tap does. */
  private tap(hand: Hand, at: number, x: number, y: number, act?: () => void, move = 300, color: number = Palette.sun): void {
    this.after(at, () => {
      this.stage.bringToTop(hand);
      this.tween({
        targets: hand, x: x + 6, y: y + 10, duration: move, ease: 'Sine.easeInOut',
        onComplete: () => {
          this.ripple(x, y, color);
          act?.();
          this.stage.bringToTop(hand);
        },
      });
    });
  }

  /** The hand goes to a thing, takes hold and drags it to a place. */
  private drag(hand: Hand, obj: Movable, at: number, to: Point, done?: () => void, scale?: number): void {
    this.after(at, () => {
      this.tween({
        targets: hand, x: obj.x + 6, y: obj.y + 10, duration: 280, ease: 'Sine.easeInOut',
        onComplete: () => {
          this.ripple(obj.x, obj.y);
          this.stage.bringToTop(obj);
          this.stage.bringToTop(hand);
          this.tween({ targets: obj, x: to.x, y: to.y, ...(scale ? { scale } : {}), duration: 640, ease: 'Cubic.easeInOut' });
          this.tween({ targets: hand, x: to.x + 6, y: to.y + 10, duration: 640, ease: 'Cubic.easeInOut', onComplete: done });
        },
      });
    });
  }

  /** The hand goes just before the star: after two steps, or after `steps` of them on a card with more. */
  private hide(hand: Hand, steps = 2): void {
    this.after(this.S * steps - 120, () => hand.setAlpha(0));
  }

  /** Move one hand through a list of taps. */
  private demonstrate(taps: { at: number; x: number; y: number; act: () => void }[]): void {
    const hand = this.hand(taps[0].x - 60, 46);
    for (const { at, x, y, act } of taps) this.tap(hand, at, x, y, act, 280);
    this.hide(hand);
  }

  // ---- Two pictures: tap one, then the other ----
  private demoPicturePair(): void {
    const pictures = this.spec.sample.pictures!;
    this.add(this.scene.add.image(0, 0, Tex.Arrow).setScale(0.65));
    this.demonstrate(pictures.map((art, i) => {
      const x = i ? 145 : -145;
      this.image(art, x, 0, 125);
      return { at: i * this.S + 220, x, y: 0, act: () => this.check(x + 55, -50) };
    }));
  }

  // ---- The first two moves on a real holiday board ----
  private demoHoliday(): void {
    const S = this.S;
    switch (this.spec.sample.board) {
      case 'menorah': {
        // Night one. Scale the actual menorah, its two candles and their cup positions together.
        const k = 0.48;
        this.add(this.scene.add.image(0, 16, Tex.Menorah).setScale(k));
        const candles = [
          { x: 0, y: 16 + (SHAMASH_CUP_Y - CUP_Y) * k, key: Tex.Shamash },
          { x: (holderX(HOLDERS - 1) - SHAMASH_X) * k, y: 16, key: Tex.Candle },
        ];
        this.demonstrate(candles.map(({ x, y, key }, i) => {
          this.add(this.scene.add.image(x, y, key).setScale(k).setOrigin(0.5, 1));
          return {
            at: i * S + 240, x, y: y - 28,
            act: () => this.add(this.scene.add.image(x, y - (CANDLE_HEIGHT - 6) * k, Tex.Flame).setScale(k).setOrigin(0.5, 1)),
          };
        }));
        break;
      }
      case 'kinara': {
        const holder = this.gfx();
        holder.lineStyle(5, Palette.ink).fillStyle(Palette.wood);
        holder.fillRoundedRect(-195, 36, 390, 26, 12).strokeRoundedRect(-195, 36, 390, 26, 12);
        holder.fillRect(-38, 62, 76, 22).strokeRect(-38, 62, 76, 22);
        const xFor = (i: number) => (i - 3) * 54;
        CANDLES.forEach((color, i) => drawCandle(holder, xFor(i), 36, 28, 82, KWANZAA_COLOR[color]));
        this.demonstrate(LIGHTING_ORDER.slice(0, 2).map((index, i) => ({
          at: i * S + 240, x: xFor(index), y: -10,
          act: () => drawFlame(holder, xFor(index), -55, 16),
        })));
        break;
      }
      case 'dreidel': {
        const dreidel = this.add(this.scene.add.image(-145, 0, Tex.Dreidel).setScale(0.6));
        const letter = this.add(this.scene.add.image(-145, -2, Tex.LetterGimel).setScale(0.6)).setVisible(false);
        this.add(this.scene.add.image(95, -36, Tex.Bowl).setScale(0.55));
        for (const x of [78, 112]) this.add(this.scene.add.image(x, -58, Tex.Gelt).setScale(0.47));
        const cards = [25, 165].map((x, i) => {
          const bg = this.scene.add.graphics().fillStyle(Palette.cream).lineStyle(6, Palette.ink);
          bg.fillRoundedRect(-95, -80, 190, 160, 24).strokeRoundedRect(-95, -80, 190, 160, 24);
          const card = this.scene.add.container(x, 42, [bg, ...movePicture(this.scene, i ? 'take-all' : 'nothing')]).setScale(0.57);
          return this.add(card).setVisible(false);
        });
        this.demonstrate([
          { at: 180, x: -145, y: 0, act: () => {
            this.tween({ targets: dreidel, scaleX: 0.12, duration: 120, yoyo: true, repeat: 2, onComplete: () => {
              letter.setVisible(true);
              cards.forEach((card) => card.setVisible(true));
            } });
          } },
          { at: S + 160, x: 165, y: 42, act: () => this.check(216, 4) },
        ]);
        break;
      }
      case 'latkes': {
        const potato = this.add(this.scene.add.image(-170, 0, Tex.Potato).setScale(0.85));
        this.add(this.scene.add.image(0, 0, Tex.Bowl).setScale(0.85));
        const shreds = this.add(this.scene.add.image(0, -24, Tex.Shreds).setScale(0.85)).setVisible(false);
        const spoon = this.add(this.scene.add.image(170, 0, Tex.Spoon).setScale(0.8));
        this.demonstrate([
          ...Array.from({ length: GRATE_TAPS }, (_, i) => ({
            at: 140 + i * 530, x: -170, y: 0, act: () => {
              this.tween({ targets: potato, y: -12, duration: 120, yoyo: true });
              shreds.setVisible(true).setScale(((i + 1) * 0.85) / GRATE_TAPS);
            },
          })),
          { at: S + 100, x: 0, y: 0, act: () => this.tween({ targets: shreds, angle: 18, duration: 140, yoyo: true, repeat: 1 }) },
          { at: S + 940, x: 170, y: 0, act: () => this.tween({ targets: spoon, y: -15, duration: 160, yoyo: true }) },
        ]);
        break;
      }
      case 'tree': {
        // Decorate the tree: a ring on the tree shows a color; the ornament of that color is tapped and hops up.
        const fir = this.add(this.scene.add.image(-150, 98, Tex.FirTree).setOrigin(0.5, 1));
        fir.setScale(190 / fir.height);
        const spots: (Point & { color: 'red' | 'blue' })[] = [{ x: -165, y: 8, color: 'red' }, { x: -128, y: 52, color: 'blue' }];
        const rings = spots.map((s) => {
          const ring = this.add(this.scene.add.circle(s.x, s.y, 17, COLOR[s.color], 0.25).setStrokeStyle(4, COLOR[s.color], 1)).setVisible(false);
          return ring;
        });
        const tray = (['blue', 'red', 'yellow'] as const).map((color, i) => {
          const x = 30 + i * 96;
          const g = this.add(this.scene.add.graphics({ x, y: 14 }));
          drawOrnament(g, 0, 0, 30, COLOR[color]);
          return { color, g, x };
        });
        const hand = this.hand(120, 86);
        spots.forEach((s, i) => {
          const start = i * S;
          this.after(start + 80, () => {
            rings[i].setVisible(true);
            if (!this.calm) this.pulse(rings[i], 1.3, 2);
          });
          const pick = tray.find((t) => t.color === s.color)!;
          this.tap(hand, start + 760, pick.x, 14, () => {
            this.stage.bringToTop(pick.g);
            this.tween({ targets: pick.g, x: s.x, y: s.y, scale: 0.56, duration: 420, ease: 'Cubic.easeOut', onComplete: () => {
              rings[i].setVisible(false);
              this.check(s.x + 26, s.y - 22);
            } });
          });
        });
        this.hide(hand);
        break;
      }
      case 'presents': {
        // Match the presents: one on the table, and its twin among the ones below.
        const looks: [number, number][] = [[COLOR.blue, COLOR.yellow], [COLOR.red, COLOR.green], [COLOR.green, COLOR.red]];
        const table = this.gfx();
        table.fillStyle(Palette.wood, 1).lineStyle(4, Palette.ink, 1).fillRoundedRect(-100, -34, 200, 16, 6).strokeRoundedRect(-100, -34, 200, 16, 6);
        const target = this.gfx().setPosition(0, -60);
        const show = (i: number) => drawPresent(target.clear(), 0, 0, 58, 46, looks[i][0], looks[i][1]);
        show(1);
        const xs = [-150, 0, 150];
        const below = looks.map(([paper, bow], i) => {
          const g = this.add(this.scene.add.graphics({ x: xs[i], y: 52 }));
          drawPresent(g, 0, 0, 62, 50, paper, bow);
          return g;
        });
        const hand = this.hand(60, 92);
        const marks: Phaser.GameObjects.Container[] = [];
        [1, 0].forEach((want, round) => {
          const start = round * S;
          if (round) this.after(start + 60, () => {
            show(want);
            marks.forEach((m) => m.destroy());
            if (!this.calm) this.pulse(target, 1.08);
          });
          this.tap(hand, start + 520, xs[want], 52, () => {
            this.pulse(below[want], 1.12);
            marks.push(this.check(xs[want] + 40, 20), this.check(44, -84));
          }, 340, Palette.grass);
        });
        this.hide(hand);
        break;
      }
    }
  }

  // ---- Drag a card onto its partner (Picture & Word: "cat" onto the cat) ----
  private demoDragMatch(): void {
    const pairs = this.spec.sample.match!;
    const xs = [-175, 0, 175];
    const targetY = -44;
    const cardY = 58;

    pairs.forEach((p, i) => {
      this.panel(this.gfx(), xs[i], targetY, 124, 84, Palette.sky, Palette.blue, 16, 3, 0.32);
      const key = resolveTex(this.scene, p.targetArt);
      if (key) {
        const n = p.targetCount ?? 1;
        const box = n > 1 ? 34 : 58;
        for (let k = 0; k < n; k++) this.image(key, xs[i] + (k - (n - 1) / 2) * (box + 4), targetY - 8, box);
      } else this.text(xs[i], targetY, p.targetLabel ?? p.card, 28);
    });

    // The cards start out of order, so each one has somewhere to go.
    const startOrder = [0, 2, 1];
    const cards = pairs.map((p, i) => this.tile(xs[startOrder[i]], cardY, 108, 52, p.card, 25).box);
    const hand = this.hand(cards[0].x + 28, cardY + 34);
    const dragPair = (i: number, at: number) => this.drag(hand, cards[i], at, { x: xs[i], y: targetY + 34 }, () => this.check(xs[i] + 50, targetY - 32), 0.76);
    dragPair(0, 180);
    dragPair(1, this.S + 120);
    // The third card snaps home just before the star.
    this.after(this.S * 2 - 420, () => {
      this.tween({ targets: cards[2], x: xs[2], y: targetY + 34, scale: 0.76, duration: 320, ease: 'Cubic.easeOut' });
      this.check(xs[2] + 50, targetY - 32);
      hand.setAlpha(0);
    });
  }

  // ---- Spell a word: drag tiles, tap tiles, or turn blocks ----
  private demoSpellBlocks(): void {
    const S = this.S;
    const sample = this.spec.sample.spell!;
    const n = sample.tokens.length;
    const picture = resolveTex(this.scene, sample.pictureArt);
    const gap = n > 3 ? 86 : 102;
    const w = n > 3 ? 72 : 80;
    const mid = picture ? (n > 3 ? 64 : 55) : 0;
    const slotX = (i: number) => mid + (i - (n - 1) / 2) * gap;
    const spin = sample.style === 'spin';
    const slotY = spin ? 0 : -36;
    const trayY = 58;

    if (picture) {
      const px = n > 3 ? -216 : -192;
      this.panel(this.gfx(), px, 0, 112, 112, Palette.sky, Palette.blue, 20, 3, 0.25);
      this.image(picture, px, 0, 82);
    }
    for (let i = 0; i < n; i++) this.panel(this.gfx(), slotX(i), slotY, w, 72, Palette.snow, Palette.woodDark, 14, 3);

    // When each move starts: the first in step 1, the rest shared out over step 2.
    const startOf = (k: number, moves: number, each: number) => (k === 0 ? 210 : S + 80 + (k - 1) * Math.min(each + 180, (S - 280 - each) / Math.max(1, moves - 2)));

    if (spin) {
      // Wooden blocks in the slots: a tap turns a block to its next letter.
      const other = ['m', 'o', 's', 'e'];
      const first = sample.start ?? sample.tokens.map((token, i) => (other[i] === token ? 'b' : other[i]));
      const labels = first.map((ch, i) => this.tile(slotX(i), slotY, w - 8, 64, ch, 34).label);
      const spins = sample.spins ?? sample.tokens.map((to, slot) => ({ slot, to }));
      const hand = this.hand(slotX(0) + 14, slotY + 60);
      spins.forEach(({ slot, to }, k) => {
        this.tap(hand, startOf(k, spins.length, 560), slotX(slot), slotY, () => {
          this.tween({
            targets: labels[slot], scaleY: 0.1, duration: 140, yoyo: true,
            onYoyo: () => labels[slot].setText(to),
            onComplete: () => this.check(slotX(slot) + w / 2 - 10, slotY - 28),
          });
        }, 280);
      });
      this.hide(hand);
      return;
    }

    // Tiles wait in a tray under the slots, out of order.
    const order = n > 3 ? [2, 0, 3, 1] : [1, 0, 2];
    const tiles = sample.tokens.map((token, i) => this.tile(slotX(order[i]), trayY, w - 8, 56, token, token.length > 2 ? 22 : 32).box);
    const hand = this.hand(tiles[0].x + 22, trayY + 30);
    const taps = sample.style === 'tap';
    tiles.forEach((tile, i) => {
      const at = startOf(i, n, taps ? 620 : 920);
      const to = { x: slotX(i), y: slotY };
      const done = () => this.check(slotX(i) + w / 2 - 10, slotY - 28);
      // Tap: the tile goes to the next slot by itself. Drag: the finger takes it there.
      if (taps) {
        this.tap(hand, at, tile.x, tile.y, () => {
          this.stage.bringToTop(tile);
          this.tween({ targets: tile, ...to, duration: 380, ease: 'Cubic.easeOut', onComplete: done });
        }, 260);
      } else this.drag(hand, tile, at, to, done);
    });
    this.hide(hand);
  }

  // ---- Listen or look, then tap the right one of two or three ----
  private demoTapChoice(): void {
    const S = this.S;
    const sample = this.spec.sample.choice!;
    this.panel(this.gfx(), 0, -54, 340, 56, Palette.sky, Palette.blue, 18, 3, 0.35);
    const promptText = this.text(0, -54, sample.prompt, 24);
    const promptKey = resolveTex(this.scene, sample.promptArt);
    const promptImg = promptKey ? this.image(promptKey, -125, -54, 42) : null;
    // The picture and the words sit centred together on the pill.
    const centre = () => {
      if (!promptImg) return void promptText.setX(0);
      const pad = 12;
      const left = -(promptImg.displayWidth + pad + promptText.width) / 2;
      promptImg.setX(left + promptImg.displayWidth / 2);
      promptText.setX(left + promptImg.displayWidth + pad + promptText.width / 2);
    };
    centre();

    const n = sample.choices.length;
    const xs = sample.choices.map((_, i) => (i - (n - 1) / 2) * (n === 2 ? 190 : 160));
    const cardY = 38;
    const paint = (bg: Graphics, right: boolean) => this.panel(bg.clear(), 0, 0, 124, 80, right ? Palette.grassLight : Palette.cream, right ? Palette.leafDark : Palette.wood, 18, 4);
    const cards = sample.choices.map((words, i) => {
      const card = this.tile(xs[i], cardY, 124, 80, words, words.length > 3 ? 24 : 34);
      paint(card.bg, false);
      const key = resolveTex(this.scene, sample.choiceArt?.[i]);
      if (key) {
        // The game shows a picture here, not a word.
        card.label.setVisible(false);
        card.box.add(fitImage(this.scene, key, 64));
      }
      return card;
    });

    const hand = this.hand(0, 96);
    let mark: Phaser.GameObjects.Container | null = null;
    const tapCard = (i: number, at: number) => this.tap(hand, at, xs[i], cardY, () => {
      paint(cards[i].bg, true);
      this.pulse(cards[i].box, 1.08);
      mark = this.check(xs[i] + 48, cardY - 30);
    }, 380, Palette.grass);

    tapCard(sample.answerIndex, 280);
    // Step 2: the next question, on a clean row.
    this.after(S + 100, () => {
      mark?.destroy();
      cards.forEach((card, i) => {
        paint(card.bg, false);
        const words = sample.secondChoices?.[i];
        if (words) card.label.setText(words);
      });
      if (sample.secondPrompt) promptText.setText(sample.secondPrompt);
      const second = resolveTex(this.scene, sample.secondPromptArt);
      if (promptImg && second) promptImg.setTexture(second).setScale(42 / Math.max(promptImg.width, promptImg.height));
      centre();
    });
    tapCard(sample.secondAnswerIndex ?? ((sample.answerIndex + 1) % n), S + 280);
    this.hide(hand);
  }

  // ---- Count the things, then tap the number ----
  private demoCountTap(): void {
    const S = this.S;
    const sample = this.spec.sample.count!;
    const n = Math.min(3, Math.max(2, sample.count));
    const touch = sample.touch !== false;
    const itemXs = n === 2 ? [-95, 95] : [-150, 0, 150];
    const itemY = -40;
    const key = resolveTex(this.scene, sample.itemArt) ?? Tex.Star;
    const sprites = itemXs.map((x) => this.image(key, x, itemY, 68));

    // "Watch them hop in" and "watch some fly away": the group changes first, then it is counted.
    let countFrom = touch ? 180 : 260;
    if (sample.change === 'join') {
      const last = sprites[n - 1];
      last.setPosition(itemXs[n - 1] + 150, itemY - 70).setAlpha(0);
      this.tween({ targets: last, x: itemXs[n - 1], y: itemY, alpha: 1, duration: 480, delay: 120, ease: 'Cubic.easeOut' });
      countFrom = 700;
    } else if (sample.change === 'leave') {
      const gone = this.image(key, 240, itemY, 68);
      this.tween({ targets: gone, x: 330, y: itemY - 120, alpha: 0, duration: 520, delay: 120, ease: 'Sine.easeIn' });
      countFrom = 700;
    }

    const numXs = [-130, 0, 130];
    const numY = 56;
    const numBgs = sample.choices.map((words, i) => {
      const bg = this.panel(this.gfx(), numXs[i], numY, 84, 56, Palette.cream, Palette.wood, 14);
      this.text(numXs[i], numY, words, 30);
      return bg;
    });

    const hand = touch ? this.hand(itemXs[0] - 20, itemY + 50) : this.hand(numXs[0] - 70, numY + 36);
    const count = (i: number) => {
      const x = itemXs[i];
      this.pulse(sprites[i], 1.18);
      this.add(this.scene.add.circle(x + 30, itemY - 28, 16, Palette.sun, 1).setStrokeStyle(2.5, Palette.sunDark, 1));
      this.text(x + 30, itemY - 28, String(i + 1), 18);
    };
    const each = Math.min(520, (S - countFrom - 300) / n);
    // Step 1: count them. A finger touches each one only where the game is played that way.
    itemXs.forEach((x, i) => {
      if (touch) this.tap(hand, countFrom + i * each, x, itemY, () => count(i), 240);
      else this.after(countFrom + i * each, () => count(i));
    });

    // Step 2: tap the number.
    const ax = numXs[sample.answerIndex];
    this.tap(hand, S + 180, ax, numY, () => {
      this.panel(numBgs[sample.answerIndex].clear(), ax, numY, 84, 56, Palette.grassLight, Palette.leafDark, 14, 4);
      this.check(ax + 34, numY - 24);
    }, 420, Palette.grass);
    this.hide(hand);
  }

  // ---- Follow a line with a finger; join the dots by tapping them ----
  private sampleStrokes(glyph: string, cursive: boolean): Point[][] {
    const centre = { x: 0, y: 0 };
    switch (glyph) {
      case 'maze':
        return [[{ x: -190, y: 45 }, { x: -110, y: 45 }, { x: -110, y: -45 }, { x: 20, y: -45 }, { x: 20, y: 38 }, { x: 180, y: 38 }]];
      case 'dots':
        return [[{ x: -130, y: 40 }, { x: -45, y: -55 }, { x: 45, y: -55 }, { x: 130, y: 40 }]];
      case 'loops':
      case 'zigzag':
        return [warmUpPath(glyph).map(({ x, y }) => ({ x: (x - 590) / 2, y: (y - 530) / 3 }))];
      case 'circle':
        return shapeStrokes('circle', centre, 132);
      default:
        return glyphStrokes(glyph, centre, 1.6, cursive ? 'cursive' : 'print');
    }
  }

  private demoTraceStroke(): void {
    const S = this.S;
    const { glyph, cursive } = this.spec.sample.trace!;
    const strokes = this.sampleStrokes(glyph, !!cursive);
    const pts = strokes.flat();
    const last = pts[pts.length - 1];

    if (glyph === 'dots') {
      // Dot to dot is tapped, never drawn: each tap joins the dot to the one before.
      const ink = this.gfx();
      pts.forEach((p, i) => {
        this.add(this.scene.add.circle(p.x, p.y, 17, Palette.sky, 1).setStrokeStyle(3, Palette.blue, 1));
        this.text(p.x, p.y, String(i + 1), 18);
      });
      const hand = this.hand(pts[0].x - 40, pts[0].y + 50);
      const times = [240, 1100, S + 200, S + 1100];
      pts.forEach((p, i) => {
        this.tap(hand, times[i], p.x, p.y, () => {
          if (i > 0) ink.lineStyle(8, Palette.coral, 1).lineBetween(pts[i - 1].x, pts[i - 1].y, p.x, p.y);
          this.add(this.scene.add.circle(p.x, p.y, 17, Palette.grassLight, 1).setStrokeStyle(3, Palette.leafDark, 1));
          this.text(p.x, p.y, String(i + 1), 18);
          if (i === pts.length - 1) this.check(p.x + 26, p.y - 26);
        }, 320, Palette.grass);
      });
      this.hide(hand);
      return;
    }

    const guide = this.gfx();
    guide.lineStyle(18, Palette.snowShade, 0.85);
    for (const stroke of strokes) guide.strokePoints(stroke, false);
    // A lifted pen must not draw a connecting line between strokes.
    const starts = new Set(strokes.map((stroke) => stroke[0]));
    this.add(this.scene.add.circle(pts[0].x, pts[0].y, 14, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 1));
    // The Christmas maze: a sled slides along the path to a present. The warm-ups: the ladybug goes
    // to its home and the kite to its cloud, under the finger, as in the game.
    const ride = RIDES[this.spec.kind];
    if (ride) this.image(ride.goal, last.x + 4, last.y - 6, 50);
    else this.add(this.scene.add.circle(last.x, last.y, 12, Palette.sun, 1).setStrokeStyle(3, Palette.sunDark, 1));
    const ink = this.gfx();
    const rider = ride ? this.image(ride.rider, pts[0].x, pts[0].y - 8, 56) : null;
    const hand = this.hand(pts[0].x + 8, pts[0].y + 8);
    const progress = { t: 0 };

    const drawUpTo = (u: number) => {
      ink.clear();
      ink.lineStyle(12, Palette.coral, 1);
      const segs = pts.length - 1;
      const total = u * segs;
      const full = Math.min(segs, Math.floor(total));
      const rem = total - full;
      ink.beginPath();
      ink.moveTo(pts[0].x, pts[0].y);
      let hx = pts[0].x;
      let hy = pts[0].y;
      for (let i = 1; i <= full; i++) {
        if (starts.has(pts[i])) ink.moveTo(pts[i].x, pts[i].y);
        else ink.lineTo(pts[i].x, pts[i].y);
        hx = pts[i].x;
        hy = pts[i].y;
      }
      if (full < segs) {
        hx = Phaser.Math.Linear(pts[full].x, pts[full + 1].x, rem);
        hy = Phaser.Math.Linear(pts[full].y, pts[full + 1].y, rem);
        if (!starts.has(pts[full + 1])) ink.lineTo(hx, hy);
      }
      ink.strokePath();
      hand.setPosition(hx + 8, hy + 8);
      rider?.setPosition(hx, hy - 8);
    };

    // One unbroken move across steps 1 and 2.
    this.after(200, () => {
      this.ripple(pts[0].x, pts[0].y, Palette.grass);
      this.tween({
        targets: progress, t: 1, duration: S * 1.65, ease: 'Sine.easeInOut',
        onUpdate: () => drawUpTo(progress.t),
        onComplete: () => {
          this.check(last.x + 24, last.y - 24);
          hand.setAlpha(0);
        },
      });
    });
  }

  // ---- Drag a block into the hole with its shape (the shape sorter) ----
  private demoSortBins(): void {
    const sample = this.spec.sample.sort!;
    const binXs = [-140, 140];
    const binY = 44;
    const shape = (g: Graphics, name: string, x: number, y: number, r: number, fill: number): boolean => {
      g.fillStyle(fill, 1).lineStyle(3.5, Palette.ink, 1);
      if (name === 'circle') g.fillCircle(x, y, r).strokeCircle(x, y, r);
      else if (name === 'square') g.fillRect(x - r, y - r, r * 2, r * 2).strokeRect(x - r, y - r, r * 2, r * 2);
      else if (name === 'triangle') g.fillTriangle(x, y - r, x + r, y + r, x - r, y + r).strokeTriangle(x, y - r, x + r, y + r, x - r, y + r);
      else return false;
      return true;
    };

    sample.bins.forEach((label, i) => {
      const bg = this.panel(this.gfx(), binXs[i], binY, 176, 72, i === 0 ? Palette.sky : Palette.harvestSky, Palette.wood, 18, 4);
      // A hole is the shape, dark, cut into the box.
      if (!shape(bg, label, binXs[i], binY, 22, Palette.woodDark)) this.text(binXs[i], binY + 4, label, 23);
    });

    const startXs = [-80, 80];
    const fills = [Palette.coral, Palette.blue];
    const items = sample.items.map((it, i) => {
      const c = this.add(this.scene.add.container(startXs[i], -52));
      const g = this.scene.add.graphics();
      c.add(g);
      if (shape(g, it.label, 0, 0, 22, fills[i])) return c;
      this.panel(g, 0, 0, 88, 60, Palette.cream, Palette.wood, 16);
      const key = resolveTex(this.scene, it.art);
      c.add(key ? fitImage(this.scene, key, 44) : this.scene.add.text(0, 0, it.label, { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5));
      return c;
    });

    const hand = this.hand(startXs[0] + 20, -24);
    items.forEach((node, i) => {
      const x = binXs[sample.items[i].bin];
      this.drag(hand, node, i ? this.S + 160 : 200, { x, y: binY }, () => this.check(x + 68, binY - 26), 0.9);
    });
    this.hide(hand);
  }

  // ---- What comes next? Drag the bead (or, where the game is tapped, tap it) ----
  private demoPatternNext(): void {
    const S = this.S;
    const sample = this.spec.sample.pattern!;
    const xs = [-192, -96, 0, 96, 192];
    const rowY = -36;
    const colors = [Palette.coral, Palette.sun, Palette.coral, Palette.sun];
    const bead = (x: number, y: number, name: string, fill: number, r: number): Phaser.GameObjects.Container => {
      const c = this.add(this.scene.add.container(x, y));
      if (sample.kwanzaa) {
        // The red, black and green beads, each with its own shape, as the game draws them.
        const g = this.scene.add.graphics();
        drawBead(g, 0, 0, r - 4, name as 'red' | 'black' | 'green');
        c.add(g);
      } else {
        c.add([
          this.scene.add.circle(0, 0, r, fill, 1).setStrokeStyle(3.5, Palette.wood, 1),
          this.scene.add.text(0, 0, name, { fontFamily: FONT, fontSize: '28px', color: PaletteHex.ink }).setOrigin(0.5),
        ]);
      }
      return c;
    };

    const beads = sample.row.map((name, i) => bead(xs[i], rowY, name, colors[i], 32));
    this.add(this.scene.add.circle(xs[4], rowY, 32, Palette.snow, 1).setStrokeStyle(3.5, Palette.blue, 0.9));
    const gap = this.gfx();
    gap.lineStyle(6, Palette.blue, 1).beginPath();
    gap.arc(xs[4], rowY - 6, 10, Math.PI * 1.05, Math.PI * 2.45, false);
    gap.strokePath();
    gap.lineBetween(xs[4], rowY + 6, xs[4], rowY + 10);
    gap.fillStyle(Palette.blue, 1).fillCircle(xs[4], rowY + 19, 3.5);

    const answer = bead(-75, 56, sample.answer, Palette.coral, 30);
    bead(75, 56, sample.other, Palette.lilac, 30);
    const hand = this.hand(-200, 30);

    // Step 1: read the row, left to right.
    beads.forEach((b, i) => this.after(200 + i * 360, () => this.pulse(b, 1.2)));

    // Step 2: the bead that comes next goes into the gap.
    const to = { x: xs[4], y: rowY };
    const done = () => {
      gap.setVisible(false);
      this.check(xs[4] + 28, rowY - 28);
    };
    if (sample.tap) {
      this.tap(hand, S + 160, answer.x, answer.y, () => {
        this.stage.bringToTop(answer);
        this.tween({ targets: answer, ...to, duration: 460, ease: 'Cubic.easeOut', onComplete: done });
      });
    } else this.drag(hand, answer, S + 160, to, done);
    this.hide(hand);
  }

  // ---- Tap a piece in the tray, then tap the scene where it goes ----
  private demoBuildPlace(): void {
    const S = this.S;
    const b = this.spec.sample.build!;
    const mid = { x: -70, y: 0 };
    const isStage = b.scene.art === 'stage';
    const sceneW = isStage ? 280 : 170;
    const sceneH = isStage ? stageHeight(sceneW) : 170;
    const spot = (i: number): Point => ({ x: mid.x + b.spots[i][0] * sceneW, y: mid.y + b.spots[i][1] * sceneH });

    // The tray on the right, as in the game.
    this.panel(this.gfx(), 215, 0, 130, 190, Palette.cream, Palette.wood, 18);
    const slots: Point[] = b.tick ? [{ x: 215, y: -58 }, { x: 215, y: 4 }] : [{ x: 215, y: -45 }, { x: 215, y: 45 }];
    const slotBox = b.tick ? 52 : 64;
    const tick = b.tick ? this.image(Tex.Done, 215, 64, 46) : null;
    const hand = this.hand(140, 92);
    const ring = this.add(this.scene.add.circle(0, 0, slotBox / 2 + 8, Palette.sun, 0.2).setStrokeStyle(4, Palette.sunDark, 1)).setVisible(false);
    const choose = (at: Point) => ring.setPosition(at.x, at.y).setVisible(true);

    if (b.jigsaw) {
      this.demoJigsaw(mid, slots, hand);
      return;
    }

    this.art(b.scene, mid.x, mid.y, sceneW);
    const inTray = b.pieces.map((p, i) => this.art(p, slots[i].x, slots[i].y, p.art === 'snowball' ? slotBox + 16 : slotBox));
    b.pieces.forEach((p, i) => {
      const start = i * S;
      const at = spot(i);
      if (b.auto) {
        // One tap: the piece goes to its place by itself.
        this.tap(hand, start + 300, slots[i].x, slots[i].y, () => {
          this.stage.bringToTop(inTray[i]);
          this.tween({ targets: inTray[i], x: at.x, y: at.y, scale: placedBox(p) / (p.art === 'snowball' ? slotBox + 16 : slotBox), duration: 520, ease: 'Cubic.easeInOut' });
        });
        return;
      }
      // Two taps: the piece, then the place. The tray keeps its piece; a new one lands on the scene.
      this.tap(hand, start + 220, slots[i].x, slots[i].y, () => choose(slots[i]));
      this.tap(hand, start + 1050, at.x, at.y, () => {
        ring.setVisible(false);
        const placed = this.art(p, at.x, at.y, placedBox(p));
        if (!this.calm) {
          placed.setScale(0.3);
          this.tween({ targets: placed, scale: 1, duration: 220, ease: 'Back.easeOut' });
        }
      }, 420);
    });
    if (tick) this.tap(hand, S * 2 - 620, tick.x, tick.y, () => this.pulse(tick, 1.15), 300, Palette.grass);
    this.hide(hand);
  }

  /**
   * The jigsaw, as the game shows it: one of its own pictures cut into four real pieces (the game's
   * own cut and the game's own way of painting it, jigsawArt.ts), the cut drawn on the board, two
   * pieces already in and two waiting, and the finished picture small in its frame beside the board.
   * Step 1 taps a piece and then its place. Step 2 presses the framed picture: the finished picture
   * comes up big over the board, which still has a hole in it, and goes again as step 3 begins.
   * Step 3 drags the last piece in.
   */
  private demoJigsaw(mid: Point, slots: readonly Point[], hand: Hand): void {
    const S = this.S;
    const { cut, size } = HOW_TO_JIGSAW;
    const k = 0.72;
    this.panel(this.gfx(), mid.x, mid.y, size + 16, size + 16, Palette.cream, Palette.woodDark, 10);
    const board = this.add(this.scene.add.container(mid.x, mid.y));
    const home = (id: number): Point => ({ x: mid.x + ((id % 2) - 0.5) * cut.cell, y: mid.y + (Math.floor(id / 2) - 0.5) * cut.cell });
    // Pieces 1 and 2 are in; 0 and 3 wait in the tray, smaller, as loose pieces are in the game.
    const boxes = [0, 1, 2, 3].map((id) => {
      const loose = id === 0 || id === 3;
      const at = loose ? slots[id === 0 ? 0 : 1] : home(id);
      return this.add(this.scene.add.container(at.x, at.y).setScale(loose ? k : 1));
    });
    const unders: (Phaser.GameObjects.Image | null)[] = [null, null, null, null];
    // The game's picture button: wood, yellow and a dark edge round the finished picture.
    const framed = (inner: number, edge: number): Graphics => {
      const g = this.scene.add.graphics();
      const h = inner / 2 + edge;
      g.fillStyle(Palette.wood, 1).fillRoundedRect(-h - 3, -h - 3, 2 * h + 6, 2 * h + 6, edge + 5);
      g.fillStyle(Palette.sun, 1).fillRoundedRect(-h, -h, 2 * h, 2 * h, edge + 2);
      g.fillStyle(Palette.ink, 1).fillRect(-inner / 2 - 2, -inner / 2 - 2, inner + 4, inner + 4);
      return g;
    };
    const peek = { x: -222, y: -52, inner: 40 };
    const button = this.add(this.scene.add.container(peek.x, peek.y, [framed(peek.inner, 6)]));
    let made: JigsawArt | null = null;
    howToJigsawArt(this.scene, (art) => {
      if (!board.scene) return; // the film was put away while the picture was being cut
      made = art;
      button.add(this.scene.add.image(0, 0, art.picture, '__BASE').setDisplaySize(peek.inner, peek.inner).setName('how-to-peek-button'));
      board.add(this.scene.add.image(0, 0, art.board).setScale(1 / art.res));
      boxes.forEach((box, id) => {
        if (!box.scene) return;
        const loose = box.scale !== 1;
        if (loose) unders[id] = this.scene.add.image(0, 0, art.under, pieceFrame(id)).setScale(1 / art.res);
        box.add([...(unders[id] ? [unders[id]] : []), this.scene.add.image(0, 0, art.face, pieceFrame(id)).setScale(1 / art.res)]);
      });
    });
    // The yellow ring round a picked-up piece, in the piece's own shape.
    const ring = this.gfx().setVisible(false);
    ring.lineStyle(14, Palette.sun, 1).strokePoints(cut.outline(0), true, true);
    ring.setPosition(slots[0].x, slots[0].y).setScale(k);
    this.stage.moveBelow(ring as Phaser.GameObjects.GameObject, boxes[0]);
    const place = (id: number, duration: number, ease: string, done?: () => void) => {
      this.stage.bringToTop(boxes[id]);
      this.tween({
        targets: boxes[id], ...home(id), scale: 1, duration, ease,
        onComplete: () => {
          unders[id]?.setVisible(false);
          done?.();
        },
      });
    };
    const tick = (id: number) => this.check(home(id).x + 22, home(id).y - 22);
    // Step 1: tap a piece, then tap its place.
    this.tap(hand, 220, slots[0].x, slots[0].y, () => ring.setVisible(true));
    this.tap(hand, 1050, home(0).x, home(0).y, () => {
      ring.setVisible(false);
      place(0, 380, 'Cubic.easeOut', () => tick(0));
    }, 420);
    // Step 2: not sure what goes where? Press the framed picture, and the finished one comes up big.
    let big: Phaser.GameObjects.Container | null = null;
    this.tap(hand, S + 220, peek.x, peek.y, () => {
      if (!made) return;
      big = this.add(this.scene.add.container(mid.x, mid.y, [framed(size, 5), this.scene.add.image(0, 0, made.picture, '__BASE').setDisplaySize(size, size).setName('how-to-peek-big')]));
      if (!this.calm) {
        big.setAlpha(0);
        this.tween({ targets: big, alpha: 1, duration: 140, ease: 'Sine.easeOut' });
      }
    }, 420);
    // Then back to the puzzle: the picture goes as the next step begins.
    this.after(S * 2 + 40, () => {
      big?.destroy();
      big = null;
    });
    // Step 3: a piece can be dragged to its place, too.
    this.after(S * 2 + 160, () => {
      this.tween({
        targets: hand, x: slots[1].x + 6, y: slots[1].y + 10, duration: 280, ease: 'Sine.easeInOut',
        onComplete: () => {
          this.ripple(slots[1].x, slots[1].y);
          place(3, 640, 'Cubic.easeInOut');
          this.stage.bringToTop(hand);
          this.tween({ targets: hand, x: home(3).x + 6, y: home(3).y + 10, duration: 640, ease: 'Cubic.easeInOut', onComplete: () => tick(3) });
        },
      });
    });
    this.hide(hand, 3);
  }

  // ---- Pick a color, then tap a part of the picture (or draw) ----
  private demoPaintTap(): void {
    const S = this.S;
    const [first, second] = this.spec.sample.paints!;
    const picture = this.spec.sample.picture ?? 'house';
    const crayons = picture !== 'quilt' && picture !== 'free';
    const swatchX = -185;
    const swatches = [{ y: -58, color: first }, { y: 0, color: second }, { y: 58, color: Palette.blue }];
    for (const s of swatches) {
      // The coloring pages have crayons; the quilt and the drawing pad have round color patches.
      if (crayons) drawCrayon(this.add(this.scene.add.graphics({ x: swatchX, y: s.y })).setScale(0.5), 0, 0, s.color);
      else this.add(this.scene.add.circle(swatchX, s.y, 21, s.color, 1).setStrokeStyle(3, Palette.ink, 0.7));
    }
    const hand = this.hand(swatchX + 30, 96);
    const X = 40;
    const ink = (g: Graphics, fill: number) => g.fillStyle(fill, 1).lineStyle(4, Palette.ink, 1);

    if (picture === 'free') {
      // Free draw: a pad to draw on, and the green tick that ends it.
      this.panel(this.gfx(), 30, 0, 250, 180, Palette.white, Palette.ink, 12, 3);
      const tick = this.image(Tex.Done, 228, 64, 46);
      const lines: Point[][] = [
        [{ x: -60, y: 30 }, { x: -20, y: -50 }, { x: 20, y: 20 }, { x: 60, y: -40 }, { x: 110, y: 10 }],
        [{ x: -50, y: 60 }, { x: 10, y: 48 }, { x: 70, y: 64 }, { x: 120, y: 50 }],
      ];
      lines.forEach((pts, i) => {
        const start = i * S;
        const color = swatches[i].color;
        const g = this.gfx();
        const progress = { t: 0 };
        this.tap(hand, start + 200, swatchX, swatches[i].y, undefined, 280, color);
        this.after(start + 640, () => {
          this.tween({ targets: hand, x: pts[0].x + 6, y: pts[0].y + 10, duration: 320, ease: 'Sine.easeInOut', onComplete: () => {
            this.tween({
              targets: progress, t: 1, duration: 900, ease: 'Sine.easeInOut',
              onUpdate: () => {
                const total = progress.t * (pts.length - 1);
                const full = Math.min(pts.length - 2, Math.floor(total));
                const at = { x: Phaser.Math.Linear(pts[full].x, pts[full + 1].x, total - full), y: Phaser.Math.Linear(pts[full].y, pts[full + 1].y, total - full) };
                g.clear().lineStyle(9, color, 1).strokePoints([...pts.slice(0, full + 1), at], false);
                hand.setPosition(at.x + 6, at.y + 10);
              },
            });
          } });
        });
      });
      this.tap(hand, S * 2 - 520, tick.x, tick.y, () => this.pulse(tick, 1.15), 260, Palette.grass);
      this.hide(hand);
      return;
    }

    // Each picture has two parts to fill: [draw it in a color, where the finger taps it].
    const base = this.gfx();
    const a = this.gfx();
    const b = this.gfx();
    let parts: [(fill: number) => void, Point][];
    switch (picture) {
      case 'snowman': {
        ink(base, Palette.snow).fillCircle(X, 50, 44).strokeCircle(X, 50, 44).fillCircle(X, -10, 30).strokeCircle(X, -10, 30);
        base.fillStyle(Palette.ink, 1).fillCircle(X - 10, -16, 3.5).fillCircle(X + 10, -16, 3.5);
        parts = [
          [(fill) => {
            ink(a.clear(), fill).fillRect(X - 22, -84, 44, 46).strokeRect(X - 22, -84, 44, 46);
            a.fillRoundedRect(X - 36, -42, 72, 12, 5).strokeRoundedRect(X - 36, -42, 72, 12, 5);
          }, { x: X, y: -62 }],
          [(fill) => {
            ink(b.clear(), fill).fillRect(X + 12, 22, 16, 34).strokeRect(X + 12, 22, 16, 34);
            b.fillRoundedRect(X - 32, 12, 64, 16, 7).strokeRoundedRect(X - 32, 12, 64, 16, 7);
          }, { x: X - 8, y: 20 }],
        ];
        break;
      }
      case 'dreidel': {
        const body = [{ x: X - 48, y: -36 }, { x: X + 48, y: -36 }, { x: X + 48, y: 32 }, { x: X, y: 84 }, { x: X - 48, y: 32 }];
        parts = [
          [(fill) => ink(a.clear(), fill).fillPoints(body, true).strokePoints(body, true), { x: X, y: 4 }],
          [(fill) => ink(b.clear(), fill).fillRoundedRect(X - 10, -88, 20, 52, 6).strokeRoundedRect(X - 10, -88, 20, 52, 6), { x: X, y: -64 }],
        ];
        break;
      }
      case 'flower': {
        base.lineStyle(8, Palette.leafDark, 1).lineBetween(X, 20, X, 92);
        ink(base, Palette.grassLight).fillEllipse(X + 22, 62, 40, 18).strokeEllipse(X + 22, 62, 40, 18);
        const petals = Array.from({ length: 5 }, (_, k) => {
          const t = -Math.PI / 2 + (k * Math.PI * 2) / 5;
          return { x: X + Math.cos(t) * 34, y: -22 + Math.sin(t) * 34 };
        });
        parts = [
          [(fill) => {
            ink(a.clear(), fill);
            for (const p of petals) a.fillCircle(p.x, p.y, 24).strokeCircle(p.x, p.y, 24);
          }, { x: petals[0].x, y: petals[0].y }],
          [(fill) => ink(b.clear(), fill).fillCircle(X, -22, 20).strokeCircle(X, -22, 20), { x: X, y: -22 }],
        ];
        break;
      }
      case 'quilt': {
        const cell = (col: number, row: number): Point => ({ x: X - 64 + col * 64, y: -32 + row * 64 });
        for (let col = 0; col < 3; col++) for (let row = 0; row < 2; row++) {
          const c = cell(col, row);
          ink(base, Palette.white).fillRect(c.x - 30, c.y - 30, 60, 60).strokeRect(c.x - 30, c.y - 30, 60, 60);
        }
        const square = (g: Graphics, c: Point) => (fill: number) => ink(g.clear(), fill).fillRect(c.x - 30, c.y - 30, 60, 60).strokeRect(c.x - 30, c.y - 30, 60, 60);
        parts = [[square(a, cell(0, 0)), cell(0, 0)], [square(b, cell(1, 0)), cell(1, 0)]];
        break;
      }
      default:
        parts = [
          [(fill) => ink(a.clear(), fill).fillTriangle(X, -78, X - 96, -8, X + 96, -8).strokeTriangle(X, -78, X - 96, -8, X + 96, -8), { x: X, y: -34 }],
          [(fill) => ink(b.clear(), fill).fillRoundedRect(X - 84, -8, 168, 86, 8).strokeRoundedRect(X - 84, -8, 168, 86, 8), { x: X, y: 34 }],
        ];
    }
    for (const [draw] of parts) if (picture !== 'quilt') draw(Palette.white);
    parts.forEach(([draw, at], i) => {
      const start = i * S;
      const color = swatches[i].color;
      this.tap(hand, start + 200, swatchX, swatches[i].y, undefined, 280, color);
      this.tap(hand, start + 900, at.x, at.y, () => {
        draw(color);
        if (i === 1) this.check(X + 100, -70);
      }, 480, color);
    });
    this.hide(hand);
  }

  // ---- Turn over two cards to find a pair ----
  private demoMemoryFlip(): void {
    const S = this.S;
    const pairs = this.spec.sample.memory!.pairs;
    const values = [pairs[0], pairs[1], pairs[0], pairs[1]];
    const xs = [-174, -58, 58, 174];
    const cards = values.map((value, i) => {
      const bg = this.gfx();
      const back = this.text(xs[i], 0, '?', 34, PaletteHex.white);
      // A picture where the sample names one; a word where the game's cards are words.
      const key = resolveTex(this.scene, value);
      const face = (key ? this.image(key, xs[i], 0, 60) : this.text(xs[i], 0, value, value.length > 2 ? 24 : 36)).setVisible(false);
      return { bg, back, face };
    });
    const paint = (i: number, fill: number, stroke: number) => this.panel(cards[i].bg.clear(), xs[i], 0, 88, 104, fill, stroke, 16, 4);
    cards.forEach((_, i) => paint(i, Palette.blue, Palette.night));
    const flip = (i: number, matched = false) => {
      paint(i, matched ? Palette.grassLight : Palette.cream, matched ? Palette.leafDark : Palette.wood);
      cards[i].back.setVisible(false);
      cards[i].face.setVisible(true);
    };

    const hand = this.hand(xs[0] + 10, 68);
    // Step 1: turn over two cards.
    this.tap(hand, 200, xs[0], 0, () => flip(0), 280);
    this.tap(hand, 900, xs[2], 0, () => flip(2), 520, Palette.grass);
    // Step 2: they match and stay up; then the other pair.
    this.after(S + 140, () => {
      flip(0, true);
      flip(2, true);
      this.check(xs[0] + 34, -42);
      this.check(xs[2] + 34, -42);
    });
    this.tap(hand, S + 560, xs[1], 0, () => flip(1), 300);
    this.tap(hand, S + 1160, xs[3], 0, () => {
      flip(1, true);
      flip(3, true);
    }, 420, Palette.grass);
    this.hide(hand);
  }

  // ---- Play the bars, or tap the drum once for each beat ----
  private demoMusicTap(): void {
    const S = this.S;
    const [first, second] = this.spec.sample.notes!;
    const drum = this.spec.sample.drum;
    const note = (x: number, y: number) => {
      const g = this.gfx().setPosition(x, y);
      g.fillStyle(Palette.ink, 1).fillEllipse(-4, 10, 16, 12).fillRect(2, -14, 3.5, 24);
      this.tween({ targets: g, y: y - 32, alpha: 0, duration: 540, onComplete: () => g.destroy() });
    };

    if (drum) {
      // A word's beats (the picture and its parts on the left), or a beat to copy; the drum is tapped.
      const dx = drum.picture ? 110 : 0;
      const img = this.image(drum.picture ? Tex.WordDrum : Tex.FrogDrum, dx, 6, 150);
      const dots: Phaser.GameObjects.Arc[] = [];
      if (drum.picture) {
        this.panel(this.gfx(), -150, -24, 120, 110, Palette.sky, Palette.blue, 20, 3, 0.25);
        this.image(drum.picture, -150, -24, 84);
        for (let k = 0; k < drum.beats; k++) dots.push(this.add(this.scene.add.circle(-150 + (k - (drum.beats - 1) / 2) * 40, 62, 13, Palette.snow, 1).setStrokeStyle(3, Palette.woodDark, 1)));
      }
      const beat = (k: number, played: boolean) => {
        this.pulse(played ? img : (dots[k] ?? img), 1.12);
        if (played) dots[k]?.setFillStyle(Palette.sun, 1);
        note(dx + (played ? 56 : -56), -50);
      };
      const hand = this.hand(dx + 20, 96);
      // Step 1: hear the beats. Step 2: tap them on the drum.
      for (let k = 0; k < drum.beats; k++) {
        this.after(300 + k * 600, () => beat(k, false));
        this.tap(hand, S + 160 + k * 640, dx, 6, () => beat(k, true), 260);
      }
      this.hide(hand);
      return;
    }

    const colors = [Palette.coral, Palette.sun, Palette.grass, Palette.blue];
    const xs = [-150, -50, 50, 150];
    const hs = [126, 112, 98, 84];
    const bars = colors.map((color, i) => {
      const c = this.add(this.scene.add.container(xs[i], 10));
      c.add(this.panel(this.scene.add.graphics(), 0, 0, 64, hs[i], color, Palette.woodDark, 16));
      return c;
    });
    const hit = (i: number) => {
      this.pulse(bars[i], 1.15);
      note(xs[i], -64);
    };
    const hand = this.hand(0, 96);
    if (this.spec.sample.freePlay) {
      // Nothing to copy: every bar is free to play.
      this.tap(hand, 300, xs[first], 18, () => hit(first), 280, colors[first]);
      this.tap(hand, S + 140, xs[second], 18, () => hit(second), 280, colors[second]);
      this.tap(hand, S + 820, xs[3], 18, () => hit(3), 280, colors[3]);
    } else {
      // Step 1: the bars play the tune. Step 2: the finger plays it back.
      this.after(240, () => hit(first));
      this.after(860, () => hit(second));
      this.tap(hand, S + 140, xs[first], 18, () => hit(first), 280, colors[first]);
      this.tap(hand, S + 820, xs[second], 18, () => hit(second), 280, colors[second]);
    }
    this.hide(hand);
  }

  // ---- Tap the balloon, then breathe with it ----
  private demoCalmBreathe(): void {
    const S = this.S;
    const [inhale, exhale] = this.spec.sample.breath!;
    const balloon = this.add(this.scene.add.circle(0, -10, 44, Palette.portal, 1).setStrokeStyle(4, Palette.blue, 1));
    const label = this.text(0, -10, inhale, 24);
    const hand = this.hand(70, 90);
    this.tap(hand, 120, 0, -10, () => {
      this.tween({ targets: balloon, scale: 1.65, duration: S - 620, ease: 'Sine.easeInOut' });
      this.tween({ targets: hand, x: 150, y: 70, alpha: 0, duration: 400, delay: 200 });
    }, 280);
    this.after(S + 100, () => {
      label.setText(exhale);
      this.tween({ targets: balloon, scale: 0.9, duration: S - 300, ease: 'Sine.easeInOut' });
    });
  }

  // ---- Look for a thing in a busy picture and tap it ----
  private demoHuntFind(): void {
    const key = resolveTex(this.scene, this.spec.sample.hunt?.targetArt) ?? Tex.Star;
    this.gfx().fillStyle(Palette.grassLight, 0.55).fillRoundedRect(-260, -8, 520, 96, 18);
    const spots = [{ x: -155, y: 12 }, { x: 10, y: -12 }, { x: 165, y: 16 }];
    const targets = spots.map((s, i) => {
      this.add(this.scene.add.circle(s.x, s.y + 18, 36, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 0.8));
      return this.image(i === 1 ? Tex.Flower : key, s.x, s.y - 10, 54);
    });
    const hand = this.hand(-220, 64);
    [0, 2].forEach((i, round) => {
      const s = spots[i];
      this.tap(hand, round ? this.S + 180 : 220, s.x, s.y - 10, () => {
        this.tween({ targets: targets[i], y: s.y - 26, duration: 240, yoyo: true });
        this.check(s.x + 30, s.y - 34);
      }, 420);
    });
    this.hide(hand);
  }

  // ---- The walking games: tap a thing and the guide walks to it ----
  private demoWalk(): void {
    const S = this.S;
    const w = this.spec.sample.walk!;
    const [ground, patch] = WALK_GROUND[w.ground];
    const field = this.gfx();
    field.fillStyle(ground, 1).fillRoundedRect(-282, -95, 390, 190, 18);
    field.fillStyle(patch, 0.6);
    for (const [x, y, pw, ph] of [[-196, -58, 96, 26], [-30, 64, 130, 30], [50, -72, 84, 22]]) field.fillEllipse(x, y, pw, ph);
    field.lineStyle(3, Palette.woodDark, 0.5).strokeRoundedRect(-282, -95, 390, 190, 18);

    // The baskets (or the list, the map, the jar) stand in a column on the right, as in the game.
    const n = w.bins.length;
    const bins = w.bins.map((bin, i) => {
      const r = { x: 201, y: n === 1 ? 0 : i ? 49.5 : -49.5, w: 158, h: n === 1 ? 190 : 91 };
      const frame = this.panel(this.gfx().setPosition(r.x, r.y), 0, 0, r.w, r.h, Palette.cream, Palette.wood, 14);
      let into = { x: r.x, y: r.y };
      if (w.style === 'dig') {
        // The map: where to dig is the landmark with the X under it.
        this.art(bin.holder, r.x, r.y - 30, 84);
        const x = this.gfx();
        x.lineStyle(9, Palette.berry, 1).lineBetween(r.x - 16, r.y + 34, r.x + 16, r.y + 66).lineBetween(r.x + 16, r.y + 34, r.x - 16, r.y + 66);
      } else if (bin.cue && (bin.beside || n === 2)) {
        // What the basket wants stands beside it.
        const size = Math.min(r.h - 16, 84);
        this.art(bin.cue, r.x - r.w * 0.24, r.y, size * 0.74);
        this.art(bin.holder, r.x + r.w * 0.2, r.y, size);
        into = { x: r.x + r.w * 0.2, y: r.y };
      } else if (bin.cue) {
        // What the basket wants rides on a tag above it.
        this.add(this.scene.add.circle(r.x, r.y - 50, 34, Palette.white, 1).setStrokeStyle(3, Palette.woodDark, 0.6));
        this.art(bin.cue, r.x, r.y - 50, 50);
        this.art(bin.holder, r.x, r.y + 38, 96);
        into = { x: r.x, y: r.y + 30 };
      } else this.art(bin.holder, r.x, r.y, Math.min(r.h - 30, 124));
      return { r, into, frame };
    });

    const spots: Point[] = [{ x: -150, y: -30 }, { x: -24, y: 40 }, { x: 44, y: -48 }];
    const things = w.things.map((thing, i) => {
      const at = spots[i];
      // A landmark stands by its sand pile (the treasure map).
      if (thing.by) this.art(thing.by, at.x + 6, at.y - 40, 58);
      return { ...thing, at, node: this.art(thing.art, at.x, at.y, w.style === 'dig' ? 66 : 54) };
    });

    const guide = this.add(this.scene.add.image(-238, 88, Tex.Guide).setOrigin(0.5, 1));
    const guideScale = 78 / guide.height;
    guide.setScale(guideScale);
    const hand = this.hand(-70, 100);
    let carrying: Phaser.GameObjects.Container | null = null;
    const overHead = (): Point => ({ x: guide.x, y: Math.max(-74, guide.y - 92) });

    /** The guide walks to stand by a spot, with a little bounce in its step; what it carries goes along. */
    const walkTo = (at: Point, then: () => void) => {
      const to = { x: at.x - 36, y: Math.min(92, at.y + 40) };
      const ms = Math.max(360, Math.min(760, Phaser.Math.Distance.Between(guide.x, guide.y, to.x, to.y) * 3.4));
      if (!this.calm) this.tween({ targets: guide, scaleY: guideScale * 0.93, duration: 110, yoyo: true, repeat: Math.max(0, Math.round(ms / 220) - 1) });
      this.tween({
        targets: guide, x: to.x, y: to.y, duration: ms, ease: 'Sine.easeInOut',
        onUpdate: () => carrying?.setPosition(overHead().x, overHead().y),
        onComplete: then,
      });
    };
    const flyToBin = (node: Phaser.GameObjects.Container, bin: number, scale: number) => {
      const b = bins[bin];
      this.stage.bringToTop(node);
      this.tween({ targets: node, x: b.into.x, y: b.into.y - 8, scale, duration: 420, ease: 'Cubic.easeInOut', onComplete: () => this.check(b.r.x + b.r.w / 2 - 20, b.r.y - b.r.h / 2 + 20) });
    };
    const tapThing = (i: number, at: number, arrived: () => void) => {
      const t = things[i];
      this.tap(hand, at, t.at.x, t.at.y, () => {
        walkTo(t.at, arrived);
        // The finger lifts away to the bottom of the field, so the guide can be seen walking up.
        this.tween({ targets: hand, x: t.at.x + 30, y: 62, duration: 320, delay: 160, ease: 'Sine.easeInOut' });
      });
    };

    switch (w.style) {
      case 'carry': {
        // Step 1: tap a thing; the guide walks over and picks it up.
        const t = things[0];
        tapThing(0, 250, () => {
          this.stage.bringToTop(t.node);
          this.tween({ targets: t.node, ...overHead(), duration: 220, ease: 'Sine.easeOut', onComplete: () => (carrying = t.node) });
        });
        // Step 2: tap the basket it belongs in; it flies there from the guide's hands.
        const b = bins[t.bin];
        this.tap(hand, S + 220, b.r.x, b.r.y, () => {
          this.pulse(b.frame, 1.03);
          carrying = null;
          flyToBin(t.node, t.bin, 0.55);
        }, 420, Palette.grass);
        break;
      }
      case 'collect':
        // Each step: tap a thing; the guide walks over and it goes to the basket by itself.
        [0, 1].forEach((i) => tapThing(i, i * S + 250, () => flyToBin(things[i].node, things[i].bin, 0.55)));
        break;
      case 'spot':
        // Each step: tap a thing; the guide walks over, and a little picture of it goes to the card. The thing stays.
        [0, 1].forEach((i) => tapThing(i, i * S + 250, () => {
          const t = things[i];
          t.node.setAlpha(0.45);
          this.check(t.at.x + 24, t.at.y - 24);
          const copy = this.art(t.art, t.at.x, t.at.y, 54);
          this.tween({ targets: copy, x: bins[t.bin].into.x, y: bins[t.bin].into.y, scale: 0.4, alpha: 0, duration: 520, ease: 'Cubic.easeInOut', onComplete: () => copy.destroy() });
          this.pulse(bins[t.bin].frame, 1.03);
        }));
        break;
      case 'dig': {
        // Step 1: read the map. Step 2: tap the sand pile it shows; the guide walks over and digs.
        const map = bins[0];
        this.after(260, () => this.pulse(map.frame, 1.04, 2));
        this.after(300, () => this.tween({ targets: hand, x: map.r.x + 20, y: map.r.y + 70, duration: 520, ease: 'Sine.easeInOut' }));
        const t = things[0];
        tapThing(0, S + 220, () => {
          t.node.setVisible(false);
          const hole = this.gfx();
          hole.fillStyle(Palette.earthDark, 1).fillEllipse(t.at.x, t.at.y, 62, 32);
          const chest = this.image('treasure-chest', t.at.x, t.at.y - 8, 56);
          if (!this.calm) {
            const full = chest.scale;
            chest.setScale(full * 0.3);
            this.tween({ targets: chest, scale: full, duration: 260, ease: 'Back.easeOut' });
          }
          this.check(t.at.x + 34, t.at.y - 34);
          this.stage.bringToTop(guide);
        });
        break;
      }
    }
    this.hide(hand);
  }

  // ---- Slide a finger along a word, letter by letter ----
  private demoSlideWord(): void {
    const S = this.S;
    const s = this.spec.sample.slide!;
    const reveal = s.then === 'reveal';
    const xs = [-200, -120, -40];
    const y = -24;
    const lineY = y + 34;
    const track = this.gfx();
    track.lineStyle(6, Palette.snowShade, 1).lineBetween(xs[0] - 44, lineY, xs[2] + 44, lineY);
    const letters = s.letters.map((ch, i) => this.text(xs[i], y, ch, 56));
    const rider = s.rider ? this.image(s.rider, xs[0] - 44, lineY + 22, 64) : null;
    const hand = this.hand(xs[0] - 40, lineY + 30);
    const glide = { x: xs[0] - 44 };
    const lit = this.gfx();

    // The picture: two to choose from (then tap the one the word says), or one that paints itself in.
    const pictures = reveal ? [{ key: s.picture, x: 150, right: true }] : [{ key: s.picture, x: 110, right: true }, { key: s.picture === 'word-dog' ? 'word-cat' : 'word-dog', x: 220, right: false }];
    const shown = pictures.map((p) => {
      this.panel(this.gfx(), p.x, 0, reveal ? 150 : 96, reveal ? 150 : 96, Palette.cream, Palette.wood, 16);
      return this.image(p.key, p.x, 0, reveal ? 116 : 72).setAlpha(reveal ? 0 : 1);
    });

    /** Slide from one letter to another: the track fills, and each letter lights as the finger passes under it. */
    const slide = (at: number, to: number, ms: number) => {
      this.after(at, () => {
        this.tween({
          targets: glide, x: to, duration: ms, ease: 'Sine.easeInOut',
          onUpdate: () => {
            lit.clear().lineStyle(6, Palette.coral, 1).lineBetween(xs[0] - 44, lineY, glide.x, lineY);
            letters.forEach((letter, i) => letter.setColor(glide.x >= xs[i] - 6 ? PaletteHex.berry : PaletteHex.ink));
            hand.setPosition(glide.x + 6, lineY + (rider ? 34 : 10));
            rider?.setX(glide.x);
            if (reveal) shown[0].setAlpha(Phaser.Math.Clamp((glide.x - xs[0]) / (xs[2] - xs[0]), 0, 1));
          },
        });
      });
    };

    if (reveal) {
      // Step 1: the first letters. Step 2: on to the last one, and the picture is all there.
      slide(300, xs[1] + 30, S - 600);
      slide(S + 100, xs[2] + 44, 1000);
      this.after(S + 1200, () => this.check(150 + 62, -62));
    } else {
      // Step 1: the whole word. Step 2: tap its picture.
      slide(300, xs[2] + 44, S - 700);
      const right = pictures[0];
      this.tap(hand, S + 260, right.x, 0, () => {
        this.pulse(shown[0], 1.1);
        this.check(right.x + 40, -40);
      }, 460, Palette.grass);
    }
    this.hide(hand);
  }
}
