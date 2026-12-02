import Phaser from 'phaser';
import { line } from '../../../content';
import { Board } from '../../../core/activities/maker/board';
import { levelFor, snowLevel, SNOW_PIECES, stageArea } from '../../../core/activities/maker/levels';
import { BALL_SIZES, SnowStack, SNOW_LEVELS, type Ball, type BallSize } from '../../../core/activities/maker/steps';
import { shuffle } from '../../../core/activities/rules';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { DecorateEngine, TRAY } from './DecorateEngine';
import { drawSnowball, drawSnowYard } from './stages';

/** Snowball radius on the stack. */
export const BALL_R: Readonly<Record<BallSize, number>> = { big: 90, middle: 66, small: 46 };
/** On the ground (in the tray column) the balls are shown smaller, still in size order. */
const GROUND_SCALE = 0.6;
export const GROUND_TAP = 120;
const GROUND = 735;
/** Balls overlap a little where they sit on each other. */
const SQUASH = 16;

/** Where a ball waits on the ground: slots one above the other in the tray column. */
export const groundAt = (slot: number): { x: number; y: number } => ({ x: (TRAY.left + TRAY.right) / 2, y: 330 + slot * 140 });

/** Where friend f stands (one friend in the middle, two side by side). */
export const friendX = (f: number, friends: number): number => (friends === 1 ? 470 : f === 0 ? 300 : 640);

/** The centre of the ball at height i (0 = bottom) on a stack. */
export function stackY(i: number): number {
  let y = GROUND;
  for (let k = 0; k <= i; k++) {
    const r = BALL_R[BALL_SIZES[k]];
    y -= k === 0 ? r : r + BALL_R[BALL_SIZES[k - 1]] - SQUASH;
  }
  return y;
}

/** Spots on the snow friend for the e2e tests (one friend, the lowest level). */
export const SNOW_SPOTS = [
  { x: 470, y: stackY(2) },
  { x: 470, y: stackY(1) },
  { x: 390, y: stackY(0) - 20 },
  { x: 550, y: stackY(0) - 20 },
  { x: 470, y: stackY(0) + 40 },
  { x: 260, y: 700 },
] as const;

/**
 * BD-08 Build a snow friend. Stack the snowballs biggest to smallest (L1 the
 * next one glows; L3 builds a tall and a short friend and asks which is
 * taller), then dress the friend up with the decorate engine.
 */
export class SnowFriendView implements ActivityView {
  private readonly stack: SnowStack;
  private readonly yard: Phaser.GameObjects.Graphics;
  private readonly balls: Phaser.GameObjects.Graphics;
  private readonly ground: Phaser.GameObjects.GameObject[] = [];
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly tallerZones: Phaser.GameObjects.Zone[] = [];
  /** The ground order of the current friend's balls (shuffled, so the child looks at the sizes). */
  private slots: Ball[] = [];

  constructor(private readonly s: ActivityScene) {
    this.stack = new SnowStack(s.mode, snowLevel(levelFor(s.mode, SNOW_LEVELS.length)), s.rng);
    this.yard = s.add.graphics().setDepth(0);
    drawSnowYard(this.yard);
    this.balls = s.add.graphics().setDepth(3);
    this.ring = s.add.graphics().setDepth(29);
    this.layGround();
    this.drawStacks();
  }

  intro(): string[] {
    return [this.stack.friends.length > 1 ? line('maker.snow.intro-hard') : line('maker.snow.intro')];
  }

  /** The balls of the friend being built, in a random order on the ground. */
  private layGround(): void {
    for (const o of this.ground) o.destroy();
    this.ground.length = 0;
    this.slots = shuffle(this.s.rng, this.stack.ground);
    this.slots.forEach((ball, slot) => {
      const at = groundAt(slot);
      const g = this.s.add.graphics({ x: at.x, y: at.y }).setDepth(31);
      drawSnowball(g, 0, 0, BALL_R[ball.size] * GROUND_SCALE);
      this.ground.push(g, tapZone(this.s, at.x, at.y, GROUND_TAP, GROUND_TAP, () => this.tapBall(ball, g)).setDepth(33).setName(`ball-${ball.size}`));
    });
    this.aim();
  }

