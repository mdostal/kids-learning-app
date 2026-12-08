import Phaser from 'phaser';
import { line } from '../../../content';
import { Jigsaw, JIGSAW_BOARD, JIGSAW_LEVELS, type JigsawPiece } from '../../../core/activities/calm/jigsaw';
import { PUZZLE_CROP, PUZZLE_PICTURES, puzzlePieces } from '../../../core/activities/calm/jigsawPictures';
import type { Piece } from '../../../core/activities/maker/board';
import { BACKDROPS, type Backdrop } from '../../../core/activities/maker/levels';
import { SEASONS, type Season } from '../../../core/activities/maker/season';
import { Palette } from '../../../core/palette';
import type { SavedPicture } from '../../../core/pictures';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { Points } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { makePiece } from '../maker/pieces';
import { drawPuzzleScene } from './puzzleScenes';
import {
  drawBackdrop,
  drawBlockHouseStage,
  drawRoomStage,
  drawSeasonTreeStage,
  drawTreeStage,
} from '../maker/stages';
import { screenAt } from '../../hiDpi';

type Draw = (g: Phaser.GameObjects.Graphics) => void;
/** What a puzzle is cut from: a scene and the pieces on it. */
interface Picture {
  /** A picture of the jigsaw's own by its id, or "mine". */
  id: string;
  draw: Draw;
  pieces: readonly Pick<Piece, 'kind' | 'x' | 'y' | 'scale' | 'angle'>[];
  /** The child's own picture, when it is one. */
  saved?: SavedPicture;
}

/** A saved picture's scene, by activity id, when the puzzle can redraw it (My pictures). */
function savedScene(p: SavedPicture): Draw | null {
  switch (p.activity.split('/')[1]) {
    case 'trim-the-tree':
      return drawTreeStage;
    case 'my-room':
      return drawRoomStage;
    case 'build-house':
      return (g) => drawBlockHouseStage(g, 'house');
    case 'season-tree':
      return SEASONS.includes(p.scene.season as Season) ? (g) => drawSeasonTreeStage(g, p.scene.season as Season) : null;
    case 'sticker-scene':
      return BACKDROPS.includes(p.scene.backdrop as Backdrop) ? (g) => drawBackdrop(g, p.scene.backdrop as Backdrop) : null;
    default:
      return null;
  }
}

const CROP = PUZZLE_CROP;
const DRAG_START = 14;
let textureCount = 0;

interface PieceView {
  piece: JigsawPiece;
  view: Phaser.GameObjects.Container;
}

/**
 * CA-10 Jigsaw (Cloud Meadow). The picture is drawn once into a texture and
 * cut into square pieces. Drag a piece to its place, or tap a piece and then
 * tap its place; it snaps in when close. L1, L2 show a faint picture to fill.
 */
