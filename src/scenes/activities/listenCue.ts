/**
 * The listening cue, drawn for the games (backlog t-117; the rules are in src/core/listenCue.ts).
 *
 * While taps wait for the guide a little curtain hangs in front of each answer: thin lilac cloth on
 * a wooden rod, between a striped band and a striped hem, so the answer is plain to see through it
 * and the curtain shows on any colour. The guide steps forward, bigger, with a warm glow and rings
 * of sound while a voice is sounding. When taps open the curtains go up one after another, a ring
 * of light pops on each answer and "your turn" sounds (YOUR_TURN). Then nothing of the cue is left.
 *
 * What it keeps to:
 * - it never touches a game's own things. The answers are found (everything in the game that takes
 *   a tap), and the cue is drawn over them and over a copy of the guide, so no game is edited and
 *   nothing a game moves can be left out of place. A view speaks up only for a thing that takes a
 *   tap and is not an answer, or for a surface the scene itself listens on (cueMarks.ts);
 * - what is asked about (a sign, a picture, a number) takes no tap, so it gets no curtain. A
 *   surface played on (a page to draw on, a path to trace) gets one curtain over the whole of it,
 *   and the model shape or the picture reads through the cloth;
 * - the bar is left as it is, bright and working;
 * - after a wrong try the cloth fades in where it hangs: nothing comes down on the answer just
 *   tapped, and nothing sounds;
 * - a tap on a curtain does not move it: the guide answers (her bob, a ring of sound), so the eye
 *   goes to the one who is talking;
 * - Calm, or a device that asks for reduced motion: fades only. Nothing moves or changes size;
 * - with the first-time "how to play" card up nothing of the cue is drawn over the card: its own
 *   "Let's play!" is pale while it waits (TutorialOverlay), and gets the ring of light when the
 *   voice ends. The curtains hang on the game behind the card, and are there when the card closes
 *   if the guide is still speaking;
 * - nothing here is a tween: every piece is placed each frame from the time since the cue came in
 *   or began to leave, so a cue cut short, started again or closed with the game is never left half way.
 *
 * Marks on #game for the tests and tools: `data-cue` (`hold:full`, `hold:short`, `hold:guide`,
 * `open` while it leaves, `none`) and `data-cue-things` (how many pieces are drawn: 0 when it is gone).
 */
import Phaser from 'phaser';
import { ACTIVITY_AREA, ACTIVITY_PANEL } from '../../core/layout';
import type { HoldKind } from '../../core/listen';
import {
  answersIn,
  biggerForm,
  cueAnswers,
  cueForm,
  cueTiming,
  CUE_TIMING,
  curtainOver,
  notKeptFree,
  GAP_MS,
  goneAt,
  grownForm,
  presence,
  RING_EVERY_MS,
  unit,
  WRONG_DELAY_MS,
  YOUR_TURN,
  type CueAnswer,
  type CueBox,
  type CueForm,
  type CueTiming,
  type CurtainBox,
} from '../../core/listenCue';
import { PaletteHex } from '../../core/palette';
import type { Tone } from '../../core/sound';
import { TUTORIAL_CARD } from '../../core/tutorials';
import { markState } from '../../services';
import { createCanvasTexture } from '../canvasTexture';
import { Tex } from '../textures';
import { isNotAnAnswer, playSurface, surfaceOf } from './cueMarks';

export interface CueHost {
  /** Calm, or the device asks for reduced motion. */
  still(): boolean;
  play(tones: readonly Tone[]): void;
  /** A voice is sounding now. */
  speaking(): boolean;
  /** How much longer the wait is expected to last, in ms (0: not known, or over). */
  leftMs(): number;
  /** The first-time "how to play" card is up. */
  cardUp(): boolean;
  /** The spots a view keeps free while the guide speaks (keepFree), by their middle. */
  free(): readonly CueBox[];
}

type Img = Phaser.GameObjects.Image;

