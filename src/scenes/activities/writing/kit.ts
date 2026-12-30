import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { ACTIVITY_AREA } from '../../../core/layout';
import { Palette } from '../../../core/palette';
import type { Outcome } from '../../../core/activities/rules';
import { arrowSpots, BANNER_Y, strokeNumberSpots } from '../../../core/activities/writing/geometry';
import { resample, PenGate, type FreeVerdict, type Point, type PointerKind, type TraceVerdict } from '../../../core/activities/writing/trace';
import type { TraceActivity, TraceItem } from '../../../core/activities/writing/tracing';
import type { LetterStyle } from '../../../core/letters/strokes';
import type { CueBox } from '../../../core/listenCue';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene } from '../ActivityScene';
import { playSurface } from '../cueMarks';
import { numberStyle } from '../common';
import { nameLine, Points, sayThenRun } from '../letters/kit';
import { numberLine } from '../numbers/kit';
import { screenAt } from '../../hiDpi';

/*
 * What the Doodle Path views share: reading a pen or finger (palm rejection),
 * drawing the model letter with its start dot and numbered arrows, the
 * child's ink, the star that leads the way, and the trace / free-writing loop
 * every tracing activity (WR-02 to WR-12) runs.
 */

// Every stroke description is spoken (the lines test reads these prefixes).
const UPPER = new Set(lineGroup('writing.upper.'));
const LOWER = new Set(lineGroup('writing.lower.'));
const DIGIT = new Set(lineGroup('writing.digit.'));
const CURSIVE = new Set(lineGroup('writing.cursive.'));
const SHAPE = new Set(lineGroup('activity.shape.'));
const BECOMES = new Set(lineGroup('writing.trace-shapes.'));

