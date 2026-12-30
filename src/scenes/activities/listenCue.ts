/**
 * The listening cue, drawn for the games (backlog t-117; the rules and the cue's state are in
 * src/core/listenCue.ts).
 *
 * While taps wait for the guide a little curtain hangs in front of each answer: thin lilac cloth on
 * a wooden rod, so the answer is plain to see through it. Its solid parts (the rod, a striped band,
 * a striped hem) hang above and below the answer, never on it. The guide steps forward, bigger,
 * with a warm glow and rings of sound while a voice is sounding. When taps count the curtains go up,
 * a ring of light pops on each answer and "your turn" sounds (YOUR_TURN). Then nothing of the cue
 * is left: not on the screen and not in the scene.
 *
 * What it keeps to:
 * - a curtain is down if and only if a tap on that thing would be held. Every wait of SHORTEST_MS
 *   or more gets them, whatever it is for, and they are gone within LIFT_MS of the moment taps
 *   count. With a finger resting on the game the sheet that takes the taps stays up, so the
 *   curtains stay too, until it lifts;
 * - nothing she must read is hidden. The solid parts keep off every answer, every word and picture
 *   that takes no tap, and the bar; where there is no room for one clear of them it is see-through;
 * - it never touches a game's own things. The answers are found (everything in the game that takes
 *   a tap), and the cue is drawn over them and over a copy of the guide, so no game is edited and
 *   nothing a game moves can be left out of place: a curtain follows its answer every frame. A view
 *   speaks up only for a thing that takes a tap and is not an answer, or for a surface the scene
 *   itself listens on (cueMarks.ts);
 * - the bar is left as it is, bright and working;
 * - a wrong try never brings the cloth down: it fades in where it hangs and fades away, and
 *   nothing sounds when it closes;
 * - a tap on a curtain does not move it: the guide answers (her bob, a ring of sound), so the eye
 *   goes to the one who is talking;
 * - Calm, or a device that asks for reduced motion: fades only. Nothing moves or changes size;
 * - with the first-time "how to play" card up nothing of the cue is drawn over the card: its own
 *   "Let's play!" is pale while it waits (TutorialOverlay), and gets the ring of light when the
 *   voice ends. The curtains hang on the game behind the card, and are there when the card closes
 *   if the guide is still speaking;
 * - nothing here is a tween: every piece is placed from the time since the cue came in or began to
 *   leave, so a cue cut short, started again or closed with the game is never left half way;
 * - it costs next to nothing: once every curtain hangs, a frame only checks that no answer has
 *   moved. The pieces are kept for the life of the scene and used again, off the display list
 *   between waits; the answers are looked for when the scene's things change, not every frame.
 *
 * Marks on #game for the tests and tools: `data-cue` (`hold:full`, `hold:short`, `hold:guide`,
 * `hold:own` for a wait the game shows itself, `open` while it leaves, `none`) and `data-cue-things`
 * (how many pieces are drawn: 0 when it is gone).
 */
import Phaser from 'phaser';
import { ACTIVITY_AREA, ACTIVITY_PANEL } from '../../core/layout';
import type { HoldKind } from '../../core/listen';
import {
  asSeen,
  cueAnswers,
  CueMachine,
  CUE_SURFACE,
  CUE_TIMING,
  curtainOver,
  GAP_MS,
  notKeptFree,
  popLife,
  RING_EVERY_MS,
  ROD_FULL,
  ROD_PAST,
  ROD_SLIM,
  unit,
  YOUR_TURN,
  type CueAnswer,
  type CueBox,
  type CueTiming,
  type CurtainBox,
} from '../../core/listenCue';
import { PaletteHex } from '../../core/palette';
import type { Tone } from '../../core/sound';
import { TUTORIAL_CARD } from '../../core/tutorials';
import { markState } from '../../services';
import { createCanvasTexture } from '../canvasTexture';
import { Tex } from '../textures';
import { isNotAnAnswer, playSurface, questionOf, surfaceOf } from './cueMarks';

export interface CueHost {
  /** Calm, or the device asks for reduced motion. Asked every frame: it must cost nothing. */
  still(): boolean;
  play(tones: readonly Tone[]): void;
  /** A voice is sounding now. */
  speaking(): boolean;
  /** How much longer the wait is expected to last, in ms (0: not known, or over). */
  leftMs(): number;
  /** The first-time "how to play" card is up. */
  cardUp(): boolean;
  /** The spots a view keeps free while the guide speaks (keepFree), by their middle. The same list every time. */
  free(): readonly CueBox[];
  /** The sheet that takes the taps is up now (a wait, or a finger still resting on it after one). */
  shieldUp(): boolean;
}

type Img = Phaser.GameObjects.Image;
type Thing = Phaser.GameObjects.GameObject;
type Placed = Thing & { x: number; y: number; scaleX: number; scaleY: number; visible: boolean; parentContainer?: Phaser.GameObjects.Container | null };

