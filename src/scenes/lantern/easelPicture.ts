import Phaser from 'phaser';
import { line } from '../../content';
import { DRAWN, EASEL_ON_MAP, easelTransform } from '../../core/lantern/easel';
import type { PaintMark, Pictures } from '../../core/pictures';
import type { LinePlayer } from '../../core/lines';
import { markState } from '../../services';
import { drawSegment, drawStamp, paintHex, type Pen } from '../activities/calm/kit';
import { createCanvasTexture } from '../canvasTexture';
import { DPR } from '../hiDpi';

const TEXTURE = 'lantern.easel.drawing';
/** A large drawing goes up in parts: at most this long, and this many points, in one frame. */
const SLICE_MS = 5;
const SLICE_POINTS = 1500;
/** The clock is read once in this many points. */
const CLOCK_EVERY = 50;
/** How much of the drawing's width and height fades out at its edge, so a line that runs off the paper is not cut hard. */
const SOFT = { across: 0.012, down: 0.017 } as const;
/** The sheet is cream in the evening light: her colors take on a little of it. */
const SHEET_LIGHT = 'rgba(246, 226, 190, 0.1)';
/** The ink lets a little of the painted paper through, so it lies in the sheet and not on it. */
const INK = 0.93;
/** The outline of a page colored right up to its edge wavers by this much (px of her paper), as a hand's does. */
const WAVER = 7;
/** Nobody has spoken and nothing has been going on for this long (s) before the guide speaks about the picture. */
const QUIET = 1.2;

