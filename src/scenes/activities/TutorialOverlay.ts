/**
 * Animated 3-step storybook tutorial overlay shown once on a game's first open
 * and replayed anytime via the top-right "?" button.
 *
 * Modes:
 * - 'auto': first-time open. Non-blocking so eager kids (and automated tests)
 *   can tap straight into the game — any pointerdown fades the demo away
 *   without swallowing the tap, and it auto-dismisses after the 3-step demo.
 * - 'replay': opened via the "?" button. Dimmed backdrop, spoken game line,
 *   "Again" replay button, and "Let's play!" button.
 */

import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Palette, PaletteHex } from '../../core/palette';
import { Tones } from '../../core/sound';
import { tutorialFor, type SortSample, type TutorialSpec } from '../../core/tutorials';
import type { ActivityKind } from '../../core/worlds';
import { markState } from '../../services';
import { STICKER_TEX } from '../stickers';
import { Tex } from '../textures';
import { FONT } from './common';
import { CANDLES, LIGHTING_ORDER } from '../../core/activities/kinara';
import { glyphStrokes, shapeStrokes, warmUpPath } from '../../core/activities/writing/geometry';
import { GRATE_TAPS } from '../../core/hanukkah/latkes';
import { HOLDERS } from '../../core/hanukkah/menorah';
import { movePicture } from './DreidelView';
import { CANDLE_HEIGHT, CUP_Y, holderX, SHAMASH_CUP_Y, SHAMASH_X } from './layout';
import { drawCandle, drawFlame, KWANZAA_COLOR } from './shapes';

export type TutorialMode = 'auto' | 'replay';

const DEPTH = 500;
const CX = GAME_WIDTH / 2; // 590
const CY = 468;
const CARD_W = 670;
const CARD_H = 440;
const STAGE_W = 580;
const STAGE_H = 206;
const STAGE_Y = CY - 34;

export interface TutorialOverlayHost {
  calm: boolean;
  playTone(tone: typeof Tones.tap): void;
  onDismiss?: () => void;
}

/** Resolve a StickerArt id or raw Tex key into a loaded Phaser texture key, or null. */
function resolveTex(scene: Phaser.Scene, art?: string): string | null {
  if (!art) return null;
  const mapped = (STICKER_TEX as Record<string, string>)[art];
  if (mapped && scene.textures.exists(mapped)) return mapped;
  if (scene.textures.exists(art)) return art;
  return null;
}