  private drawStacks(): void {
    this.balls.clear();
    const n = this.stack.friends.length;
    this.stack.friends.forEach((_, f) => {
      for (let i = 0; i < this.stack.height(f); i++) drawSnowball(this.balls, friendX(f, n), stackY(i), BALL_R[BALL_SIZES[i]]);
    });
  }

  /** Point at the next ball (the e2e target; L1 also shows a glowing ring). */
  private aim(): void {
    this.ring.clear();
    const next = this.stack.next;
    if (!next) return;
    const at = groundAt(this.slots.indexOf(next));
    this.s.setTarget(at.x, at.y);
    if (this.stack.level.glow) this.ring.lineStyle(6, Palette.sun, 1).strokeCircle(at.x, at.y, BALL_R[next.size] * GROUND_SCALE + 12);
    markState('snow', `${this.stack.friend}|${this.stack.height(this.stack.friend)}`);
  }

  private tapBall(ball: Ball, view: Phaser.GameObjects.Graphics): void {
    if (this.s.locked || ball.stacked) return;
    const st = this.stack;
    const friend = st.friend;
    const want = st.next;
    const out = st.stack(ball.id);
    this.s.feedback(out, {
      say: line('maker.snow.again'),
      show: () => {
        if (!want) return;
        const at = groundAt(this.slots.indexOf(want));
        this.s.glow(at.x, at.y, 60);
      },
    });
    if (out.verdict === 'wrong') return this.s.shake(view);
    if (out.verdict !== 'right') return;
    view.setVisible(false);
    this.drawStacks();
    if (st.phase === 'stack' && st.friend === friend) {
      this.aim();
      this.s.say(line('maker.snow.next'));
      return;
    }
    if (st.phase === 'stack') {
      // The second friend.
      this.s.praise();
      this.layGround();
      this.s.instruct(line('maker.snow.friend2'));
      return;
    }
    for (const o of this.ground) o.destroy();
    this.ring.clear();
    if (st.phase === 'taller') return this.askTaller();
    this.dress();
  }

  /** L3: which friend is taller? Tap one. */
  private askTaller(): void {
    const n = this.stack.friends.length;
    this.stack.friends.forEach((balls, f) => {
      const top = stackY(balls - 1) - BALL_R[BALL_SIZES[balls - 1]];
      const h = GROUND - top;
      this.tallerZones.push(tapZone(this.s, friendX(f, n), top + h / 2, 220, h, () => this.pickTaller(f)).setDepth(20).setName(`friend-${f}`));
    });
    const t = this.stack.taller;
    this.s.setTarget(friendX(t, n), stackY(1));
    this.s.instruct(line('maker.snow.taller'));
  }

  private pickTaller(f: number): void {
    if (this.s.locked) return;
    const n = this.stack.friends.length;
    const out = this.stack.pickTaller(f);
    this.s.feedback(out, {
      say: line('maker.snow.again-taller'),
      show: () => this.s.glow(friendX(this.stack.taller, n), stackY(1), 110),
    });
    if (out.verdict !== 'right') return;
    for (const z of this.tallerZones) z.destroy();
    this.dress();
  }

  /** Built: now dress the friend up. */
  private dress(): void {
    this.s.praise();
    this.s.setInstruction(line('maker.snow.dress'));
    this.s.say(line('maker.snow.dress'));
    markState('snow', 'built');
    new DecorateEngine(this.s, {
      board: new Board(this.s.mode, stageArea),
      tray: SNOW_PIECES.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.snow.done'),
      scene: () => ({ friends: this.stack.friends.join('-') }),
      spots: SNOW_SPOTS,
    });
  }
}
