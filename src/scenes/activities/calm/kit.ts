import Phaser from 'phaser';
import { line } from '../../../content';
import { starPoints, type Shape } from '../../../core/activities/paint';
import type { PaintColor } from '../../../core/activities/calm/pages';
import type { PointerKind } from '../../../core/activities/calm/draw';
import type { PaintMark, Painting } from '../../../core/pictures';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene } from '../ActivityScene';
import { sayThenRun } from '../letters/kit';
import { COLOR } from '../shapes';

/*
 * What the Cloud Meadow views share: the crayon box's screen colors, drawing
 * paint-engine shapes and free-draw marks, reading a pointer (finger, mouse
 * or pen), and saving to My pictures (on this device only).
 */

/**
 * What drawing a mark needs: the game's own Graphics has it, and so does the pen that paints a drawing onto a
 * canvas for the easel (src/scenes/lantern/easelPicture.ts), so a drawing looks the same in both places.
 */
export interface Pen {
  fillStyle(color: number, alpha?: number): Pen;
  lineStyle(width: number, color: number, alpha?: number): Pen;
  lineBetween(x1: number, y1: number, x2: number, y2: number): Pen;
  fillCircle(x: number, y: number, r: number): Pen;
  strokeCircle(x: number, y: number, r: number): Pen;
  fillEllipse(x: number, y: number, w: number, h: number): Pen;
  strokeEllipse(x: number, y: number, w: number, h: number): Pen;
  fillRect(x: number, y: number, w: number, h: number): Pen;
  fillPoints(points: Phaser.Math.Vector2[], close?: boolean): Pen;
  strokePoints(points: Phaser.Math.Vector2[], close?: boolean): Pen;
}

/** Cloud Meadow's ten crayons on screen (pink is the only one the holiday crayons lack). */
export const PAINT_HEX: Record<PaintColor, number> = { ...COLOR, pink: Palette.cheek };

/** Screen color of a saved mark or fill (unknown names draw as ink, never crash). */
export function paintHex(c: string): number {
  return (PAINT_HEX as Record<string, number>)[c] ?? Palette.ink;
}

/** A paint-engine shape (page coordinates), filled and outlined in ink. */
export function drawShape(g: Phaser.GameObjects.Graphics, s: Shape, fill: number, edge = 5): void {
  g.fillStyle(fill, 1);
  g.lineStyle(edge, Palette.ink, 1);
  switch (s.kind) {
    case 'circle':
      g.fillCircle(s.cx, s.cy, s.r).strokeCircle(s.cx, s.cy, s.r);
      break;
    case 'rect':
      g.fillRect(s.x, s.y, s.w, s.h).strokeRect(s.x, s.y, s.w, s.h);
      break;
    case 'poly':
      drawPoly(g, s.points, true);
      break;
  }
}

/** A polygon from a flat x, y list; filled (with the current fill) and outlined. */
export function drawPoly(g: Pen, flat: readonly number[], fill: boolean, dx = 0, dy = 0): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(new Phaser.Math.Vector2(flat[i] + dx, flat[i + 1] + dy));
  if (fill) g.fillPoints(pts, true);
  g.strokePoints(pts, true);
}

/** One piece of a stroke, from point i-1 to point i (or a dot when i is 0). */
export function drawSegment(g: Pen, m: PaintMark, i: number): void {
  const p = m.points;
  const x = p[i * 2];
  const y = p[i * 2 + 1];
  const w = m.widths[Math.min(i, m.widths.length - 1)];
  const color = paintHex(m.color);
  g.lineStyle(w, color, 1);
  g.fillStyle(color, 1);
  if (i > 0) g.lineBetween(p[i * 2 - 2], p[i * 2 - 1], x, y);
  // Round ends and joins (Phaser lines are square).
  g.fillCircle(x, y, w / 2);
  if (m.tool === 'crayon' && i > 0) {
    // A crayon's waxy streak: a thin lighter line down the middle.
    g.lineStyle(Math.max(1, w / 5), Palette.white, 0.3).lineBetween(p[i * 2 - 2], p[i * 2 - 1], x, y);
  }
  if (m.tool === 'glitter' && i % 2 === 0) {
    // Sparkles along the line, placed by the point's number so a redraw looks the same.
    const ox = (((i * 37) % 11) - 5) * (w / 8);
    const oy = (((i * 53) % 13) - 6) * (w / 9);
    g.fillStyle(i % 4 === 0 ? Palette.white : Palette.star, 1).fillCircle(x + ox, y + oy, Math.max(2, w / 6));
  }
}