export class TutorialOverlay {
  private readonly spec: TutorialSpec;
  private readonly root: Phaser.GameObjects.Container;
  private readonly stage: Phaser.GameObjects.Container;
  private readonly stepDots: Phaser.GameObjects.Arc[] = [];
  private readonly badgeBg: Phaser.GameObjects.Graphics;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly captionText: Phaser.GameObjects.Text;
  private readonly topObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly timers: Phaser.Time.TimerEvent[] = [];
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private destroyed = false;
  private autoTapTimer: Phaser.Time.TimerEvent | null = null;
  private autoTapOff: (() => void) | null = null;
  private runId = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    kind: ActivityKind,
    readonly mode: TutorialMode,
    private readonly host: TutorialOverlayHost,
  ) {
    this.spec = tutorialFor(kind);
    this.root = scene.add.container(0, 0).setDepth(DEPTH + 2).setName('tutorial-overlay');

    // Replay mode gets a soft dimmed scrim that closes on tap. Auto mode is completely non-blocking.
    if (mode === 'replay') {
      const scrim = scene.add
        .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.48)
        .setOrigin(0)
        .setDepth(DEPTH)
        .setInteractive({ useHandCursor: true })
        .setName('tutorial-scrim');
      scrim.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.dismiss());
      this.topObjects.push(scrim);
    }

    // Card shell (warm wooden frame + cream parchment)
    const left = CX - CARD_W / 2;
    const top = CY - CARD_H / 2;
    const card = scene.add.graphics();
    card.fillStyle(Palette.ink, 0.22).fillRoundedRect(left - 6, top + 6, CARD_W + 12, CARD_H + 6, 36);
    card.fillStyle(Palette.wood, 1).fillRoundedRect(left - 10, top - 10, CARD_W + 20, CARD_H + 20, 36);
    card.fillStyle(Palette.cream, 1).fillRoundedRect(left, top, CARD_W, CARD_H, 28);
    this.root.add(card);

    // Swallow clicks on the card body in replay mode so tapping inside doesn't hit scrim
    if (mode === 'replay') {
      const blocker = scene.add.zone(CX, CY, CARD_W, CARD_H).setDepth(DEPTH + 1).setInteractive();
      this.topObjects.push(blocker);
    }

    // Header bar: "How to play" pill + Game title + 3 step dots
    const headerY = top + 34;
    const pill = scene.add.graphics();
    pill.fillStyle(Palette.sun, 1).fillRoundedRect(left + 20, headerY - 17, 134, 34, 17);
    pill.lineStyle(3, Palette.sunDark, 1).strokeRoundedRect(left + 20, headerY - 17, 134, 34, 17);
    this.root.add(pill);
    this.root.add(
      scene.add
        .text(left + 87, headerY, 'How to play', {
          fontFamily: FONT,
          fontSize: '18px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5),
    );

    // On the card's middle, like the stage and the footer under it (it was 12 px right of it; layout sweep, t-016).
    // At most 330 px wide, it stays clear of the pill and the dots.
    const title = scene.add
      .text(CX, headerY, this.spec.title, {
        fontFamily: FONT,
        fontSize: '25px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5)
      .setName('tutorial-title');
    if (title.width > 330) title.setScale(330 / title.width);
    this.root.add(title);

    for (let i = 0; i < 3; i++) {
      const dot = scene.add.circle(left + CARD_W - 86 + i * 28, headerY, 9, Palette.snowShade, 1);
      dot.setStrokeStyle(2.5, Palette.woodDark, 0.7);
      this.stepDots.push(dot);
      this.root.add(dot);
    }

    // Animated demo stage frame
    const stageBg = scene.add.graphics();
    stageBg.fillStyle(Palette.white, 1).fillRoundedRect(CX - STAGE_W / 2, STAGE_Y - STAGE_H / 2, STAGE_W, STAGE_H, 22);
    stageBg.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(CX - STAGE_W / 2, STAGE_Y - STAGE_H / 2, STAGE_W, STAGE_H, 22);
    this.root.add(stageBg);

    this.stage = scene.add.container(CX, STAGE_Y).setName('tutorial-stage');
    this.root.add(this.stage);

    // Step badge + caption strip below the stage
    const capY = STAGE_Y + STAGE_H / 2 + 42;
    this.badgeBg = scene.add.graphics();
    this.root.add(this.badgeBg);
    this.badgeText = scene.add
      .text(left + 68, capY, '', {
        fontFamily: FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: PaletteHex.white,
      })
      .setOrigin(0.5);
    this.root.add(this.badgeText);

    this.captionText = scene.add
      .text(left + 122, capY, '', {
        fontFamily: FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
        wordWrap: { width: CARD_W - 144 },
      })
      .setOrigin(0, 0.5)
      .setName('tutorial-caption');
    this.root.add(this.captionText);

    // Footer controls
    const footerY = top + CARD_H - 36;
    if (mode === 'replay') {
      this.addButton(CX - 122, footerY, 156, 48, 'Again', Palette.white, Palette.wood, PaletteHex.ink, 'tutorial-again', () => {
        this.host.playTone(Tones.tap);
        this.startPlayback();
      });
      this.addButton(CX + 96, footerY, 214, 50, "Let's play!", Palette.grass, Palette.leafDark, PaletteHex.ink, 'tutorial-close', () => {
        this.host.playTone(Tones.tap);
        this.dismiss();
      });
    } else {
      const hint = scene.add
        .text(CX, footerY, 'Watch a quick sample — tap anywhere to play!', {
          fontFamily: FONT,
          fontSize: '16px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5)
        .setName('tutorial-hint');
      // The pill fits its words (a fixed 330 px pill left them 20 px past each end; layout sweep, t-016).
      const hintW = Math.max(330, Math.ceil(hint.width) + 36);
      const hintBg = scene.add.graphics().setName('tutorial-hint-pill');
      hintBg.fillStyle(Palette.sky, 0.45).fillRoundedRect(CX - hintW / 2, footerY - 19, hintW, 38, 19);
      this.root.add([hintBg, hint]);
      // Dismiss gracefully as soon as the player taps anywhere (without consuming their tap).
      // Scheduled independently of this.timers so startPlayback() never clears it.
      const onTap = () => this.dismiss();
      this.autoTapTimer = scene.time.delayedCall(120, () => {
        this.autoTapTimer = null;
        if (this.destroyed) return;
        scene.input.on(Phaser.Input.Events.POINTER_DOWN, onTap);
        this.autoTapOff = () => scene.input.off(Phaser.Input.Events.POINTER_DOWN, onTap);
      });
    }

    markState('tutorial', mode);
    this.startPlayback();

    // Gentle entrance animation (scheduled AFTER startPlayback so clearTimersAndTweens never cancels it!)
    if (!host.calm) {
      this.root.setAlpha(0);
      scene.tweens.add({ targets: this.root, alpha: 1, duration: 220, ease: 'Sine.easeOut' });
    }
  }

  private addButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fill: number,
    stroke: number,
    color: string,
    name: string,
    onClick: () => void,
  ): void {
    const bg = this.scene.add.graphics();
    bg.fillStyle(fill, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    bg.lineStyle(4, stroke, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    const txt = this.scene.add
      .text(x, y, label, { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color })
      .setOrigin(0.5);
    const zone = this.scene.add.zone(x, y, Math.max(w, 64), Math.max(h, 64)).setDepth(DEPTH + 10).setName(name).setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onClick);
    this.root.add([bg, txt]);
    this.topObjects.push(zone);
  }

  /** Cancel running playback timers/tweens and run the 3-step visual demo from Step 1. */
  private startPlayback(): void {
    this.clearTimersAndTweens();
    this.stage.removeAll(true);
    const token = ++this.runId;

    this.setStep(0);
    const stepMs = this.host.calm ? 2100 : 2300;

    // Build and animate the active demo kind inside `this.stage`
    this.playDemo(token, stepMs);

    // Step 2 caption + dot
    this.after(stepMs, () => {
      if (this.destroyed || token !== this.runId) return;
      this.setStep(1);
    });

    // Step 3 star celebration
    this.after(stepMs * 2, () => {
      if (this.destroyed || token !== this.runId) return;
      this.setStep(2);
      this.showStarCelebration();
    });

    // Auto mode fades out neatly after showing the star
    if (this.mode === 'auto') {
      this.after(stepMs * 2 + 1900, () => {
        if (this.destroyed || token !== this.runId) return;
        this.dismiss();
      });
    }
  }

  private setStep(index: 0 | 1 | 2): void {
    const step = this.spec.steps[index];
    this.stepDots.forEach((dot, i) => {
      dot.setFillStyle(i === index ? Palette.sun : i < index ? Palette.grass : Palette.snowShade, 1);
      dot.setScale(i === index ? 1.25 : 1);
    });

    const left = CX - CARD_W / 2;
    const capY = STAGE_Y + STAGE_H / 2 + 42;
    const fill = index === 2 ? Palette.sunDark : index === 1 ? Palette.leafDark : Palette.blue;
    this.badgeBg.clear();
    this.badgeBg.fillStyle(fill, 1).fillRoundedRect(left + 22, capY - 17, 92, 34, 17);
    this.badgeText.setText(step.badge);
    this.captionText.setText(step.caption);
  }

  private createHand(x: number, y: number): Phaser.GameObjects.Image {
    const hand = this.scene.add.image(x, y, Tex.Hand).setScale(0.56).setOrigin(0.32, 0.15).setDepth(20);
    this.stage.add(hand);
    return hand;
  }

  private pulseRipple(x: number, y: number, color = Palette.sun): void {
    const ring = this.scene.add.circle(x, y, 12, color, 0);
    ring.setStrokeStyle(4, color, 0.95);
    this.stage.add(ring);
    this.tween({
      targets: ring,
      scale: 2.8,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private addCheckBadge(x: number, y: number): void {
    const g = this.scene.add.container(x, y);
    const circle = this.scene.add.circle(0, 0, 17, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 1);
    const check = this.scene.add
      .text(0, 0, '✓', { fontFamily: FONT, fontSize: '21px', fontStyle: 'bold', color: PaletteHex.white })
      .setOrigin(0.5);
    g.add([circle, check]);
    if (!this.host.calm) {
      g.setScale(0.2);
      this.tween({ targets: g, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
    this.stage.add(g);
  }

  private showStarCelebration(): void {
    const glow = this.scene.add.circle(0, 0, 74, Palette.sun, 0.25);
    const star = this.scene.add.image(0, -6, Tex.Star).setScale(this.host.calm ? 1.05 : 0.2);
    const banner = this.scene.add.graphics();
    banner.fillStyle(Palette.sun, 1).fillRoundedRect(-92, 48, 184, 34, 17);
    banner.lineStyle(3, Palette.sunDark, 1).strokeRoundedRect(-92, 48, 184, 34, 17);
    const label = this.scene.add
      .text(0, 65, 'You earned a star!', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5);
    this.stage.add([glow, star, banner, label]);

    if (!this.host.calm) {
      this.tween({ targets: star, scale: 1.15, angle: 12, duration: 360, ease: 'Back.easeOut' });
      this.tween({ targets: glow, scale: 1.25, alpha: 0.42, duration: 600, yoyo: true, repeat: 1 });
    }
  }

  private playDemo(token: number, stepMs: number): void {
    switch (this.spec.demo) {
      case 'holiday':
        this.demoHoliday(stepMs);
        break;
      case 'picture-pair':
        this.demoPicturePair(stepMs);
        break;
      case 'drag-match':
        this.demoDragMatch(token, stepMs);
        break;
      case 'spell-blocks':
        this.demoSpellBlocks(token, stepMs);
        break;
      case 'tap-choice':
        this.demoTapChoice(token, stepMs);
        break;
      case 'count-tap':
        this.demoCountTap(token, stepMs);
        break;
      case 'trace-stroke':
        this.demoTraceStroke(token, stepMs);
        break;
      case 'sort-bins':
        this.demoSortBins(token, stepMs);
        break;
      case 'pattern-next':
        this.demoPatternNext(token, stepMs);
        break;
      case 'build-place':
        this.demoBuildPlace(token, stepMs);
        break;
      case 'paint-tap':
        this.demoPaintTap(token, stepMs);
        break;
      case 'memory-flip':
        this.demoMemoryFlip(token, stepMs);
        break;
      case 'music-tap':
        this.demoMusicTap(token, stepMs);
        break;
      case 'calm-breathe':
        this.demoCalmBreathe(token, stepMs);
        break;
      case 'hunt-find':
        this.demoHuntFind(token, stepMs);
        break;
    }
  }

  /** Move the same hand through the sample and show the effect of each tap. */
  private demonstrate(taps: { at: number; x: number; y: number; act: () => void }[], stepMs: number): void {
    const hand = this.createHand(taps[0].x - 60, 46);
    for (const { at, x, y, act } of taps) {
      this.after(at, () => {
        this.tween({
          targets: hand, x: x + 5, y: y + 8, duration: 280, ease: 'Sine.easeInOut',
          onComplete: () => {
            this.pulseRipple(x, y);
            act();
            this.stage.bringToTop(hand);
          },
        });
      });
    }
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  private sampleImage(key: string, x: number, y: number, scale: number): Phaser.GameObjects.Image {
    const image = this.scene.add.image(x, y, key).setScale(scale);
    this.stage.add(image);
    return image;
  }

  private demoPicturePair(stepMs: number): void {
    const pictures = this.spec.sample.pictures!;
    this.sampleImage(Tex.Arrow, 0, 0, 0.65);
    this.demonstrate(pictures.map((art, i) => {
      const x = i ? 145 : -145;
      const image = this.sampleImage(resolveTex(this.scene, art) ?? art, x, 0, 1);
      image.setScale(125 / Math.max(image.width, image.height));
      return { at: i * stepMs + 220, x, y: 0, act: () => this.addCheckBadge(x + 55, -50) };
    }), stepMs);
  }

  private demoHoliday(stepMs: number): void {
    switch (this.spec.sample.board) {
      case 'menorah': {
        // Night one. Scale the actual menorah, its two candles and their cup positions together.
        const k = 0.48;
        this.sampleImage(Tex.Menorah, 0, 16, k);
        const candles = [
          { x: 0, y: 16 + (SHAMASH_CUP_Y - CUP_Y) * k, key: Tex.Shamash },
          { x: (holderX(HOLDERS - 1) - SHAMASH_X) * k, y: 16, key: Tex.Candle },
        ];
        this.demonstrate(candles.map(({ x, y, key }, i) => {
          this.sampleImage(key, x, y, k).setOrigin(0.5, 1);
          return {
            at: i * stepMs + 240, x, y: y - 28,
            act: () => this.sampleImage(Tex.Flame, x, y - (CANDLE_HEIGHT - 6) * k, k).setOrigin(0.5, 1),
          };
        }), stepMs);
        break;
      }
      case 'kinara': {
        const holder = this.scene.add.graphics();
        this.stage.add(holder);
        holder.lineStyle(5, Palette.ink).fillStyle(Palette.wood);
        holder.fillRoundedRect(-195, 36, 390, 26, 12).strokeRoundedRect(-195, 36, 390, 26, 12);
        holder.fillRect(-38, 62, 76, 22).strokeRect(-38, 62, 76, 22);
        const xFor = (i: number) => (i - 3) * 54;
        CANDLES.forEach((color, i) => drawCandle(holder, xFor(i), 36, 28, 82, KWANZAA_COLOR[color]));
        this.demonstrate(LIGHTING_ORDER.slice(0, 2).map((index, i) => ({
          at: i * stepMs + 240, x: xFor(index), y: -10,
          act: () => drawFlame(holder, xFor(index), -55, 16),
        })), stepMs);
        break;
      }
      case 'dreidel': {
        const dreidel = this.sampleImage(Tex.Dreidel, -145, 0, 0.6);
        const letter = this.sampleImage(Tex.LetterGimel, -145, -2, 0.6).setVisible(false);
        this.sampleImage(Tex.Bowl, 95, -36, 0.55);
        for (const x of [78, 112]) this.sampleImage(Tex.Gelt, x, -58, 0.47);
        const cards = [25, 165].map((x, i) => {
          const bg = this.scene.add.graphics().fillStyle(Palette.cream).lineStyle(6, Palette.ink);
          bg.fillRoundedRect(-95, -80, 190, 160, 24).strokeRoundedRect(-95, -80, 190, 160, 24);
          const card = this.scene.add.container(x, 42, [bg, ...movePicture(this.scene, i ? 'take-all' : 'nothing')]).setScale(0.57);
          this.stage.add(card);
          return card.setVisible(false);
        });
        this.demonstrate([
          { at: 180, x: -145, y: 0, act: () => {
            this.tween({ targets: dreidel, scaleX: 0.12, duration: 120, yoyo: true, repeat: 2, onComplete: () => {
              letter.setVisible(true);
              cards.forEach((card) => card.setVisible(true));
            } });
          } },
          { at: stepMs + 160, x: 165, y: 42, act: () => this.addCheckBadge(216, 4) },
        ], stepMs);
        break;
      }
      case 'latkes': {
        const potato = this.sampleImage(Tex.Potato, -170, 0, 0.85);
        this.sampleImage(Tex.Bowl, 0, 0, 0.85);
        const shreds = this.sampleImage(Tex.Shreds, 0, -24, 0.85).setVisible(false);
        const spoon = this.sampleImage(Tex.Spoon, 170, 0, 0.8);
        this.demonstrate([
          ...Array.from({ length: GRATE_TAPS }, (_, i) => ({
            at: 140 + i * 530, x: -170, y: 0, act: () => {
              this.tween({ targets: potato, y: -12, duration: 120, yoyo: true });
              shreds.setVisible(true).setScale((i + 1) * 0.85 / GRATE_TAPS);
            },
          })),
          { at: stepMs + 100, x: 0, y: 0, act: () => this.tween({ targets: shreds, angle: 18, duration: 140, yoyo: true, repeat: 1 }) },
          { at: stepMs + 940, x: 170, y: 0, act: () => this.tween({ targets: spoon, y: -15, duration: 160, yoyo: true }) },
        ], stepMs);
        break;
      }
    }
  }

  // ---- 1. DRAG-MATCH (e.g. Picture & Word: "cat" -> cat, "dog" -> dog, "sun" -> sun) ----
  private demoDragMatch(token: number, stepMs: number): void {
    const pairs = this.spec.sample.match ?? [
      { card: 'cat', targetArt: 'word-cat' },
      { card: 'dog', targetArt: 'word-dog' },
      { card: 'sun', targetArt: 'word-sun' },
    ];
    const xs = [-175, 0, 175];
    const targetY = -44;
    const cardY = 58;

    // Draw target picture slots on top row
    pairs.forEach((p, i) => {
      const slot = this.scene.add.graphics();
      slot.fillStyle(Palette.sky, 0.32).fillRoundedRect(xs[i] - 62, targetY - 42, 124, 84, 16);
      slot.lineStyle(3, Palette.blue, 0.7).strokeRoundedRect(xs[i] - 62, targetY - 42, 124, 84, 16);
      this.stage.add(slot);

      const tex = resolveTex(this.scene, p.targetArt);
      if (tex) {
        const img = this.scene.add.image(xs[i], targetY - 8, tex);
        const s = Math.min(58 / img.width, 58 / img.height);
        img.setScale(s);
        this.stage.add(img);
      } else {
        this.stage.add(
          this.scene.add
            .text(xs[i], targetY, p.targetLabel ?? p.card, {
              fontFamily: FONT,
              fontSize: '28px',
              fontStyle: 'bold',
              color: PaletteHex.ink,
            })
            .setOrigin(0.5),
        );
      }
    });

    // Draw movable word cards along bottom row (slightly shuffled visual order: 0, 2, 1 so drag arcs look awesome!)
    const startOrder = [0, 2, 1];
    const cards: Phaser.GameObjects.Container[] = [];
    pairs.forEach((p, i) => {
      const x = xs[startOrder[i]];
      const c = this.scene.add.container(x, cardY);
      const bg = this.scene.add.graphics();
      bg.fillStyle(Palette.cream, 1).fillRoundedRect(-54, -26, 108, 52, 14);
      bg.lineStyle(3.5, Palette.wood, 1).strokeRoundedRect(-54, -26, 108, 52, 14);
      const txt = this.scene.add
        .text(0, 0, p.card, { fontFamily: FONT, fontSize: '25px', fontStyle: 'bold', color: PaletteHex.ink })
        .setOrigin(0.5);
      c.add([bg, txt]);
      this.stage.add(c);
      cards.push(c);
    });

    const hand = this.createHand(cards[0].x + 28, cardY + 34);

    const dragPair = (idx: number, delay: number) => {
      this.after(delay, () => {
        if (this.destroyed || token !== this.runId) return;
        const card = cards[idx];
        const tx = xs[idx];
        const ty = targetY + 34;
        // Move hand to card
        this.tween({
          targets: hand,
          x: card.x + 8,
          y: card.y + 8,
          duration: 300,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            if (this.destroyed || token !== this.runId) return;
            this.pulseRipple(card.x, card.y, Palette.sun);
            this.stage.bringToTop(card);
            this.stage.bringToTop(hand);
            this.tween({ targets: card, x: tx, y: ty, scale: 0.76, duration: 680, ease: 'Cubic.easeInOut' });
            this.tween({
              targets: hand,
              x: tx + 10,
              y: ty + 14,
              duration: 680,
              ease: 'Cubic.easeInOut',
              onComplete: () => {
                if (this.destroyed || token !== this.runId) return;
                this.addCheckBadge(tx + 50, targetY - 32);
              },
            });
          },
        });
      });
    };

    dragPair(0, 180);
    dragPair(1, stepMs + 120);
    // Quick snap of 3rd card right before the star celebration
    this.after(stepMs * 2 - 420, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({ targets: cards[2], x: xs[2], y: targetY + 34, scale: 0.76, duration: 320, ease: 'Cubic.easeOut' });
      this.addCheckBadge(xs[2] + 50, targetY - 32);
      hand.setAlpha(0);
    });
  }

  // ---- 2. SPELL-BLOCKS (Letter Tiles / Spin Blocks / ABC Train / Sentence Builder) ----
  private demoSpellBlocks(token: number, stepMs: number): void {
    const sample = this.spec.sample.spell ?? { pictureArt: 'word-cat', tokens: ['c', 'a', 't'] as const, style: 'tiles' as const };
    const hasPic = Boolean(resolveTex(this.scene, sample.pictureArt));
    const baseOffset = hasPic ? 55 : 0;

    if (hasPic) {
      const picBox = this.scene.add.graphics();
      picBox.fillStyle(Palette.sky, 0.25).fillRoundedRect(-248, -56, 112, 112, 20);
      picBox.lineStyle(3, Palette.blue, 0.5).strokeRoundedRect(-248, -56, 112, 112, 20);
      this.stage.add(picBox);
      const img = this.scene.add.image(-192, 0, resolveTex(this.scene, sample.pictureArt)!);
      img.setScale(Math.min(82 / img.width, 82 / img.height));
      this.stage.add(img);
    }

    const slotXs = [baseOffset - 102, baseOffset, baseOffset + 102];
    const slotY = sample.style === 'spin' ? 0 : -36;
    const trayY = 58;

    // Draw tray slots
    slotXs.forEach((sx) => {
      const slot = this.scene.add.graphics();
      slot.fillStyle(Palette.snow, 1).fillRoundedRect(sx - 40, slotY - 36, 80, 72, 14);
      slot.lineStyle(3, Palette.woodDark, 0.55).strokeRoundedRect(sx - 40, slotY - 36, 80, 72, 14);
      this.stage.add(slot);
    });

    if (sample.style === 'spin') {
      // Wooden spinning blocks right inside the slots
      const fakes = ['m', 'o', 's'];
      const labels: Phaser.GameObjects.Text[] = [];
      slotXs.forEach((sx, i) => {
        const blk = this.scene.add.graphics();
        blk.fillStyle(Palette.cream, 1).fillRoundedRect(sx - 36, slotY - 32, 72, 64, 12);
        blk.lineStyle(3.5, Palette.wood, 1).strokeRoundedRect(sx - 36, slotY - 32, 72, 64, 12);
        const txt = this.scene.add
          .text(sx, slotY, fakes[i], { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: PaletteHex.ink })
          .setOrigin(0.5);
        this.stage.add([blk, txt]);
        labels.push(txt);
      });

      const hand = this.createHand(slotXs[0] + 14, slotY + 42);
      const spinSlot = (idx: number, delay: number) => {
        this.after(delay, () => {
          if (this.destroyed || token !== this.runId) return;
          this.tween({
            targets: hand,
            x: slotXs[idx] + 6,
            y: slotY + 12,
            duration: 280,
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              this.pulseRipple(slotXs[idx], slotY, Palette.sun);
              this.tween({
                targets: labels[idx],
                scaleY: 0.1,
                duration: 140,
                yoyo: true,
                onYoyo: () => labels[idx].setText(sample.tokens[idx]),
                onComplete: () => {
                  if (this.destroyed || token !== this.runId) return;
                  this.addCheckBadge(slotXs[idx] + 30, slotY - 28);
                },
              });
            },
          });
        });
      };
      spinSlot(0, 220);
      spinSlot(1, stepMs + 80);
      spinSlot(2, stepMs + 820);
      this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
    } else {
      // Draggable Scrabble-style letter / word tiles below
      const startOrder = [1, 0, 2];
      const tiles: Phaser.GameObjects.Container[] = [];
      sample.tokens.forEach((tok, i) => {
        const tx = slotXs[startOrder[i]];
        const c = this.scene.add.container(tx, trayY);
        const bg = this.scene.add.graphics();
        bg.fillStyle(Palette.cream, 1).fillRoundedRect(-36, -28, 72, 56, 12);
        bg.lineStyle(3.5, Palette.wood, 1).strokeRoundedRect(-36, -28, 72, 56, 12);
        const txt = this.scene.add
          .text(0, 0, tok, { fontFamily: FONT, fontSize: tok.length > 2 ? '22px' : '32px', fontStyle: 'bold', color: PaletteHex.ink })
          .setOrigin(0.5);
        c.add([bg, txt]);
        this.stage.add(c);
        tiles.push(c);
      });

      const hand = this.createHand(tiles[0].x + 22, trayY + 26);
      const placeTile = (idx: number, delay: number) => {
        this.after(delay, () => {
          if (this.destroyed || token !== this.runId) return;
          const tile = tiles[idx];
          this.tween({
            targets: hand,
            x: tile.x + 6,
            y: tile.y + 8,
            duration: 240,
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              this.pulseRipple(tile.x, tile.y, Palette.sun);
              this.stage.bringToTop(tile);
              this.stage.bringToTop(hand);
              this.tween({ targets: tile, x: slotXs[idx], y: slotY, duration: 520, ease: 'Cubic.easeInOut' });
              this.tween({
                targets: hand,
                x: slotXs[idx] + 8,
                y: slotY + 12,
                duration: 520,
                ease: 'Cubic.easeInOut',
                onComplete: () => {
                  if (this.destroyed || token !== this.runId) return;
                  this.addCheckBadge(slotXs[idx] + 30, slotY - 28);
                },
              });
            },
          });
        });
      };
      placeTile(0, 200);
      placeTile(1, stepMs + 80);
      placeTile(2, stepMs + 950);
      this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
    }
  }

  // ---- 3. TAP-CHOICE (Phonics, Letter Sounds, First Sound, Blend It, Find Letter, Math Choice) ----
  private demoTapChoice(token: number, stepMs: number): void {
    const sample = this.spec.sample.choice ?? {
      prompt: 'Listen & tap!',
      choices: ['A', 'B', 'C'] as const,
      answerIndex: 0 as const,
    };
    const promptBg = this.scene.add.graphics();
    promptBg.fillStyle(Palette.sky, 0.35).fillRoundedRect(-170, -82, 340, 56, 18);
    promptBg.lineStyle(3, Palette.blue, 0.7).strokeRoundedRect(-170, -82, 340, 56, 18);
    this.stage.add(promptBg);

    const promptText = this.scene.add
      .text(0, -54, sample.prompt, { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5);
    this.stage.add(promptText);

    const pTex = resolveTex(this.scene, sample.promptArt);
    const promptImg = pTex ? this.scene.add.image(-125, -54, pTex) : null;
    if (promptImg) {
      promptImg.setScale(Math.min(42 / promptImg.width, 42 / promptImg.height));
      // The picture and the words centred together on the pill (fixed spots left them 8 px left; layout sweep, t-016).
      const gap = 12;
      const left = -(promptImg.displayWidth + gap + promptText.width) / 2;
      promptImg.setX(left + promptImg.displayWidth / 2);
      promptText.setX(left + promptImg.displayWidth + gap + promptText.width / 2);
      this.stage.add(promptImg);
    }

    const xs = [-160, 0, 160];
    const cardY = 38;
    const boxes: Phaser.GameObjects.Container[] = [];
    const bgs: Phaser.GameObjects.Graphics[] = [];

    sample.choices.forEach((choice, i) => {
      const c = this.scene.add.container(xs[i], cardY);
      const bg = this.scene.add.graphics();
      bg.fillStyle(Palette.cream, 1).fillRoundedRect(-62, -40, 124, 80, 18);
      bg.lineStyle(4, Palette.wood, 1).strokeRoundedRect(-62, -40, 124, 80, 18);
      const txt = this.scene.add
        .text(0, 0, choice, { fontFamily: FONT, fontSize: choice.length > 3 ? '24px' : '34px', fontStyle: 'bold', color: PaletteHex.ink })
        .setOrigin(0.5);
      c.add([bg, txt]);
      this.stage.add(c);
      boxes.push(c);
      bgs.push(bg);
    });

    const hand = this.createHand(0, 92);
    const tapCard = (idx: number, delay: number) => {
      this.after(delay, () => {
        if (this.destroyed || token !== this.runId) return;
        this.tween({
          targets: hand,
          x: xs[idx] + 8,
          y: cardY + 12,
          duration: 380,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            if (this.destroyed || token !== this.runId) return;
            this.pulseRipple(xs[idx], cardY, Palette.grass);
            bgs[idx].clear();
            bgs[idx].fillStyle(Palette.grassLight, 1).fillRoundedRect(-62, -40, 124, 80, 18);
            bgs[idx].lineStyle(4, Palette.leafDark, 1).strokeRoundedRect(-62, -40, 124, 80, 18);
            this.tween({ targets: boxes[idx], scale: 1.08, duration: 150, yoyo: true });
            this.addCheckBadge(xs[idx] + 48, cardY - 30);
          },
        });
      });
    };

    tapCard(sample.answerIndex, 280);

    // Step 2: second example
    this.after(stepMs + 100, () => {
      if (this.destroyed || token !== this.runId) return;
      if (sample.secondPrompt) promptText.setText(sample.secondPrompt);
      const tex2 = resolveTex(this.scene, sample.secondPromptArt);
      if (promptImg && tex2) {
        promptImg.setTexture(tex2);
        promptImg.setScale(Math.min(42 / promptImg.width, 42 / promptImg.height));
      }
      const nextIdx = sample.secondAnswerIndex ?? ((sample.answerIndex + 1) % 3);
      tapCard(nextIdx, 180);
    });
    this.after(stepMs * 2 - 100, () => hand.setAlpha(0));
  }

  // ---- 4. COUNT-TAP (Tap items 1, 2, 3 then tap the matching number) ----
  private demoCountTap(token: number, stepMs: number): void {
    const sample = this.spec.sample.count ?? { itemArt: 'crab', count: 3, choices: ['2', '3', '4'] as const, answerIndex: 1 as const };
    const n = Math.min(3, Math.max(2, sample.count));
    const itemXs = n === 2 ? [-95, 95] : [-150, 0, 150];
    const itemY = -40;
    const tex = resolveTex(this.scene, sample.itemArt) ?? Tex.Star;

    const sprites: Phaser.GameObjects.Image[] = [];
    itemXs.forEach((x) => {
      const sp = this.scene.add.image(x, itemY, tex);
      sp.setScale(Math.min(68 / sp.width, 68 / sp.height));
      this.stage.add(sp);
      sprites.push(sp);
    });

    const numXs = [-130, 0, 130];
    const numY = 56;
    const numBgs: Phaser.GameObjects.Graphics[] = [];
    sample.choices.forEach((lbl, i) => {
      const bg = this.scene.add.graphics();
      bg.fillStyle(Palette.cream, 1).fillRoundedRect(numXs[i] - 42, numY - 28, 84, 56, 14);
      bg.lineStyle(3.5, Palette.wood, 1).strokeRoundedRect(numXs[i] - 42, numY - 28, 84, 56, 14);
      const t = this.scene.add
        .text(numXs[i], numY, lbl, { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: PaletteHex.ink })
        .setOrigin(0.5);
      this.stage.add([bg, t]);
      numBgs.push(bg);
    });

    const hand = this.createHand(itemXs[0] - 20, itemY + 50);

    // Step 1: tap each item 1..n
    itemXs.forEach((x, i) => {
      this.after(180 + i * 520, () => {
        if (this.destroyed || token !== this.runId) return;
        this.tween({
          targets: hand,
          x: x + 8,
          y: itemY + 14,
          duration: 240,
          onComplete: () => {
            if (this.destroyed || token !== this.runId) return;
            this.pulseRipple(x, itemY, Palette.sun);
            this.tween({ targets: sprites[i], scale: sprites[i].scale * 1.18, duration: 150, yoyo: true });
            const badge = this.scene.add.circle(x + 30, itemY - 28, 16, Palette.sun, 1).setStrokeStyle(2.5, Palette.sunDark, 1);
            const num = this.scene.add
              .text(x + 30, itemY - 28, String(i + 1), { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: PaletteHex.ink })
              .setOrigin(0.5);
            this.stage.add([badge, num]);
          },
        });
      });
    });

    // Step 2: tap matching number card
    this.after(stepMs + 180, () => {
      if (this.destroyed || token !== this.runId) return;
      const ax = numXs[sample.answerIndex];
      this.tween({
        targets: hand,
        x: ax + 6,
        y: numY + 10,
        duration: 420,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.pulseRipple(ax, numY, Palette.grass);
          numBgs[sample.answerIndex].clear();
          numBgs[sample.answerIndex].fillStyle(Palette.grassLight, 1).fillRoundedRect(ax - 42, numY - 28, 84, 56, 14);
          numBgs[sample.answerIndex].lineStyle(4, Palette.leafDark, 1).strokeRoundedRect(ax - 42, numY - 28, 84, 56, 14);
          this.addCheckBadge(ax + 34, numY - 24);
        },
      });
    });
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 5. TRACE-STROKE (Letters, Numbers, Shapes, Cursive, Mazes, Dot-to-Dot) ----
  private sampleStrokes(glyph: string, cursive: boolean): { x: number; y: number }[][] {
    const centre = { x: 0, y: 0 };
    switch (glyph) {
      case 'maze':
        return [[{ x: -190, y: 45 }, { x: -110, y: 45 }, { x: -110, y: -45 }, { x: 20, y: -45 },
          { x: 20, y: 38 }, { x: 180, y: 38 }]];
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

  private demoTraceStroke(token: number, stepMs: number): void {
    const { glyph, cursive } = this.spec.sample.trace!;
    const strokes = this.sampleStrokes(glyph, !!cursive);
    const pts = strokes.flat();
    const guide = this.scene.add.graphics();
    guide.lineStyle(18, Palette.snowShade, 0.85);
    for (const stroke of strokes) guide.strokePoints(stroke, false);
    // A lifted pen must not draw a connecting line between strokes.
    const starts = new Set(strokes.map((stroke) => stroke[0]));
    this.stage.add(guide);

    // Start dot (green) & finish star/dot
    const startDot = this.scene.add.circle(pts[0].x, pts[0].y, 14, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 1);
    const endDot = this.scene.add.circle(pts[pts.length - 1].x, pts[pts.length - 1].y, 12, Palette.sun, 1).setStrokeStyle(3, Palette.sunDark, 1);
    this.stage.add([startDot, endDot]);

    if (glyph === 'dots') {
      pts.forEach((p, i) => {
        const d = this.scene.add.circle(p.x, p.y, 17, Palette.sky, 1).setStrokeStyle(3, Palette.blue, 1);
        const t = this.scene.add.text(p.x, p.y, String(i + 1), { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5);
        this.stage.add([d, t]);
      });
    }

    const ink = this.scene.add.graphics();
    this.stage.add(ink);
    const hand = this.createHand(pts[0].x + 8, pts[0].y + 8);
    const progress = { t: 0 };

    const drawUpTo = (u: number) => {
      ink.clear();
      ink.lineStyle(12, Palette.coral, 1);
      const segs = pts.length - 1;
      const total = u * segs;
      const full = Math.floor(total);
      const rem = total - full;
      ink.beginPath();
      ink.moveTo(pts[0].x, pts[0].y);
      let hx = pts[0].x;
      let hy = pts[0].y;
      for (let i = 1; i <= full && i < pts.length; i++) {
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
    };

    // Trace smoothly across steps 1 & 2
    this.after(200, () => {
      if (this.destroyed || token !== this.runId) return;
      this.pulseRipple(pts[0].x, pts[0].y, Palette.grass);
      this.tween({
        targets: progress,
        t: 1,
        duration: stepMs * 1.65,
        ease: 'Sine.easeInOut',
        onUpdate: () => drawUpTo(progress.t),
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.addCheckBadge(pts[pts.length - 1].x + 24, pts[pts.length - 1].y - 24);
          hand.setAlpha(0);
        },
      });
    });
  }

  // ---- 6. SORT-BINS (Shape Sort, Shell Sort, Leaf Sort, Rhyme Basket) ----
  private demoSortBins(token: number, stepMs: number): void {
    const sample: SortSample = this.spec.sample.sort ?? {
      bins: ['Basket 1', 'Basket 2'] as const,
      items: [
        { label: '●', bin: 0 as const },
        { label: '■', bin: 1 as const },
      ] as const,
    };
    const binXs = [-140, 140];
    const binY = 44;

    sample.bins.forEach((label, i) => {
      const bg = this.scene.add.graphics();
      bg.fillStyle(i === 0 ? Palette.sky : Palette.harvestSky, 1).fillRoundedRect(binXs[i] - 88, binY - 36, 176, 72, 18);
      bg.lineStyle(4, Palette.wood, 1).strokeRoundedRect(binXs[i] - 88, binY - 36, 176, 72, 18);
      const t = this.scene.add
        .text(binXs[i], binY + 4, label, { fontFamily: FONT, fontSize: '23px', fontStyle: 'bold', color: PaletteHex.ink })
        .setOrigin(0.5);
      this.stage.add([bg, t]);
    });

    const itemNodes: Phaser.GameObjects.Container[] = [];
    const startXs = [-80, 80];
    sample.items.forEach((it, i) => {
      const c = this.scene.add.container(startXs[i], -52);
      const bg = this.scene.add.graphics();
      bg.fillStyle(Palette.cream, 1).fillRoundedRect(-44, -30, 88, 60, 16);
      bg.lineStyle(3.5, Palette.wood, 1).strokeRoundedRect(-44, -30, 88, 60, 16);
      c.add(bg);
      const tex = resolveTex(this.scene, it.art);
      if (tex) {
        const img = this.scene.add.image(0, 0, tex);
        img.setScale(Math.min(44 / img.width, 44 / img.height));
        c.add(img);
      } else {
        c.add(
          this.scene.add
            .text(0, 0, it.label, { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: PaletteHex.ink })
            .setOrigin(0.5),
        );
      }
      this.stage.add(c);
      itemNodes.push(c);
    });

    const hand = this.createHand(startXs[0] + 20, -24);
    const dropItem = (idx: number, delay: number) => {
      this.after(delay, () => {
        if (this.destroyed || token !== this.runId) return;
        const node = itemNodes[idx];
        const targetX = binXs[sample.items[idx].bin];
        this.tween({
          targets: hand,
          x: node.x + 8,
          y: node.y + 8,
          duration: 280,
          onComplete: () => {
            if (this.destroyed || token !== this.runId) return;
            this.stage.bringToTop(node);
            this.stage.bringToTop(hand);
            // It lands on the bin's top edge, so the bin's label stays readable under it (at binY - 12 it hid
            // the label: "Group A", "Square"; layout sweep, t-016).
            this.tween({ targets: node, x: targetX, y: binY - 38, scale: 0.75, duration: 640, ease: 'Cubic.easeInOut' });
            this.tween({
              targets: hand,
              x: targetX + 10,
              y: binY - 26,
              duration: 640,
              ease: 'Cubic.easeInOut',
              onComplete: () => {
                if (this.destroyed || token !== this.runId) return;
                this.addCheckBadge(targetX + 68, binY - 26);
              },
            });
          },
        });
      });
    };

    dropItem(0, 200);
    dropItem(1, stepMs + 160);
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 7. PATTERN-NEXT (Bead Patterns, Pattern Quilt) ----
  private demoPatternNext(token: number, stepMs: number): void {
    const sample = this.spec.sample.pattern ?? { row: ['●', '★', '●', '★'] as const, answer: '●', other: '■' };
    const xs = [-192, -96, 0, 96, 192];
    const rowY = -36;
    const colors = [Palette.coral, Palette.sun, Palette.coral, Palette.sun];

    const beads: Phaser.GameObjects.Container[] = [];
    sample.row.forEach((sym, i) => {
      const c = this.scene.add.container(xs[i], rowY);
      const circle = this.scene.add.circle(0, 0, 32, colors[i], 1).setStrokeStyle(3.5, Palette.wood, 1);
      const txt = this.scene.add.text(0, 0, sym, { fontFamily: FONT, fontSize: '28px', color: PaletteHex.ink }).setOrigin(0.5);
      c.add([circle, txt]);
      this.stage.add(c);
      beads.push(c);
    });

    // Empty ? target slot
    const slot = this.scene.add.circle(xs[4], rowY, 32, Palette.snow, 1).setStrokeStyle(3.5, Palette.blue, 0.9);
    const q = this.scene.add.text(xs[4], rowY, '?', { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: PaletteHex.blue }).setOrigin(0.5);
    this.stage.add([slot, q]);

    // 2 answer choices below
    const ans = this.scene.add.container(-75, 56);
    ans.add([
      this.scene.add.circle(0, 0, 30, Palette.coral, 1).setStrokeStyle(3.5, Palette.wood, 1),
      this.scene.add.text(0, 0, sample.answer, { fontFamily: FONT, fontSize: '26px', color: PaletteHex.ink }).setOrigin(0.5),
    ]);
    const other = this.scene.add.container(75, 56);
    other.add([
      this.scene.add.circle(0, 0, 30, Palette.lilac, 1).setStrokeStyle(3.5, Palette.wood, 1),
      this.scene.add.text(0, 0, sample.other, { fontFamily: FONT, fontSize: '26px', color: PaletteHex.ink }).setOrigin(0.5),
    ]);
    this.stage.add([ans, other]);

    const hand = this.createHand(-200, 30);

    // Step 1: pulse pattern left-to-right
    beads.forEach((b, i) => {
      this.after(200 + i * 360, () => {
        if (this.destroyed || token !== this.runId) return;
        this.tween({ targets: b, scale: 1.2, duration: 160, yoyo: true });
      });
    });

    // Step 2: drag the matching bead into the ? slot
    this.after(stepMs + 160, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: ans.x + 8,
        y: ans.y + 10,
        duration: 300,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.stage.bringToTop(ans);
          this.stage.bringToTop(hand);
          this.tween({ targets: ans, x: xs[4], y: rowY, duration: 650, ease: 'Cubic.easeInOut' });
          this.tween({
            targets: hand,
            x: xs[4] + 10,
            y: rowY + 12,
            duration: 650,
            ease: 'Cubic.easeInOut',
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              q.setVisible(false);
              this.addCheckBadge(xs[4] + 28, rowY - 28);
            },
          });
        },
      });
    });
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 8. BUILD-PLACE (Build a House, My Room, Trim Tree, Gingerbread, etc.) ----
  private demoBuildPlace(token: number, stepMs: number): void {
    const sample = this.spec.sample.build ?? { baseLabel: 'House', pieces: ['Roof', 'Door'] as const };
    // Base canvas on the right
    const base = this.scene.add.graphics();
    base.fillStyle(Palette.cream, 1).fillRoundedRect(20, -56, 190, 128, 16);
    base.lineStyle(3.5, Palette.wood, 0.85).strokeRoundedRect(20, -56, 190, 128, 16);
    this.stage.add(base);
    this.stage.add(
      this.scene.add
        .text(115, 52, sample.baseLabel, { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: PaletteHex.woodDark })
        .setOrigin(0.5),
    );

    const p1 = this.scene.add.container(-155, -36);
    const p1g = this.scene.add.graphics();
    p1g.fillStyle(Palette.coral, 1).fillTriangle(0, -32, -62, 20, 62, 20);
    p1g.lineStyle(3.5, Palette.woodDark, 1).strokeTriangle(0, -32, -62, 20, 62, 20);
    p1.add([p1g, this.scene.add.text(0, 4, sample.pieces[0], { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: PaletteHex.white }).setOrigin(0.5)]);

    const p2 = this.scene.add.container(-155, 46);
    const p2g = this.scene.add.graphics();
    p2g.fillStyle(Palette.blue, 1).fillRoundedRect(-28, -32, 56, 64, 10);
    p2g.lineStyle(3.5, Palette.ink, 1).strokeRoundedRect(-28, -32, 56, 64, 10);
    p2.add([p2g, this.scene.add.text(0, 0, sample.pieces[1], { fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: PaletteHex.white }).setOrigin(0.5)]);

    this.stage.add([p1, p2]);
    const hand = this.createHand(-155, 0);

    // Step 1: place piece 1
    this.after(220, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: p1.x + 8,
        y: p1.y + 8,
        duration: 260,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.stage.bringToTop(p1);
          this.stage.bringToTop(hand);
          this.tween({ targets: p1, x: 115, y: -42, duration: 680, ease: 'Cubic.easeInOut' });
          this.tween({
            targets: hand,
            x: 125,
            y: -30,
            duration: 680,
            ease: 'Cubic.easeInOut',
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              this.addCheckBadge(188, -56);
            },
          });
        },
      });
    });

    // Step 2: place piece 2
    this.after(stepMs + 160, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: p2.x + 8,
        y: p2.y + 8,
        duration: 300,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.stage.bringToTop(p2);
          this.stage.bringToTop(hand);
          this.tween({ targets: p2, x: 115, y: 12, duration: 680, ease: 'Cubic.easeInOut' });
          this.tween({
            targets: hand,
            x: 125,
            y: 24,
            duration: 680,
            ease: 'Cubic.easeInOut',
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              this.addCheckBadge(188, 22);
            },
          });
        },
      });
    });
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 9. PAINT-TAP (Coloring Pages & Free Draw) ----
  private demoPaintTap(token: number, stepMs: number): void {
    const [roofColor, wallColor] = this.spec.sample.paints!;
    const swatches = [
      { y: -48, color: roofColor },
      { y: 0, color: wallColor },
      { y: 48, color: Palette.blue },
    ];
    swatches.forEach((s) => {
      this.stage.add(this.scene.add.circle(-185, s.y, 20, s.color, 1).setStrokeStyle(3, Palette.ink, 0.7));
    });

    const roof = this.scene.add.graphics();
    const drawRoof = (fill: number) => {
      roof.clear();
      roof.fillStyle(fill, 1).fillTriangle(40, -78, -56, -8, 136, -8);
      roof.lineStyle(4, Palette.ink, 1).strokeTriangle(40, -78, -56, -8, 136, -8);
    };
    drawRoof(Palette.white);

    const wall = this.scene.add.graphics();
    const drawWall = (fill: number) => {
      wall.clear();
      wall.fillStyle(fill, 1).fillRoundedRect(-44, -8, 168, 86, 8);
      wall.lineStyle(4, Palette.ink, 1).strokeRoundedRect(-44, -8, 168, 86, 8);
    };
    drawWall(Palette.white);
    this.stage.add([roof, wall]);

    const hand = this.createHand(-185, 70);

    // Step 1: pick coral -> tap roof
    this.after(200, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: -178,
        y: -44,
        duration: 280,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.pulseRipple(-185, -48, roofColor);
          this.tween({
            targets: hand,
            x: 46,
            y: -30,
            duration: 500,
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              drawRoof(roofColor);
              this.pulseRipple(40, -34, roofColor);
            },
          });
        },
      });
    });

    // Step 2: pick gold -> tap wall
    this.after(stepMs + 120, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: -178,
        y: 4,
        duration: 320,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          this.pulseRipple(-185, 0, wallColor);
          this.tween({
            targets: hand,
            x: 46,
            y: 38,
            duration: 500,
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              drawWall(wallColor);
              this.pulseRipple(40, 34, wallColor);
              this.addCheckBadge(138, -54);
            },
          });
        },
      });
    });
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 10. MEMORY-FLIP (Memory Match & Sight-Word Memory) ----
  private demoMemoryFlip(token: number, stepMs: number): void {
    const pairs = this.spec.sample.memory?.pairs ?? (['★', '♥'] as const);
    const values = [pairs[0], pairs[1], pairs[0], pairs[1]];
    const xs = [-174, -58, 58, 174];
    const bgs: Phaser.GameObjects.Graphics[] = [];
    const labels: Phaser.GameObjects.Text[] = [];

    values.forEach((_v, i) => {
      const bg = this.scene.add.graphics();
      bg.fillStyle(Palette.blue, 1).fillRoundedRect(xs[i] - 44, -52, 88, 104, 16);
      bg.lineStyle(4, Palette.night, 0.85).strokeRoundedRect(xs[i] - 44, -52, 88, 104, 16);
      const t = this.scene.add
        .text(xs[i], 0, '?', { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: PaletteHex.white })
        .setOrigin(0.5);
      this.stage.add([bg, t]);
      bgs.push(bg);
      labels.push(t);
    });

    const flip = (idx: number, matched = false) => {
      bgs[idx].clear();
      bgs[idx].fillStyle(matched ? Palette.grassLight : Palette.cream, 1).fillRoundedRect(xs[idx] - 44, -52, 88, 104, 16);
      bgs[idx].lineStyle(4, matched ? Palette.leafDark : Palette.wood, 1).strokeRoundedRect(xs[idx] - 44, -52, 88, 104, 16);
      labels[idx].setColor(PaletteHex.ink).setFontSize(values[idx].length > 2 ? '24px' : '36px').setText(values[idx]);
    };

    const hand = this.createHand(xs[0] + 10, 68);
    // Step 1: flip card 0 then card 2
    this.after(200, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({
        targets: hand,
        x: xs[0] + 8,
        y: 12,
        duration: 280,
        onComplete: () => {
          if (this.destroyed || token !== this.runId) return;
          flip(0);
          this.pulseRipple(xs[0], 0, Palette.sun);
          this.tween({
            targets: hand,
            x: xs[2] + 8,
            y: 12,
            duration: 520,
            delay: 220,
            onComplete: () => {
              if (this.destroyed || token !== this.runId) return;
              flip(2);
              this.pulseRipple(xs[2], 0, Palette.grass);
            },
          });
        },
      });
    });

    // Step 2: celebrate match + flip pair 2
    this.after(stepMs + 140, () => {
      if (this.destroyed || token !== this.runId) return;
      flip(0, true);
      flip(2, true);
      this.addCheckBadge(xs[0] + 34, -42);
      this.addCheckBadge(xs[2] + 34, -42);
      this.after(550, () => {
        if (this.destroyed || token !== this.runId) return;
        flip(1, true);
        flip(3, true);
      });
    });
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 11. MUSIC-TAP (Xylophone, Rhythm) ----
  private demoMusicTap(token: number, stepMs: number): void {
    const [first, second] = this.spec.sample.notes!;
    const colors = [Palette.coral, Palette.sun, Palette.grass, Palette.blue];
    const xs = [-150, -50, 50, 150];
    const hs = [126, 112, 98, 84];
    const bars: Phaser.GameObjects.Container[] = [];

    if (this.spec.kind === 'rhythm') {
      xs[0] = 0;
      const drum = this.scene.add.container(0, 0, this.scene.add.image(0, 0, Tex.FrogDrum));
      this.stage.add(drum);
      bars.push(drum);
    } else colors.forEach((col, i) => {
      const c = this.scene.add.container(xs[i], 10);
      const bg = this.scene.add.graphics();
      bg.fillStyle(col, 1).fillRoundedRect(-32, -hs[i] / 2, 64, hs[i], 16);
      bg.lineStyle(3.5, Palette.woodDark, 0.85).strokeRoundedRect(-32, -hs[i] / 2, 64, hs[i], 16);
      const note = this.scene.add.text(0, 0, '♪', { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: PaletteHex.white }).setOrigin(0.5);
      c.add([bg, note]);
      this.stage.add(c);
      bars.push(c);
    });

    const hand = this.createHand(0, 82);
    const hitBar = (idx: number, withHand: boolean, delay: number) => {
      this.after(delay, () => {
        if (this.destroyed || token !== this.runId) return;
        const pop = () => {
          this.pulseRipple(xs[idx], 10, colors[idx]);
          this.tween({ targets: bars[idx], scale: 1.15, duration: 160, yoyo: true });
          const note = this.scene.add.text(xs[idx], -54, '♪', { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5);
          this.stage.add(note);
          this.tween({ targets: note, y: -86, alpha: 0, duration: 540, onComplete: () => note.destroy() });
        };
        if (withHand) {
          this.tween({
            targets: hand,
            x: xs[idx] + 8,
            y: 18,
            duration: 280,
            onComplete: () => {
              if (!this.destroyed && token === this.runId) pop();
            },
          });
        } else {
          pop();
        }
      });
    };

    // Step 1: listen (bars glow)
    hitBar(first, false, 240);
    hitBar(second, false, 860);
    // Step 2: play back with hand
    hitBar(first, true, stepMs + 140);
    hitBar(second, true, stepMs + 820);
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  // ---- 12. CALM-BREATHE (Balloon Breathing) ----
  private demoCalmBreathe(token: number, stepMs: number): void {
    const [inhale, exhale] = this.spec.sample.breath!;
    const balloon = this.scene.add.circle(0, -10, 44, Palette.portal, 1).setStrokeStyle(4, Palette.blue, 1);
    const label = this.scene.add
      .text(0, -10, inhale, { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5);
    this.stage.add([balloon, label]);

    this.after(160, () => {
      if (this.destroyed || token !== this.runId) return;
      this.tween({ targets: balloon, scale: 1.65, duration: stepMs - 300, ease: 'Sine.easeInOut' });
    });

    this.after(stepMs + 100, () => {
      if (this.destroyed || token !== this.runId) return;
      label.setText(exhale);
      this.tween({ targets: balloon, scale: 0.9, duration: stepMs - 300, ease: 'Sine.easeInOut' });
    });
  }

  // ---- 13. HUNT-FIND (Look & Find, Color Hunt, Scavenger List, Treasure Map, Firefly Numbers) ----
  private demoHuntFind(token: number, stepMs: number): void {
    const tex = resolveTex(this.scene, this.spec.sample.hunt?.targetArt) ?? Tex.Star;
    // Soft meadow backdrop
    const hill = this.scene.add.graphics();
    hill.fillStyle(Palette.grassLight, 0.55).fillRoundedRect(-260, -8, 520, 96, 18);
    this.stage.add(hill);

    const spots = [
      { x: -155, y: 12 },
      { x: 10, y: -12 },
      { x: 165, y: 16 },
    ];
    const targets: Phaser.GameObjects.Image[] = [];
    spots.forEach((s, i) => {
      const bush = this.scene.add.circle(s.x, s.y + 18, 36, Palette.grass, 1).setStrokeStyle(3, Palette.leafDark, 0.8);
      const item = this.scene.add.image(s.x, s.y - 10, i === 1 ? Tex.Flower : tex);
      item.setScale(Math.min(54 / item.width, 54 / item.height));
      this.stage.add([bush, item]);
      targets.push(item);
    });

    const hand = this.createHand(-220, 64);
    const findSpot = (idx: number, delay: number) => {
      this.after(delay, () => {
        if (this.destroyed || token !== this.runId) return;
        const s = spots[idx];
        this.tween({
          targets: hand,
          x: s.x + 8,
          y: s.y,
          duration: 420,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            if (this.destroyed || token !== this.runId) return;
            this.pulseRipple(s.x, s.y - 10, Palette.sun);
            this.tween({ targets: targets[idx], y: s.y - 26, scale: targets[idx].scale * 1.2, duration: 240, yoyo: true });
            this.addCheckBadge(s.x + 30, s.y - 34);
          },
        });
      });
    };

    findSpot(0, 220);
    findSpot(2, stepMs + 180);
    this.after(stepMs * 2 - 120, () => hand.setAlpha(0));
  }

  private after(ms: number, fn: () => void): void {
    const t = this.scene.time.delayedCall(ms, fn);
    this.timers.push(t);
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const tw = this.scene.tweens.add(cfg);
    this.tweens.push(tw);
    return tw;
  }

  private clearTimersAndTweens(): void {
    for (const t of this.timers) t.remove(false);
    this.timers.length = 0;
    for (const tw of this.tweens) tw.stop();
    this.tweens.length = 0;
  }

  dismiss(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.autoTapTimer?.remove(false);
    this.autoTapTimer = null;
    this.autoTapOff?.();
    this.autoTapOff = null;
    this.clearTimersAndTweens();
    markState('tutorial', 'none');
    for (const o of this.topObjects) o.destroy();
    this.topObjects.length = 0;
    this.root.destroy(true);
    this.host.onDismiss?.();
  }
}