interface Slot {
  box: CueAnswer;
  /** Where its curtain hangs, and the pictures for it. */
  hang: CurtainBox;
  clothKey: string;
  rodKey: string;
  cloth?: Img;
  rod?: Img;
  /** What was last drawn: how far in, and whether the curtain has been put where it hangs now. */
  k: number;
  placed: boolean;
}

interface Fx {
  img: Img;
  from: number;
  life: number;
  step: (p: number, img: Img) => void;
  /** A ring of sound: it goes with the cue, however much of its life is left. */
  sound?: boolean;
  /** Set when the cue leaves: gone by then. */
  dieAt?: number;
}

/** Things on the panel's own bar, the listening shield, the card and the cue itself: never answers. */
const NOT_ANSWERS = /^(activity-|game-|mode-|listen-|tutorial-|all-done|cue-)/;
/** The bar's buttons and the name plate: free while the guide speaks, so no curtain may lie on one. */
const BAR_BUTTONS = /^(activity-(guide|help|close)|mode-|game-plate$)/;
/** Never something to keep a curtain's solid parts off: the cue's own pieces, the shield, the card. */
const NOT_READ = /^(listen-|tutorial-|all-done|cue-)/;
const READ_TYPES = new Set(['Text', 'Image', 'Sprite', 'BitmapText']);
const between = (left: number, top: number, right: number, bottom: number): CueBox => ({ x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top });
/** Where the game is played, under the panel's bar row; and the whole panel, where a view may have buttons of its own in the bar row. */
export const CUE_AREA: CueBox = between(ACTIVITY_AREA.left - 14, ACTIVITY_AREA.top, ACTIVITY_AREA.right + 14, ACTIVITY_AREA.bottom + 6);
const PANEL: CueBox = between(ACTIVITY_PANEL.x + 4, ACTIVITY_PANEL.y + 4, ACTIVITY_PANEL.x + ACTIVITY_PANEL.width - 4, ACTIVITY_PANEL.y + ACTIVITY_PANEL.height - 4);
const LETS_PLAY: CueAnswer = { x: TUTORIAL_CARD.controls.play.x, y: TUTORIAL_CARD.controls.y, w: TUTORIAL_CARD.controls.play.width, h: TUTORIAL_CARD.controls.size - 8, big: false };
/**
 * Under the listening shield (90) and the speaker picture (91). The game's own "here it is" glow is
 * drawn over the cloth (CUE_OVER): help is never under a curtain. The ring of light on "Let's play!"
 * is over the card (500 and up).
 */
const DEPTH = 88;
/** Where a game draws what she is meant to look at while taps wait (ActivityScene.glow, its pointing ring): over every curtain, under the guide's part. */
export const CUE_OVER = DEPTH + 1;
const CARD_DEPTH = 530;
const TAU = Math.PI * 2;
/** While taps wait the whole scene is looked through again this often, for a thing that began to take taps without the scene saying so. */
const WALK_EVERY = 30;
/**
 * How much bigger the guide is while she speaks, and how far she steps toward the game's side. She
 * grows from her feet up: her part of the cue stays in the bar row (FEET), so nothing of it lies on
 * the game, where an answer, a question or a child's own drawing may be.
 */
const STEP = 0.22;
const STEP_X = 8;
const FEET = ACTIVITY_AREA.top - 1;
/** The glow behind her at her full size: painted at that size, so on Canvas a frame does not have to resize it. */
const GLOW = 142;
/** How see-through a rod with no room clear of the answer is. */
const GHOST = 0.36;
/** The cloth's edge line where it lies on or beside an answer: soft, so the cloth and its edge together still show what is under them. */
const SOFT_EDGE = 0.13;
const EDGE = 0.7;

const rgba = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const outCubic = (k: number): number => 1 - (1 - k) ** 3;
const outBack = (k: number): number => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

const P = PaletteHex;

