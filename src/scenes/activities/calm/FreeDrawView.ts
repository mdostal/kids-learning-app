import Phaser from 'phaser';
import { line } from '../../../content';
import { BRUSHES, FreeDraw, STAMPS, type Brush, type Stamp } from '../../../core/activities/calm/draw';
import { PAINT_COLORS, type PaintColor } from '../../../core/activities/calm/pages';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { roundBox } from '../letters/kit';
import { drawCrayon } from '../shapes';
import { drawMark, drawSegment, drawStamp, PAINT_HEX, pointerInfo, savePicture } from './kit';
import { BRUSH_AT, BUTTON, CLEAR_AT, CLEAR_BUTTON, CLEAR_NO, CLEAR_YES, COLOR_PANEL, DONE_AT, PAPER, swatchAt, TOOL_AT, TOOL_DIVIDER_Y } from './layout';
import { screenAt } from '../../hiDpi';

const PAPER_W = PAPER.right - PAPER.left;
const PAPER_H = PAPER.bottom - PAPER.top;
const OVERLAY = 70;

/**
 * Free draw (CA-02): on the left, the color in its own panel on top (the
 * color now, and a palette to change it), then the brushes (crayon, marker,
 * glitter, eraser), size and stamps; undo, clear and "all done" on the top
 * bar. Nothing is ever wrong: the check saves the drawing to My pictures (on
 * this device) and earns the star. Every button is a picture, never a word.
 */
export class FreeDrawView implements ActivityView {
  private readonly game: FreeDraw;
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly icons = new Map<string, Phaser.GameObjects.Graphics>();
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private drawing = false;
  private saidFull = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new FreeDraw(s.mode, s.level);
    s.setInstruction(line('calm.free-draw.intro'));

    const paper = s.add.graphics();
    paper.fillStyle(Palette.white, 1).fillRoundedRect(PAPER.left, PAPER.top, PAPER_W, PAPER_H, 16);
    paper.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(PAPER.left, PAPER.top, PAPER_W, PAPER_H, 16);
    this.ink = s.add.graphics({ x: PAPER.left, y: PAPER.top });
    const clip = s.make.graphics({}, false).fillStyle(0xffffff, 1).fillRect(PAPER.left, PAPER.top, PAPER_W, PAPER_H);
    this.ink.setMask(clip.createGeometryMask());

    BRUSHES.forEach((b, i) => this.button(`brush-${b}`, BRUSH_AT(i), () => this.pickBrush(b)));
    this.button('color', TOOL_AT.color, () => this.openColors(), COLOR_PANEL.w);
    // A dotted line sets the color apart from the tools under it.
    const rule = s.add.graphics();
    rule.fillStyle(Palette.ink, 0.35);
    for (let x = COLOR_PANEL.x - COLOR_PANEL.w / 2 + 6; x <= COLOR_PANEL.x + COLOR_PANEL.w / 2 - 6; x += 17) rule.fillCircle(x, TOOL_DIVIDER_Y, 3);
    this.button('size', TOOL_AT.size, () => this.nextSize());
    this.button('stamps', TOOL_AT.stamps, () => this.openStamps());
    this.button('undo', TOOL_AT.undo, () => this.undo());
    this.button('clear', CLEAR_AT, () => this.askClear());
    this.button('done', DONE_AT, () => this.done());
    this.drawIcons();