interface Slot {
  box: CueAnswer;
  /** Where its curtain hangs (clear of the bar's buttons). */
  hang: CurtainBox;
  cloth?: Img;
  rod?: Img;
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
/** The bar's buttons: free while the guide speaks, so no curtain may lie on one. */
const BAR_BUTTONS = /^(activity-(guide|help|close)|mode-)/;
const between = (left: number, top: number, right: number, bottom: number): CueBox => ({ x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top });
/** Where the game is played, under the panel's bar row; and the whole panel, where a view may have buttons of its own in the bar row. */
export const CUE_AREA: CueBox = between(ACTIVITY_AREA.left - 14, ACTIVITY_AREA.top, ACTIVITY_AREA.right + 14, ACTIVITY_AREA.bottom + 6);
const PANEL: CueBox = between(ACTIVITY_PANEL.x + 4, ACTIVITY_PANEL.y + 4, ACTIVITY_PANEL.x + ACTIVITY_PANEL.width - 4, ACTIVITY_PANEL.y + ACTIVITY_PANEL.height - 4);
const LETS_PLAY: CueAnswer = { x: TUTORIAL_CARD.controls.play.x, y: TUTORIAL_CARD.controls.y, w: TUTORIAL_CARD.controls.play.width, h: TUTORIAL_CARD.controls.size - 8, big: false };
/** Under the listening shield (90) and the speaker picture (91). The ring of light on "Let's play!" is over the card (500 and up). */
const DEPTH = 88;
const CARD_DEPTH = 530;
const TAU = Math.PI * 2;
/** The answers are looked for again this often while the cue is up (a round drawn again, a thing that moved). */
const FIND_EVERY = 6;
/** How much bigger the guide is while she speaks, and how far she steps toward the game. */
const STEP = 0.3;
const STEP_X = 6;
const STEP_Y = 14;
const GLOW = 116;

const rgba = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const outCubic = (k: number): number => 1 - (1 - k) ** 3;
const outBack = (k: number): number => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

const P = PaletteHex;

export class ListenCue {
  private now = 0;
  private frame = 0;
  private form: CueForm | null = null;
  private kind: HoldKind = 'other';
  /** When the guide's part came in, when the answers' part did (later after a wrong try), and when the cue began to leave. */
  private inAt = 0;
  private answersAt = 0;
  private outAt: number | null = null;
  private lastOutAt: number | null = null;
  private outForm: CueForm = 'short';
  private pendingOpen: { fanfare: boolean } | null = null;
  private slots: Slot[] = [];
  private readonly fx: Fx[] = [];
  private readonly sized = new Set<string>();
  private readonly rest: { x: number; y: number } | null;
  private copy?: Img;
  private halo?: Img;
  private stillRings: Img[] = [];
  private lastRing = -1e9;
  private shown = -1;
  private marked = '';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: CueHost,
  ) {
    const guide = this.guide();
    this.rest = guide ? { x: guide.x, y: guide.y } : null;
    // A surface is named by the view that is about to be made; the last game's is forgotten.
    playSurface(scene, null);
    this.mark('none');
    markState('cueThings', 0);
  }

  /** Taps wait from now (or go on waiting, for something else). */
  hold(kind: HoldKind, expectedMs: number): void {
    const form = cueForm(kind, expectedMs);
    this.pendingOpen = null;
    if (this.form !== null && this.outAt === null) {
      // Still up: it only ever grows (a question asked inside the opening stays the opening's).
      const bigger = biggerForm(this.form, form);
      if (this.form === 'guide' && bigger !== 'guide') this.answersAt = answersIn(this.now, 0, this.lastOutAt);
      this.form = bigger;
    } else {
      this.clear();
      this.form = form;
      this.kind = kind;
      this.inAt = this.now;
      this.answersAt = answersIn(this.now, kind === 'wrong' && !this.host.still() ? WRONG_DELAY_MS : 0, this.lastOutAt);
      this.outAt = null;
    }
    this.mark(`hold:${this.form}`);
  }

  /**
   * The wait is over. `fanfare` is false when nothing opens (the game is done). It takes effect
   * with the next frame: a wait that is followed at once by another (a hint, then its question; an
   * explanation cut short, then the short question) is one cue, not two.
   */
  open(fanfare: boolean): void {
    if (this.form === null || this.outAt !== null) return;
    this.pendingOpen = { fanfare };
  }

  /** A tap that has to wait landed on the game: the guide answers it. The curtain under the finger does not move. */
  nudge(): void {
    if (this.form === null || this.outAt !== null || this.host.still()) return;
    if (this.now - this.lastRing >= GAP_MS) this.ring();
  }