function known(set: Set<string>, id: string): string {
  if (!set.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

/** "Line down, then across the bottom." */
export const upperLine = (ch: string): string => known(UPPER, `writing.upper.${ch.toLowerCase()}`);
/** "Around like a c, then a line down on the right." */
export const lowerLine = (ch: string): string => known(LOWER, `writing.lower.${ch}`);
/** How a cursive letter goes: "writing.cursive.lower.a" or "writing.cursive.upper.a". */
export const cursiveLine = (ch: string): string => known(CURSIVE, `writing.cursive.${ch === ch.toLowerCase() ? 'lower' : 'upper'}.${ch.toLowerCase()}`);
/** How a letter goes in the given style. */
export const letterLine = (ch: string, style: LetterStyle = 'print'): string => (style === 'cursive' ? cursiveLine(ch) : ch === ch.toLowerCase() ? lowerLine(ch) : upperLine(ch));
/** How a numeral is written. */
export const digitLine = (d: string): string => known(DIGIT, `writing.digit.${d}`);
/** "Circle." */
export const shapeLine = (s: string): string => known(SHAPE, `activity.shape.${s}`);
/** "Your circle turned into a sun!" */
export const becomesLine = (s: string): string => known(BECOMES, `writing.trace-shapes.${s}`);

/** The spoken hint for a try that was not right yet. */
export function hintLine(why: TraceVerdict | FreeVerdict | null): string {
  switch (why) {
    case 'start':
      return line('writing.trace.again.start');
    case 'direction':
      return line('writing.trace.again.direction');
    case 'order':
      return line('writing.trace.again.order');
    default:
      return line('writing.trace.again.path');
  }
}

/** Ink and model widths: the model is wide and soft, the child's line thinner and bright. */
export const INK = { model: 34, ink: 16, dot: 30 } as const;

/**
 * Finger, mouse or pen. A pen in touch-event mode shows up as a stylus touch;
 * otherwise the pointer event says what it is.
 */
export function pointerKind(p: Phaser.Input.Pointer): PointerKind {
  const e = p.event as (Partial<PointerEvent> & Partial<TouchEvent>) | undefined;
  if (e?.pointerType === 'pen') return 'pen';
  if (e?.pointerType === 'touch') return 'touch';
  const touches = e?.changedTouches;
  if (touches && touches.length > 0) return (touches[0] as Touch & { touchType?: string }).touchType === 'stylus' ? 'pen' : 'touch';
  return p.wasTouch ? 'touch' : 'mouse';
}

export interface PenHandlers {
  /** A line starts. */
  start(p: Point): void;
  /** The line goes on. */
  move(p: Point): void;
  /** The line ends (all its points). */
  end(line: Point[]): void;
  /** A pen landed while a finger line was in progress: that line was the palm; drop it. */
  cancel(): void;
}

/** Reads one line at a time from the play area, ignoring a resting palm while a pen draws. */
export class PenInput {
  private readonly gate = new PenGate();
  private line: Point[] = [];

  constructor(
    private readonly s: ActivityScene,
    private readonly h: PenHandlers,
  ) {
    const I = Phaser.Input.Events;
    s.input.addPointer(2);
    s.input.on(I.POINTER_DOWN, (p: Phaser.Input.Pointer) => this.down(p));
    s.input.on(I.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.move(p));
    s.input.on(I.POINTER_UP, (p: Phaser.Input.Pointer) => this.up(p));
    s.input.on(I.POINTER_UP_OUTSIDE, (p: Phaser.Input.Pointer) => this.up(p));
  }

  /**
   * The pen is in use (or put down): a line may start anywhere on the play area, so that is the
   * surface the listening cue hangs its one curtain over. Off while a game shows buttons instead
   * (the letter cards of "My name", the stickers of a greeting card): those get their own curtains.
   * `question`: what at the top of the area she reads to know what to write (the row of letters,
   * the word's picture); the cloth starts below it.
   */
  surface(on = true, question?: CueBox): void {
    const a = ACTIVITY_AREA;
    playSurface(this.s, on ? { x: (a.left + a.right) / 2, y: (a.top + a.bottom) / 2, w: a.right - a.left, h: a.bottom - a.top } : null, question);
  }

  private inArea(p: Phaser.Input.Pointer): boolean {
    const a = ACTIVITY_AREA;
    const pt = screenAt(p);
    return pt.x >= a.left && pt.x <= a.right && pt.y >= a.top && pt.y <= a.bottom;
  }

  private down(p: Phaser.Input.Pointer): void {
    // The pen listens on the scene, so the listening sheet cannot stop it: it asks (src/core/listen.ts).
    // The sheet itself answers the touch (a soft sound, the guide bobs).
    if (this.s.locked || this.s.listening || !this.inArea(p)) return;
    const pt = screenAt(p);
    const v = this.gate.down(p.id, pointerKind(p));
    if (v === 'ignore') return;
    if (v === 'replace') this.h.cancel();
    this.line = [{ x: pt.x, y: pt.y }];
    this.h.start({ x: pt.x, y: pt.y });
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.gate.owns(p.id) || !p.isDown) return;
    if (this.s.locked) return this.drop(p.id);
    const pt = screenAt(p);
    const last = this.line[this.line.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 3) return;
    this.line.push({ x: pt.x, y: pt.y });
    this.h.move({ x: pt.x, y: pt.y });
  }

  private up(p: Phaser.Input.Pointer): void {
    if (!this.gate.owns(p.id)) {
      this.gate.up(p.id);
      return;
    }
    this.gate.up(p.id);
    const done = this.line;
    this.line = [];
    if (!this.s.locked && done.length > 0) this.h.end(done);
  }

  private drop(id: number): void {
    this.gate.up(id);
    this.line = [];
    this.h.cancel();
  }

  /** Forget every pointer (a round changed). */
  reset(): void {
    this.gate.reset();
    this.line = [];
  }
}

/** A polyline with round joins and ends. */
export function drawLine(g: Phaser.GameObjects.Graphics, pts: readonly Point[], width: number, color: number, alpha = 1): void {
  if (pts.length === 0) return;
  g.lineStyle(width, color, alpha).fillStyle(color, alpha);
  for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  for (const p of pts) g.fillCircle(p.x, p.y, width / 2);
}

/** A dotted line: round dots every `gap` pixels along the path. */
export function drawDotted(g: Phaser.GameObjects.Graphics, pts: readonly Point[], r: number, gap: number, color: number): void {
  g.fillStyle(color, 1);
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry;
    while (t <= len) {
      g.fillCircle(a.x + ((b.x - a.x) * t) / len, a.y + ((b.y - a.y) * t) / len, r);
      t += gap;
    }
    carry = t - len;
  }
}