const css = (color: number, alpha: number): string => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`;

/** Draws marks onto a canvas as Phaser's Graphics draws them on the screen (src/scenes/activities/calm/kit.ts Pen). */
class CanvasPen implements Pen {
  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  /** The eraser takes the ink away: the painted sheet shows, not a white patch. */
  erase(on: boolean): void {
    this.ctx.globalCompositeOperation = on ? 'destination-out' : 'source-over';
  }

  fillStyle(color: number, alpha = 1): this {
    this.ctx.fillStyle = css(color, alpha);
    return this;
  }

  lineStyle(width: number, color: number, alpha = 1): this {
    this.ctx.lineWidth = width;
    this.ctx.strokeStyle = css(color, alpha);
    return this;
  }

  lineBetween(x1: number, y1: number, x2: number, y2: number): this {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
    return this;
  }

  fillCircle(x: number, y: number, r: number): this {
    return this.fillEllipse(x, y, r * 2, r * 2);
  }

  strokeCircle(x: number, y: number, r: number): this {
    return this.strokeEllipse(x, y, r * 2, r * 2);
  }

  fillEllipse(x: number, y: number, w: number, h: number): this {
    this.oval(x, y, w, h);
    this.ctx.fill();
    return this;
  }

  strokeEllipse(x: number, y: number, w: number, h: number): this {
    this.oval(x, y, w, h);
    this.ctx.stroke();
    return this;
  }

  fillRect(x: number, y: number, w: number, h: number): this {
    this.ctx.fillRect(x, y, w, h);
    return this;
  }

  fillPoints(points: Phaser.Math.Vector2[], close = false): this {
    this.path(points, close);
    this.ctx.fill();
    return this;
  }

  strokePoints(points: Phaser.Math.Vector2[], close = false): this {
    this.path(points, close);
    this.ctx.stroke();
    return this;
  }

  private oval(x: number, y: number, w: number, h: number): void {
    this.ctx.beginPath();
    this.ctx.ellipse(x, y, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
  }

  private path(points: Phaser.Math.Vector2[], close: boolean): void {
    this.ctx.beginPath();
    points.forEach((p, i) => (i ? this.ctx.lineTo(p.x, p.y) : this.ctx.moveTo(p.x, p.y)));
    if (close) this.ctx.closePath();
  }
}

/** Her whole paper with an edge that wavers a little and rounded corners: where the drawing shows. The same each time. */
function paperPath(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h } = DRAWN;
  const round = 16;
  const inset = (at: number): number => 2 + WAVER * (0.5 + 0.3 * Math.sin(at / 31) + 0.2 * Math.sin(at / 13 + 2));
  ctx.beginPath();
  let at = 0;
  const side = (length: number, place: (along: number, inside: number) => [number, number]): void => {
    for (let s = round; s <= length - round; s += 12, at += 12) ctx.lineTo(...place(s, inset(at)));
  };
  side(w, (s, i) => [s, i]);
  side(h, (s, i) => [w - i, s]);
  side(w, (s, i) => [w - s, h - i]);
  side(h, (s, i) => [i, h - s]);
  ctx.closePath();
}

export interface EaselDeps {
  scene: Phaser.Scene;
  pictures: Pictures;
  lines: LinePlayer;
  /** Whose map this is. */
  child: string;
  depth: number;
  /** Whether the easel's own tile is on the screen's map, fully faded in. */
  painted(): boolean;
  /** Whether the guide may speak up by himself: he stands still, and no card, sheet, ride or arrival is going on. */
  free(): boolean;
  /** Sound has been started by a first tap. */
  unlocked(): boolean;
  /** The guide shows that he means it, as he starts to speak. */
  onTell(): void;
}

/**
 * The child's last free drawing on the painted easel (ow-11). It is painted once, turned and skewed with the
 * sheet, into one picture the size it is shown at, and lies on the ground: under the guide, the round sign and
 * everything else that stands on the map. It goes up in parts, is let go with the easel's tile, and comes back
 * with it. With no drawing the painted blank sheet is all there is.
 */
export class EaselPicture {
  private img: Phaser.GameObjects.Image | null = null;
  private hangs: { id: string; told: boolean } | null = null;
  private job: { id: string; told: boolean; marks: PaintMark[]; mark: number; point: number; texture: Phaser.Textures.CanvasTexture; pen: CanvasPen } | null = null;
  /** The slot must be read (again): at the start, when it changed, and when the tile came back. */
  private stale = true;
  private reading = false;
  private gone = false;
  private quiet = 0;
  private marked = '';
  private readonly offChange: () => void;

  constructor(private readonly deps: EaselDeps) {
    this.offChange = deps.pictures.onSlotChange(() => (this.stale = true));
    this.mark('none');
  }

  update(dt: number): void {
    if (!this.deps.painted()) {
      if (this.img || this.job) this.letGo();
      this.stale = true;
      return;
    }
    if (this.stale && !this.reading) void this.read();
    if (this.job) this.paint();
    this.speakUp(dt);
  }

  destroy(): void {
    this.gone = true;
    this.offChange();
    this.letGo();
  }

  private async read(): Promise<void> {
    this.stale = false;
    this.reading = true;
    const last = await this.deps.pictures.last(this.deps.child);
    this.reading = false;
    // Changed or let go meanwhile: it is read again.
    if (this.gone || this.stale) return;
    const now = this.hangs ?? this.job;
    if (last && now?.id === last.id) return;
    this.letGo();
    if (last) this.start(last);
  }

  private start({ id, told, marks }: { id: string; told: boolean; marks: PaintMark[] }): void {
    const { box } = EASEL_ON_MAP;
    const res = this.res;
    const texture = createCanvasTexture(this.deps.scene, TEXTURE, Math.ceil(box.width * res), Math.ceil(box.height * res));
    if (!texture) return;
    const ctx = texture.getContext();
    ctx.save();
    ctx.setTransform(...easelTransform(res));
    this.job = { id, told, marks, mark: 0, point: 0, texture, pen: new CanvasPen(ctx) };
  }

  /** Picture px to a map px: as sharp as the screen, at most twice. */
  private get res(): number {
    return Math.min(2, DPR);
  }

  private paint(): void {
    const job = this.job!;
    const { pen, marks } = job;
    const until = performance.now() + SLICE_MS;
    for (let n = 1; job.mark < marks.length; n++) {
      const m = marks[job.mark]!;
      pen.erase(m.tool === 'eraser');
      if (m.kind === 'stamp') {
        drawStamp(pen, m.tool, m.points[0]!, m.points[1]!, m.widths[0]!, paintHex(m.color));
        job.point = m.points.length;
      } else drawSegment(pen, m, job.point++);
      if (job.point * 2 >= m.points.length) {
        job.mark++;
        job.point = 0;
      }
      if (n >= SLICE_POINTS || (n % CLOCK_EVERY === 0 && performance.now() > until)) return;
    }
    this.hang();
  }

  /** Every mark is drawn: soften the edge, warm the colors, and put it on the sheet. */
  private hang(): void {
    const { id, told, texture } = this.job!;
    const { scene, depth } = this.deps;
    this.job = null;
    const ctx = texture.getContext();
    const { width: w, height: h } = DRAWN;
    ctx.globalCompositeOperation = 'destination-in';
    for (const [x, y, soft] of [[w, 0, SOFT.across], [0, h, SOFT.down]] as const) {
      const fade = ctx.createLinearGradient(0, 0, x, y);
      fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      fade.addColorStop(soft, 'rgba(0, 0, 0, 1)');
      fade.addColorStop(1 - soft, 'rgba(0, 0, 0, 1)');
      fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fade;
      ctx.fillRect(-w, -h, w * 3, h * 3);
    }
    paperPath(ctx);
    ctx.fillStyle = `rgba(0, 0, 0, ${INK})`;
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = SHEET_LIGHT;
    ctx.fillRect(-w, -h, w * 3, h * 3);
    ctx.restore();
    texture.refresh();
    const { box, corners } = EASEL_ON_MAP;
    this.img = scene.add.image(box.x, box.y, TEXTURE).setOrigin(0).setScale(1 / this.res).setDepth(depth).setName('easel-drawing');
    this.hangs = { id, told };
    this.quiet = 0;
    this.mark(`${id}:${corners.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}`);
  }

  private letGo(): void {
    this.img?.destroy();
    this.img = null;
    this.hangs = null;
    this.job = null;
    const { textures } = this.deps.scene;
    if (textures.exists(TEXTURE)) textures.remove(TEXTURE);
    this.mark('none');
  }

  /** "Look, your picture!", once for each picture, when the child can see it and nobody is speaking. */
  private speakUp(dt: number): void {
    const { deps, hangs } = this;
    if (!hangs || hangs.told) return;
    const view = deps.scene.cameras.main.worldView;
    const seen = EASEL_ON_MAP.corners.every((c) => view.contains(c.x, c.y));
    this.quiet = seen && deps.unlocked() && deps.free() && !deps.lines.speaking ? this.quiet + dt : 0;
    if (this.quiet < QUIET) return;
    hangs.told = true;
    // With the sound off nothing is said, but the words show (captions), so the child is told all the same.
    deps.lines.say(line('lantern.here.easel'));
    deps.onTell();
    void deps.pictures.told(deps.child, hangs.id).catch(() => undefined);
  }

  private mark(state: string): void {
    if (state !== this.marked) markState('easel', (this.marked = state));
  }
}