export class ListenCue {
  private readonly machine = new CueMachine();
  private slots: Slot[] = [];
  private readonly fx: Fx[] = [];
  /** Pictures not in use: kept for the life of the scene, off its display list. */
  private readonly spare: Img[] = [];
  private readonly sized = new Set<string>();
  private readonly guideImg: Img | null;
  private readonly rest: { x: number; y: number } | null;
  private copy?: Img;
  private halo?: Img;
  private stillRings: Img[] = [];
  private lastRing = -1e9;
  /** What the guide's part was last drawn from (how far in, where she stands, Calm, a voice): nothing is set again until one of these changes. */
  private readonly guideDrawn = [NaN, 0, 0, 0, 0, 0, 0];
  private shown = -1;
  private marked = '';
  private frame = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: CueHost,
  ) {
    this.guideImg = scene.children.getByName('activity-guide') as Img | null;
    this.rest = this.guideImg ? { x: this.guideImg.x, y: this.guideImg.y } : null;
    // A surface is named by the view that is about to be made; the last game's is forgotten.
    playSurface(scene, null);
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.listChanged, this);
    scene.events.on(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.listChanged, this);
    this.mark('none');
    markState('cueThings', 0);
  }

  /**
   * Taps wait from now (or go on waiting, for something else). `own`: the game shows this wait
   * itself (the look-help of a pairs game), so no curtain comes down over what she is meant to look at.
   */
  hold(kind: HoldKind, expectedMs: number, own = false): void {
    const fresh = !this.machine.holding;
    this.machine.hold(kind, expectedMs, own);
    if (fresh) {
      // A new cue: what was left of the last one goes at once.
      this.clear();
      this.dirty = true;
    }
    this.mark(this.machine.mark);
  }

  /**
   * The wait is over. `fanfare` is false when nothing opens (the game is done). The cue leaves when
   * the sheet that takes the taps is down, and not before the next frame: a wait that is followed
   * at once by another (a hint, then its question) is one cue, not two.
   */
  open(fanfare: boolean): void {
    this.machine.open(fanfare);
  }

  /** The game is done ("All done!"), or could not load: "your turn" does not sound any more for the wait that has just ended. */
  over(): void {
    this.machine.over();
  }

  /** A tap that has to wait landed on the game: the guide answers it. The curtain under the finger does not move. */
  nudge(): void {
    const m = this.machine;
    if (!m.holding || this.host.still()) return;
    if (m.now - this.lastRing >= GAP_MS) this.ring();
  }

  update(delta: number): void {
    const m = this.machine;
    if (m.idle && this.fx.length === 0) return;
    const still = this.host.still();
    const step = m.tick(delta, { still, leftMs: m.holding ? this.host.leftMs() : 0, shieldUp: this.host.shieldUp(), answers: this.slots.length });
    if (step.sound) this.host.play(YOUR_TURN[step.sound]);
    if (step.left) this.leave(step.left === 'pop', still);
    if (step.cleared) this.clear();
    if (m.form !== null) {
      this.frame++;
      this.follow();
      this.drawGuide(still);
      this.drawAnswers(still);
    }
    if (this.fx.length) this.runFx();
    this.count();
    this.mark(m.mark);
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.listChanged, this);
    this.scene.events.off(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.listChanged, this);
    this.machine.reset();
    this.clear();
    for (const img of this.spare) img.destroy();
    this.spare.length = 0;
    for (const key of this.sized) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.sized.clear();
    this.cands.length = 0;
    this.mark('none');
    markState('cueThings', 0);
  }

  // The state --------------------------------------------------------------------------------

  private mark(value: string): void {
    if (value === this.marked) return;
    this.marked = value;
    markState('cue', value);
  }

  /** The cue began to leave: the rings of sound go with it, and a ring of light pops on each answer (`pop`). */
  private leave(pop: boolean, still: boolean): void {
    const m = this.machine;
    for (const f of this.fx) if (f.sound) f.dieAt = m.now + CUE_TIMING.short.outMs;
    if (!pop) return;
    const t = m.leaving();
    // With the "how to play" card up it is "Let's play!" that wakes.
    if (this.host.cardUp()) this.pop(LETS_PLAY, 0, t, still, false, CARD_DEPTH);
    else this.slots.forEach((slot, i) => this.pop(slot.box, i, t, still, m.outForm === 'full', DEPTH + 0.8));
  }

  /** Everything the cue drew goes, at once: back to the pile of spare pictures, off the display list. */
  private clear(): void {
    this.dropSlots();
    if (this.copy) this.give(this.copy);
    if (this.halo) this.give(this.halo);
    this.copy = this.halo = undefined;
    for (const r of this.stillRings) this.give(r);
    this.stillRings = [];
    for (const f of this.fx) this.give(f.img);
    this.fx.length = 0;
    this.guideDrawn[0] = NaN;
  }

  private dropSlots(): void {
    for (const s of this.slots) {
      if (s.cloth) this.give(s.cloth);
      if (s.rod) this.give(s.rod);
    }
    this.slots = [];
  }

  private count(): void {
    let n = this.fx.length + (this.copy ? 2 : 0);
    for (const s of this.slots) if (s.cloth?.visible) n += 2;
    for (const r of this.stillRings) if (r.visible) n++;
    if (n === this.shown) return;
    this.shown = n;
    markState('cueThings', n);
  }

  // The pictures in use, and the spare ones ---------------------------------------------------

  private take(key: string, name: string, depth: number): Img {
    // Named before it joins the scene, so the scene's "a thing was added" is known to be the cue's own.
    const img = this.spare.pop() ?? new Phaser.GameObjects.Image(this.scene, 0, 0, key);
    img.setTexture(key).setName(name).setDepth(depth).setOrigin(0.5).setScale(1).setRotation(0).setAlpha(1).setVisible(true);
    if (img.isCropped) img.setCrop();
    img.addToDisplayList();
    return img;
  }

  private give(img: Img): void {
    // The scene has closed and taken it already.
    if (!img.scene) return;
    img.setVisible(false);
    img.removeFromDisplayList();
    this.spare.push(img);
  }

  // The answers ------------------------------------------------------------------------------

  private readonly mat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly parentMat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly pt = new Phaser.Math.Vector2();
  private readonly rect = new Phaser.Geom.Rectangle();
  /** The scene's things changed (one was added or taken away): the answers are looked for again. */
  private dirty = true;
  private walkedAt = 0;
  /** Everything in the game that may take a tap, as of the last look through the scene. */
  private readonly cands: Placed[] = [];
  /** The bar's buttons as they stood then, and what is seen and takes no tap. */
  private readonly bar: CueBox[] = [];
  private readonly read: CueBox[] = [];
  /** The game has a thing that takes a tap and is marked "not an answer" (the question's own picture). */
  private questionTaps = false;
  /** What the answers were last placed from: nothing is placed again until it changes. */
  private sig = NaN;

  private listChanged(thing: Thing): void {
    if (!thing.name.startsWith('cue-')) this.dirty = true;
  }

  /** Keep the curtains on their answers: look through the scene when its things changed, and place the curtains again when an answer moved. */
  private follow(): void {
    const m = this.machine;
    if (m.holding && (this.dirty || this.frame - this.walkedAt >= WALK_EVERY)) this.walk();
    const sig = this.signature();
    if (sig === this.sig) return;
    this.sig = sig;
    this.place();
  }

  /** Look through the scene: everything that may take a tap, the bar's buttons, and what is seen and takes no tap. */
  private walk(): void {
    this.dirty = false;
    this.walkedAt = this.frame;
    this.cands.length = 0;
    this.bar.length = 0;
    this.read.length = 0;
    this.questionTaps = false;
    this.sig = NaN;
    const walk = (list: readonly Thing[], depth: number | null, seen: boolean, inAnswer: boolean, marked: boolean): void => {
      for (const o of list) {
        const t = o as Placed & { depth?: number; alpha?: number; list?: Thing[]; type: string; getBounds?: (out: Phaser.Geom.Rectangle) => Phaser.Geom.Rectangle };
        const d = depth ?? t.depth ?? 0;
        const vis = seen && t.visible !== false;
        const mark = marked || isNotAnAnswer(o);
        if (vis && o.input?.enabled && BAR_BUTTONS.test(o.name)) {
          const bar = this.boxOf(o);
          if (bar) this.bar.push(bar);
        }
        if (d >= DEPTH || NOT_READ.test(o.name)) continue;
        const takes = !!o.input && !NOT_ANSWERS.test(o.name);
        if (mark) {
          if (vis && o.input?.enabled) this.questionTaps = true;
          // The question: no solid part of a curtain lies on it.
          const q = vis ? (o.input?.enabled ? this.boxOf(o) : this.seenBox(t)) : null;
          if (q) this.read.push(q);
        } else if (takes) this.cands.push(t);
        else if (vis && !inAnswer && READ_TYPES.has(t.type) && (t.alpha ?? 1) > 0.2) {
          const b = this.seenBox(t);
          if (b) this.read.push(b);
        }
        if (Array.isArray(t.list)) walk(t.list, d, vis, inAnswer || takes, mark);
      }
    };
    walk(this.scene.children.list, null, true, false, false);
  }

  private seenBox(t: { getBounds?: (out: Phaser.Geom.Rectangle) => Phaser.Geom.Rectangle }): CueBox | null {
    const b = t.getBounds?.(this.rect);
    if (!b || !(b.width > 0) || !(b.height > 0)) return null;
    // The panel's own pictures behind the game are not something to keep off.
    if (b.width >= PANEL.w * 0.9 && b.height >= PANEL.h * 0.6) return null;
    return { x: b.centerX, y: b.centerY, w: b.width, h: b.height };
  }

  /** One number for where everything that may take a tap is now, and whether it does: when it changes, the curtains are placed again. */
  private signature(): number {
    let s = this.host.free().length * 7919;
    const named = this.scene.data.get(CUE_SURFACE) as (CueBox & { question?: CueBox | number }) | null | undefined;
    if (named) s += named.x + named.y * 3 + named.w * 5 + named.h * 7 + (typeof named.question === 'number' ? named.question * 11 : named.question ? named.question.y * 11 + named.question.h * 13 : 0);
    for (let i = 0; i < this.cands.length; i++) {
      const c = this.cands[i]!;
      let v = c.input?.enabled && c.active ? 1 : 0;
      let w = (i + 1) * 31;
      for (let o: Placed | null | undefined = c; o; o = o.parentContainer as Placed | null | undefined) {
        if (!o.visible) v = 0;
        w += o.x * 3 + o.y * 5 + o.scaleX * 101 + o.scaleY * 103;
      }
      s += v * w;
    }
    return s;
  }

  private visible(c: Placed): boolean {
    for (let o: Placed | null | undefined = c; o; o = o.parentContainer as Placed | null | undefined) if (!o.visible) return false;
    return true;
  }

  private boxOf(o: Thing): CueBox | null {
    const t = o as Thing & Phaser.GameObjects.Components.Transform & { displayOriginX?: number; displayOriginY?: number; getBounds?: (out: Phaser.Geom.Rectangle) => Phaser.Geom.Rectangle };
    const area = o.input?.hitArea as unknown;
    let x: number, y: number, w: number, h: number;
    if (area instanceof Phaser.Geom.Rectangle) ({ x, y, width: w, height: h } = area);
    else if (area instanceof Phaser.Geom.Circle) [x, y, w, h] = [area.x - area.radius, area.y - area.radius, area.radius * 2, area.radius * 2];
    else if (area instanceof Phaser.Geom.Ellipse) [x, y, w, h] = [area.x - area.width / 2, area.y - area.height / 2, area.width, area.height];
    else {
      const b = t.getBounds?.(this.rect);
      return b ? { x: b.centerX, y: b.centerY, w: b.width, h: b.height } : null;
    }
    if (typeof t.getWorldTransformMatrix !== 'function') return null;
    const m = t.getWorldTransformMatrix(this.mat, this.parentMat);
    const ox = t.displayOriginX ?? 0;
    const oy = t.displayOriginY ?? 0;
    let l = Infinity, r = -Infinity, u = Infinity, d = -Infinity;
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as const) {
      m.transformPoint(cx - ox, cy - oy, this.pt);
      l = Math.min(l, this.pt.x);
      r = Math.max(r, this.pt.x);
      u = Math.min(u, this.pt.y);
      d = Math.max(d, this.pt.y);
    }
    return { x: (l + r) / 2, y: (u + d) / 2, w: r - l, h: d - u };
  }

  /** Where the answers are now, and where each one's curtain hangs. */
  private place(): void {
    const all: CueBox[] = [];
    for (const c of this.cands) {
      if (!c.input?.enabled || !c.active || !this.visible(c)) continue;
      const box = this.boxOf(c);
      // The panel's own sheet behind the game takes every tap: it is not an answer.
      if (box && !(box.w >= PANEL.w && box.h >= PANEL.h)) all.push(box);
    }
    // A spot a view keeps free takes its tap all along, like the bar: no curtain on it, and none may lie on it.
    const free = this.host.free();
    const found = notKeptFree(all, free);
    const boxes = asSeen(cueAnswers(found, CUE_AREA, surfaceOf(this.scene), PANEL, this.questionTaps || found.length < all.length), this.read);
    // The question a view named on its surface is read like any word or picture: the curtain keeps off it.
    const question = questionOf(this.scene);
    const room = { keepOff: free.length ? [...this.bar, ...free] : this.bar, answers: boxes, read: question ? [...this.read, question] : this.read, within: PANEL };
    const same = boxes.length === this.slots.length && boxes.every((b, i) => b.big === this.slots[i]!.box.big);
    // While the cue leaves, the curtains it had go up where their answers are; a round drawn again gets none.
    if (!same && !this.machine.holding) return;
    if (!same) {
      this.dropSlots();
      this.slots = boxes.map((box) => ({ box, hang: curtainOver(box, room), clothKey: '', rodKey: '', k: -1, placed: false }));
      return;
    }
    for (let i = 0; i < boxes.length; i++) {
      const s = this.slots[i]!;
      const hang = curtainOver(boxes[i]!, room);
      const was = s.hang;
      s.box = boxes[i]!;
      if (hang.x === was.x && hang.top === was.top && hang.w === was.w && hang.h === was.h && hang.band === was.band && hang.hem === was.hem && hang.rod === was.rod && hang.cut === was.cut) continue;
      if (hang.w !== was.w || hang.h !== was.h || hang.band !== was.band || hang.hem !== was.hem || hang.rod !== was.rod || hang.cut !== was.cut) s.clothKey = s.rodKey = '';
      s.hang = hang;
      s.placed = false;
    }
  }

  private drawAnswers(still: boolean): void {
    const m = this.machine;
    const n = this.slots.length;
    if (n === 0) return;
    // Every curtain hangs and none has moved: there is nothing to do.
    const hung = m.hung(n);
    const fade = m.fades;
    for (let i = 0; i < n; i++) {
      const slot = this.slots[i]!;
      const k = hung ? 1 : m.answer(i);
      if (k === slot.k && slot.placed) continue;
      slot.k = k;
      if (k <= 0) {
        slot.cloth?.setVisible(false);
        slot.rod?.setVisible(false);
        continue;
      }
      const { x, top, rodY, rod } = slot.hang;
      if (!slot.clothKey) {
        slot.clothKey = this.clothTex(slot.hang);
        slot.rodKey = this.rodTex(slot.hang.w, rod !== 'full', !slot.hang.cut && rod !== 'ghost');
        if (slot.cloth?.isCropped) slot.cloth.setCrop();
        slot.cloth?.setTexture(slot.clothKey);
        slot.rod?.setTexture(slot.rodKey);
      }
      slot.cloth ??= this.take(slot.clothKey, slot.box.big ? 'cue-surface' : 'cue-cloth', DEPTH).setOrigin(0.5, 0);
      slot.rod ??= this.take(slot.rodKey, 'cue-rod', DEPTH + 0.2);
      slot.placed = true;
      slot.cloth.setVisible(true).setPosition(x, top);
      // The cloth unrolls from its rod and rolls back up to it: the band shows first and the hem only when it hangs, so no solid part ever passes over the answer.
      if (fade || still || k >= 1) {
        if (slot.cloth.isCropped) slot.cloth.setCrop();
        slot.cloth.setAlpha(fade || still ? k : 1);
      } else slot.cloth.setCrop(0, 0, slot.hang.w, Math.max(2, Math.round(slot.hang.h * outCubic(k)))).setAlpha(Math.min(1, k * 2.2));
      slot.rod
        .setVisible(true)
        .setPosition(x, rodY)
        .setAlpha((rod === 'ghost' ? GHOST : 1) * (fade || still ? k : Math.min(1, k * 2.2)));
    }
  }

  /** An answer comes alive: a ring of light pops on it (a still glow that fades, in Calm), with three small stars after a game's opening. All of it is gone by the time the cue is. */
  private pop(b: CueAnswer, i: number, t: CueTiming, still: boolean, sparks: boolean, depth: number): void {
    const m = this.machine;
    const d = b.big ? Math.min(b.w, b.h) * 0.5 : Math.max(b.w, b.h) + 36;
    const ring = this.take(this.ringTex(), 'cue-pop', depth).setPosition(b.x, b.y).setAlpha(0);
    this.fx.push({
      img: ring,
      from: m.now + i * t.stagger,
      life: popLife(t, i),
      step: (p, img) => {
        if (still) img.setDisplaySize(d, d).setAlpha(Math.sin(p * Math.PI) * 0.85);
        else img.setDisplaySize(d * (0.7 + 0.5 * outCubic(p)), d * (0.7 + 0.5 * outCubic(p))).setAlpha(0.95 * (1 - p * p));
      },
    });
    if (!sparks || still || b.big) return;
    const from = m.now + i * t.stagger + 40;
    const life = Math.min(t.popMs + 120, m.goneAt - from);
    if (life < 120) return;
    for (let j = 0; j < 3; j++) {
      const a = -Math.PI / 2 + (j - 1) * 0.9 + (i % 2 ? 0.2 : -0.2);
      const far = Math.max(b.w, b.h) / 2 + 26;
      const spark = this.take(this.sparkTex(), 'cue-spark', depth + 0.1).setPosition(b.x, b.y).setAlpha(0);
      this.fx.push({
        img: spark,
        from,
        life,
        step: (p, img) =>
          img
            .setPosition(b.x + Math.cos(a) * far * (0.55 + 0.55 * outCubic(p)), b.y + Math.sin(a) * far * (0.55 + 0.55 * outCubic(p)))
            .setScale(0.5 + 0.6 * Math.sin(p * Math.PI))
            .setRotation(p * 1.2)
            .setAlpha(Math.sin(p * Math.PI)),
      });
    }
  }

  private runFx(): void {
    const now = this.machine.now;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      const p = (now - f.from) / f.life;
      if (p >= 1 || (f.dieAt !== undefined && now >= f.dieAt)) {
        this.give(f.img);
        this.fx.splice(i, 1);
      } else if (p >= 0) {
        f.step(p, f.img);
        if (f.dieAt !== undefined) f.img.setAlpha(f.img.alpha * unit((f.dieAt - now) / CUE_TIMING.short.outMs));
      }
    }
  }

  // The guide --------------------------------------------------------------------------------

  /**
   * The guide's part: a copy of her picture drawn over her, bigger and a step to the side (she has
   * stepped forward to speak; it follows her own hop and bob), a warm glow behind it, and rings of
   * sound while a voice is sounding (two that do not move, in Calm). All of it stays in the bar row.
   */
  private drawGuide(still: boolean): void {
    const guide = this.guideImg;
    const rest = this.rest;
    if (!guide || !rest) return;
    const m = this.machine;
    const k = m.guide();
    const speaking = m.holding && this.host.speaking();
    if (!still && speaking && m.now - this.lastRing >= RING_EVERY_MS) this.ring();
    // She stands as she was last drawn: nothing to set.
    const d = this.guideDrawn;
    const flags = (still ? 1 : 0) + (speaking ? 2 : 0);
    if (d[0] === k && d[1] === guide.x && d[2] === guide.y && d[3] === guide.rotation && d[4] === guide.scaleX && d[5] === guide.scaleY && d[6] === flags) return;
    d[0] = k;
    d[1] = guide.x;
    d[2] = guide.y;
    d[3] = guide.rotation;
    d[4] = guide.scaleX;
    d[5] = guide.scaleY;
    d[6] = flags;
    const e = still ? 1 : outBack(k);
    const step = 1 + STEP * e;
    this.halo ??= this.take(this.glowTex(), 'cue-halo', DEPTH + 1.2);
    this.copy ??= this.take(Tex.Guide, 'cue-guide', DEPTH + 1.5);
    const cx = rest.x + STEP_X * e + (guide.x - rest.x);
    // She grows from her feet, and her feet stay over the bar row's lower edge.
    const half = (guide.displayHeight * step) / 2;
    const cy = Math.min(rest.y - (guide.displayHeight * (step - 1)) / 2 + (guide.y - rest.y) * step, FEET - half);
    this.halo
      .setPosition(Math.round(cx), Math.round(cy + 4))
      .setScale(step / (1 + STEP))
      .setAlpha(0.85 * k);
    this.copy
      .setPosition(cx, cy)
      .setRotation(guide.rotation)
      .setScale(guide.scaleX * step, guide.scaleY * step)
      .setAlpha(still ? k : Math.min(1, k * 3));
    if (!still) {
      // Calm was switched off in the middle of a wait: its two rings go, and the moving ones take over.
      if (this.stillRings.length) {
        for (const r of this.stillRings) this.give(r);
        this.stillRings = [];
      }
      return;
    }
    if (this.stillRings.length === 0) this.stillRings = [0.62, 0.92].map((s) => this.take(this.soundTex(), 'cue-sound', DEPTH + 1.3).setScale(s));
    this.stillRings.forEach((r, i) => r.setPosition(cx, cy - 4).setVisible(speaking).setAlpha(k * (i ? 0.4 : 0.5)));
  }

  /** One ring of sound spreading from the guide. It stays close to her, and is faint by the time it has left her picture: the bar's buttons beside her and the game under her are left clear. */
  private ring(): void {
    const rest = this.rest;
    if (!rest) return;
    this.lastRing = this.machine.now;
    // From her head, growing evenly; by the time a ring has grown past the bar row (about half way) it is a sixth as strong, so it hides nothing of the game under her. It ends when it has faded too far to be seen (a twentieth), so there is seldom a second one to paint.
    const img = this.take(this.soundTex(), 'cue-sound', DEPTH + 1.3).setPosition(rest.x + STEP_X, rest.y - 10).setAlpha(0);
    this.fx.push({ img, from: this.machine.now, life: 1100, sound: true, step: (p, i) => i.setScale(0.4 + 0.4 * p).setAlpha(0.8 * (1 - 0.69 * p) ** 2.5 * unit((1 - p) * 8)) });
  }

  // The pictures, painted once -----------------------------------------------------------------

  private paint(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, sized = false): string {
    if (this.scene.textures.exists(key)) return key;
    const tex = createCanvasTexture(this.scene, key, w, h);
    if (!tex) return Tex.Star;
    draw(tex.getContext());
    tex.refresh();
    if (sized) this.sized.add(key);
    return key;
  }

  /**
   * The curtain: thin lilac cloth in soft folds, so the answer is plain to see through it. Where
   * the curtain has room clear of the answer it has a striped band at the top (`band` px) and a
   * striped, scalloped hem (`hem` px): cream and lilac stripes, so one of the two shows on any
   * colour. Without that room the cloth is see-through from top to bottom. Its dark edge line is
   * drawn round the band and the hem, and down the sides where the cloth reaches past the answer;
   * where an edge lies on or right beside the answer (`cut`, no band, no hem) the line is soft.
   */
  private clothTex({ w, h, band, hem, cut }: CurtainBox): string {
    return this.paint(
      `cue.cloth.${w}x${h}.${band}.${hem}${cut ? '.c' : ''}`,
      w,
      h,
      (c) => {
        const n = Math.max(3, Math.round(w / 40));
        const r = hem ? Math.min(w / (2 * n), hem * 0.5) : 0;
        const edge = (): void => {
          c.beginPath();
          c.moveTo(1.5, 0);
          c.lineTo(w - 1.5, 0);
          c.lineTo(w - 1.5, h - r - 1.5);
          if (r > 0) for (let i = 0; i < n; i++) c.ellipse(w - (w / n) * (i + 0.5), h - r - 1.5, w / (2 * n) - 0.5, r, 0, 0, Math.PI);
          else c.lineTo(1.5, h - 1.5);
          c.lineTo(1.5, 0);
          c.closePath();
        };
        edge();
        const fill = c.createLinearGradient(0, 0, 0, h);
        fill.addColorStop(0, rgba(P.lilac, 0.31));
        fill.addColorStop(1, rgba(P.lilac, 0.27));
        c.fillStyle = fill;
        c.fill();
        c.save();
        edge();
        c.clip();
        const stripes = Math.max(3, Math.round(w / 30)) * 2 + 1;
        const solid: [number, number][] = [];
        if (band) solid.push([0, band]);
        if (hem) solid.push([h - hem, h]);
        for (const [y0, y1] of solid)
          for (let j = 0; j < stripes; j++) {
            c.fillStyle = j % 2 ? P.cream : P.lilac;
            c.fillRect((w / stripes) * j, y0, w / stripes + 0.5, y1 - y0);
          }
        c.strokeStyle = rgba(P.night, 0.55);
        c.lineWidth = 2;
        for (const y of [...(band ? [band - 1] : []), ...(hem ? [h - hem + 1] : [])]) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
        // Folds: a soft shade and a soft light, side by side, down the cloth, clear of its edge lines.
        c.beginPath();
        c.rect(4, band || 4, w - 8, h - (band || 4) - (hem || 4));
        c.clip();
        const folds = Math.max(2, Math.round(w / 52));
        for (let j = 0; j < folds; j++) {
          const x = (w / folds) * (j + 0.5);
          for (const [dx, colour] of [[-7, rgba(P.night, 0.08)], [7, rgba(P.white, 0.14)]] as const) {
            const g = c.createLinearGradient(x + dx - 9, 0, x + dx + 9, 0);
            g.addColorStop(0, rgba(P.white, 0));
            g.addColorStop(0.5, colour);
            g.addColorStop(1, rgba(P.white, 0));
            c.fillStyle = g;
            c.fillRect(x + dx - 9, band, 18, h - band - hem);
          }
        }
        c.restore();
        c.lineWidth = 3.5;
        edge();
        c.strokeStyle = rgba(P.night, SOFT_EDGE);
        c.stroke();
        c.beginPath();
        if (band) c.rect(0, 0, w, band);
        if (hem) c.rect(0, h - hem, w, hem);
        if (!cut) {
          c.rect(0, band, 6, h - band - hem);
          c.rect(w - 6, band, 6, h - band - hem);
        }
        c.clip();
        edge();
        c.strokeStyle = rgba(P.night, EDGE);
        c.stroke();
      },
      true,
    );
  }

  /** The rod: ROD_FULL tall, or ROD_SLIM where there is little room. With `knobs` they stand ROD_PAST past the cloth on each side; else the rod is as wide as the cloth. */
  private rodTex(w: number, slim: boolean, knobs: boolean): string {
    const tall = slim ? ROD_SLIM : ROD_FULL;
    const knob = tall / 2 - 0.75;
    const bar = slim ? 4 : 7;
    const wide = w + (knobs ? 2 * ROD_PAST : 0);
    return this.paint(
      `cue.rod.${w}.${slim ? 's' : 'f'}${knobs ? '' : 'c'}`,
      wide,
      tall,
      (c) => {
        c.lineWidth = slim ? 1.5 : 2;
        c.strokeStyle = P.woodDark;
        c.fillStyle = P.wood;
        c.beginPath();
        c.roundRect(knob, (tall - bar) / 2, wide - 2 * knob, bar, bar / 2);
        c.fill();
        c.stroke();
        for (const x of [knob + 0.75, wide - knob - 0.75]) {
          c.beginPath();
          c.arc(x, tall / 2, knob, 0, TAU);
          c.fill();
          c.stroke();
        }
        if (slim) return;
        c.strokeStyle = rgba(P.white, 0.45);
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(2 * knob + 6, tall / 2 - 1.5);
        c.lineTo(wide - 2 * knob - 6, tall / 2 - 1.5);
        c.stroke();
      },
      true,
    );
  }

  private glowTex(): string {
    const r = GLOW / 2;
    return this.paint('cue.glow', GLOW, GLOW, (c) => {
      const g = c.createRadialGradient(r, r, r / 10, r, r, r);
      g.addColorStop(0, rgba(P.flameCore, 0.95));
      g.addColorStop(0.45, rgba(P.sun, 0.6));
      g.addColorStop(1, rgba(P.sun, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, GLOW, GLOW);
    });
  }

  /** The ring of light that pops on an answer. */
  private ringTex(): string {
    return this.paint('cue.ring', 200, 200, (c) => {
      const g = c.createRadialGradient(100, 100, 0, 100, 100, 100);
      g.addColorStop(0.5, rgba(P.sun, 0));
      g.addColorStop(0.72, rgba(P.sun, 0.9));
      g.addColorStop(0.8, rgba(P.flameCore, 1));
      g.addColorStop(0.9, rgba(P.sun, 0.55));
      g.addColorStop(1, rgba(P.sun, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, 200, 200);
    });
  }

  /** A ring of sound, in the guide's own green with a white middle, so it shows on cream and on wood. */
  private soundTex(): string {
    return this.paint('cue.sound', 200, 200, (c) => {
      const g = c.createRadialGradient(100, 100, 0, 100, 100, 100);
      g.addColorStop(0.72, rgba(P.guideShade, 0));
      g.addColorStop(0.8, rgba(P.guideShade, 0.95));
      g.addColorStop(0.86, rgba(P.white, 0.95));
      g.addColorStop(0.92, rgba(P.guideShade, 0.6));
      g.addColorStop(1, rgba(P.guideShade, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, 200, 200);
    });
  }

  /** A four-point star. */
  private sparkTex(): string {
    return this.paint('cue.spark', 40, 40, (c) => {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const d = i % 2 ? 17 * 0.38 : 17;
        c.lineTo(20 + Math.cos(a) * d, 20 + Math.sin(a) * d);
      }
      c.closePath();
      c.fillStyle = P.star;
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = P.goldDark;
      c.stroke();
    });
  }
}
