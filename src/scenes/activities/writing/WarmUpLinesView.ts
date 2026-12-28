import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { CursiveWarmUp, WarmUpLines, type WarmUpActivity } from '../../../core/activities/writing/warmup';
import { resample, type Point } from '../../../core/activities/writing/trace';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture, Points } from '../letters/kit';
import { drawLine, INK, PenInput } from './kit';

/** What each warm-up flies and says. */
interface WarmUpLook {
  flier: string;
  home: string;
  /** The filled path: the ladybug's trail, the kite's ribbon. */
  fill: number;
  intro: string;
  again: string;
  done: string;
}

const LOOKS: Record<WarmUpActivity, WarmUpLook> = {
  'warm-up-lines': { flier: Tex.Ladybug, home: Tex.BugHome, fill: Palette.coral, intro: line('writing.warm-up-lines.intro'), again: line('writing.warm-up-lines.again'), done: line('writing.warm-up-lines.done') },
  'cursive-warm-up': { flier: Tex.Kite, home: Tex.Cloud, fill: Palette.lilac, intro: line('writing.cursive-warm-up.intro'), again: line('writing.cursive-warm-up.again'), done: line('writing.cursive-warm-up.done') },
};

/** The help line is not said again within this long. */
const HELP_GAP_MS = 6000;

// Each cursive move is named as it comes up (the lines test reads this prefix).
const MOVES = new Set(lineGroup('writing.cursive-move.'));
function moveLine(name: string): string[] {
  const id = `writing.cursive-move.${name}`;
  return MOVES.has(id) ? [id] : [];
}

/**
 * Warm-up lines (WR-01): help the ladybug home. The child puts a finger on
 * the ladybug and pulls it along the path, which fills with color behind it.
 * Leaving the path never fails: the bug waits, and when the child keeps
 * drawing without it the game says where it is (the words are about the
 * ladybug, not the green dot it started on).
 *
 * Cursive warm-up (WR-13) is the same game with the cursive moves: the kite
 * flies along the swings, humps and loops to its cloud, its ribbon filling
 * the path. Lifting the finger pauses the kite; it carries on from where it
 * stopped.
 */
export class WarmUpLinesView implements ActivityView {
  private readonly a: WarmUpLines;
  private readonly points: Points;
  private readonly road: Phaser.GameObjects.Graphics;
  private readonly fill: Phaser.GameObjects.Graphics;
  private bug!: Phaser.GameObjects.Image;
  private home!: Phaser.GameObjects.Image;
  private readonly input: PenInput;
  private readonly look: WarmUpLook;
  /** When the "it is waiting for you" help was last said, so it is not said over itself. */
  private helped = -Infinity;
  /** The flier's size at rest (a hop in progress must not be taken for it). */
  private rest = 1;

  constructor(
    private readonly s: ActivityScene,
    private readonly activity: WarmUpActivity = 'warm-up-lines',
  ) {
    this.a = activity === 'cursive-warm-up' ? new CursiveWarmUp(s.mode, s.rng, s.level + 1) : new WarmUpLines(s.mode, s.rng, s.level + 1);
    this.look = LOOKS[activity];
    this.points = new Points(s);
    s.setInstruction(this.look.intro);
    this.road = s.add.graphics().setDepth(2);
    this.fill = s.add.graphics().setDepth(3);
    this.input = new PenInput(s, {
      start: (p) => this.down(p),
      move: (p) => this.move(p),
      end: () => this.a.up(),
      cancel: () => this.a.up(),
    });
    this.input.surface();
    this.build();
  }

  intro(): string[] {
    return [this.look.intro, ...moveLine(this.a.names[0])];
  }

