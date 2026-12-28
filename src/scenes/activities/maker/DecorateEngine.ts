import Phaser from 'phaser';
import { line } from '../../../content';
import { MIN_PIECES, type Board, type Goal, type Piece } from '../../../core/activities/maker/board';
import { STAGE } from '../../../core/activities/maker/levels';
import type { Outcome } from '../../../core/activities/rules';
import { Palette } from '../../../core/palette';
import type { SavedPicture } from '../../../core/pictures';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene } from '../ActivityScene';
import { tapZone } from '../common';
import { DONE_AT, PAGE_AT, PAGE_TAP, PICTURES_SCALE, TOOLS, TRAY, TRAY_CARD, TRAY_FOOT } from './layout';
import { makePiece, pieceBox } from './pieces';
import { screenAt } from '../../hiDpi';

export { DONE_AT, TOOLS, TRAY } from './layout';

/**
 * The decorate engine's screen (plan 5.5, story K2): the scene on the left,
 * a tray of pieces on the right, and a toolbar in the panel's top bar.
 *
 * - Tap a tray piece, then tap the scene to put it there; or drag it there.
 * - Drag a placed piece to move it; drag it back to the tray to take it off.
 * - The selected piece grows, shrinks and turns with the buttons, or with a
 *   two-finger pinch.
 * - Undo, a camera that saves the scene to My pictures, a button that reopens
 *   saved pictures, and the green done button (awake from five pieces).
 *
 * Off the scene a piece just goes back: there are no wrong answers here.
 */

export interface TrayItem {
  kind: string;
  /** A little gold star: the child found this one in a hunt. */
  marked?: boolean;
}

/**
 * Rules on top of free decorating (story K16: My room's directions, the
 * seasonal tree's pieces). A piece the rules call wrong does not go on: the
 * child hears the hint, and from the second miss the right spot glows.
 */
export interface EngineRules {
  /** Before a piece goes on; "ignored" means place it with no comment. */
  check(kind: string, x: number, y: number): Outcome;
  /** What Nubbin says after a wrong piece. */
  hint(kind: string): string | readonly string[];
  /** Where the glow goes when the answer is shown. */
  show(kind: string): { x: number; y: number } | undefined;
  canFinish(): boolean;
  finish(): Outcome;
  /** Said when done is tapped too early (default "a few more"). */
  more?(): string;
  /** The tray piece the e2e tests should take next, and where to drop it. */
  next?(): { kind: string; at?: { x: number; y: number } } | undefined;
}

export interface EngineOptions {
  board: Board;
  tray: readonly TrayItem[];
  /** "world/activity", for My pictures. */
  activity: string;
  /** What the view needs to redraw a saved picture (backdrop, menorah look, night). */
  scene?: () => Record<string, string | number>;
  /** A saved picture was reopened: redraw its scene settings. */
  onReopen?: (scene: SavedPicture['scene']) => void;
  /** Spoken when done is tapped and the star is given. */
  doneLine: string;
  /** The line asking for a goal (L2, L3). */
  goalLine?: (goal: Goal) => string;
  /**
   * Background pieces (a mat, a cloth): drawn under the others, and with a
   * tray piece chosen a tap on them places it on top instead of picking them up.
   */
  under?: readonly string[];
  /** After every change to the pieces (the view's own follow-up lines). */
  onChange?: () => void;
  /** Free spots inside the area for the e2e tests to drop pieces on, in order. */
  spots: readonly { x: number; y: number }[];
  rules?: EngineRules;
  /** The done tap counts as a round in the child's skill record (K16 views; wrong pieces already count). */
  record?: boolean;
  /** Called with the finished pieces when the star is given (My room saves the room). */
  onFinish?: (pieces: readonly Piece[]) => void;
}

const PER_PAGE = TRAY.cols.length * TRAY.rows.length;
const TRAY_BOX = 84;
const DRAG_START = 14;

interface Pending {
  kind: string;
  pointer: number;
  x: number;
  y: number;
  ghost: Phaser.GameObjects.Container | null;
}

