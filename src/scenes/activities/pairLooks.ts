import Phaser from 'phaser';
import { HELP_LOOK_MS, LOOK_MS, type PairBoard, type Press } from '../../core/activities/pairs';
import type { Outcome } from '../../core/activities/rules';
import { reducedMotion } from '../../core/motion';
import { markState } from '../../services';
import type { ActivityScene } from './ActivityScene';

/** How a card turns: a flip, a fade (the look-help in Calm Mode or with reduced motion), or at once (a turn in Calm Mode). */
export type FlipHow = 'flip' | 'fade' | 'now';

const FLIP_MS = 220;
const FADE_MS = 320;

/**
 * One card with a back and a face. What is drawn always ends as it was last asked to be: a turn
 * asked for in the middle of another starts from where the card is, so a press during a flip can
 * never leave a card drawn one way and counted the other (backlog t-118: before, a card asked to
 * turn back in the first half of its flip up stayed face up on screen).
 *
 * `box` is the whole card, for a pop on a pair; the flip moves the two sides inside it, so a pop and
 * a flip at the same time do not fight over one size.
 */
export class FlipCard {
  readonly box: Phaser.GameObjects.Container;
  private readonly back: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Container;
  /** 0: the back shows. 1: the face shows. Between: on the way. */
  private t = 0;
  private want = false;
  private fading = false;
  private tween?: Phaser.Tweens.Tween;

  constructor(
    private readonly s: Phaser.Scene,
    x: number,
    y: number,
    back: Phaser.GameObjects.GameObject[],
    face: Phaser.GameObjects.GameObject[],
  ) {
    this.back = s.add.container(0, 0, back);
    this.face = s.add.container(0, 0, face).setVisible(false);
    this.box = s.add.container(x, y, [this.back, this.face]);
  }

  /** The side this card is turned to, or on its way to. */
  get up(): boolean {
    return this.want;
  }

  /** The face is what is drawn now (whatever was asked for). */
  get faceDrawn(): boolean {
    return this.face.visible;
  }

  /** True while the card is on its way from one side to the other. */
  get turning(): boolean {
    return this.tween !== undefined;
  }

  show(up: boolean, how: FlipHow): void {
    if (up === this.want) return;
    this.want = up;
    this.tween?.remove();
    this.tween = undefined;
    const to = up ? 1 : 0;
    if (how === 'now') {
      this.fading = false;
      this.t = to;
      this.draw();
      return;
    }
    this.fading = how === 'fade';
    this.tween = this.s.tweens.addCounter({
      from: this.t,
      to,
      duration: Math.max(1, (this.fading ? FADE_MS : FLIP_MS) * Math.abs(to - this.t)),
      onUpdate: (tween) => {
        this.t = tween.getValue() ?? to;
        this.draw();
      },
      onComplete: () => {
        this.tween = undefined;
        this.t = to;
        this.draw();
      },
    });
  }

  private draw(): void {
    const t = this.t;
    if (this.fading) {
      this.back.setVisible(t < 1).setAlpha(1);
      this.back.scaleX = 1;
      this.face.setVisible(t > 0).setAlpha(t);
      this.face.scaleX = 1;
      return;
    }
    this.back.setVisible(t < 0.5).setAlpha(1);
    this.back.scaleX = t < 0.5 ? 1 - 2 * t : 1;
    this.face.setVisible(t >= 0.5).setAlpha(1);
    this.face.scaleX = t >= 0.5 ? 2 * t - 1 : 1;
  }
}

/** What a pair game's view gives the looks: how to draw its cards, and where they are. */
export interface PairTable {
  /**
   * Draw every card as the rules have it now. `help`: the cards that change are the look-help's
   * (they fade when motion is reduced); otherwise it is an ordinary turn.
   */
  draw(help: boolean): void;
  /** Where card i is, and how big a glow round it is. */
  spot(i: number): { x: number; y: number; r: number };
  /** The game's cards, when they flip: the tests read which are drawn face up. */
  cards?: readonly FlipCard[];
  /** A line the game already has that fits the look-help ("Remember where they are!"). */
  lookLine?: string;
}

/**
 * The looks of a pair game (src/core/activities/pairs.ts; backlog t-118), for its three views:
 *
 * - after a miss both cards stay up for the look, then flip back together; a press that does
 *   something in that time ends the look at once (the rules flipped the two back);
 * - the look-help shows every face-down card for HELP_LOOK_MS: taps wait, and a tap gets the
 *   guide's listening cue;
 * - the glow lights the partner of a first card;
 * - a pair found is noted in her record as the rules wrote it ("first"; "hint" when she forgot a
 *   card or the look-help came; "glow" after the glow) before the view hands it to the panel.
 *
 * Nothing here judges a miss: no hint line, no "oops", no wait on the next tap.
 *
 * It also marks the board for the browser tests (listed in docs/dev.md "The marks of a pair game").
 */