  update(delta: number): void {
    this.now += delta;
    if (this.form === null && this.fx.length === 0) return;
    this.frame++;
    if (this.pendingOpen) this.leave(this.pendingOpen.fanfare);
    if (this.form !== null) {
      const still = this.host.still();
      if (this.outAt === null) {
        const grown = grownForm(this.form, this.kind, this.now - this.inAt, this.host.leftMs());
        if (grown !== this.form) {
          if (this.form === 'guide') this.answersAt = answersIn(this.now, 0, this.lastOutAt);
          this.form = grown;
          this.mark(`hold:${grown}`);
        }
        if (this.frame % FIND_EVERY === 0 || this.slots.length === 0) this.findAnswers();
      }
      const t = cueTiming(this.outAt === null ? this.form : this.outForm, still);
      this.drawGuide(t, still);
      this.drawAnswers(t, still);
      if (this.outAt !== null && this.now >= goneAt(this.outAt, this.slots.length, t)) this.clear();
    }
    this.runFx();
    this.count();
    if (this.form === null && this.fx.length === 0) this.mark('none');
  }

  destroy(): void {
    this.clear();
    for (const f of this.fx) f.img.destroy();
    this.fx.length = 0;
    for (const key of this.sized) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.sized.clear();
    this.mark('none');
    markState('cueThings', 0);
  }

  // The state --------------------------------------------------------------------------------

  private mark(value: string): void {
    if (value === this.marked) return;
    this.marked = value;
    markState('cue', value);
  }

  private leave(fanfare: boolean): void {
    this.pendingOpen = null;
    if (this.form === null || this.outAt !== null) return;
    const still = this.host.still();
    this.outForm = this.form;
    this.outAt = this.lastOutAt = this.now;
    for (const f of this.fx) if (f.sound) f.dieAt = this.now + CUE_TIMING.short.outMs;
    // Nothing opens (the game is over), or only the guide showed the wait: the cue just goes.
    if (!fanfare || this.form === 'guide') {
      this.mark(this.form === 'guide' ? 'open' : 'none');
      return;
    }
    this.mark('open');
    this.host.play(YOUR_TURN[this.form === 'full' ? 'full' : 'short']);
    const t = cueTiming(this.form, still);
    // With the "how to play" card up it is "Let's play!" that wakes.
    if (this.host.cardUp()) this.pop(LETS_PLAY, 0, t, still, false, CARD_DEPTH);
    else this.slots.forEach((slot, i) => this.pop(slot.box, i, t, still, this.form === 'full', DEPTH + 0.8));
  }

  /** Everything the cue drew for this wait goes, at once (the rings of light finish on their own). */
  private clear(): void {
    this.dropSlots();
    this.copy?.destroy();
    this.halo?.destroy();
    this.copy = this.halo = undefined;
    for (const r of this.stillRings) r.destroy();
    this.stillRings = [];
    this.form = null;
    this.outAt = null;
    this.pendingOpen = null;
  }

  private dropSlots(): void {
    for (const s of this.slots) {
      s.cloth?.destroy();
      s.rod?.destroy();
    }
    this.slots = [];
  }

  private count(): void {
    const seen = (i: Img | undefined): number => (i && i.visible && i.alpha > 0.01 ? 1 : 0);
    let n = this.fx.length + seen(this.copy) + seen(this.halo);
    for (const s of this.slots) n += seen(s.cloth) + seen(s.rod);
    for (const r of this.stillRings) n += seen(r);
    if (n === this.shown) return;
    this.shown = n;
    markState('cueThings', n);
  }

  // The answers ------------------------------------------------------------------------------

  private readonly mat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly parentMat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly pt = new Phaser.Math.Vector2();
  /** The bar's buttons as they stand now: curtains keep off them. */
  private readonly keepOff: CueBox[] = [];
  /** The game has a thing that takes a tap and is marked "not an answer" (the question's own picture). */
  private questionTaps = false;