interface Dragging {
  uid: number;
  pointer: number;
  dx: number;
  dy: number;
  moved: boolean;
}

interface Pinch {
  uid: number;
  dist: number;
  angle: number;
  scale: number;
  pieceAngle: number;
}

export class DecorateEngine {
  readonly board: Board;
  private readonly views = new Map<number, Phaser.GameObjects.Container>();
  private readonly trayObjects: Phaser.GameObjects.GameObject[] = [];
  private page = 0;
  private selectedKind: string | null = null;
  private selectedUid: number | null = null;
  private pending: Pending | null = null;
  private dragging: Dragging | null = null;
  private pinch: Pinch | null = null;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly done: Phaser.GameObjects.Image;
  private readonly tools: Record<'undo' | 'camera' | 'pictures' | 'shrink' | 'grow' | 'turn', Phaser.GameObjects.Image>;
  private readonly prev: Phaser.GameObjects.Graphics;
  private readonly next: Phaser.GameObjects.Graphics;
  /** What takes the tap on each arrow. */
  private readonly prevZone: Phaser.GameObjects.Zone;
  private readonly nextZone: Phaser.GameObjects.Zone;
  private saidReady = false;
  private reopenIndex = 0;
  private saving = false;
  private finished = false;

  constructor(
    private readonly s: ActivityScene,
    private readonly o: EngineOptions,
  ) {
    this.board = o.board;

    // The scene: a tap here places the selected tray piece.
    const stage = s.add.zone(STAGE.left, STAGE.top, STAGE.right - STAGE.left, STAGE.bottom - STAGE.top).setOrigin(0).setName('decorate-stage');
    stage.setInteractive().setDepth(1);
    stage.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.tapStage(p));

    // The tray.
    const bg = s.add.graphics().setDepth(30);
    bg.fillStyle(Palette.white, 0.85).fillRoundedRect(TRAY.left, TRAY.top, TRAY.right - TRAY.left, TRAY.bottom - TRAY.top + TRAY_FOOT, 28);
    bg.lineStyle(5, Palette.woodDark, 1).strokeRoundedRect(TRAY.left, TRAY.top, TRAY.right - TRAY.left, TRAY.bottom - TRAY.top + TRAY_FOOT, 28);
    this.prev = this.arrow(PAGE_AT.prev.x, PAGE_AT.prev.y, -1);
    this.next = this.arrow(PAGE_AT.next.x, PAGE_AT.next.y, 1);
    this.prevZone = tapZone(s, PAGE_AT.prev.x, PAGE_AT.prev.y, PAGE_TAP, PAGE_TAP, () => this.turnPage(-1)).setDepth(31).setName('tray-prev');
    this.nextZone = tapZone(s, PAGE_AT.next.x, PAGE_AT.next.y, PAGE_TAP, PAGE_TAP, () => this.turnPage(1)).setDepth(31).setName('tray-next');