/** A filled arrowhead at `tip`, pointing from `from`. */
export function drawArrowHead(g: Phaser.GameObjects.Graphics, from: Point, tip: Point, size: number, color: number): void {
  const a = Math.atan2(tip.y - from.y, tip.x - from.x);
  g.fillStyle(color, 1).lineStyle(3, Palette.ink, 1);
  const pts = [
    new Phaser.Math.Vector2(tip.x, tip.y),
    new Phaser.Math.Vector2(tip.x - Math.cos(a - 0.5) * size, tip.y - Math.sin(a - 0.5) * size),
    new Phaser.Math.Vector2(tip.x - Math.cos(a + 0.5) * size, tip.y - Math.sin(a + 0.5) * size),
  ];
  g.fillPoints(pts, true).strokePoints(pts, true);
}

/**
 * The model of one traced item: every stroke in soft gray (solid or dotted),
 * strokes still to come lighter; the due stroke has a green start dot, a
 * number, and arrows along it.
 */
export function drawModel(g: Phaser.GameObjects.Graphics, item: TraceItem, due: number, width: number = INK.model): void {
  item.strokes.forEach((st, i) => {
    const color = i < due ? Palette.grassLight : i === due ? Palette.silver : Palette.snowShade;
    if (item.model === 'dotted' && i >= due) drawDotted(g, st, width / 4, width * 0.75, Palette.silver);
    else drawLine(g, st, width, color);
  });
  const st = item.strokes[due];
  if (!st || st.length < 2) return;
  // Arrows along the due stroke: a few, and none on top of another.
  for (const { from, tip } of arrowSpots(st)) drawArrowHead(g, from, tip, 22, Palette.sun);
  g.fillStyle(Palette.grass, 1).lineStyle(5, Palette.ink, 1).fillCircle(st[0].x, st[0].y, INK.dot).strokeCircle(st[0].x, st[0].y, INK.dot);
}

/** Little numbered markers at each stroke's start (stroke order), as numbers only. */
export function strokeNumbers(s: ActivityScene, item: TraceItem): Phaser.GameObjects.Text[] {
  if (item.strokes.length < 2) return [];
  return strokeNumberSpots(item.strokes).map((at, i) =>
    s.add
      .text(at.x, at.y, String(i + 1), numberStyle(30))
      .setOrigin(0.5)
      .setDepth(4),
  );
}

/** Handwriting lines (top, dashed middle, base) under a free-written item. */
export function drawWritingLines(g: Phaser.GameObjects.Graphics, left: number, right: number, lines: { top: number; mid: number; base: number }): void {
  g.lineStyle(4, Palette.sky, 1).lineBetween(left, lines.top, right, lines.top);
  g.lineStyle(5, Palette.coral, 1).lineBetween(left, lines.base, right, lines.base);
  for (let x = left; x < right; x += 36) g.lineStyle(3, Palette.sky, 1).lineBetween(x, lines.mid, Math.min(right, x + 18), lines.mid);
}

/** The due stroke for the e2e tests: "x,y;x,y;..." (strokes of a free item joined by "|"). */
export function markTrace(item: TraceItem | undefined, due?: readonly Point[]): void {
  if (!item) return markState('trace', '');
  const enc = (st: readonly Point[]) =>
    resample(st, Math.max(12, Math.round(st.length / 2)))
      .map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)
      .join(';');
  markState('trace', item.kind === 'free' ? item.strokes.map(enc).join('|') : due ? enc(due) : '');
  markState('item', `${item.kind}:${item.label}`);
}

/** How long after the last line a free attempt is checked. */
export const FREE_WAIT = 1200;

