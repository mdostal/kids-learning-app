import Phaser from 'phaser';
import { line } from '../../../content';
import { Jigsaw, JIGSAW_BOARD, JIGSAW_FRAME, JIGSAW_LEVELS, JIGSAW_PEEK, type JigsawPiece } from '../../../core/activities/calm/jigsaw';
import { PUZZLE_PICTURES, puzzlePieces } from '../../../core/activities/calm/jigsawPictures';
import { GAME_HEIGHT, GAME_WIDTH } from '../../../core/layout';
import { BACKDROPS, type Backdrop } from '../../../core/activities/maker/levels';
import { SEASONS, type Season } from '../../../core/activities/maker/season';
import { FOCUS } from '../../../core/mirrorLayout';
import { reducedMotion } from '../../../core/motion';
import { Palette } from '../../../core/palette';
import type { SavedPicture } from '../../../core/pictures';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { mirror } from '../../../ui/a11yMirrors';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { Points } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { cutArt, dropArt, paintPicture, pieceFrame, type JigsawArt, type PuzzleSource } from './jigsawArt';
import { drawPuzzleScene } from './puzzleScenes';
import {
  drawBackdrop,
  drawBlockHouseStage,
  drawRoomStage,
  drawSeasonTreeStage,
  drawTreeStage,
} from '../maker/stages';
import { DPR, screenAt } from '../../hiDpi';

