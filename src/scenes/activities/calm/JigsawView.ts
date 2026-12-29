import Phaser from 'phaser';
import { line } from '../../../content';
import {
  Jigsaw,
  JIGSAW_BOARD,
  JIGSAW_FRAME,
  JIGSAW_LEVELS,
  JIGSAW_PEEK,
  JIGSAW_REST,
  LOOSE_AREA,
  peekPressCloses,
  peekTimeUp,
  type JigsawPiece,
} from '../../../core/activities/calm/jigsaw';
import { PUZZLE_PICTURES, puzzlePieces } from '../../../core/activities/calm/jigsawPictures';
import { GAME_HEIGHT, GAME_WIDTH } from '../../../core/layout';
import type { Outcome } from '../../../core/activities/rules';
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
import { playSurface } from '../cueMarks';
import { knownPiece } from '../maker/pieces';
import { Points } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { dropArt, makeJigsawArt, pieceFrame, type JigsawArt, type PuzzleSource } from './jigsawArt';
import { drawPuzzleScene } from './puzzleScenes';
import {
  drawBackdrop,
  drawBlockHouseStage,
  drawRoomStage,
  drawSeasonTreeStage,
  drawTreeStage,
} from '../maker/stages';
import { DPR, screenAt } from '../../hiDpi';
import { thereAndBack } from '../../steady';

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
/** The sheet under the finished picture's taps: above the listening shield (90), so a tap puts the picture away whoever is talking. */
const CATCHER_DEPTH = 92;
/** How long the steady ring round the picture button shows, where nothing may wiggle. */
const HINT_RING_MS = 1200;
let textureCount = 0;

interface PieceView {
  piece: JigsawPiece;
  /** The piece itself: its part of the picture, cut to its outline. */
  view: Phaser.GameObjects.Container;
  /** Its soft shadow and a dark rim, under every loose piece so its shape reads against the panel; gone once it is placed. */
  under: Phaser.GameObjects.Image;
}

/** The lifts and cancels of the page, heard on the window: no scene above the game can take one of these away. */
const LIFTS = ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'mouseup'] as const;

/** Whether a pointer is still in the press it began at `downTime` (a pointer is used again for the next finger). */
const stillDown = (pointer: Phaser.Input.Pointer, downTime: number): boolean => pointer.isDown && pointer.downTime === downTime;

/** A piece under a finger: it belongs to the pointer that pressed it, and to no other. */
interface Press {
  pv: PieceView;
  /** The pointer that picked it up. */
  pointer: Phaser.Input.Pointer;
  /** When that pointer went down: the press it is held by. */
  downTime: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  moved: boolean;
  /** This press also put the finished picture away: a tap that ends it picks the piece, and never un-picks it. */
  fromPeek: boolean;
}

/** The finished picture while it is up. */
interface Peek {
  things: Phaser.GameObjects.GameObject[];
  /** The scene's clock when it opened. */
  openedAt: number;
  /** The pointer that opened it, while that finger is still down; null once it lifted (or a keyboard opened it). */
  opener: Phaser.Input.Pointer | null;
  /** When the opener went down. */
  openerDown: number;
  /** Its time is up: it goes as soon as the opening finger lifts. */
  due: boolean;
  timer: Phaser.Time.TimerEvent;
}

/**
 * CA-10 Jigsaw (Cloud Meadow). The picture is drawn once into a texture and cut into real jigsaw
 * pieces when the puzzle opens (jigsawArt.ts): knobs and hollows inside, flat sides on the border.
 * Drag a piece to its place, or tap a piece and then tap its place; it snaps in when close. The
 * board shows the cut as faint lines, and on L1 and L2 a faint picture to fill. The small framed
 * picture in the bar shows the finished picture for a moment, as often as she likes.
 *
 * Fingers: a piece belongs to the pointer that picked it up. Another finger's moves and lifts never
 * move, drop, place or un-pick it, and one piece is in the air at a time. A piece is never left
 * hanging: the view lets go of it as soon as its finger is no longer down, whoever took the lift
 * (the corner buttons' scene, the "how to play" card), and judges it where it is (`watch`).
 *
 * A press the game ignores on purpose still answers with the guide's soft bob (the scene's
 * `ignoredPress`, the one the listening sheet gives): another piece or the picture button while a
 * piece is held, the board with a piece picked while a finger rests on another, and any press in
 * the finished picture's first moment that does not put it away.
 */