export interface TraceHooks {
  /** Lines said at the start of an item (after the first item, which the intro covers). */
  itemLines(item: TraceItem, first: boolean): string[];
  /** Called once an item is finished; run `next` when its little show ends. */
  itemDone(item: TraceItem, next: () => void): void;
  /** The done line for the star. */
  doneLine: string;
  /** The star slides along each stroke before the child traces it (L1). */
  lead: boolean;
  /** Draw extras for the item (the banner, the bowl). */
  decorate?(item: TraceItem): void;
  /**
   * What is over the writing lines for her to read (the row of letters along the top, the word's
   * picture, the small model in the corner): the listening cue's cloth starts below it.
   */
  question?: CueBox;
  /**
   * What is said around a free attempt: a good one (`yes`), a not-yet one
   * (`again`), and the model shown after the last not-yet (`model`, WR-12).
   * Defaults to the shared writing.trace.free lines.
   */
  free?: { yes: string; again: string; model?: string };
}

/** The row along the top of a writing game (the name to copy, the letters written so far, the flags): BANNER_Y, 80 px tall, as wide as the play area. */
export const BANNER_ROW: CueBox = { x: (ACTIVITY_AREA.left + ACTIVITY_AREA.right) / 2, y: BANNER_Y, w: ACTIVITY_AREA.right - ACTIVITY_AREA.left, h: 84 };

/**
 * The tracing loop for WR-02 to WR-06: draw the item, read lines, hand each
 * to the rules, and on a finished item run the activity's own little show.
 */
export class TraceRunner {
  readonly points: Points;
  private readonly model: Phaser.GameObjects.Graphics;
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly live: Phaser.GameObjects.Graphics;
  private readonly input: PenInput;
  private labels: Phaser.GameObjects.Text[] = [];
  private star: Phaser.GameObjects.Image | null = null;
  /** Lines of a free attempt, and the timer that checks them. */
  private attempt: Point[][] = [];
  private check: Phaser.Time.TimerEvent | null = null;
  private current: Point[] = [];
  /** The child's accepted lines for the current item (a card keeps them, WR-20). */
  private kept: Point[][] = [];

  constructor(
    private readonly s: ActivityScene,
    readonly a: TraceActivity,
    private readonly hooks: TraceHooks,
  ) {
    this.points = new Points(s);
    this.model = s.add.graphics().setDepth(2);
    this.ink = s.add.graphics().setDepth(6);
    this.live = s.add.graphics().setDepth(7);
    this.input = new PenInput(s, {
      start: (p) => this.startLine(p),
      move: (p) => this.moveLine(p),
      end: (l) => this.endLine(l),
      cancel: () => this.cancelLine(),
    });
  }

  /** Start the first item (after the intro). */
  begin(): void {
    this.showItem(true);
  }

  private showItem(first: boolean): void {
    const item = this.a.item;
    this.input.surface(true, this.hooks.question);
    this.attempt = [];
    this.kept = [];
    this.ink.clear();
    this.hooks.decorate?.(item);
    this.redraw();
    const lines = this.hooks.itemLines(item, first);
    // The guide button says this item's own lines (which letter or number) after the game's opening line.
    this.s.setAsk(lines);
    // Each new letter, number or word is asked and heard before the pen writes (the first rides on the opening).
    if (lines.length > 0 && !first) this.s.hear(lines);
  }

  /** Draw the model for the current item and stroke. */
  private redraw(): void {
    const item = this.a.item;
    const g = this.model.clear();
    for (const t of this.labels) t.destroy();
    this.labels = [];
    this.star?.destroy();
    this.star = null;
    // Small letters sit on their handwriting lines, traced or free.
    if (item.lines) drawWritingLines(g, item.lines.left, item.lines.right, item.lines);
    if (item.kind === 'free' && this.s.mode !== 'play') {
      if (!item.lines) {
        const xs = item.strokes.flat().map((p) => p.x);
        const ys = item.strokes.flat().map((p) => p.y);
        const top = Math.min(...ys);
        const base = Math.max(...ys);
        drawWritingLines(g, Math.min(...xs) - 120, Math.max(...xs) + 120, { top, mid: (top + base) / 2, base });
      }
      const c = item.strokes[0][0];
      this.s.setTarget(c.x, c.y);
      markTrace(item);
      return;
    }
    drawModel(g, item, this.a.stroke);
    this.labels = strokeNumbers(this.s, item);
    const due = this.a.due;
    if (!due) return this.s.clearTarget();
    this.s.setTarget(due[0].x, due[0].y);
    markTrace(item, due);
    if (this.hooks.lead) this.lead(due);
  }