    const zone = s.add.zone(PAPER.left, PAPER.top, PAPER_W, PAPER_H).setOrigin(0).setName('paper').setInteractive();
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.down(p));
    s.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.move(p));
    s.input.on(Phaser.Input.Events.POINTER_UP, () => this.up());
    s.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, () => this.up());
    this.markTarget();
  }

  intro(): string[] {
    return [line('calm.free-draw.intro')];
  }

  // Buttons ----------------------------------------------------------------

  private button(name: string, at: { x: number; y: number }, fn: () => void, width = BUTTON): void {
    const g = this.s.add.graphics({ x: at.x, y: at.y });
    this.icons.set(name, g);
    tapZone(this.s, at.x, at.y, width, BUTTON, () => {
      if (this.s.locked || this.overlay.length) return;
      this.s.svc.sound.play(Tones.tap);
      this.s.pop(g);
      fn();
    }).setName(name);
  }

  /** Redraw every button (the color and size buttons show what is picked; the picked brush is lit). */
  private drawIcons(): void {
    const g = this.game;
    const color = PAINT_HEX[g.color];
    for (const [name, icon] of this.icons) {
      icon.clear();
      const lit = name === `brush-${g.brush}` && !g.stamp;
      if (name === 'color') roundBox(icon, 0, 0, COLOR_PANEL.w, BUTTON, Palette.white, Palette.ink, 24);
      else roundBox(icon, 0, 0, BUTTON, BUTTON, lit ? Palette.sun : Palette.cream, Palette.ink, 20);
      switch (name) {
        case 'brush-crayon':
          drawCrayon(icon, 0, 0, color);
          break;
        case 'brush-marker':
          icon.fillStyle(Palette.ink, 1).fillRoundedRect(-14, -34, 28, 46, 6);
          icon.fillStyle(color, 1).fillTriangle(-12, 12, 12, 12, 0, 34);
          icon.fillStyle(color, 1).fillRect(-14, -24, 28, 10);
          break;
        case 'brush-glitter':
          for (const [x, y, r] of [
            [-16, -14, 12],
            [16, 4, 15],
            [-8, 22, 8],
          ])
            drawStamp(icon, 'star', x, y, r * 2.4, Palette.gold);
          icon.fillStyle(color, 1).fillCircle(20, -22, 6).fillCircle(-24, 12, 5);
          break;
        case 'brush-eraser':
          icon.fillStyle(Palette.cheek, 1).fillRoundedRect(-30, -16, 60, 34, 8);
          icon.lineStyle(4, Palette.ink, 1).strokeRoundedRect(-30, -16, 60, 34, 8);
          icon.fillStyle(Palette.blue, 1).fillRect(-30, -16, 22, 34);
          break;
        case 'color': {
          // Left: a blob of the color in use. Right: a painter's palette, the way to change it.
          icon.fillStyle(color, 1).fillCircle(-52, 0, 34);
          icon.lineStyle(5, Palette.ink, 1).strokeCircle(-52, 0, 34);
          icon.fillStyle(Palette.white, 0.55).fillEllipse(-64, -13, 18, 11);
          icon.fillStyle(Palette.ink, 1).fillTriangle(-6, -9, -6, 9, 6, 0);
          icon.fillStyle(0xe2b27a, 1).fillEllipse(56, 2, 80, 62);
          icon.lineStyle(4, Palette.ink, 1).strokeEllipse(56, 2, 80, 62);
          icon.fillStyle(Palette.white, 1).fillCircle(72, 14, 7);
          icon.lineStyle(3, Palette.ink, 1).strokeCircle(72, 14, 7);
          const dabs: [number, number, PaintColor][] = [
            [30, 2, 'red'],
            [40, -15, 'yellow'],
            [59, -19, 'green'],
            [77, -9, 'blue'],
            [46, 19, 'purple'],
          ];
          for (const [x, y, c] of dabs) icon.fillStyle(PAINT_HEX[c], 1).fillCircle(x, y, 7);
          break;
        }
        case 'size':
          icon.fillStyle(Palette.ink, 1).fillCircle(0, 0, Math.max(5, g.size / 2 + 2));
          break;
        case 'stamps':
          if (g.stamp) roundBox(icon, 0, 0, BUTTON, BUTTON, Palette.sun, Palette.ink, 20);
          drawStamp(icon, g.stamp ?? 'star', 0, 0, 62, g.stamp ? color : Palette.sun);
          break;
        case 'undo':
          icon.lineStyle(8, Palette.ink, 1);
          icon.beginPath().arc(4, 4, 22, Math.PI * 1.1, Math.PI * 2.4, false).strokePath();
          icon.fillStyle(Palette.ink, 1).fillTriangle(-30, -14, -4, -6, -24, 12);
          break;
        case 'clear':
          // A fresh sheet with a sparkle.
          icon.fillStyle(Palette.white, 1).fillRect(-24, -32, 48, 64);
          icon.lineStyle(4, Palette.ink, 1).strokeRect(-24, -32, 48, 64);
          drawStamp(icon, 'star', 22, -26, 30, Palette.gold);
          break;
        case 'done':
          roundBox(icon, 0, 0, BUTTON, BUTTON, Palette.guide, Palette.ink, 20);
          icon.lineStyle(12, Palette.white, 1).strokePoints(
            [
              { x: -26, y: 2 },
              { x: -8, y: 22 },
              { x: 28, y: -20 },
            ],
            false,
          );
          break;
      }
    }
    markState('brush', g.stamp ? `stamp-${g.stamp}` : g.brush);
  }

  private pickBrush(b: Brush): void {
    this.game.pickBrush(b);
    this.drawIcons();
  }

  private nextSize(): void {
    const sizes = this.game.sizes;
    this.game.pickSize(sizes[(sizes.indexOf(this.game.size) + 1) % sizes.length]);
    markState('size', String(this.game.size));
    this.drawIcons();
  }

  /** A tray of pictures over the paper; tapping the backdrop closes it. */
  private openTray<T>(name: string, items: readonly T[], drawItem: (g: Phaser.GameObjects.Graphics, item: T) => void, pick: (item: T) => void): void {
    const s = this.s;
    const back = s.add.rectangle(PAPER.left, PAPER.top, PAPER_W, PAPER_H, Palette.ink, 0.35).setOrigin(0).setDepth(OVERLAY).setInteractive();
    back.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.closeOverlay());
    this.overlay.push(back);
    items.forEach((item, i) => {
      const at = swatchAt(i);
      const g = s.add.graphics({ x: at.x, y: at.y }).setDepth(OVERLAY + 1);
      roundBox(g, 0, 0, BUTTON, BUTTON, Palette.cream, Palette.ink, 20);
      drawItem(g, item);
      const z = tapZone(s, at.x, at.y, BUTTON, BUTTON, () => {
        s.svc.sound.play(Tones.tap);
        pick(item);
        this.closeOverlay();
        this.drawIcons();
      })
        .setName(`${name}-${String(item)}`)
        .setDepth(OVERLAY + 2);
      this.overlay.push(g, z);
    });
    this.markTarget();
  }

  private openColors(): void {
    this.s.say(line('calm.free-draw.colors'));
    this.openTray<PaintColor>(
      'swatch',
      PAINT_COLORS,
      (g, c) => {
        g.fillStyle(PAINT_HEX[c], 1).fillCircle(0, 0, 32);
        g.lineStyle(4, Palette.ink, 1).strokeCircle(0, 0, 32);
      },
      (c) => this.game.pickColor(c),
    );
  }

  private openStamps(): void {
    this.s.say(line('calm.free-draw.stamps'));
    this.openTray<Stamp>('stamp', STAMPS, (g, t) => drawStamp(g, t, 0, 0, 64, PAINT_HEX[this.game.color]), (t) => this.game.pickStamp(t));
  }

  private closeOverlay(): void {
    for (const o of this.overlay) o.destroy();
    this.overlay = [];
    if (this.game.asking) this.game.cancelClear();
    markState('overlay', '');
    this.markTarget();
  }

  private undo(): void {
    if (!this.game.undo()) return;
    this.redraw();
    this.markTarget();
  }

  /** "Are you sure?" with two pictures: your drawing (keep it) or a clean page (clear it). */
  private askClear(): void {
    if (!this.game.askClear()) return;
    const s = this.s;
    s.say(line('calm.free-draw.clear'));
    markState('overlay', 'clear');
    const back = s.add.rectangle(PAPER.left, PAPER.top, PAPER_W, PAPER_H, Palette.ink, 0.45).setOrigin(0).setDepth(OVERLAY).setInteractive();
    this.overlay.push(back);
    const keep = s.add.graphics({ x: CLEAR_NO.x, y: CLEAR_NO.y }).setDepth(OVERLAY + 1);
    roundBox(keep, 0, 0, CLEAR_BUTTON, CLEAR_BUTTON, Palette.white, Palette.ink, 20);
    // A small copy of the drawing.
    const thumb = s.add.graphics({ x: CLEAR_NO.x - (PAPER_W * 0.17) / 2, y: CLEAR_NO.y - (PAPER_H * 0.17) / 2 }).setDepth(OVERLAY + 1);
    thumb.setScale(0.17);
    for (const m of this.game.marks) drawMark(thumb, m);
    const fresh = s.add.graphics({ x: CLEAR_YES.x, y: CLEAR_YES.y }).setDepth(OVERLAY + 1);
    roundBox(fresh, 0, 0, CLEAR_BUTTON, CLEAR_BUTTON, Palette.white, Palette.ink, 20);
    drawStamp(fresh, 'star', 40, -40, 44, Palette.gold);
    const no = tapZone(s, CLEAR_NO.x, CLEAR_NO.y, CLEAR_BUTTON, CLEAR_BUTTON, () => {
      s.svc.sound.play(Tones.tap);
      this.closeOverlay();
    })
      .setName('clear-no')
      .setDepth(OVERLAY + 2);
    const yes = tapZone(s, CLEAR_YES.x, CLEAR_YES.y, CLEAR_BUTTON, CLEAR_BUTTON, () => {
      s.svc.sound.play(Tones.sparkle);
      this.game.confirmClear();
      this.saidFull = false;
      this.closeOverlay();
      this.redraw();
      s.say(line('calm.free-draw.cleared'));
    })
      .setName('clear-yes')
      .setDepth(OVERLAY + 2);
    this.overlay.push(keep, thumb, fresh, no, yes);
    this.markTarget();
  }

  private done(): void {
    const out = this.game.finish();
    if (out.verdict !== 'right') {
      this.s.say(line('calm.free-draw.empty'));
      return;
    }
    this.s.feedback(out, { say: line('calm.free-draw.empty'), show: () => undefined });
    this.s.locked = true;
    this.s.clearTarget();
    void savePicture(this.s, { name: 'drawing' }, this.game.snapshot(), () => this.s.finish(line('calm.free-draw.done')));
  }

  // Drawing ----------------------------------------------------------------

  private down(p: Phaser.Input.Pointer): void {
    if (this.s.locked || this.overlay.length) return;
    if (this.game.full) {
      this.sayFull();
      return;
    }
    const { kind, pressure } = pointerInfo(p);
    const pt = screenAt(p);
    const m = this.game.down(pt.x - PAPER.left, pt.y - PAPER.top, kind, pressure);
    if (!m) return;
    drawMark(this.ink, m);
    this.drawing = m.kind === 'stroke';
    markState('marks', String(this.game.marks.length));
    if (m.kind === 'stamp') this.s.svc.sound.play(Tones.tap);
    this.markTarget();
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.drawing || !p.isDown) return;
    const { kind, pressure } = pointerInfo(p);
    const pt = screenAt(p);
    const x = Phaser.Math.Clamp(pt.x - PAPER.left, 0, PAPER_W);
    const y = Phaser.Math.Clamp(pt.y - PAPER.top, 0, PAPER_H);
    if (!this.game.move(x, y, kind, pressure)) return;
    const m = this.game.marks[this.game.marks.length - 1];
    drawSegment(this.ink, m, m.points.length / 2 - 1);
  }

  private up(): void {
    if (!this.drawing) return;
    this.drawing = false;
    this.game.up();
    if (this.game.full) this.sayFull();
  }

  private sayFull(): void {
    if (this.saidFull) return;
    this.saidFull = true;
    this.s.say(line('calm.free-draw.full'));
  }

  private redraw(): void {
    this.ink.clear();
    for (const m of this.game.marks) drawMark(this.ink, m);
    markState('marks', String(this.game.marks.length));
  }

  private markTarget(): void {
    if (this.game.asking) return this.s.setTarget(CLEAR_NO.x, CLEAR_NO.y);
    if (this.overlay.length) {
      const at = swatchAt(0);
      return this.s.setTarget(at.x, at.y);
    }
    if (this.game.hasDrawing) return this.s.setTarget(DONE_AT.x, DONE_AT.y);
    this.s.setTarget((PAPER.left + PAPER.right) / 2, (PAPER.top + PAPER.bottom) / 2);
  }
}