type Draw = (g: Phaser.GameObjects.Graphics) => void;
/** What a puzzle is cut from: a scene and the pieces on it. */
interface Picture extends PuzzleSource {
  /** A picture of the jigsaw's own by its id, or "mine". */
  id: string;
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

const DRAG_START = 14;
/** A finger may land this far outside a piece's outline and still pick it up (screen px). */
const FINGER = 6;
/** A piece in the hand casts its shadow a little further down. */
const LIFT = 4;
let textureCount = 0;

interface PieceView {
  piece: JigsawPiece;
  /** The piece itself: its part of the picture, cut to its outline. */
  view: Phaser.GameObjects.Container;
  /** Its soft shadow and a dark rim, under every loose piece so its shape reads against the panel; gone once it is placed. */
  under: Phaser.GameObjects.Image;
}

/**
 * CA-10 Jigsaw (Cloud Meadow). The picture is drawn once into a texture and cut into real jigsaw
 * pieces when the puzzle opens (jigsawArt.ts): knobs and hollows inside, flat sides on the border.
 * Drag a piece to its place, or tap a piece and then tap its place; it snaps in when close. The
 * board shows the cut as faint lines, and on L1 and L2 a faint picture to fill. The small framed
 * picture in the bar shows the finished picture for a moment, as often as she likes.
 */
export class JigsawView implements ActivityView {
  private readonly game: Jigsaw;
  private readonly points: Points;
  private readonly key = `jigsaw-${textureCount++}`;
  private readonly views: PieceView[] = [];
  private readonly ring: Phaser.GameObjects.Graphics;
  private selected: PieceView | null = null;
  private pressed: { pv: PieceView; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
  private art: JigsawArt | null = null;
  /** The finished picture while it is up, with the catcher that takes the next tap. */
  private peeking: { things: Phaser.GameObjects.GameObject[]; timer: Phaser.Time.TimerEvent } | null = null;
  private ready = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new Jigsaw(s.mode, s.rng, JIGSAW_LEVELS[s.level]);
    this.points = new Points(s);
    // Between a loose piece's shadow (9) and the piece (10): the ring shows round its outline.
    this.ring = s.add.graphics().setDepth(9.5);
    s.setInstruction(line('calm.jigsaw.intro'));
    const b = JIGSAW_BOARD;
    const f = JIGSAW_FRAME;
    s.add.graphics().fillStyle(Palette.woodDark, 1).fillRoundedRect(b.x - f, b.y - f, b.size + 2 * f, b.size + 2 * f, 18).fillStyle(Palette.cream, 1).fillRect(b.x, b.y, b.size, b.size);
    tapZone(s, b.x + b.size / 2, b.y + b.size / 2, b.size, b.size, (p) => this.tapBoard(p)).setDepth(2).setName('jigsaw-board');
    s.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    s.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      s.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
      s.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
      dropArt(s, this.key);
    });
    markState('jigsaw', 'loading');
    markState('jigsawPicture', 'none');
    markState('jigsawPeek', 'closed');
    markState('placed', 0);
    void this.choose().then((pic) => {
      if (!s.scene.isActive()) return;
      this.build(pic);
    });
  }

  intro(): string[] {
    return [line('calm.jigsaw.intro')];
  }

  /** Calm (the grown-ups' switch) or a device that asks for reduced motion: things are put, not moved, and nothing bounces. */
  private get still(): boolean {
    return reducedMotion(isCalm(this.s));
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

  /** Draw the picture once, at the screen's own resolution, and cut it; the pieces come when the cut is done. */
  private build(pic: Picture): void {
    const s = this.s;
    if (!paintPicture(s, this.key, JIGSAW_BOARD.size, DPR, pic)) return;
    cutArt(s, this.key, this.game.cut, DPR, this.game.level.outline, (art) => {
      // No art: the panel was closed while the picture was being read (its textures went with it).
      if (art) this.show(pic, art);
    });
  }

  private show(pic: Picture, art: JigsawArt): void {
    const s = this.s;
    const b = JIGSAW_BOARD;
    const { cut, cell, looseScale: k } = this.game;
    this.art = art;
    s.add.image(b.x, b.y, art.board).setOrigin(0).setScale(1 / art.res).setDepth(1).setName('jigsaw-board-picture');
    for (const piece of this.game.pieces) {
      const frame = pieceFrame(piece.id);
      const under = s.add.image(piece.x, piece.y, art.under, frame).setScale(k / art.res).setDepth(9).setName(`jigsaw-under-${piece.id}`);
      const face = s.add.image(0, 0, art.face, frame).setScale(1 / art.res);
      const view = s.add.container(piece.x, piece.y, [face]).setSize(cell, cell).setDepth(10).setScale(k).setName(`jigsaw-piece-${piece.id}`);
      const pv = { piece, view, under };
      // Picked up anywhere on its shape, knobs included (and not through a hollow). The hit area is the
      // box round the shape, for the tools that read boxes; Phaser hands the callback the point from the
      // container's top left corner, the rules want it from the middle.
      const box = cut.box(piece.id);
      view
        .setInteractive({
          hitArea: new Phaser.Geom.Rectangle(box.left + cell / 2, box.top + cell / 2, box.right - box.left, box.bottom - box.top),
          hitAreaCallback: (_area: Phaser.Geom.Rectangle, x: number, y: number) => cut.covers(piece.id, x - cell / 2, y - cell / 2, FINGER / view.scaleX),
          useHandCursor: true,
        })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.press(pv, p));
      this.views.push(pv);
    }
    this.addPeek(art);
    this.ready = true;
    markState('jigsaw', pic.saved ? 'mine' : 'world');
    markState('jigsawPicture', pic.id);
    if (pic.saved) s.say(line('calm.jigsaw.mine'));
    this.aim();
  }

  /** The button with the finished picture on it, small, in a frame: no reading needed. */
  private addPeek(art: JigsawArt): void {
    const s = this.s;
    const at = JIGSAW_PEEK;
    const half = at.size / 2;
    const g = s.add.graphics().setDepth(3).setName('jigsaw-peek-frame');
    g.fillStyle(Palette.wood, 1).fillRoundedRect(at.x - half, at.y - half, at.size, at.size, 18);
    g.fillStyle(Palette.sun, 1).fillRoundedRect(at.x - half + 5, at.y - half + 5, at.size - 10, at.size - 10, 13);
    const inner = at.size - 24;
    g.fillStyle(Palette.ink, 1).fillRect(at.x - inner / 2 - 2, at.y - inner / 2 - 2, inner + 4, inner + 4);
    s.add.image(at.x, at.y, art.picture, '__BASE').setDisplaySize(inner, inner).setDepth(4).setName('jigsaw-peek-picture');
    const zone = s.add.zone(at.x, at.y, at.size, at.size).setDepth(5).setName('jigsaw-peek').setInteractive({ useHandCursor: true });
    // It opens on the press, so a finger that rests on the button has the picture already; the lift does nothing.
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.peek());
    mirror(s, zone, {
      label: 'See the finished picture',
      order: FOCUS.sheet + 4,
      pressed: () => this.peeking !== null,
      activate: () => (this.peeking ? this.endPeek() : this.peek()),
    });
  }

  /**
   * Show the whole finished picture, large, over the board. It goes at the next tap anywhere in the
   * panel (that tap does nothing else) or by itself after about four seconds. Looking costs nothing
   * and is never a wrong try: nothing in the puzzle changes.
   */
  private peek(): void {
    const s = this.s;
    if (!this.art || !this.ready || this.peeking || this.pressed || s.locked || this.game.done) return;
    s.svc.sound.play(Tones.tap);
    const b = JIGSAW_BOARD;
    const f = JIGSAW_FRAME;
    const frame = s.add.graphics();
    // The button's own frame, big: the same wood and yellow, so it reads as the button's picture.
    frame.fillStyle(Palette.wood, 1).fillRoundedRect(-b.size / 2 - f - 6, -b.size / 2 - f - 6, b.size + 2 * f + 12, b.size + 2 * f + 12, 24);
    frame.fillStyle(Palette.sun, 1).fillRoundedRect(-b.size / 2 - f, -b.size / 2 - f, b.size + 2 * f, b.size + 2 * f, 18);
    frame.fillStyle(Palette.ink, 1).fillRect(-b.size / 2 - 3, -b.size / 2 - 3, b.size + 6, b.size + 6);
    const picture = s.add.image(0, 0, this.art.picture, '__BASE').setDisplaySize(b.size, b.size);
    const big = s.add.container(b.x + b.size / 2, b.y + b.size / 2, [frame, picture]).setDepth(61).setName('jigsaw-peek-big');
    // The next tap anywhere only puts the picture away: this takes it before a piece or a button can.
    const catcher = s.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT).setDepth(62).setName('jigsaw-peek-close').setInteractive();
    catcher.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.endPeek());
    this.peeking = { things: [big, catcher], timer: s.time.delayedCall(JIGSAW_PEEK.ms, () => this.endPeek()) };
    if (!this.still) {
      big.setAlpha(0);
      s.tweens.add({ targets: big, alpha: 1, duration: 140, ease: 'Sine.easeOut' });
    }
    markState('jigsawPeek', 'open');
  }

  private endPeek(): void {
    const up = this.peeking;
    if (!up) return;
    this.peeking = null;
    up.timer.remove();
    for (const thing of up.things) {
      this.s.tweens.killTweensOf(thing);
      thing.destroy();
    }
    markState('jigsawPeek', 'closed');
  }

  /** Put a piece and its shadow at a place; `lifted` is a piece in the hand. */
  private put(pv: PieceView, x: number, y: number, lifted = false): void {
    pv.view.setPosition(x, y);
    pv.under.setPosition(x, y + (lifted ? LIFT : 0));
  }

  private size(pv: PieceView, scale: number): void {
    pv.view.setScale(scale);
    pv.under.setScale(scale / (this.art?.res ?? 1));
  }

  private press(pv: PieceView, p: Phaser.Input.Pointer): void {
    if (this.s.locked || !this.ready || pv.piece.placed) return;
    const pt = screenAt(p);
    this.pressed = { pv, x: pt.x, y: pt.y, dx: pv.view.x - pt.x, dy: pv.view.y - pt.y, moved: false };
    pv.view.setDepth(30);
    pv.under.setDepth(29);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const d = this.pressed;
    if (!d || !p.isDown) return;
    const pt = screenAt(p);
    if (!d.moved) {
      if (Phaser.Math.Distance.Between(pt.x, pt.y, d.x, d.y) < DRAG_START) return;
      d.moved = true;
      // In the hand a piece is the size of its place, so its shape can be held against the lines on
      // the board. The spot under the finger stays under the finger.
      const grow = 1 / d.pv.view.scaleX;
      d.dx *= grow;
      d.dy *= grow;
      this.size(d.pv, 1);
    }
    this.put(d.pv, pt.x + d.dx, pt.y + d.dy, true);
    this.ring.clear();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.pressed;
    if (!d) return;
    this.pressed = null;
    d.pv.view.setDepth(10);
    d.pv.under.setDepth(9);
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
    const calm = this.still;
    this.s.feedback(out, {
      say: line('calm.jigsaw.again'),
      show: () => {
        // Its place glows, in the piece's own shape.
        const h = game.home(pv.piece.id);
        this.s.glow(h.x, h.y, game.cell / 2, game.cut.outline(pv.piece.id));
      },
    });
    const to = { x: pv.piece.x, y: pv.piece.y };
    // Full size once placed (set at once, so the pop below starts from it); a loose piece is smaller again.
    this.size(pv, pv.piece.placed ? 1 : this.game.looseScale);
    if (pv.piece.placed) pv.under.setVisible(false);
    if (calm) this.put(pv, to.x, to.y);
    else {
      pv.under.setY(pv.view.y);
      this.s.tweens.add({ targets: [pv.view, pv.under], x: to.x, y: to.y, duration: 160, ease: 'Sine.easeOut' });
    }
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

  /** A yellow ring round the picked-up piece, in its own shape. */
  private drawRing(): void {
    this.ring.clear();
    const pv = this.selected;
    if (!pv) return;
    const k = pv.view.scaleX;
    this.ring.setPosition(pv.view.x, pv.view.y).setScale(k);
    this.ring.lineStyle(22 / k, Palette.sun, 1).strokePoints(this.game.cut.outline(pv.piece.id), true, true);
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