  /** The star slides along the due stroke, showing the way, then waits at the start. */
  private lead(due: readonly Point[]): void {
    const star = this.s.add.image(due[0].x, due[0].y, Tex.Star).setDisplaySize(56, 56).setDepth(8);
    this.star = star;
    const path = new Phaser.Curves.Path(due[0].x, due[0].y);
    for (let i = 1; i < due.length; i++) path.lineTo(due[i].x, due[i].y);
    const follow = { t: 0 };
    const v = new Phaser.Math.Vector2();
    this.s.tweens.add({
      targets: follow,
      t: 1,
      delay: 300,
      duration: Math.min(2200, 500 + path.getLength() * 2.5),
      onUpdate: () => {
        path.getPoint(follow.t, v);
        star.setPosition(v.x, v.y);
      },
      onComplete: () => star.setPosition(due[0].x, due[0].y),
    });
  }

  private startLine(p: Point): void {
    this.check?.remove();
    this.check = null;
    this.star?.setVisible(false);
    this.current = [p];
    this.live.clear();
    drawLine(this.live, this.current, INK.ink, Palette.coral);
  }

  private moveLine(p: Point): void {
    const prev = this.current[this.current.length - 1];
    this.current.push(p);
    drawLine(this.live, prev ? [prev, p] : [p], INK.ink, Palette.coral);
  }

  private cancelLine(): void {
    this.current = [];
    this.live.clear();
  }

  private endLine(l: Point[]): void {
    this.live.clear();
    this.current = [];
    if (this.a.item.kind === 'free') {
      this.attempt.push(l);
      drawLine(this.ink, l, INK.ink, Palette.coral);
      this.check = this.s.time.delayedCall(FREE_WAIT, () => this.checkFree());
      return;
    }
    const out = this.a.trace(l);
    if (out.verdict === 'right') {
      drawLine(this.ink, l, INK.ink, Palette.coral);
      this.kept.push(l);
    }
    this.respond(out);
  }

  private checkFree(): void {
    this.check = null;
    const strokes = this.attempt;
    const out = this.a.write(strokes);
    if (out.verdict === 'ignored') return;
    if (out.verdict === 'right') this.kept = [...strokes];
    if (out.verdict === 'right' && this.a.modelled) {
      // The last not-yet (WR-12): the model writes itself under the child's letter, and the letter counts.
      this.s.noteRound('glow');
      markState('hint', 'show');
      this.s.say(this.hooks.free?.model ?? line('writing.trace.free.again'));
      this.showModel(() => this.respond(out, true));
      return;
    }
    if (out.verdict === 'wrong') {
      // Free writing plays no wrong sound: the model fades in under the child's letter and animates once.
      this.s.noteRound(out.hint === 'show' ? 'glow' : 'hint');
      markState('hint', out.hint);
      this.s.say(this.hooks.free?.again ?? line('writing.trace.free.again'));
      this.showModel(() => {
        this.attempt = [];
        this.ink.clear();
      });
      return;
    }
    this.respond(out);
  }

