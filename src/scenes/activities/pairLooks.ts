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
/** The panel's own wait for the look-help runs this much past the look-help's longest, so that the view is the one that ends it. */
const HOLD_OVER_MS = 400;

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

/** The outline of a card `width` by `height` with round corners, as points round its middle, a little outside its edge. */
export function cardOutline(width: number, height: number, corner = 18, out = 8): { x: number; y: number }[] {
  const w = width / 2 + out;
  const h = height / 2 + out;
  const r = Math.min(corner + out, w, h);
  const points: { x: number; y: number }[] = [];
  // Each corner's middle, and the angle its arc starts at: top right, bottom right, bottom left, top left.
  const corners: [number, number, number][] = [
    [w - r, -h + r, -90],
    [w - r, h - r, 0],
    [-w + r, h - r, 90],
    [-w + r, -h + r, 180],
  ];
  const STEPS = 6;
  for (const [cx, cy, from] of corners)
    for (let k = 0; k <= STEPS; k++) {
      const a = ((from + (90 * k) / STEPS) * Math.PI) / 180;
      points.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  return points;
}

/** What a pair game's view gives the looks: how to draw its cards, and where they are. */
export interface PairTable {
  /**
   * Draw every card as the rules have it now. `help`: the cards that change are the look-help's
   * (they fade when motion is reduced); otherwise it is an ordinary turn.
   */
  draw(help: boolean): void;
  /** Where card i is, and how big it is: the glow is a ring round its edge. */
  spot(i: number): { x: number; y: number; width: number; height: number };
  /** The game's cards, when they flip: the tests read which are drawn face up. */
  cards?: readonly FlipCard[];
  /**
   * A line the game already has that fits the look-help ("Remember where they are!"). The look-help
   * lasts until it has been said: her next card must not talk over it.
   */
  lookLine?: string;
}

/**
 * The looks of a pair game (src/core/activities/pairs.ts; backlog t-118), for its three views:
 *
 * - after a miss both cards stay up for the look, then flip back together; a press that does
 *   something in that time ends the look at once (the rules flipped the two back);
 * - the look-help shows every face-down card for HELP_LOOK_MS, and for as long as its line takes to
 *   say when that is longer: taps wait, and a tap gets the guide's listening cue;
 * - the glow is a ring round the partner of a first card. It belongs to the turn: it stays until
 *   her next press that does something (or the look after a miss ends), and there is never more
 *   than one;
 * - a pair found is noted in her record as the rules wrote it ("first"; "hint" when she forgot a
 *   card or the look-help came; "glow" after the glow) before the view hands it to the panel.
 *
 * Nothing here judges a miss: no hint line, no "oops", no wait on the next tap.
 *
 * It also marks the board for the browser tests (listed in docs/dev.md "The marks of a pair game").
 */
export class PairLooks {
  private timer?: Phaser.Time.TimerEvent;
  /** The glow that is up, if any: one at most. */
  private ring?: Phaser.GameObjects.GameObject;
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
    // The cards drawn face up, while any is on its way: the tests wait for the flips to end. (Every
    // frame, for the flips as they go; and with every `mark`, for the moment a press starts them.)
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
    // The glow was for the turn before this press.
    this.endGlow();
    return turn;
  }

  private endGlow(): void {
    if (!this.ring) return;
    this.s.endGlow(this.ring);
    this.ring = undefined;
    markState('glowUp', 0);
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
   * `lineAtMs`: when the look-help's line is said (a sound card: once its sound is over).
   */
  after(turn: Press, lookMs = LOOK_MS, lineAtMs = 0): void {
    this.mark();
    if (turn.help === 'glow') {
      const at = this.table.spot(this.board.partner(this.board.open[0]!));
      this.endGlow();
      this.ring = this.s.glow(at.x, at.y, Math.min(at.width, at.height) / 2, cardOutline(at.width, at.height), true);
      markState('glows', ++this.glows);
      markState('glowUp', 1);
    }
    if (turn.kind !== 'miss') return;
    const ms = Math.max(LOOK_MS, lookMs);
    if (turn.help !== 'look') {
      this.timer = this.s.time.delayedCall(ms, () => this.end());
      return;
    }
    markState('looks', ++this.looks);
    const least = Math.max(HELP_LOOK_MS, ms);
    const say = this.table.lookLine;
    if (!say) {
      this.s.holdLook(least + HOLD_OVER_MS);
      this.timer = this.s.time.delayedCall(least, () => this.end());
      return;
    }
    // The look-help lasts until its line has been said, and `least` at least. Should the line never
    // end for us (something else was said over it), it ends when the line would have: `longest`.
    const from = this.s.time.now;
    const longest = Math.max(least, lineAtMs + this.s.sayingTimeOf([say]));
    this.s.holdLook(longest + HOLD_OVER_MS);
    this.timer = this.s.time.delayedCall(longest, () => this.end());
    const said = (): void => {
      // (With the sound off this comes a moment after it was asked for: the look-help is `least` long.)
      if (!this.board.helpShowing) return;
      this.timer?.remove();
      this.timer = this.s.time.delayedCall(Math.max(0, least - (this.s.time.now - from)), () => this.end());
    };
    this.s.time.delayedCall(lineAtMs, () => {
      if (this.board.helpShowing) this.s.sayChain([say], said);
    });
  }

  private end(): void {
    this.timer = undefined;
    const help = this.board.helpShowing;
    this.board.endLook();
    this.endGlow();
    this.table.draw(help);
    if (help) this.s.endLook();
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
    // What is drawn, in the same step: a test that reads the board between this and the next frame
    // must not see the new `open` beside the old `turning` and `drawn`.
    this.markDrawn();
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