  /** Everything in the game that takes a tap, as boxes on the screen. */
  private found(): CueBox[] {
    const out: CueBox[] = [];
    this.keepOff.length = 0;
    this.questionTaps = false;
    const walk = (list: readonly Phaser.GameObjects.GameObject[], depth: number | null): void => {
      for (const o of list) {
        const t = o as Phaser.GameObjects.GameObject & { depth?: number; visible?: boolean; list?: Phaser.GameObjects.GameObject[] };
        if (t.visible === false) continue;
        if (isNotAnAnswer(o)) {
          if (o.input?.enabled) this.questionTaps = true;
          continue;
        }
        const d = depth ?? t.depth ?? 0;
        if (o.input?.enabled && BAR_BUTTONS.test(o.name)) {
          const bar = this.boxOf(o);
          if (bar) this.keepOff.push(bar);
        }
        if (d >= DEPTH) continue;
        if (Array.isArray(t.list)) walk(t.list, d);
        if (!o.input?.enabled || NOT_ANSWERS.test(o.name)) continue;
        const box = this.boxOf(o);
        // The panel's own sheet behind the game takes every tap: it is not an answer.
        if (box && !(box.w >= PANEL.w && box.h >= PANEL.h)) out.push(box);
      }
    };
    walk(this.scene.children.list, null);
    return out;
  }

  private boxOf(o: Phaser.GameObjects.GameObject): CueBox | null {
    const t = o as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & { displayOriginX?: number; displayOriginY?: number; getBounds?: () => Phaser.Geom.Rectangle };
    const area = o.input?.hitArea as unknown;
    let x: number, y: number, w: number, h: number;
    if (area instanceof Phaser.Geom.Rectangle) ({ x, y, width: w, height: h } = area);
    else if (area instanceof Phaser.Geom.Circle) [x, y, w, h] = [area.x - area.radius, area.y - area.radius, area.radius * 2, area.radius * 2];
    else if (area instanceof Phaser.Geom.Ellipse) [x, y, w, h] = [area.x - area.width / 2, area.y - area.height / 2, area.width, area.height];
    else {
      const b = t.getBounds?.();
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

  private findAnswers(): void {
    const all = this.found();
    // A spot a view keeps free takes its tap all along, like the bar: no curtain on it, and none may lie on it.
    const free = this.host.free();
    const found = notKeptFree(all, free);
    this.keepOff.push(...free);
    const boxes = cueAnswers(found, CUE_AREA, surfaceOf(this.scene), PANEL, this.questionTaps || found.length < all.length);
    const near = (a: CueAnswer, b: CueAnswer): boolean => a.big === b.big && Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3 && Math.abs(a.w - b.w) < 3 && Math.abs(a.h - b.h) < 3;
    if (boxes.length === this.slots.length && boxes.every((b, i) => b.big === this.slots[i]!.box.big)) {
      // The same answers, moved or not: the pieces follow them.
      if (!boxes.every((b, i) => near(this.slots[i]!.box, b))) {
        this.slots.forEach((s, i) => {
          s.box = boxes[i]!;
          s.hang = curtainOver(s.box, this.keepOff);
        });
      }
      return;
    }
    // The round was drawn again: the pieces are made for the new places.
    this.dropSlots();
    this.slots = boxes.map((box) => ({ box, hang: curtainOver(box, this.keepOff) }));
  }

  private drawAnswers(t: CueTiming, still: boolean): void {
    const guideOnly = (this.outAt === null ? this.form : this.outForm) === 'guide';
    // After a wrong try the cloth fades in where it hangs and fades away again: nothing comes down on the
    // answer just tapped, and nothing is pulled off it (ruling L4: never a telling-off).
    const fadeIn = still || this.kind === 'wrong';
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i]!;
      const k = guideOnly ? 0 : presence(this.now, i, t, this.answersAt, this.outAt);
      if (k <= 0) {
        slot.cloth?.setVisible(false);
        slot.rod?.setVisible(false);
        continue;
      }
      const b = slot.box;
      const { x, top, w, h } = slot.hang;
      const clothKey = this.clothTex(w, h);
      const rodKey = this.rodTex(w);
      slot.cloth ??= this.scene.add.image(0, 0, clothKey).setOrigin(0.5, 0).setDepth(DEPTH).setName(b.big ? 'cue-surface' : 'cue-cloth');
      slot.rod ??= this.scene.add.image(0, 0, rodKey).setDepth(DEPTH + 0.2).setName('cue-rod');
      if (slot.cloth.texture.key !== clothKey) slot.cloth.setTexture(clothKey);
      if (slot.rod.texture.key !== rodKey) slot.rod.setTexture(rodKey);
      slot.cloth.setVisible(true).setPosition(x, top + 4);
      if (fadeIn) slot.cloth.setScale(1).setAlpha(k);
      else slot.cloth.setScale(1, Math.max(0.04, outCubic(k))).setAlpha(Math.min(1, k * 2.2));
      slot.rod
        .setVisible(true)
        .setPosition(x, top)
        .setAlpha(Math.min(1, k * 2.2));
    }
  }