    this.done = s.add.image(DONE_AT.x, DONE_AT.y, Tex.Done).setDepth(32).setName('decorate-done');
    this.done.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.tapDone());

    const tool = (name: keyof typeof this.tools, tex: string, fn: () => void) => {
      const img = s.add.image(TOOLS[name], TOOLS.y, tex).setDepth(32).setName(`tool-${name}`);
      img.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (s.locked || this.finished || img.alpha < 1) return;
        s.pop(img);
        fn();
      });
      return img;
    };
    this.tools = {
      undo: tool('undo', Tex.Undo, () => this.undo()),
      camera: tool('camera', Tex.Camera, () => void this.snap()),
      pictures: tool('pictures', Tex.SceneFrame, () => void this.reopen()),
      shrink: tool('shrink', Tex.Shrink, () => this.transformSelected((uid) => this.board.shrink(uid))),
      grow: tool('grow', Tex.Grow, () => this.transformSelected((uid) => this.board.grow(uid))),
      turn: tool('turn', Tex.Turn, () => this.transformSelected((uid) => this.board.turn(uid))),
    };
    this.tools.pictures.setScale(PICTURES_SCALE);

    this.ring = s.add.graphics().setDepth(29);

    s.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    s.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      s.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
      s.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
      markState('pieces', 0);
    });

    this.drawTray();
    this.render();
  }

  /** Goals not met yet, in order. */
  get openGoals(): Goal[] {
    return this.board.goals.filter((g) => !this.board.isMet(g.id));
  }

  /** The first goal line, for the view's intro. */
  firstGoalLine(): string[] {
    if (this.s.mode === 'play') return [];
    const g = this.openGoals[0];
    return g && this.o.goalLine ? [this.o.goalLine(g)] : [];
  }

  // Tray -------------------------------------------------------------------

  private arrow(x: number, y: number, dir: 1 | -1): Phaser.GameObjects.Graphics {
    const g = this.s.add.graphics({ x, y }).setDepth(31);
    g.fillStyle(Palette.sun, 1).fillCircle(0, 0, 28);
    g.lineStyle(4, Palette.ink, 1).strokeCircle(0, 0, 28);
    g.fillStyle(Palette.ink, 1).fillTriangle(dir * 12, 0, -dir * 8, -12, -dir * 8, 12);
    return g;
  }

  private get pages(): number {
    return Math.max(1, Math.ceil(this.o.tray.length / PER_PAGE));
  }

  private turnPage(dir: 1 | -1): void {
    if (this.s.locked || this.pages < 2) return;
    this.page = (this.page + dir + this.pages) % this.pages;
    this.s.svc.sound.play(Tones.tap);
    this.drawTray();
    this.updateTarget();
  }

  /** Where tray item i sits (on its page). */
  trayPos(i: number): { x: number; y: number } {
    const local = i % PER_PAGE;
    return { x: TRAY.cols[local % TRAY.cols.length], y: TRAY.rows[Math.floor(local / TRAY.cols.length)] };
  }

  private drawTray(): void {
    for (const o of this.trayObjects) o.destroy();
    this.trayObjects.length = 0;
    const show = this.pages > 1;
    this.prev.setVisible(show);
    this.next.setVisible(show);
    // With one page there are no arrows: nothing takes a tap there, and the listening cue hangs no curtain on an empty spot.
    for (const zone of [this.prevZone, this.nextZone]) if (zone.input) zone.input.enabled = show;
    this.o.tray.forEach((item, i) => {
      if (Math.floor(i / PER_PAGE) !== this.page) return;
      const { x, y } = this.trayPos(i);
      const selected = item.kind === this.selectedKind;
      const card = this.s.add.graphics().setDepth(30);
      card.fillStyle(selected ? Palette.sun : Palette.cream, 1).fillRoundedRect(x - 48, y - 48, 96, 96, 18);
      card.lineStyle(selected ? 6 : 3, selected ? Palette.sunDark : Palette.snowShade, 1).strokeRoundedRect(x - 48, y - 48, 96, 96, 18);
      const piece = makePiece(this.s, item.kind, x, y).setDepth(31);
      piece.setScale(Math.min(1, TRAY_BOX / pieceBox(item.kind)));
      piece.setName('tray-art-' + item.kind);
      this.trayObjects.push(card, piece);
      if (item.marked) this.trayObjects.push(this.s.add.image(x + 34, y - 34, Tex.Star).setScale(0.2).setDepth(32));
      const zone = tapZone(this.s, x, y, TRAY_CARD, TRAY_CARD, (p) => this.pressTray(item.kind, p)).setDepth(33).setName(`tray-${item.kind}`);
      this.trayObjects.push(zone);
    });
  }

  private pressTray(kind: string, p: Phaser.Input.Pointer): void {
    if (this.s.locked || this.finished) return;
    this.select(kind, null);
    const pt = screenAt(p);
    this.pending = { kind, pointer: p.id, x: pt.x, y: pt.y, ghost: null };
  }

  private select(kind: string | null, uid: number | null): void {
    const kindChanged = kind !== this.selectedKind;
    this.selectedKind = kind;
    this.selectedUid = uid;
    if (kindChanged) this.drawTray();
    this.render();
  }

  // Scene ------------------------------------------------------------------

  private tapStage(p: Phaser.Input.Pointer): void {
    if (this.s.locked || this.finished || this.pinch) return;
    if (!this.selectedKind) {
      // Tapping empty scene drops the selection of a placed piece.
      if (this.selectedUid !== null) this.select(null, null);
      return;
    }
    const pt = screenAt(p);
    this.placeAt(this.selectedKind, pt.x, pt.y);
  }

  private placeAt(kind: string, x: number, y: number): void {
    const rules = this.o.rules;
    if (rules && this.board.area(Math.round(x), Math.round(y))) {
      const out = rules.check(kind, Math.round(x), Math.round(y));
      if (out.verdict === 'wrong') {
        this.s.feedback(out, {
          say: rules.hint(kind),
          show: () => {
            const at = rules.show(kind);
            if (at) this.s.glow(at.x, at.y, 60);
          },
        });
        const art = this.s.children.getByName('tray-art-' + kind);
        if (art instanceof Phaser.GameObjects.Container) this.s.shake(art);
        markState('refused', kind);
        return;
      }
      if (out.verdict === 'right') this.s.feedback(out, { say: [], show: () => undefined });
    }
    const piece = this.board.place(kind, Math.round(x), Math.round(y));
    if (!piece) return;
    if (!rules) this.s.svc.sound.play(Tones.tap);
    this.selectedUid = piece.uid;
    this.changed();
    const view = this.views.get(piece.uid);
    if (view) this.s.pop(view);
  }

  private pressPiece(uid: number, p: Phaser.Input.Pointer): void {
    if (this.s.locked || this.finished) return;
    const piece = this.board.piece(uid);
    if (!piece) return;
    // A second finger on the selected piece starts a pinch.
    if (this.dragging && this.dragging.uid === uid && this.dragging.pointer !== p.id) return this.startPinch(uid);
    const pt = screenAt(p);
    if (this.selectedKind && this.o.under?.includes(piece.kind)) return this.placeAt(this.selectedKind, pt.x, pt.y);
    if (this.selectedKind) this.select(null, uid);
    else {
      this.selectedUid = uid;
      this.render();
    }
    this.dragging = { uid, pointer: p.id, dx: piece.x - pt.x, dy: piece.y - pt.y, moved: false };
  }

  private startPinch(uid: number): void {
    const [a, b] = [this.s.input.pointer1, this.s.input.pointer2];
    const piece = this.board.piece(uid);
    if (!piece || !a.isDown || !b.isDown) return;
    this.board.checkpoint();
    this.pinch = {
      uid,
      dist: Math.max(1, Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y)),
      angle: Phaser.Math.Angle.Between(a.x, a.y, b.x, b.y),
      scale: piece.scale,
      pieceAngle: piece.angle,
    };
    const view = this.views.get(uid);
    if (view && this.dragging) view.setPosition(piece.x, piece.y);
    this.dragging = null;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.pinch) {
      const [a, b] = [this.s.input.pointer1, this.s.input.pointer2];
      if (!a.isDown || !b.isDown) return;
      const k = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / this.pinch.dist;
      const turn = Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(a.x, a.y, b.x, b.y) - this.pinch.angle);
      this.board.setTransform(this.pinch.uid, this.pinch.scale * k, this.pinch.pieceAngle + turn);
      this.render();
      return;
    }
    const pending = this.pending;
    if (pending && pending.pointer === p.id) {
      const pt = screenAt(p);
      if (!pending.ghost && Phaser.Math.Distance.Between(pt.x, pt.y, pending.x, pending.y) > DRAG_START) {
        pending.ghost = makePiece(this.s, pending.kind, pt.x, pt.y).setDepth(60).setAlpha(0.85);
      }
      pending.ghost?.setPosition(pt.x, pt.y);
      return;
    }
    const d = this.dragging;
    if (d && d.pointer === p.id) {
      const view = this.views.get(d.uid);
      if (!view) return;
      const pt = screenAt(p);
      if (!d.moved && Phaser.Math.Distance.Between(pt.x + d.dx, pt.y + d.dy, view.x, view.y) < DRAG_START) return;
      d.moved = true;
      view.setPosition(pt.x + d.dx, pt.y + d.dy).setDepth(60);
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.pinch) {
      this.pinch = null;
      this.changed();
      return;
    }
    const pending = this.pending;
    if (pending && pending.pointer === p.id) {
      this.pending = null;
      if (pending.ghost) {
        pending.ghost.destroy();
        const pt = screenAt(p);
        this.placeAt(pending.kind, pt.x, pt.y);
      }
      return;
    }
    const d = this.dragging;
    if (d && d.pointer === p.id) {
      this.dragging = null;
      if (!d.moved) return;
      const pt = screenAt(p);
      const x = Math.round(pt.x + d.dx);
      const y = Math.round(pt.y + d.dy);
      if (pt.x >= TRAY.left - 10) {
        // Back to the tray.
        this.board.remove(d.uid);
        this.selectedUid = null;
        this.s.svc.sound.play(Tones.tap);
      } else this.board.move(d.uid, x, y);
      this.changed();
    }
  }

  // Tools ------------------------------------------------------------------

  private transformSelected(fn: (uid: number) => boolean): void {
    if (this.selectedUid === null) return;
    if (fn(this.selectedUid)) {
      this.s.svc.sound.play(Tones.tap);
      this.changed();
    }
  }

  private undo(): void {
    if (!this.board.undo()) return;
    this.s.svc.sound.play(Tones.tap);
    if (this.selectedUid !== null && !this.board.piece(this.selectedUid)) this.selectedUid = null;
    this.changed();
  }

  private async snap(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    const flash = this.s.add.rectangle(STAGE.left, STAGE.top, STAGE.right - STAGE.left, STAGE.bottom - STAGE.top, Palette.white, 0.9).setOrigin(0).setDepth(70);
    this.s.tweens.add({ targets: flash, alpha: 0, duration: 350, onComplete: () => flash.destroy() });
    this.s.svc.sound.play(Tones.tap);
    try {
      const res = await this.s.svc.pictures.save(this.o.activity, this.o.scene?.() ?? {}, this.board.snapshot());
      if (!this.s.scene.isActive()) return;
      this.s.say(res.ok ? line('maker.saved') : line('maker.full'));
      markState('picture', res.ok ? 'saved' : 'full');
      this.reopenIndex = 0;
    } finally {
      this.saving = false;
    }
  }

  /** Each tap opens the next older picture of this activity. */
  private async reopen(): Promise<void> {
    const all = await this.s.svc.pictures.list(this.o.activity);
    if (!this.s.scene.isActive() || this.finished) return;
    if (all.length === 0) {
      this.s.say(line('maker.no-pictures'));
      return;
    }
    const pic = all[this.reopenIndex % all.length];
    this.reopenIndex++;
    this.o.onReopen?.(pic.scene);
    this.board.restore(pic.pieces);
    this.selectedUid = null;
    this.s.say(line('maker.reopen'));
    markState('picture', 'reopened');
    this.changed();
  }

  private tapDone(): void {
    if (this.s.locked || this.finished) return;
    const rules = this.o.rules;
    if (!this.canFinish) {
      this.s.say(rules?.more?.() ?? line('maker.more'));
      this.s.shake(this.done);
      return;
    }
    const out = rules ? rules.finish() : this.board.finish();
    if (out.verdict !== 'right') return;
    this.finished = true;
    this.selectedUid = null;
    this.render();
    if (this.o.record) this.s.noteRound('first');
    this.o.onFinish?.(this.board.pieces);
    this.s.finish(this.o.doneLine);
  }

  // Drawing ----------------------------------------------------------------

  /** After a change to the pieces: redraw, praise goals met, wake the done button. */
  private changed(): void {
    this.render();
    const met = this.board.newlyMet();
    if (met.length) {
      this.s.svc.sound.play(Tones.sparkle);
      this.s.praise();
      const next = this.s.mode === 'play' ? undefined : this.openGoals[0];
      // The next goal is a new question: taps wait from "Yes!" to the end of it.
      const goal = next && this.o.goalLine ? this.o.goalLine(next) : undefined;
      if (goal) this.s.sayThenAsk(line('maker.goal-yes'), () => this.s.hear([goal]));
      else this.s.say(line('maker.goal-yes'));
      markState('goal', met[met.length - 1].id);
    } else if (!this.saidReady && this.canFinish) {
      this.saidReady = true;
      this.s.say(line('maker.ready'));
      this.s.pop(this.done);
    }
    this.o.onChange?.();
  }

  /** Make the piece views match the board (after undo or a reopened picture too). */
  render(): void {
    const pieces = this.board.pieces;
    const alive = new Set(pieces.map((p) => p.uid));
    for (const [uid, view] of this.views)
      if (!alive.has(uid)) {
        view.destroy();
        this.views.delete(uid);
      }
    pieces.forEach((p, i) => {
      let view = this.views.get(p.uid);
      if (!view) {
        view = makePiece(this.s, p.kind, p.x, p.y);
        const uid = p.uid;
        view.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (ptr: Phaser.Input.Pointer) => this.pressPiece(uid, ptr));
        view.setName(`piece-${p.kind}`);
        this.views.set(p.uid, view);
      }
      this.place(view, p, (this.o.under?.includes(p.kind) ? 5 : 10) + i * 0.01);
    });
    this.drawRing();
    const canSize = this.selectedUid !== null && !this.finished;
    for (const t of ['shrink', 'grow', 'turn'] as const) this.tools[t].setAlpha(canSize ? 1 : 0.4);
    this.tools.undo.setAlpha(this.board.canUndo && !this.finished ? 1 : 0.4);
    this.done.setAlpha(this.canFinish ? 1 : 0.4);
    markState('pieces', this.board.count);
    markState('selected', this.selectedKind ?? (this.selectedUid !== null ? 'piece' : 'none'));
    this.updateTarget();
  }

  private place(view: Phaser.GameObjects.Container, p: Piece, depth: number): void {
    if (this.dragging?.uid === p.uid && this.dragging.moved) return;
    view.setPosition(p.x, p.y).setScale(p.scale).setAngle(p.angle).setDepth(depth);
  }

  private drawRing(): void {
    this.ring.clear();
    const p = this.selectedUid !== null ? this.board.piece(this.selectedUid) : undefined;
    if (!p || this.finished) return;
    const r = (Math.max(64, pieceBox(p.kind)) * p.scale) / 2 + 10;
    this.ring.lineStyle(5, Palette.sun, 1).strokeCircle(p.x, p.y, r);
    this.ring.lineStyle(2, Palette.ink, 0.6).strokeCircle(p.x, p.y, r + 5);
  }

  private get canFinish(): boolean {
    return this.o.rules ? this.o.rules.canFinish() : this.board.canFinish;
  }

  /** Where the e2e tests tap next: a tray piece, then a free spot, then done. */
  updateTarget(): void {
    if (this.finished) return this.s.clearTarget();
    if (this.canFinish && this.board.count >= Math.max(MIN_PIECES, this.board.minPieces)) return this.s.setTarget(DONE_AT.x, DONE_AT.y);
    const next = this.o.rules?.next?.();
    if (next) {
      if (this.selectedKind !== next.kind) {
        const i = this.o.tray.findIndex((t) => t.kind === next.kind);
        if (i >= 0 && Math.floor(i / PER_PAGE) === this.page) {
          const at = this.trayPos(i);
          return this.s.setTarget(at.x, at.y);
        }
      } else if (next.at) return this.s.setTarget(next.at.x, next.at.y);
    }
    if (!this.selectedKind) {
      // The smallest piece on this page, so test pieces never cover the next spot.
      let best = -1;
      this.o.tray.forEach((item, i) => {
        if (Math.floor(i / PER_PAGE) !== this.page) return;
        if (best < 0 || pieceBox(item.kind) < pieceBox(this.o.tray[best].kind)) best = i;
      });
      const at = this.trayPos(Math.max(0, best));
      return this.s.setTarget(at.x, at.y);
    }
    const spot = this.o.spots[this.board.count % this.o.spots.length];
    this.s.setTarget(spot.x, spot.y);
  }
}