export class PairLooks {
  private timer?: Phaser.Time.TimerEvent;
  private presses = 0;
  private lost = 0;
  private looks = 0;
  private glows = 0;

  constructor(
    private readonly s: ActivityScene,
    private readonly board: PairBoard,
    private readonly table: PairTable,
  ) {
    markState('presses', 0);
    markState('lost', 0);
    this.mark();
    // The cards drawn face up, while any is on its way: the tests wait for the flips to end.
    if (table.cards) {
      const watch = (): void => this.markDrawn();
      s.events.on(Phaser.Scenes.Events.UPDATE, watch);
      s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => s.events.off(Phaser.Scenes.Events.UPDATE, watch));
    }
  }

  /** How the cards turn now: the look-help fades when motion is reduced, an ordinary turn is at once in Calm Mode. */
  how(help: boolean): FlipHow {
    const calm = this.s.svc.progress.child.calm;
    if (help) return reducedMotion(calm) ? 'fade' : 'flip';
    return calm ? 'now' : 'flip';
  }

  /**
   * A finger went down on card i. `run` asks the rules. Returns what the press did, or null when it
   * did nothing. A press that did something ends the look that was showing.
   */
  press<T extends Press>(i: number, run: () => T): T | null {
    const down = !this.board.faceUp(i);
    markState('presses', ++this.presses);
    const turn = this.s.locked ? null : run();
    if (!turn || turn.kind === 'none') {
      if (down) markState('lost', ++this.lost);
      return null;
    }
    this.timer?.remove();
    this.timer = undefined;
    return turn;
  }

  /**
   * A pair was found: hand it to the panel. It is noted in her record as the rules wrote it, and
   * then goes the shared way, which saves the round. (Sound memory calls this once the pair's
   * sound has played out, so each pair's note stays with its own round.)
   */
  answer(turn: Press & { out: Outcome }): void {
    if (turn.result) this.s.noteRound(turn.result, turn.free);
    this.s.feedback(turn.out, { say: '', show: () => undefined });
  }

  /**
   * After the view has drawn a press and played its sound: start the look a miss calls for, or the
   * help the press brought. `lookMs`: how long this miss shows (a sound card: as long as its sound).
   */
  after(turn: Press, lookMs = LOOK_MS): void {
    this.mark();
    if (turn.help === 'glow') {
      const at = this.table.spot(this.board.partner(this.board.open[0]!));
      this.s.glow(at.x, at.y, at.r);
      markState('glows', ++this.glows);
    }
    if (turn.kind !== 'miss') return;
    let ms = Math.max(LOOK_MS, lookMs);
    if (turn.help === 'look') {
      ms = Math.max(HELP_LOOK_MS, ms);
      markState('looks', ++this.looks);
      this.s.holdLook(ms);
      if (this.table.lookLine) this.s.say(this.table.lookLine);
    }
    this.timer = this.s.time.delayedCall(ms, () => this.end());
  }

  private end(): void {
    this.timer = undefined;
    const help = this.board.helpShowing;
    this.board.endLook();
    this.table.draw(help);
    this.mark();
  }

  /** Mark the board for the tests, and point the quiet target at a card that would go on: the open card's partner, or the first card still face down. */
  mark(): void {
    const b = this.board;
    const up: number[] = [];
    for (let i = 0; i < b.size; i++) if (b.faceUp(i)) up.push(i);
    markState('open', b.open.join(','));
    markState('matched', String(b.matched.size));
    markState('up', up.join(','));
    markState('misses', b.misses);
    markState('forgot', b.forgot);
    markState('helpAt', b.helpAt);
    markState('helpAnywayAt', b.helpAnywayAt);
    markState('help', b.helpShowing ? 'look' : b.helps >= 2 ? 'glow' : 'none');
    markState('looks', this.looks);
    markState('glows', this.glows);
    markState('turnHow', this.how(false));
    markState('lookHow', this.how(true));
    let target = -1;
    if (b.open.length === 1) target = b.partner(b.open[0]!);
    else if (b.open.length === 0) for (let i = 0; i < b.size && target < 0; i++) if (!b.matched.has(i)) target = i;
    if (target < 0 || b.done) return this.s.clearTarget();
    const at = this.table.spot(target);
    this.s.setTarget(at.x, at.y);
  }

  private drawnWas = '';

  private markDrawn(): void {
    const cards = this.table.cards;
    if (!cards) return;
    let drawn = '';
    let turning = 0;
    cards.forEach((c, i) => {
      if (c.turning) turning++;
      if (c.faceDrawn) drawn += `${drawn ? ',' : ''}${i}`;
    });
    const now = `${turning}|${drawn}`;
    if (now === this.drawnWas) return;
    this.drawnWas = now;
    markState('turning', turning);
    markState('drawn', drawn);
  }
}