  /** The model fades in under the child's letter and draws itself once. */
  private showModel(then: () => void): void {
    const item = this.a.item;
    const g = this.s.add.graphics().setDepth(5).setAlpha(0);
    let total = 0;
    for (const st of item.strokes) for (let i = 1; i < st.length; i++) total += Math.hypot(st[i].x - st[i - 1].x, st[i].y - st[i - 1].y);
    const prog = { d: 0 };
    this.s.locked = true;
    this.s.tweens.add({ targets: g, alpha: 0.8, duration: 300 });
    this.s.tweens.add({
      targets: prog,
      d: total,
      delay: 300,
      duration: Math.min(2400, 600 + total * 2),
      onUpdate: () => {
        g.clear();
        let left = prog.d;
        for (const st of item.strokes) {
          if (left <= 0) break;
          const shown: Point[] = [st[0]];
          for (let i = 1; i < st.length && left > 0; i++) {
            const seg = Math.hypot(st[i].x - st[i - 1].x, st[i].y - st[i - 1].y);
            if (seg <= left) shown.push(st[i]);
            else shown.push({ x: st[i - 1].x + ((st[i].x - st[i - 1].x) * left) / seg, y: st[i - 1].y + ((st[i].y - st[i - 1].y) * left) / seg });
            left -= seg;
          }
          drawLine(g, shown, INK.model, Palette.silver);
        }
      },
      onComplete: () => {
        this.s.tweens.add({
          targets: g,
          alpha: 0,
          delay: 500,
          duration: 400,
          onComplete: () => {
            g.destroy();
            this.s.locked = false;
            then();
          },
        });
      },
    });
  }

  /** `modelled`: the item counts after its model was shown, so no "you did it" line. */
  private respond(out: Outcome, modelled = false): void {
    const item = this.a.item;
    this.s.feedback(out, {
      say: hintLine(this.a.why),
      show: () => {
        const due = this.a.due;
        if (due) {
          this.s.glow(due[0].x, due[0].y, INK.dot * 2);
          this.lead(due);
        }
      },
    });
    if (out.verdict !== 'right') return;
    this.points.set(this.a.points);
    if (!out.roundDone) return this.redraw();
    this.s.locked = true;
    this.s.clearTarget();
    markState('trace', '');
    this.input.reset();
    if (item.kind === 'free' && !modelled) this.s.say(this.hooks.free?.yes ?? line('writing.trace.free.yes'));
    this.redrawDone();
    this.input.surface(false);
    this.hooks.itemDone(item, () => {
      if (out.done) return this.s.finish(this.hooks.doneLine);
      this.a.nextItem();
      this.s.locked = false;
      this.showItem(false);
    });
  }

  /** The finished item, all green. */
  private redrawDone(): void {
    const g = this.model.clear();
    for (const t of this.labels) t.destroy();
    this.labels = [];
    this.star?.destroy();
    this.star = null;
    const item = this.a.item;
    if (item.lines) drawWritingLines(g, item.lines.left, item.lines.right, item.lines);
    if (item.kind === 'trace') for (const st of item.strokes) drawLine(g, st, INK.model, Palette.grassLight);
  }

  /** The child's own lines for the item just finished (or in progress), in screen pixels. */
  get childLines(): readonly Point[][] {
    return this.kept;
  }

  /** Clear the page (the child's ink and the model) for a show. */
  clearPage(): void {
    this.model.clear();
    this.ink.clear();
  }
}

/** The name and stroke description of a letter or numeral, said at the start of its item. A letter written with no model is named too, so the words alone say which one. */
export function glyphLines(item: TraceItem, style: LetterStyle = 'print'): string[] {
  if (style === 'cursive' && /^[A-Za-z]$/.test(item.label)) return item.kind === 'free' ? [line('writing.trace.free.ask'), nameLine(item.label)] : [nameLine(item.label), cursiveLine(item.label)];
  if (/^[A-Z]$/.test(item.label)) return item.kind === 'free' ? [line('writing.trace.free.ask'), nameLine(item.label)] : [nameLine(item.label), upperLine(item.label)];
  if (/^[a-z]$/.test(item.label)) return item.kind === 'free' ? [line('writing.trace.free.ask'), nameLine(item.label)] : [nameLine(item.label), lowerLine(item.label)];
  if (/^\d$/.test(item.label)) return item.kind === 'free' ? [line('writing.trace.free.ask')] : [digitLine(item.label)];
  if (/^\d+$/.test(item.label)) return [numberLine(Number(item.label))];
  return item.kind === 'free' ? [line('writing.trace.free.ask')] : [];
}

export { sayThenRun };