export class JigsawView implements ActivityView {
  private readonly game: Jigsaw;
  private readonly points: Points;
  private readonly key = `jigsaw-${textureCount++}`;
  private readonly views: PieceView[] = [];
  private readonly ring: Phaser.GameObjects.Graphics;
  private selected: PieceView | null = null;
  private pressed: Press | null = null;
  private art: JigsawArt | null = null;
  private peeking: Peek | null = null;
  /** The picture button's look (its frame and small picture), which gives the hint that it is a button. */
  private peekLook: Phaser.GameObjects.Container | null = null;
  /** Wrong tries a piece has had, for the hint after the second. */
  private readonly misses = new Map<number, number>();
  private hints = 0;
  private ready = false;
  /** One of the game's own pictures, for when a picture of hers cannot be painted. */
  private spare: Picture | null = null;
  private readonly onLift = (): void => this.watch();
  /**
   * The panel closed or began again. The scene object lives on and is active again after a restart,
   * so a view asks this, never the scene, before it builds anything late (the picture is cut a
   * moment after the puzzle opens).
   */
  private dead = false;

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
    // Pieces are dragged anywhere between the board and where they lie: the listening cue hangs one
    // curtain over that whole surface, not one on every piece. The picture button is in the bar row, kept free.
    const top = Math.min(b.y - f, LOOSE_AREA.top);
    playSurface(s, { x: (b.x - f + LOOSE_AREA.right) / 2, y: (top + LOOSE_AREA.bottom) / 2, w: LOOSE_AREA.right - (b.x - f), h: LOOSE_AREA.bottom - top });
    const E = Phaser.Input.Events;
    s.input.on(E.POINTER_DOWN, this.onDown, this);
    s.input.on(E.POINTER_MOVE, this.onMove, this);
    s.input.on(E.POINTER_UP, this.onUp, this);
    s.input.on(E.POINTER_UP_OUTSIDE, this.onUp, this);
    for (const lift of LIFTS) window.addEventListener(lift, this.onLift);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dead = true;
      for (const lift of LIFTS) window.removeEventListener(lift, this.onLift);
      s.input.off(E.POINTER_DOWN, this.onDown, this);
      s.input.off(E.POINTER_MOVE, this.onMove, this);
      s.input.off(E.POINTER_UP, this.onUp, this);
      s.input.off(E.POINTER_UP_OUTSIDE, this.onUp, this);
      // The scene removes its own things; only the clock and the textures are this view's to end.
      this.peeking?.timer.remove();
      this.peeking = null;
      dropArt(s, this.key);
    });
    markState('jigsaw', 'loading');
    markState('jigsawPicture', 'none');
    markState('jigsawPeek', 'closed');
    markState('jigsawPeekHint', 0);
    markState('placed', 0);
    void this.choose().then((pic) => {
      if (!this.dead) this.build(pic);
    });
  }

  intro(): string[] {
    return [line('calm.jigsaw.intro')];
  }

  /** Calm (the grown-ups' switch) or a device that asks for reduced motion: things are put, not moved, and nothing bounces. */
  private get still(): boolean {
    return reducedMotion(isCalm(this.s));
  }

  /** Every frame: a piece or the picture whose finger is gone is let go, whoever took the lift. */
  update(): void {
    this.watch();
  }

  /**
   * One of the jigsaw's own pictures, or (half the time, when there are any) one of the child's.
   * A thing in her picture of a kind this build has no drawing for (a sticker or a shape renamed or
   * removed since she made it) is left out and the rest is painted; a console warning names the kind.
   */
  private async choose(): Promise<Picture> {
    const s = this.s;
    const made = PUZZLE_PICTURES[Math.floor(s.rng() * PUZZLE_PICTURES.length)];
    const own: Picture = { id: made.id, draw: (g) => drawPuzzleScene(g, made.scene), pieces: puzzlePieces(made) };
    const all = await s.svc.pictures.list().catch((): SavedPicture[] => []);
    const known = (kind: string): boolean => knownPiece(s, kind);
    const mine = all.filter((p) => savedScene(p) !== null && p.pieces.some((piece) => known(piece.kind)));
    if (!mine.length || s.rng() >= 0.5) return own;
    const saved = mine[Math.floor(s.rng() * mine.length)];
    const unknown = [...new Set(saved.pieces.filter((piece) => !known(piece.kind)).map((piece) => piece.kind))];
    if (unknown.length) console.warn(`Jigsaw: a saved picture has ${unknown.map((kind) => `"${kind}"`).join(', ')}, which this build cannot draw. Left out; the rest is painted.`);
    this.spare = own;
    return { id: 'mine', draw: savedScene(saved) as Draw, pieces: saved.pieces.filter((piece) => known(piece.kind)), saved };
  }

  /**
   * Draw the picture once, at the screen's own resolution, and cut it; the pieces come when the cut
   * is done. A picture of hers that cannot be painted (any error): one of the game's own takes its
   * place, with a console warning that names the error. No picture at all (the read-back was empty
   * twice: the GPU's context is lost): the game ends as one that cannot load, never a board that
   * waits for ever. That is the only way to "cannot load" for her; an error in painting one of the
   * game's own pictures is a fault in the build, which nothing can stand in for, and ends the same
   * way with its own warning.
   */
  private build(pic: Picture): void {
    const s = this.s;
    makeJigsawArt(s, { key: this.key, pic, cut: this.game.cut, res: DPR, faint: this.game.level.outline, alive: () => !this.dead }, (art, error) => {
      if (this.dead) return;
      if (art) return this.show(pic, art);
      const spare = this.spare;
      this.spare = null;
      if (error !== undefined) {
        const why = error instanceof Error ? error.message : String(error);
        if (pic.saved && spare) {
          console.warn(`Jigsaw: a saved picture could not be painted (${why}). One of the game's own pictures is used.`);
          return this.build(spare);
        }
        console.warn(`Jigsaw: the picture "${pic.id}" could not be painted (${why}).`);
      }
      s.cannotLoad();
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
      // container's top left corner, the rules want it from the middle. Never in the bar row: a press
      // on a bar button always goes to the button.
      const box = cut.box(piece.id);
      view
        .setInteractive({
          hitArea: new Phaser.Geom.Rectangle(box.left + cell / 2, box.top + cell / 2, box.right - box.left, box.bottom - box.top),
          hitAreaCallback: (_area: Phaser.Geom.Rectangle, x: number, y: number) =>
            view.y + (y - cell / 2) * view.scaleY >= JIGSAW_REST.top && cut.covers(piece.id, x - cell / 2, y - cell / 2, FINGER / view.scaleX),
          useHandCursor: true,
        })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.press(pv, p));
      this.views.push(pv);
    }
    this.addPeek(art);
    this.ready = true;
    markState('jigsaw', pic.saved ? 'mine' : 'world');
    markState('jigsawPicture', pic.id);
    // Another with every puzzle built: the tests wait for this one, not for the last puzzle's marks.
    markState('jigsawKey', this.key);
    if (pic.saved) s.say(line('calm.jigsaw.mine'));
    this.aim();
    this.afterOpening();
  }

  /** The button with the finished picture on it, small, in a frame: no reading needed. */
  private addPeek(art: JigsawArt): void {
    const s = this.s;
    const at = JIGSAW_PEEK;
    const half = at.size / 2;
    const g = s.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(-half, -half, at.size, at.size, 18);
    g.fillStyle(Palette.sun, 1).fillRoundedRect(-half + 5, -half + 5, at.size - 10, at.size - 10, 13);
    const inner = at.size - 24;
    g.fillStyle(Palette.ink, 1).fillRect(-inner / 2 - 2, -inner / 2 - 2, inner + 4, inner + 4);
    const small = s.add.image(0, 0, art.picture, '__BASE').setDisplaySize(inner, inner).setName('jigsaw-peek-picture');
    this.peekLook = s.add.container(at.x, at.y, [g, small]).setDepth(3).setName('jigsaw-peek-look');
    const zone = s.add.zone(at.x, at.y, at.size, at.size).setDepth(5).setName('jigsaw-peek').setInteractive({ useHandCursor: true });
    // It opens on the press, so a finger that rests on the button has the picture already.
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.peek(p));
    // A help button like "say it again": free while the guide talks and in the wait after a wrong try.
    s.keepFree(at.x, at.y, at.size, at.size);
    mirror(s, zone, {
      label: 'See the finished picture',
      order: FOCUS.sheet + 4,
      pressed: () => this.peeking !== null,
      activate: () => (this.peeking ? this.endPeek() : this.peek(null)),
    });
  }

  /**
   * Nothing tells her the framed picture is a button, so it says so itself, with no word: once when
   * the opening line has been said, and once after a piece's second wrong try.
   */
  private afterOpening(): void {
    const s = this.s;
    const check = (): void => {
      if (this.dead) return;
      // Still being said, or the how-to card is over the game: look again in a moment.
      if (s.svc.lines.speaking || s.listening || s.howToUp) s.time.delayedCall(250, check);
      else this.hintPeek();
    };
    s.time.delayedCall(400, check);
  }

  /** One soft wiggle of the picture button; where nothing may wiggle (Calm, reduced motion), a steady ring round it for a moment. */
  private hintPeek(): void {
    const s = this.s;
    const look = this.peekLook;
    if (this.dead || !look || this.peeking || this.game.done) return;
    markState('jigsawPeekHint', ++this.hints);
    if (!this.still) {
      thereAndBack(s, look, { angle: 7 }, { duration: 120, repeat: 1, ease: 'Sine.easeInOut' });
      return;
    }
    const at = JIGSAW_PEEK;
    const r = at.size / 2 + 7;
    const ring = s.add.graphics().setDepth(3).setName('jigsaw-peek-glow');
    ring.lineStyle(6, Palette.sunDark, 1).strokeRoundedRect(at.x - r, at.y - r, 2 * r, 2 * r, 24);
    s.time.delayedCall(HINT_RING_MS, () => ring.destroy());
  }

  /** The big picture's box on the panel, frame and all. */
  private inBig(x: number, y: number): boolean {
    const b = JIGSAW_BOARD;
    const out = JIGSAW_FRAME + 6;
    return x >= b.x - out && x <= b.x + b.size + out && y >= b.y - out && y <= b.y + b.size + out;
  }

  /** Whether a loose piece lies under a point, as a finger finds it. */
  private looseAt(x: number, y: number): boolean {
    if (y < JIGSAW_REST.top) return false;
    return this.views.some(({ piece, view }) => !piece.placed && this.game.cut.covers(piece.id, (x - view.x) / view.scaleX, (y - view.y) / view.scaleY, FINGER / view.scaleX));
  }

  /**
   * What the sheet under the finished picture takes. Not the bar's buttons: the X and the others
   * act at once. Not a loose piece she can see beside the picture: that press goes to the piece,
   * which puts the picture away and is picked up. Everything else, the picture itself and any
   * piece lying under it included, only puts the picture away. While the guide is being heard out
   * the game's taps wait, so a piece is not picked then either.
   */
  private caught(x: number, y: number): boolean {
    if (this.s.onBar(x, y)) return false;
    if (this.inBig(x, y) || this.s.listening) return true;
    return !this.looseAt(x, y);
  }

  /**
   * Show the whole finished picture, large, over the board, so she can look and go back to the
   * puzzle. It stays for six seconds from the press that opened it, and for as long as that finger
   * stays down: it goes at the later of the two (peekTimeUp). A tap puts it away sooner, except in
   * its first 0.6 s, when a double tap on the button would only flash it (peekPressCloses). A press
   * on a loose piece beside it puts it away and picks that piece up in the same press. Looking costs
   * nothing and is never a wrong try: nothing in the puzzle changes, and nothing is said, so the
   * line the guide is saying is neither cut nor begun again. `by` is the finger that opened it;
   * a keyboard or a switch has none.
   */
  private peek(by: Phaser.Input.Pointer | null): void {
    const s = this.s;
    if (!this.art || !this.ready || this.dead || this.peeking || s.locked || this.game.done) return;
    this.watch();
    // A piece is in a hand: the picture waits, and the press is answered.
    if (this.pressed) return s.ignoredPress();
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
    const catcher = s.add
      .zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT)
      .setDepth(CATCHER_DEPTH)
      .setName('jigsaw-peek-close')
      .setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT), hitAreaCallback: (_area: Phaser.Geom.Rectangle, x: number, y: number) => this.caught(x, y) });
    // A timer counts Phaser's smoothed frame steps, which can run ahead of the clock after a slow
    // frame (seen 12-28: gone after 5.87 s); one that ends early waits out the rest on the clock.
    const due = (): void => {
      const left = JIGSAW_PEEK.ms - (s.time.now - up.openedAt);
      if (left > 0) {
        up.timer = s.time.delayedCall(left, due);
        return;
      }
      up.due = true;
      this.settlePeek();
    };
    const up: Peek = {
      things: [big, catcher],
      openedAt: s.time.now,
      opener: by,
      openerDown: by ? by.downTime : 0,
      due: false,
      timer: s.time.delayedCall(JIGSAW_PEEK.ms, due),
    };
    catcher.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (peekPressCloses(s.time.now - up.openedAt, false)) this.endPeek();
      // In its first moment the picture stays (a double tap would only flash it): the press is answered.
      else s.ignoredPress();
    });
    this.peeking = up;
    if (!this.still) {
      big.setAlpha(0);
      s.tweens.add({ targets: big, alpha: 1, duration: 140, ease: 'Sine.easeOut' });
    }
    markState('jigsawPeek', 'open');
  }

  /** The picture goes by itself once its time is up and the finger that opened it has lifted. */
  private settlePeek(): void {
    const up = this.peeking;
    if (!up) return;
    const since = up.due ? JIGSAW_PEEK.ms : this.s.time.now - up.openedAt;
    if (peekTimeUp(since, up.opener !== null)) this.endPeek();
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

  /** Any press: one on a bar button acts at once, and the finished picture, if it is up, goes. */
  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.peeking) return;
    const pt = screenAt(p);
    if (this.s.onBar(pt.x, pt.y)) this.endPeek();
  }

  /**
   * Let go of what a finger that is no longer down still holds: a piece, judged as a drop where it
   * is, and the finished picture's hold. A lift is heard by `onUp` when it reaches this scene; a
   * scene above can take it (a piece carried up to the corner buttons, the "how to play" card
   * opened by another finger), so this asks the pointer itself: every frame, on every lift or
   * cancel the window hears, and before a new press is judged.
   */
  private watch(): void {
    if (this.dead) return;
    const up = this.peeking;
    if (up?.opener && !stillDown(up.opener, up.openerDown)) {
      up.opener = null;
      this.settlePeek();
    }
    const d = this.pressed;
    if (d && !stillDown(d.pointer, d.downTime)) this.letGo(d);
  }

  private press(pv: PieceView, p: Phaser.Input.Pointer): void {
    if (this.dead || this.s.locked || !this.ready) return;
    // A press is never eaten by a piece that nobody holds.
    this.watch();
    if (pv.piece.placed) return;
    // One piece in the air at a time: a second finger on another piece is answered, and picks nothing.
    if (this.pressed) return this.s.ignoredPress();
    // The finished picture is up and she pressed a piece beside it: the picture goes, the piece is hers.
    const up = this.peeking;
    const fromPeek = up !== null;
    if (up && peekPressCloses(this.s.time.now - up.openedAt, true)) this.endPeek();
    const pt = screenAt(p);
    this.pressed = { pv, pointer: p, downTime: p.downTime, x: pt.x, y: pt.y, dx: pv.view.x - pt.x, dy: pv.view.y - pt.y, moved: false, fromPeek };
    pv.view.setDepth(30);
    pv.under.setDepth(29);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const d = this.pressed;
    if (!d || p !== d.pointer || !stillDown(p, d.downTime)) return;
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

  /**
   * A finger lifted, or its touch was cancelled, and this scene heard it. Only the finger that
   * holds the piece lets it go, and only the one that opened the picture ends its hold: by now the
   * pointer is no longer down, so `watch` finds exactly those.
   */
  private onUp(): void {
    this.watch();
  }

  /** The finger that held a piece is gone: a press that never moved was a tap, a carried piece is dropped where it is. */
  private letGo(d: Press): void {
    this.pressed = null;
    d.pv.view.setDepth(10);
    d.pv.under.setDepth(9);
    if (!d.moved) {
      // A tap picks the piece up; the next tap on the board puts it down. A tap on the picked piece
      // puts it back, unless that tap was the one that put the finished picture away.
      this.selected = this.selected === d.pv && !d.fromPeek ? null : d.pv;
      this.drawRing();
      this.aim();
      return;
    }
    this.selected = null;
    this.judge(d.pv, this.game.drop(d.pv.piece.id, d.pv.view.x, d.pv.view.y));
  }

  private tapBoard(p: Phaser.Input.Pointer): void {
    this.watch();
    const pv = this.selected;
    if (!pv || this.s.locked) return;
    // A finger rests on another piece: the picked one stays picked, and the tap is answered.
    if (this.pressed) return this.s.ignoredPress();
    this.selected = null;
    const pt = screenAt(p);
    this.judge(pv, this.game.tap(pv.piece.id, pt.x, pt.y));
  }

  /** What the rules said of a drop or a tap: the piece goes in, goes back, or rests where it was put. */
  private judge(pv: PieceView, out: Outcome): void {
    const game = this.game;
    const calm = this.still;
    this.s.feedback(out, {
      say: line('calm.jigsaw.again'),
      show: () => {
        // Its place glows, in the piece's own shape.
        const h = game.home(pv.piece.id);
        this.s.glow(h.x, h.y, game.cell / 2, game.cut.outline(pv.piece.id));
      },
    });
    if (out.verdict === 'wrong') {
      const tries = (this.misses.get(pv.piece.id) ?? 0) + 1;
      this.misses.set(pv.piece.id, tries);
      // Twice wrong with one piece: the picture button reminds her it is there.
      if (tries === 2) this.hintPeek();
    }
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
      this.endPeek();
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