export class JigsawView implements ActivityView {
  private readonly game: Jigsaw;
  private readonly points: Points;
  private readonly key = `jigsaw-${textureCount++}`;
  private readonly views: PieceView[] = [];
  private readonly ring: Phaser.GameObjects.Graphics;
  private selected: PieceView | null = null;
  private pressed: { pv: PieceView; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
  private ready = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new Jigsaw(s.mode, s.rng, JIGSAW_LEVELS[s.level]);
    this.points = new Points(s);
    this.ring = s.add.graphics().setDepth(40);
    s.setInstruction(line('calm.jigsaw.intro'));
    const b = JIGSAW_BOARD;
    s.add.graphics().fillStyle(Palette.woodDark, 1).fillRoundedRect(b.x - 14, b.y - 14, b.size + 28, b.size + 28, 18).fillStyle(Palette.cream, 1).fillRect(b.x, b.y, b.size, b.size);
    tapZone(s, b.x + b.size / 2, b.y + b.size / 2, b.size, b.size, (p) => this.tapBoard(p)).setDepth(2).setName('jigsaw-board');
    s.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    s.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      s.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
      s.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
      if (s.textures.exists(this.key)) s.textures.remove(this.key);
    });
    markState('jigsaw', 'loading');
    markState('jigsawPicture', 'none');
    void this.choose().then((pic) => {
      if (!s.scene.isActive()) return;
      this.build(pic);
    });
  }

  intro(): string[] {
    return [line('calm.jigsaw.intro')];
  }

  /** One of the jigsaw's own pictures, or (half the time, when there are any) one of the child's. */
  private async choose(): Promise<Picture> {
    const own = PUZZLE_PICTURES[Math.floor(this.s.rng() * PUZZLE_PICTURES.length)];
    const all = await this.s.svc.pictures.list().catch((): SavedPicture[] => []);
    const mine = all.filter((p) => savedScene(p) !== null && p.pieces.length > 0);
    if (mine.length && this.s.rng() < 0.5) {
      const saved = mine[Math.floor(this.s.rng() * mine.length)];
      return { id: 'mine', draw: savedScene(saved) as Draw, pieces: saved.pieces, saved };
    }
    return { id: own.id, draw: (g) => drawPuzzleScene(g, own.scene), pieces: puzzlePieces(own) };
  }

  /** Draw the picture into a texture with one frame per piece. */
  private paint(pic: Picture): void {
    const s = this.s;
    const size = JIGSAW_BOARD.size;
    const k = size / CROP.size;
    const tex = s.textures.addDynamicTexture(this.key, size, size);
    if (!tex) return;
    const g = s.make.graphics({}, false);
    pic.draw(g);
    g.setScale(k);
    tex.draw(g, -CROP.left * k, -CROP.top * k);
    g.destroy();
    for (const p of pic.pieces) {
      const c = makePiece(s, p.kind, 0, 0).setScale(p.scale * k).setAngle(p.angle);
      tex.draw(c, (p.x - CROP.left) * k, (p.y - CROP.top) * k);
      c.destroy();
    }
    const cell = this.game.cell;
    for (let id = 0; id < this.game.grid * this.game.grid; id++) {
      tex.add(`p${id}`, 0, (id % this.game.grid) * cell, Math.floor(id / this.game.grid) * cell, cell, cell);
    }
  }

  private build(pic: Picture): void {
    const s = this.s;
    const b = JIGSAW_BOARD;
    this.paint(pic);
    if (this.game.level.outline) {
      s.add.image(b.x, b.y, this.key).setOrigin(0).setAlpha(0.28).setDepth(1);
    }
    const lines = s.add.graphics().setDepth(1).lineStyle(3, Palette.woodDark, 0.5);
    for (let i = 1; i < this.game.grid; i++) {
      lines.lineBetween(b.x + i * this.game.cell, b.y, b.x + i * this.game.cell, b.y + b.size);
      lines.lineBetween(b.x, b.y + i * this.game.cell, b.x + b.size, b.y + i * this.game.cell);
    }
    const cell = this.game.cell;
    for (const piece of this.game.pieces) {
      const img = s.add.image(0, 0, this.key, `p${piece.id}`);
      const edge = s.add.graphics().lineStyle(4, Palette.ink, 0.8).strokeRect(-cell / 2, -cell / 2, cell, cell);
      const view = s.add.container(piece.x, piece.y, [img, edge]).setSize(cell, cell).setDepth(10).setScale(this.game.looseScale).setName(`jigsaw-piece-${piece.id}`);
      const pv = { piece, view };
      view.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.press(pv, p));
      this.views.push(pv);
    }
    this.ready = true;
    markState('jigsaw', pic.saved ? 'mine' : 'world');
    markState('jigsawPicture', pic.id);
    if (pic.saved) s.say(line('calm.jigsaw.mine'));
    this.aim();
  }

  private press(pv: PieceView, p: Phaser.Input.Pointer): void {
    if (this.s.locked || !this.ready || pv.piece.placed) return;
    const pt = screenAt(p);
    this.pressed = { pv, x: pt.x, y: pt.y, dx: pv.view.x - pt.x, dy: pv.view.y - pt.y, moved: false };
    pv.view.setDepth(30);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const d = this.pressed;
    if (!d || !p.isDown) return;
    const pt = screenAt(p);
    if (!d.moved && Phaser.Math.Distance.Between(pt.x, pt.y, d.x, d.y) < DRAG_START) return;
    d.moved = true;
    d.pv.view.setPosition(pt.x + d.dx, pt.y + d.dy);
    this.ring.clear();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.pressed;
    if (!d) return;
    this.pressed = null;
    d.pv.view.setDepth(10);
    if (!d.moved) {
      // A tap picks the piece up; the next tap on the board puts it down.
      this.selected = this.selected === d.pv ? null : d.pv;
      this.drawRing();
      this.aim();
      return;
    }
    this.selected = null;
    const pt = screenAt(p);
    this.drop(d.pv, pt.x + d.dx, pt.y + d.dy);
  }

  private tapBoard(p: Phaser.Input.Pointer): void {
    const pv = this.selected;
    if (!pv || this.s.locked || this.pressed) return;
    this.selected = null;
    const pt = screenAt(p);
    this.drop(pv, pt.x, pt.y);
  }

  private drop(pv: PieceView, x: number, y: number): void {
    const game = this.game;
    const out = game.drop(pv.piece.id, x, y);
    const calm = isCalm(this.s);
    this.s.feedback(out, {
      say: line('calm.jigsaw.again'),
      show: () => {
        const h = game.home(pv.piece.id);
        this.s.glow(h.x, h.y, game.cell / 2);
      },
    });
    const to = { x: pv.piece.x, y: pv.piece.y };
    // Full size once placed (set at once, so the pop below starts from it).
    pv.view.setScale(pv.piece.placed ? 1 : this.game.looseScale);
    if (calm) pv.view.setPosition(to.x, to.y);
    else this.s.tweens.add({ targets: pv.view, x: to.x, y: to.y, duration: 160, ease: 'Sine.easeOut' });
    if (out.verdict === 'right') {
      pv.view.disableInteractive().setDepth(5);
      this.points.set(game.points);
      if (!calm) this.s.pop(pv.view);
    }
    this.drawRing();
    markState('placed', game.pieces.length - game.left.length);
    if (out.done) {
      this.s.finish(line('calm.jigsaw.done'));
      return;
    }
    this.aim();
  }

  private drawRing(): void {
    this.ring.clear();
    const v = this.selected?.view;
    if (!v) return;
    const half = (this.game.cell * v.scale) / 2 + 8;
    this.ring.lineStyle(8, Palette.sun, 1).strokeRect(v.x - half, v.y - half, half * 2, half * 2);
  }

  /** For the e2e tests: a loose piece, or the picked-up piece's place. */
  private aim(): void {
    if (this.game.done) return;
    if (this.selected) {
      const h = this.game.home(this.selected.piece.id);
      this.s.setTarget(h.x, h.y);
      return;
    }
    const next = this.views.find((v) => !v.piece.placed);
    if (next) this.s.setTarget(next.piece.x, next.piece.y);
  }
}
