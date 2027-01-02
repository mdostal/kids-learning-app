/**
 * The "how to play" card: an animated sample of a game in two steps and a star (three steps and a
 * star for the jigsaw, whose framed picture is a button of its own), shown once on the game's first
 * open ('auto') and again any time from the "?" button ('replay').
 *
 * What it must get right (founder play test, 2026-12-22):
 *
 * - **The sample is the real game.** Each film (tutorialDemos.ts) plays the game the way a child
 *   plays it, with the game's own pictures, from the game's own sample (src/core/tutorials.ts).
 * - **Clear controls, the same in both modes.** A step-before arrow, a dot for each step, a next-step
 *   arrow, "Again", and one big green "Let's play!" that closes the instructions and nothing else.
 * - **The way out closes the instructions, not the game.** While the card is up a shield over the
 *   whole panel takes every tap: a tap beside the card (on the game's own close button, say) only
 *   closes the instructions, and nothing under them is touched. The shield stays until that finger
 *   lifts, so the lift never lands on the game either. (Before, the first-time card let every tap
 *   through: a tap on the game's X closed the instructions and the whole game at once.)
 * - **First time ('auto'):** it plays through once and then closes by itself, so a child who only
 *   watches gets to the game. Using an arrow or "Again" means someone is reading: it then stays
 *   until "Let's play!".
 *
 * Marks on #game for tests and tools: `data-tutorial` (auto, replay, none), `data-tutorial-step`
 * (1, 2, 3, and 4 on a card with a step more) and `data-tutorial-demo` (the film's kind). The last two say what the card showed last:
 * they keep their value after it closes, so read `data-tutorial` to know whether a card is up.
 */

import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { FOCUS } from '../../core/mirrorLayout';
import { reducedMotion } from '../../core/motion';
import { Palette, PaletteHex } from '../../core/palette';
import { Tones } from '../../core/sound';
import { TutorialClock } from '../../core/tutorialClock';
import { TUTORIAL_CARD, tutorialDots, tutorialFor, type TutorialSpec } from '../../core/tutorials';
import type { ActivityKind } from '../../core/worlds';
import { markState } from '../../services';
import { mirror } from '../../ui/a11yMirrors';
import { FONT } from './common';
import { thereAndBack } from '../steady';
import { TutorialDemo } from './tutorialDemos';
import { screenAt } from '../hiDpi';

export type TutorialMode = 'auto' | 'replay';

const DEPTH = 500;
const CARD = TUTORIAL_CARD;
const CX = CARD.x;
const LEFT = CX - CARD.width / 2;
const CONTROLS = CARD.controls;
/** How long the finished star stays before a first-time card closes itself. */
const STAR_REST = 1900;
/** With an arrow the card stays on one step: it plays, rests this long, and plays again. */
const STEP_REST = 1300;
/** The most time one frame may play: a stalled tab must not skip half a step when it wakes. */
const FRAME_CAP = 120;

/** A step of the card, from 0; the last one is the star. */
type Step = number;
type Stop = { stopPropagation(): void } | undefined;

export interface TutorialOverlayHost {
  calm: boolean;
  /** The level being played, from 0: some games are played another way on a later level. */
  level?: number;
  playTone(tone: typeof Tones.tap): void;
  /**
   * May "Let's play!" or a tap beside the card close it now? Not while a child hears a game's opening
   * for the first time (src/core/listen.ts): the card stays until the voice has finished. The arrows
   * and "Again" work all the while, and a first-time card still closes by itself after its star.
   */
  mayClose?: () => boolean;
  /** A tap that wanted to close the card and has to wait: the host answers it (a soft sound). */
  onWait?: () => void;
  /**
   * While the card waits: a tap at (x, y) beside it. True when it was on the game's own close button
   * and the host has left the game: a child is never kept in a game, and a hearing cut off by leaving
   * is said in full next time.
   */
  leaveAt?: (x: number, y: number) => boolean;
  onDismiss?: () => void;
}

interface Control {
  zone: Phaser.GameObjects.Zone;
  look: Phaser.GameObjects.Container;
}