/** A stamp centred on (x, y), `size` across, in a crayon color. */
export function drawStamp(g: Pen, tool: string, x: number, y: number, size: number, color: number): void {
  const r = size / 2;
  g.fillStyle(color, 1);
  g.lineStyle(Math.max(2, size / 24), Palette.ink, 1);
  switch (tool) {
    case 'star':
      drawPoly(g, starPoints(x, y, r, r * 0.45), true);
      break;
    case 'heart': {
      const pts: number[] = [];
      for (let k = 0; k < 32; k++) {
        const t = (k / 32) * Math.PI * 2;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        pts.push(x + (hx * r) / 17, y - (hy * r) / 17 - r * 0.1);
      }
      drawPoly(g, pts, true);
      break;
    }
    case 'flower':
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const px = x + Math.cos(a) * r * 0.55;
        const py = y + Math.sin(a) * r * 0.55;
        g.fillCircle(px, py, r * 0.42).strokeCircle(px, py, r * 0.42);
      }
      g.fillStyle(Palette.sun, 1).fillCircle(x, y, r * 0.32).strokeCircle(x, y, r * 0.32);
      break;
    case 'sun':
      g.lineStyle(Math.max(3, size / 12), color, 1);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.lineBetween(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.lineStyle(Math.max(2, size / 24), Palette.ink, 1);
      g.fillCircle(x, y, r * 0.6).strokeCircle(x, y, r * 0.6);
      break;
    case 'cloud':
      for (const [dx, dy, k] of [
        [-0.45, 0.15, 0.4],
        [0.45, 0.15, 0.4],
        [0, -0.1, 0.52],
      ] as const)
        g.fillCircle(x + dx * r, y + dy * r, k * r).strokeCircle(x + dx * r, y + dy * r, k * r);
      g.fillRect(x - r * 0.45, y + r * 0.1, r * 0.9, r * 0.44);
      g.lineBetween(x - r * 0.45, y + r * 0.55, x + r * 0.45, y + r * 0.55);
      break;
    case 'fish':
    default:
      drawPoly(g, [x + r * 0.3, y, x + r, y - r * 0.55, x + r, y + r * 0.55], true);
      g.fillEllipse(x - r * 0.15, y, r * 1.4, r * 0.95).strokeEllipse(x - r * 0.15, y, r * 1.4, r * 0.95);
      g.fillStyle(Palette.ink, 1).fillCircle(x - r * 0.5, y - r * 0.1, Math.max(2, r * 0.1));
      break;
  }
}

/** A whole mark (a stroke or a stamp). */
export function drawMark(g: Pen, m: PaintMark): void {
  if (m.kind === 'stamp') {
    drawStamp(g, m.tool, m.points[0], m.points[1], m.widths[0], paintHex(m.color));
    return;
  }
  for (let i = 0; i < m.points.length / 2; i++) drawSegment(g, m, i);
}

/** Finger, mouse or pen, and how hard a pen presses (0 to 1). */
export function pointerInfo(p: Phaser.Input.Pointer): { kind: PointerKind; pressure: number } {
  const e = p.event as Partial<PointerEvent> | undefined;
  const type = e?.pointerType;
  const kind: PointerKind = type === 'pen' ? 'pen' : type === 'touch' || p.wasTouch ? 'touch' : 'mouse';
  const pressure = typeof e?.pressure === 'number' ? e.pressure : 0.5;
  return { kind, pressure };
}

/**
 * Keep a picture in My pictures (on this device only). A free drawing also hangs on the easel of the child who is
 * playing (Pictures.save). 'none': the device would not store it (private browsing, say), which is nothing to tell a child.
 */
async function keepPicture(s: ActivityScene, scene: Record<string, string | number>, paint: Painting): Promise<'saved' | 'full' | 'none'> {
  const { worldId, activityId } = s.launch;
  try {
    const { ok } = await s.svc.pictures.save(`${worldId}/${activityId}`, scene, [], paint, s.svc.progress.childId);
    if (s.scene.isActive()) markState('picture', ok ? 'saved' : 'full');
    return ok ? 'saved' : 'full';
  } catch {
    return 'none';
  }
}

/** A picture done with more to come: keep it, say whether it was saved, then run `then`. A full shelf saves nothing and says a grown-up can make room; play goes on. */
export async function savePicture(s: ActivityScene, scene: Record<string, string | number>, paint: Painting, then: () => void): Promise<void> {
  const kept = await keepPicture(s, scene, paint);
  if (!s.scene.isActive()) return;
  if (kept === 'none') then();
  else sayThenRun(s, [line(kept === 'saved' ? 'maker.saved' : 'maker.full')], then);
}

/**
 * The picture that ends the game: keep it and give the star at once. The child wants to see it on the map, so the end
 * is two sentences like any other game's, not three (t-158): the closing line says where her first picture went, and
 * praises the ones after it. A full shelf is always told.
 */
export async function finishPicture(s: ActivityScene, scene: Record<string, string | number>, paint: Painting, doneLine: string): Promise<void> {
  const first = !s.svc.progress.isDone(s.launch.worldId, s.launch.activityId);
  const kept = await keepPicture(s, scene, paint);
  if (!s.scene.isActive()) return;
  if (kept === 'full') s.finish(line('maker.full'));
  else s.finish(kept === 'saved' && first ? line('maker.saved') : doneLine);
}