  private build(): void {
    const s = this.s;
    const path = this.a.path;
    const width = this.a.config.corridor * 2;
    const g = this.road.clear();
    // The road: a soft edge, then the path itself, wide enough for the level's corridor.
    drawLine(g, path, width + 10, Palette.grassDark);
    drawLine(g, path, width, Palette.cream);
    // Little dashes down the middle show the way.
    for (const p of resample(path, Math.max(8, Math.round(this.a.follower.length / 40))))
      g.fillStyle(Palette.earth, 1).fillCircle(p.x, p.y, 4);
    const start = path[0];
    g.fillStyle(Palette.grass, 1).lineStyle(5, Palette.ink, 1).fillCircle(start.x, start.y, INK.dot + 10).strokeCircle(start.x, start.y, INK.dot + 10);
    this.home?.destroy();
    this.bug?.destroy();
    const end = this.a.home;
    this.home = addPicture(s, this.look.home, end.x, end.y - 30, 150, this.look.home === Tex.Cloud ? 84 : 150).setDepth(4);
    const size = this.a.flier;
    this.bug = addPicture(s, this.look.flier, start.x, start.y, size, size).setDepth(8);
    this.rest = this.bug.scale;
    if (this.a.round > 0) s.hear(moveLine(this.a.names[this.a.round]));
    this.fill.clear();
    this.markTarget();
    markState('trace', path.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';'));
    markState('item', `trace:${this.a.names[this.a.round]}`);
  }

  private markTarget(): void {
    const b = this.a.bug;
    this.s.setTarget(b.x, b.y);
  }

  private down(p: Point): void {
    const out = this.a.down(p);
    if (out.verdict === 'wrong') this.helped = this.s.time.now;
    this.s.feedback(out, {
      say: this.look.again,
      show: () => {
        const b = this.a.bug;
        this.s.glow(b.x, b.y, INK.dot * 2.2);
      },
    });
  }

  /** The child is drawing and the flier is not coming along: say where it waits and make it hop. No "oops": nothing was wrong. */
  private help(): void {
    const now = this.s.time.now;
    // Too soon after the last time: it stays due, and is said at the first move once the gap has passed.
    if (now - this.helped < HELP_GAP_MS) return;
    this.helped = now;
    this.a.toldLost();
    this.s.noteRound('hint');
    markState('hint', 'lost');
    this.s.say(this.look.again);
    this.s.pop(this.bug);
  }

  private move(p: Point): void {
    const before = this.a.follower.progress;
    const out = this.a.move(p);
    if (this.a.follower.progress !== before) this.drawFill();
    else if (this.a.lost) this.help();
    if (out.verdict !== 'right') return;
    this.s.feedback(out, { say: '', show: () => {} });
    this.points.set(this.a.points);
    this.s.locked = true;
    this.s.clearTarget();
    markState('trace', '');
    this.input.reset();
    const end = this.a.home;
    this.s.tweens.killTweensOf(this.bug);
    this.s.tweens.add({ targets: this.bug, x: end.x, y: end.y - 40, scale: this.rest * 0.8, duration: 400, ease: 'Sine.easeOut' });
    this.s.pop(this.home);
    if (out.done) return this.s.finish(this.look.done);
    this.s.praise();
    this.s.time.delayedCall(1500, () => {
      this.a.nextPath();
      this.s.locked = false;
      this.build();
    });
  }

  /** Color fills the path up to the ladybug, and the ladybug sits at the front, facing the way. */
  private drawFill(): void {
    const path = this.a.path;
    const reached = this.a.follower.progress;
    const shown: Point[] = [path[0]];
    let d = 0;
    for (let i = 1; i < path.length; i++) {
      const seg = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      if (d + seg <= reached) shown.push(path[i]);
      else {
        const t = (reached - d) / seg;
        shown.push({ x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, y: path[i - 1].y + (path[i].y - path[i - 1].y) * t });
        break;
      }
      d += seg;
    }
    drawLine(this.fill.clear(), shown, this.a.config.corridor * 1.1, this.look.fill, 0.85);
    const b = this.a.bug;
    const prev = shown[Math.max(0, shown.length - 2)];
    this.bug.setPosition(b.x, b.y);
    // The kite stays upright, its ribbon trailing; the ladybug turns to face the way.
    if (this.activity === 'warm-up-lines' && prev && (prev.x !== b.x || prev.y !== b.y)) this.bug.setRotation(Math.atan2(b.y - prev.y, b.x - prev.x) + Math.PI / 2);
    this.markTarget();
  }
}