export class TutorialOverlay {
  private readonly spec: TutorialSpec;
  private readonly root: Phaser.GameObjects.Container;
  private readonly stage: Phaser.GameObjects.Container;
  private readonly clock = new TutorialClock();
  private readonly stepMs: number;
  /** The star's step: 2 on almost every card, 3 on one with a step more. */
  private readonly last: Step;
  private readonly stepDots: Phaser.GameObjects.Arc[] = [];
  private readonly badgeBg: Phaser.GameObjects.Graphics;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly captionText: Phaser.GameObjects.Text;
  private readonly topObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly unmirror: (() => void)[] = [];
  private readonly shield: Phaser.GameObjects.Zone;
  private readonly prev: Control;
  private readonly next: Control;
  private readonly play: Control;
  private destroyed = false;
  private step: Step = 0;
  /** Someone used an arrow or "Again": a first-time card no longer closes itself. */
  private touched = false;
  /** Holding on one step: the clock time to stop at. */
  private stopAt: number | null = null;
  /** Resting at the end of a held step: milliseconds left before it plays again (null: not resting). */
  private rest: number | null = null;
  private paused = false;
  /** Taps that wanted to close the card while the voice had to be heard out. */
  private waits = 0;
  /** "Let's play!" has to wait for the voice: it is pale until then (null: not looked at yet). */
  private playWaits: boolean | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    kind: ActivityKind,
    readonly mode: TutorialMode,
    private readonly host: TutorialOverlayHost,
  ) {
    this.spec = tutorialFor(kind, host.level ?? 0);
    this.stepMs = host.calm ? 2100 : 2300;
    this.last = this.spec.steps.length - 1;

    // The game goes dim behind the card, and a shield over everything takes every tap (see the top of this file).
    const dim = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.48).setOrigin(0).setDepth(DEPTH).setName('tutorial-scrim');
    this.shield = scene.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT).setDepth(DEPTH).setName('tutorial-shield').setInteractive();
    this.shield.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer, _x: unknown, _y: unknown, e: Stop) => {
      e?.stopPropagation();
      // The card has to wait for the voice, and the tap is on the game's X: the game closes.
      const at = screenAt(p);
      if (!(this.host.mayClose?.() ?? true) && this.host.leaveAt?.(at.x, at.y)) return;
      // Beside the card: the instructions close. Nothing under them hears the tap.
      this.wantClose();
    });
    this.shield.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (_p: unknown, _x: unknown, _y: unknown, e: Stop) => e?.stopPropagation());
    this.topObjects.push(dim);

    this.root = scene.add.container(0, 0).setDepth(DEPTH + 2).setName('tutorial-overlay');

    // Card shell (warm wooden frame + cream parchment)
    const card = scene.add.graphics();
    card.fillStyle(Palette.ink, 0.22).fillRoundedRect(LEFT - 6, CARD.top + 6, CARD.width + 12, CARD.height + 6, 36);
    card.fillStyle(Palette.wood, 1).fillRoundedRect(LEFT - 10, CARD.top - 10, CARD.width + 20, CARD.height + 20, 36);
    card.fillStyle(Palette.cream, 1).fillRoundedRect(LEFT, CARD.top, CARD.width, CARD.height, 28);
    this.root.add(card);

    // A tap on the card itself (the picture, the words) does nothing but point at "Let's play!".
    const body = scene.add.zone(CX, CARD.top + CARD.height / 2, CARD.width + 20, CARD.height + 20).setDepth(DEPTH + 1).setName('tutorial-card').setInteractive();
    body.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (_p: unknown, _x: unknown, _y: unknown, e: Stop) => {
      e?.stopPropagation();
      this.host.playTone(Tones.tap); // heard even where nothing may hop (Calm)
      this.nudge();
    });
    body.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (_p: unknown, _x: unknown, _y: unknown, e: Stop) => e?.stopPropagation());
    this.topObjects.push(body);

    // Header: "How to play" pill + the game's name
    const headerY = CARD.top + 34;
    const pill = scene.add.graphics();
    pill.fillStyle(Palette.sun, 1).fillRoundedRect(LEFT + 20, headerY - 17, 134, 34, 17);
    pill.lineStyle(3, Palette.sunDark, 1).strokeRoundedRect(LEFT + 20, headerY - 17, 134, 34, 17);
    this.root.add(pill);
    this.root.add(scene.add.text(LEFT + 87, headerY, 'How to play', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0.5));

    // On the card's middle, like the stage under it (layout sweep, t-016). At most 330 px wide, it stays clear of the pill.
    const title = scene.add
      .text(CX, headerY, this.spec.title, { fontFamily: FONT, fontSize: '25px', fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5)
      .setName('tutorial-title');
    if (title.width > 330) title.setScale(330 / title.width);
    this.root.add(title);

    // The stage the sample plays on
    const { y: stageY, width: stageW, height: stageH } = CARD.stage;
    const stageBg = scene.add.graphics();
    stageBg.fillStyle(Palette.white, 1).fillRoundedRect(CX - stageW / 2, stageY - stageH / 2, stageW, stageH, 22);
    stageBg.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(CX - stageW / 2, stageY - stageH / 2, stageW, stageH, 22);
    this.root.add(stageBg);
    this.stage = scene.add.container(CX, stageY).setName('tutorial-stage');
    this.root.add(this.stage);

    // Step badge + caption under the stage
    this.badgeBg = scene.add.graphics();
    this.root.add(this.badgeBg);
    this.badgeText = scene.add.text(LEFT + 68, CARD.captionY, '', { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: PaletteHex.white }).setOrigin(0.5);
    this.root.add(this.badgeText);
    this.captionText = scene.add
      .text(LEFT + 122, CARD.captionY, '', { fontFamily: FONT, fontSize: '21px', fontStyle: 'bold', color: PaletteHex.ink, wordWrap: { width: CARD.width - 144 } })
      .setOrigin(0, 0.5)
      .setName('tutorial-caption');
    this.root.add(this.captionText);

    // The controls, left to right: step before, a dot for each step, next step, again, let's play.
    const y = CONTROLS.y;
    this.prev = this.arrowButton(CONTROLS.prev.x, y, -1, 'tutorial-prev', 'Step before', () => this.go(this.step - 1));
    tutorialDots(this.spec.steps.length).forEach((x) => {
      const dot = scene.add.circle(x, y, 9, Palette.snowShade, 1).setStrokeStyle(2.5, Palette.woodDark, 0.7);
      this.stepDots.push(dot);
      this.root.add(dot);
    });
    this.next = this.arrowButton(CONTROLS.next.x, y, 1, 'tutorial-next', 'Next step', () => this.go(this.step + 1));
    this.pillButton(CONTROLS.again.x, y, CONTROLS.again.width, 'Again', 'again', Palette.white, Palette.wood, 'tutorial-again', 'Show it again', () => {
      this.touched = true;
      this.show(0, false);
    });
    this.play = this.pillButton(CONTROLS.play.x, y, CONTROLS.play.width, "Let's play!", 'play', Palette.grass, Palette.leafDark, 'tutorial-close', "Let's play", () => this.wantClose());

    markState('tutorial', mode);
    markState('tutorialDemo', this.spec.demo);
    this.showPlay();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.show(0, false);

    // A gentle way in.
    if (!host.calm) {
      this.root.setAlpha(0);
      dim.setAlpha(0);
      scene.tweens.add({ targets: [this.root, dim], alpha: 1, duration: 220, ease: 'Sine.easeOut' });
    }
  }

  /** A tappable control: its picture in a container (so it can be dimmed or nudged) under a zone at least 64 px each way. */
  private control(x: number, y: number, w: number, name: string, label: string, enabled: () => boolean, onTap: () => void): Control {
    const look = this.scene.add.container(x, y);
    this.root.add(look);
    const zone = this.scene.add.zone(x, y, w, CONTROLS.size).setDepth(DEPTH + 10).setName(name).setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (_p: unknown, _x: unknown, _y: unknown, e: Stop) => {
      e?.stopPropagation();
      if (this.destroyed || !enabled()) return;
      this.host.playTone(Tones.tap);
      onTap();
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (_p: unknown, _x: unknown, _y: unknown, e: Stop) => e?.stopPropagation());
    this.topObjects.push(zone);
    // A keyboard, a switch or a screen reader gets these four and nothing behind them, as a finger does.
    this.unmirror.push(mirror(this.scene, zone, { label, order: FOCUS.modal, modal: true, when: enabled }));
    return { zone, look };
  }

  /** A round arrow button: -1 points back, 1 points on. */
  private arrowButton(x: number, y: number, dir: -1 | 1, name: string, label: string, onTap: () => void): Control {
    const control = this.control(x, y, CONTROLS.size, name, label, () => (dir < 0 ? this.step > 0 : this.step < this.last), onTap);
    const g = this.scene.add.graphics();
    const r = CONTROLS.size / 2 - 3;
    g.fillStyle(Palette.sun, 1).fillCircle(0, 0, r);
    g.lineStyle(5, Palette.wood, 1).strokeCircle(0, 0, r);
    g.fillStyle(Palette.ink, 1).fillTriangle(dir * 15, 0, -dir * 9, -17, -dir * 9, 17);
    control.look.add(g);
    return control;
  }

  /** A wide button with a little picture and a word: the picture is for a child who cannot read yet. */
  private pillButton(x: number, y: number, w: number, words: string, icon: 'again' | 'play', fill: number, stroke: number, name: string, label: string, onTap: () => void): Control {
    const control = this.control(x, y, w, name, label, () => true, onTap);
    const h = CONTROLS.size - 8;
    const g = this.scene.add.graphics();
    g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(4, stroke, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const text = this.scene.add.text(0, 0, words, { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0, 0.5);
    // The picture and the word, centred together.
    const iconW = 26;
    const gap = 8;
    const ix = -(iconW + gap + text.width) / 2 + iconW / 2;
    text.setX(ix + iconW / 2 + gap);
    if (icon === 'play') g.fillStyle(Palette.ink, 1).fillTriangle(ix + 12, 0, ix - 9, -13, ix - 9, 13);
    else {
      // A round arrow: go round again.
      g.lineStyle(5, Palette.ink, 1).beginPath();
      g.arc(ix, 0, 10, Phaser.Math.DegToRad(-40), Phaser.Math.DegToRad(250), false);
      g.strokePath();
      g.fillStyle(Palette.ink, 1).fillTriangle(ix + 3, -16, ix + 15, -9, ix + 3, -1);
    }
    control.look.add([g, text]);
    return control;
  }

  /** An arrow: go to that step and stay on it. */
  private go(step: Step): void {
    this.touched = true;
    this.show(step, true);
  }

  /**
   * Build the sample again and play it from a step. `hold` stays on that step (it plays, rests and plays
   * again); without it the film runs on through the star.
   */
  private show(step: Step, hold: boolean): void {
    const S = this.stepMs;
    this.clock.reset();
    this.stage.removeAll(true);
    const demo = new TutorialDemo(this.scene, this.stage, this.clock, this.spec, this.host.calm, S);
    demo.build();
    const last = this.last;
    for (let i = 1; i <= last; i++) {
      this.clock.after(S * i, () => {
        this.setStep(i);
        if (i === last) demo.star();
      });
    }
    // A first-time card nobody has touched closes itself after the star.
    if (this.mode === 'auto' && !this.touched) this.clock.after(S * last + STAR_REST, () => this.close(false));
    this.setStep(0);
    this.rest = null;
    this.paused = false;
    // Everything before this step happens at once; a held step stops just short of the next one.
    this.stopAt = null;
    this.clock.advance(step * S);
    if (this.destroyed) return;
    this.stopAt = hold && step < last ? (step + 1) * S - 1 : null;
  }

  /**
   * "Let's play!" is the listening cue while the card is up (src/core/listenCue.ts): pale, like an
   * arrow with no step to go to, while the voice has to be heard out, and bright with a little hop
   * the moment it may be tapped. Marked for the tests as `data-tutorial-play` (waits, ready).
   */
  private showPlay(): void {
    const waits = !(this.host.mayClose?.() ?? true);
    if (waits === this.playWaits) return;
    const woke = this.playWaits === true && !waits;
    this.playWaits = waits;
    this.play.look.setAlpha(waits ? 0.45 : 1);
    markState('tutorialPlay', waits ? 'waits' : 'ready');
    if (woke) this.nudge();
  }

  /** Every frame: play the sample on by the frame's time. */
  private tick(_time: number, delta: number): void {
    if (this.destroyed) return;
    this.showPlay();
    if (this.paused) return;
    const ms = Math.min(delta, FRAME_CAP);
    if (this.rest !== null) {
      this.rest -= ms;
      if (this.rest <= 0) this.show(this.step, true);
      return;
    }
    if (this.stopAt === null) return void this.clock.advance(ms);
    this.clock.advance(Math.min(ms, this.stopAt - this.clock.now));
    if (this.clock.now < this.stopAt) return;
    // The held step has played. Calm: it stays as it ended. Otherwise it plays again after a rest.
    if (this.host.calm) this.paused = true;
    else this.rest = STEP_REST;
  }

  private setStep(index: Step): void {
    this.step = index;
    const step = this.spec.steps[index];
    this.stepDots.forEach((dot, i) => {
      dot.setFillStyle(i === index ? Palette.sun : i < index ? Palette.grass : Palette.snowShade, 1);
      dot.setScale(i === index ? 1.25 : 1);
    });
    const fill = index === this.last ? Palette.sunDark : index === 0 ? Palette.blue : index === 1 ? Palette.leafDark : Palette.guideShade;
    this.badgeBg.clear();
    this.badgeBg.fillStyle(fill, 1).fillRoundedRect(LEFT + 22, CARD.captionY - 17, 92, 34, 17);
    this.badgeText.setText(step.badge);
    this.captionText.setText(step.caption);
    // No step before the first, none after the last: that arrow goes pale and does nothing.
    this.prev.look.setAlpha(index > 0 ? 1 : 0.35);
    this.next.look.setAlpha(index < this.last ? 1 : 0.35);
    markState('tutorialStep', index + 1);
  }

  /** A tap on the card that hit no control: "Let's play!" gives a little hop, to say "this is the way on". */
  private nudge(): void {
    // No hop in Calm, nor on a device that asks for reduced motion.
    if (this.destroyed || reducedMotion(this.host.calm)) return;
    thereAndBack(this.scene, this.play.look, { scale: 1.08 }, { duration: 130, ease: 'Sine.easeOut' });
  }

  /** "Let's play!" or a tap beside the card: close, unless the voice has to be heard out first; then the tap is answered and waits. */
  private wantClose(): void {
    if (this.host.mayClose?.() ?? true) return this.close(true);
    markState('tutorialWaits', ++this.waits);
    this.host.onWait?.();
    this.nudge();
  }

  /** Close the instructions (the scene calls this when it shuts down or opens them again). */
  dismiss(): void {
    this.close(false);
  }

  /**
   * Close the instructions. `byTap`: a finger is still down, so the shield stays (unseen) until it
   * lifts, and neither the press nor the lift reaches the game.
   */
  private close(byTap: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.clock.reset();
    markState('tutorial', 'none');
    for (const off of this.unmirror) off();
    this.unmirror.length = 0;
    this.scene.tweens.killTweensOf([this.root, this.play.look, ...this.topObjects]);
    for (const o of this.topObjects) o.destroy();
    this.topObjects.length = 0;
    this.root.destroy(true);
    this.shield.removeAllListeners();
    if (byTap && this.scene.sys.isActive()) this.guardUntilLift();
    else this.shield.destroy();
    this.host.onDismiss?.();
  }

  /** Keep taking taps, with nothing to see, until no finger is down. */
  private guardUntilLift(): void {
    const shield = this.shield;
    const swallow = (_p: unknown, _x: unknown, _y: unknown, e: Stop) => e?.stopPropagation();
    shield.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, swallow);
    shield.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, swallow);
    const events = this.scene.events;
    const done = () => {
      events.off(Phaser.Scenes.Events.UPDATE, watch);
      events.off(Phaser.Scenes.Events.SHUTDOWN, done);
      shield.destroy();
    };
    // The scene's update runs after the frame's input, so the lift itself still lands on the shield.
    const watch = () => {
      if (!this.scene.input.manager.pointers.some((p) => p.isDown)) done();
    };
    events.on(Phaser.Scenes.Events.UPDATE, watch);
    events.once(Phaser.Scenes.Events.SHUTDOWN, done);
  }
}