  /** An answer comes alive: a ring of light pops on it (a still glow that fades, in Calm), with three small stars after a game's opening. */
  private pop(b: CueAnswer, i: number, t: CueTiming, still: boolean, sparks: boolean, depth: number): void {
    const d = b.big ? Math.min(b.w, b.h) * 0.5 : Math.max(b.w, b.h) + 36;
    const ring = this.scene.add.image(b.x, b.y, this.ringTex()).setDepth(depth).setAlpha(0).setName('cue-pop');
    this.fx.push({
      img: ring,
      from: this.now + i * t.stagger,
      life: t.popMs,
      step: (p, img) => {
        if (still) img.setDisplaySize(d, d).setAlpha(Math.sin(p * Math.PI) * 0.85);
        else img.setDisplaySize(d * (0.7 + 0.5 * outCubic(p)), d * (0.7 + 0.5 * outCubic(p))).setAlpha(0.95 * (1 - p * p));
      },
    });
    if (!sparks || still || b.big) return;
    for (let j = 0; j < 3; j++) {
      const a = -Math.PI / 2 + (j - 1) * 0.9 + (i % 2 ? 0.2 : -0.2);
      const far = Math.max(b.w, b.h) / 2 + 26;
      const spark = this.scene.add.image(b.x, b.y, this.sparkTex()).setDepth(depth + 0.1).setAlpha(0).setName('cue-spark');
      this.fx.push({
        img: spark,
        from: this.now + i * t.stagger + 40,
        life: t.popMs + 120,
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
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      const p = (this.now - f.from) / f.life;
      if (p >= 1 || (f.dieAt !== undefined && this.now >= f.dieAt)) {
        f.img.destroy();
        this.fx.splice(i, 1);
      } else if (p >= 0) {
        f.step(p, f.img);
        if (f.dieAt !== undefined) f.img.setAlpha(f.img.alpha * unit((f.dieAt - this.now) / CUE_TIMING.short.outMs));
      }
    }
  }

  // The guide --------------------------------------------------------------------------------

  private guide(): Img | null {
    return this.scene.children.getByName('activity-guide') as Img | null;
  }

  /**
   * The guide's part: a copy of her picture drawn over her, bigger and a step nearer the game (she
   * has stepped forward to speak; it follows her own hop and bob), a warm glow behind it, and rings
   * of sound while a voice is sounding (two that do not move, in Calm).
   */
  private drawGuide(t: CueTiming, still: boolean): void {
    const guide = this.guide();
    const rest = this.rest;
    if (!guide || !rest) return;
    const k = presence(this.now, 0, t, this.inAt, this.outAt);
    const e = still ? 1 : outBack(k);
    const step = 1 + STEP * e;
    const speaking = this.host.speaking() && this.outAt === null;
    this.halo ??= this.scene.add.image(0, 0, this.glowTex()).setDepth(DEPTH + 1.2).setName('cue-halo');
    this.copy ??= this.scene.add.image(0, 0, Tex.Guide).setDepth(DEPTH + 1.5).setName('cue-guide');
    const cx = rest.x + STEP_X * e + (guide.x - rest.x);
    const cy = rest.y + STEP_Y * e + (guide.y - rest.y) * step;
    this.halo
      .setPosition(cx, cy + 4)
      .setDisplaySize(GLOW * step, GLOW * step)
      .setAlpha(0.85 * k);
    this.copy
      .setPosition(cx, cy)
      .setRotation(guide.rotation)
      .setScale(guide.scaleX * step, guide.scaleY * step)
      .setAlpha(still ? k : Math.min(1, k * 3));
    if (still) {
      if (this.stillRings.length === 0) this.stillRings = [0.62, 0.92].map((s) => this.scene.add.image(0, 0, this.soundTex()).setDepth(DEPTH + 1.3).setScale(s).setName('cue-sound'));
      this.stillRings.forEach((r, i) => r.setPosition(cx, cy - 4).setAlpha(speaking ? k * (i ? 0.4 : 0.7) : 0));
      return;
    }
    if (speaking && this.now - this.lastRing >= RING_EVERY_MS) this.ring();
  }

  /** One ring of sound spreading from the guide. It stays close to her: the bar's buttons beside her are left clear. */
  private ring(): void {
    const rest = this.rest;
    if (!rest) return;
    this.lastRing = this.now;
    const img = this.scene.add.image(rest.x + STEP_X, rest.y + 10, this.soundTex()).setDepth(DEPTH + 1.3).setAlpha(0).setName('cue-sound');
    this.fx.push({ img, from: this.now, life: 1600, sound: true, step: (p, i) => i.setScale(0.5 + 0.48 * outCubic(p)).setAlpha(0.8 * (1 - p)) });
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
   * The curtain: thin lilac cloth in soft folds, so the answer is plain to see through it, between a
   * striped band at the top and a striped, scalloped hem. Cream and lilac stripes: one of the two
   * shows on any colour under it, and no stripe crosses a letter.
   */
  private clothTex(w: number, h: number): string {
    return this.paint(
      `cue.cloth.${w}x${h}`,
      w,
      h,
      (c) => {
        const n = Math.max(3, Math.round(w / 40));
        const r = Math.min(w / (2 * n), h * 0.4);
        const band = Math.min(24, h * 0.2);
        const edge = (): void => {
          c.beginPath();
          c.moveTo(1.5, 0);
          c.lineTo(w - 1.5, 0);
          c.lineTo(w - 1.5, h - r);
          for (let i = 0; i < n; i++) c.arc(w - (w / n) * (i + 0.5), h - r - 1.5, w / (2 * n) - 0.5, 0, Math.PI);
          c.lineTo(1.5, 0);
          c.closePath();
        };
        edge();
        const fill = c.createLinearGradient(0, 0, 0, h);
        fill.addColorStop(0, rgba(P.lilac, 0.34));
        fill.addColorStop(1, rgba(P.lilac, 0.28));
        c.fillStyle = fill;
        c.fill();
        c.save();
        edge();
        c.clip();
        const stripes = Math.max(3, Math.round(w / 30)) * 2 + 1;
        for (const [y0, y1] of [[0, band], [h - r - 18, h]] as const)
          for (let j = 0; j < stripes; j++) {
            c.fillStyle = j % 2 ? P.cream : P.lilac;
            c.fillRect((w / stripes) * j, y0, w / stripes + 0.5, y1 - y0);
          }
        c.strokeStyle = rgba(P.night, 0.55);
        c.lineWidth = 2;
        for (const y of [band, h - r - 18]) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
        // Folds: a soft shade and a soft light, side by side, down the cloth.
        const folds = Math.max(2, Math.round(w / 52));
        for (let j = 0; j < folds; j++) {
          const x = (w / folds) * (j + 0.5);
          for (const [dx, colour] of [[-7, rgba(P.night, 0.08)], [7, rgba(P.white, 0.14)]] as const) {
            const g = c.createLinearGradient(x + dx - 9, 0, x + dx + 9, 0);
            g.addColorStop(0, rgba(P.white, 0));
            g.addColorStop(0.5, colour);
            g.addColorStop(1, rgba(P.white, 0));
            c.fillStyle = g;
            c.fillRect(x + dx - 9, 0, 18, h);
          }
        }
        c.restore();
        edge();
        c.lineWidth = 3.5;
        c.strokeStyle = rgba(P.night, 0.7);
        c.stroke();
      },
      true,
    );
  }

  private rodTex(w: number): string {
    return this.paint(
      `cue.rod.${w}`,
      w + 8,
      24,
      (c) => {
        c.lineWidth = 2.5;
        c.strokeStyle = P.woodDark;
        c.fillStyle = P.wood;
        c.beginPath();
        c.roundRect(10, 6, w - 12, 12, 6);
        c.fill();
        c.stroke();
        for (const x of [11, w - 3]) {
          c.beginPath();
          c.arc(x, 12, 9, 0, TAU);
          c.fill();
          c.stroke();
        }
        c.strokeStyle = rgba(P.white, 0.45);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(24, 9.5);
        c.lineTo(w - 16, 9.5);
        c.stroke();
      },
      true,
    );
  }

  private glowTex(): string {
    return this.paint('cue.glow', 200, 200, (c) => {
      const g = c.createRadialGradient(100, 100, 10, 100, 100, 100);
      g.addColorStop(0, rgba(P.flameCore, 0.95));
      g.addColorStop(0.45, rgba(P.sun, 0.6));
      g.addColorStop(1, rgba(P.sun, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, 200, 200);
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
