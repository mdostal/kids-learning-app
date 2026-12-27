/**
 * The listening cue, drawn (backlog t-117; the rules are in src/core/listenCue.ts).
 *
 * A design round with three options, each a different idea of "it is the guide's turn":
 *
 *   a  curtains    a little curtain hangs in front of each answer and the guide steps forward,
 *                  with rings of sound round her while she speaks; the curtains go up.
 *   b  asleep      each answer is tucked in under a quilt with a sleeping moon; they wake up.
 *   c  the light   the answers sit in dusk and the guide holds a light, which travels to them
 *                  while she speaks and arrives as taps open.
 *   a2             option a after the panel's second pass: thin cloth between a striped band and a
 *                  striped hem (the answer is plain to see through it, and it shows on any colour); after a wrong try it
 *                  fades in and does not drop; a tapped curtain does not swing (the guide answers,
 *                  so tapping is not the fun part); a quieter guide; a wait of about a second gets
 *                  the quick form even at a game's opening; a longer glow in Calm.
 *
 * What every option keeps to:
 * - it never touches a game's own things. The answers are found (everything in the game that takes
 *   a tap), and the cue is drawn over them and over a copy of the guide, so no game is edited and
 *   nothing a game moves can be left out of place;
 * - only the answers are covered, and never fully: what is asked about (a sign, a picture, a
 *   number) takes no tap, so it is never under the cue. An answer that is most of the play area (a
 *   page to draw on) is framed, not covered;
 * - the bar is left as it is, bright and working;
 * - it leaves completely: when taps open every piece goes, the answers pop in turn and "your turn"
 *   sounds (YOUR_TURN). `data-cue-things` on #game counts what is still drawn: 0 when it is gone;
 * - Calm, or a device that asks for reduced motion: fades only;
 * - nothing here is a tween: every piece is placed each frame from the time since the cue came in
 *   or began to leave, so a cue cut short, started again or closed with the game is never left half way.
 *
 * Under the first-time "how to play" card the same picture is drawn on its "Let's play!" button,
 * which is what waits for the voice there; the answers get their pop when the card closes.
 */
import Phaser from 'phaser';
import { ACTIVITY_BAR, ACTIVITY_PANEL } from '../../core/layout';
import type { HoldKind } from '../../core/listen';
import { cueAnswers, cueForm, CUE_TIMING, goneAt, HOVER_AT, lightAlong, presence, SHORTEST_MS, unit, UPGRADE_MS, WRONG_DELAY_MS, YOUR_TURN, type CueBox, type CueForm, type CueOption, type CueTiming } from '../../core/listenCue';
import { PaletteHex } from '../../core/palette';
import type { Tone } from '../../core/sound';
import { TUTORIAL_CARD } from '../../core/tutorials';
import { markState } from '../../services';
import { createCanvasTexture } from '../canvasTexture';
import { Tex } from '../textures';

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
}

type Answer = CueBox & { big: boolean };
type Img = Phaser.GameObjects.Image;

interface Slot {
  box: Answer;
  imgs: Map<string, Img>;
  /** When a held tap last landed on this answer (cue clock), or -1. */
  nudgedAt: number;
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

/** Things on the panel's own bar, the cue's own shield and the card: never answers. */
const NOT_ANSWERS = /^(activity-|game-|mode-|listen-|tutorial-|all-done)/;
/** Where the game is played, inside the panel and under its bar row. */
const AREA: CueBox = { x: ACTIVITY_PANEL.x + ACTIVITY_PANEL.width / 2, y: 226 + (ACTIVITY_PANEL.y + ACTIVITY_PANEL.height - 226) / 2, w: ACTIVITY_PANEL.width - 8, h: ACTIVITY_PANEL.y + ACTIVITY_PANEL.height - 226 - 4 };
const LETS_PLAY: Answer = { x: TUTORIAL_CARD.controls.play.x, y: TUTORIAL_CARD.controls.y, w: TUTORIAL_CARD.controls.play.width, h: TUTORIAL_CARD.controls.size - 8, big: false };
/** Under the listening shield (90) and the speaker picture (91); over the card (500 and up) while it is up. */
const DEPTH = 88;
const CARD_DEPTH = 530;
const TAU = Math.PI * 2;
/** The second pass: a wait expected to be over this soon gets the quick form even at a game's opening (the second with the sound off). */
const QUICK_MS = 1500;
/** The second pass: in Calm the glow that says "your turn" stays a little longer, since nothing moves to say it. */
const CALM_TUNED: CueTiming = { ...CUE_TIMING.calm, popMs: 760 };

const rgba = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const outCubic = (k: number): number => 1 - (1 - k) ** 3;
const outBack = (k: number): number => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const size8 = (v: number): number => Math.max(16, Math.round(v / 8) * 8);
/** A swing that dies away: 1 at the tap, 0 after `ms`. */
const fade = (since: number, ms: number): number => (since < 0 || since > ms ? 0 : 1 - since / ms);

const P = PaletteHex;

/** The option's own way of doing things. `step`: how much bigger the guide gets; `outLag`: how long the answers wait for the light. */
const LOOK: Record<CueOption, { idea: 'curtain' | 'asleep' | 'light'; step: number; rings: boolean; halo: number; tuned: boolean }> = {
  a: { idea: 'curtain', step: 0.3, rings: true, halo: 0.85, tuned: false },
  b: { idea: 'asleep', step: 0, rings: true, halo: 0.45, tuned: false },
  c: { idea: 'light', step: 0, rings: false, halo: 0.9, tuned: false },
  a2: { idea: 'curtain', step: 0.3, rings: true, halo: 0.85, tuned: true },
};

export class ListenCue {
  private readonly look: (typeof LOOK)[CueOption];
  private now = 0;
  private frame = 0;
  private form: CueForm | null = null;
  /** When the guide's part came in, when the answers' part did (later after a wrong try), and when the cue began to leave. */
  private inAt = 0;
  private answersAt = 0;
  private outAt: number | null = null;
  private outForm: CueForm = 'short';
  private pendingOpen: { fanfare: boolean } | null = null;
  /** The wait follows a wrong try, and (the second pass) it is expected to be over in about a second. */
  private wrong = false;
  private quick = false;
  /** The answers' pop still owed: taps opened under the "how to play" card. */
  private popOwed = false;
  private slots: Slot[] = [];
  private onCard = false;
  private readonly fx: Fx[] = [];
  private readonly sized = new Set<string>();
  private readonly rest: { x: number; y: number; scale: number } | null;
  private copy?: Img;
  private halo?: Img;
  private fly?: Img;
  private dots: Img[] = [];
  private stillRings: Img[] = [];
  private lastRing = -1e9;
  private nudgedAt = -1;
  private lightFrom = 0;
  private shown = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly option: CueOption,
    private readonly host: CueHost,
  ) {
    this.look = LOOK[option];
    const guide = this.guide();
    this.rest = guide ? { x: guide.x, y: guide.y, scale: guide.scaleX } : null;
    markState('cue', 'none');
    markState('cueOption', option);
    markState('cueThings', 0);
  }

  /** Taps wait from now (or go on waiting, for something else). */
  hold(kind: HoldKind, expectedMs: number): void {
    const form = cueForm(kind, expectedMs);
    this.pendingOpen = null;
    if (this.form !== null && this.outAt === null) {
      // Still up: it only ever grows (a question asked inside the opening stays the opening's).
      const rank = { guide: 0, short: 1, full: 2 } as const;
      if (rank[form] > rank[this.form]) {
        if (this.form === 'guide') this.answersAt = this.now;
        this.form = form;
      }
    } else {
      this.clear();
      this.form = form;
      this.wrong = kind === 'wrong';
      this.quick = expectedMs < QUICK_MS;
      this.inAt = this.now;
      this.answersAt = this.now + (kind === 'wrong' && !this.host.still() ? WRONG_DELAY_MS : 0);
      this.outAt = null;
      this.lightFrom = this.now;
      this.heldAlong = 0;
    }
    markState('cue', `hold:${this.form}`);
  }

  /**
   * The wait is over. `fanfare` is false when nothing opens (the game is done). It takes effect
   * with the next frame: a wait that is followed at once by another (a hint, then its question)
   * is one cue, not two.
   */
  open(fanfare: boolean): void {
    if (this.form === null || this.outAt !== null) return;
    this.pendingOpen = { fanfare };
  }

  /** A tap that has to wait landed at (x, y): the cue answers it. */
  nudge(x: number, y: number): void {
    this.nudgedAt = this.now;
    // The second pass: the answer under the finger does nothing. The guide answers (her bob, a ring of sound), so the eye goes to her.
    if (!this.look.tuned) for (const s of this.slots) if (Math.abs(x - s.box.x) <= s.box.w / 2 + 12 && Math.abs(y - s.box.y) <= s.box.h / 2 + 12) s.nudgedAt = this.now;
    if (this.look.rings && !this.host.still() && (this.host.speaking() || this.look.tuned)) this.ring();
  }

  update(delta: number): void {
    this.now += delta;
    this.frame++;
    if (this.pendingOpen) this.leave(this.pendingOpen.fanfare);
    if (this.form !== null) {
      const still = this.host.still();
      const t = this.timing(still);
      // A short word that turned out long, with more still to come: the answers show it too. (Not for its last moment: that would be a flash.)
      if (this.outAt === null && this.form === 'guide' && this.now - this.inAt > UPGRADE_MS && this.host.leftMs() > SHORTEST_MS) {
        this.form = 'short';
        this.answersAt = this.now;
        markState('cue', 'hold:short');
      }
      const card = this.host.cardUp();
      if (card !== this.onCard || this.frame % 4 === 0 || this.slots.length === 0) this.findAnswers(card);
      this.drawGuide(t, still);
      this.drawAnswers(t, still);
      if (this.look.idea === 'light') this.drawLight(t, still);
      if (this.outAt !== null && this.now >= goneAt(this.outAt + this.outLag(still), this.slots.length, t)) this.clear();
    } else if (this.popOwed && !this.host.cardUp()) {
      // The card has closed on a game that already takes taps: the answers say so now.
      this.popOwed = false;
      this.findAnswers(false);
      this.pops(CUE_TIMING[this.host.still() ? 'calm' : 'short'], this.host.still(), false);
      this.host.play(YOUR_TURN.short);
      this.dropSlots();
    }
    this.runFx();
    this.count();
  }

  destroy(): void {
    this.clear();
    for (const f of this.fx) f.img.destroy();
    this.fx.length = 0;
    for (const key of this.sized) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.sized.clear();
    markState('cue', 'none');
    markState('cueThings', 0);
  }

  // The state --------------------------------------------------------------------------------

  private timing(still: boolean): CueTiming {
    const form = this.outAt === null ? this.form : this.outForm;
    if (still) return this.look.tuned ? CALM_TUNED : CUE_TIMING.calm;
    return CUE_TIMING[form === 'full' && !(this.look.tuned && this.quick) ? 'full' : 'short'];
  }

  /** Option c: the answers light up when the light lands, a moment after taps open. */
  private outLag(still: boolean): number {
    return this.look.idea === 'light' && !still ? 140 : 0;
  }

  private leave(fanfare: boolean): void {
    this.pendingOpen = null;
    if (this.form === null || this.outAt !== null) return;
    const still = this.host.still();
    this.outForm = this.form;
    this.outAt = this.now;
    for (const f of this.fx) if (f.sound) f.dieAt = this.now + CUE_TIMING.short.outMs;
    const answersWereIn = this.form !== 'guide' && this.now > this.answersAt;
    markState('cue', fanfare ? 'open' : 'none');
    if (!fanfare || this.form === 'guide') return;
    this.host.play(YOUR_TURN[this.form === 'full' ? 'full' : 'short']);
    const t = this.timing(still);
    if (this.host.cardUp()) {
      // Under the card it is "Let's play!" that wakes; the answers get theirs when the card closes.
      this.popOwed = true;
      this.pops(t, still, this.form === 'full');
      return;
    }
    if (answersWereIn || this.form === 'full') this.pops(t, still, this.form === 'full');
  }

  /** Everything the cue drew goes, at once. */
  private clear(): void {
    if (this.form !== null) markState('cue', 'none');
    this.dropSlots();
    this.copy?.destroy();
    this.halo?.destroy();
    this.fly?.destroy();
    this.copy = this.halo = this.fly = undefined;
    for (const d of [...this.dots, ...this.stillRings]) d.destroy();
    this.dots = [];
    this.stillRings = [];
    this.form = null;
    this.outAt = null;
    this.pendingOpen = null;
  }

  private dropSlots(): void {
    for (const s of this.slots) for (const img of s.imgs.values()) img.destroy();
    this.slots = [];
  }

  private count(): void {
    const n = this.slots.reduce((sum, s) => sum + [...s.imgs.values()].filter((i) => i.visible && i.alpha > 0.01).length, 0) + this.fx.length + [this.copy, this.halo, this.fly, ...this.dots, ...this.stillRings].filter((i) => i && i.visible && i.alpha > 0.01).length;
    if (n === this.shown) return;
    this.shown = n;
    markState('cueThings', n);
  }

  // The answers ------------------------------------------------------------------------------

  private readonly mat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly parentMat = new Phaser.GameObjects.Components.TransformMatrix();
  private readonly pt = new Phaser.Math.Vector2();

  /** Everything in the game that takes a tap, as boxes on the screen. */
  private found(): CueBox[] {
    const out: CueBox[] = [];
    const walk = (list: readonly Phaser.GameObjects.GameObject[], depth: number | null): void => {
      for (const o of list) {
        const t = o as Phaser.GameObjects.GameObject & { depth?: number; visible?: boolean; list?: Phaser.GameObjects.GameObject[] };
        if (t.visible === false) continue;
        const d = depth ?? t.depth ?? 0;
        if (d >= DEPTH) continue;
        if (Array.isArray(t.list)) walk(t.list, d);
        if (!o.input?.enabled || NOT_ANSWERS.test(o.name)) continue;
        const box = this.boxOf(o);
        // The panel's own sheet behind the game takes every tap: it is not an answer.
        if (box && !(box.w >= AREA.w && box.h >= AREA.h + 80)) out.push(box);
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

  private findAnswers(card: boolean): void {
    const boxes = card ? [LETS_PLAY] : cueAnswers(this.found(), AREA);
    const same = card === this.onCard && boxes.length === this.slots.length && boxes.every((b, i) => {
      const a = this.slots[i]!.box;
      return Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3 && Math.abs(a.w - b.w) < 3 && Math.abs(a.h - b.h) < 3;
    });
    if (same) return;
    // The round was drawn again, or the card came or went: the pieces are made for the new places.
    if (card !== this.onCard || boxes.length !== this.slots.length) {
      this.dropSlots();
      this.slots = boxes.map((box) => ({ box, imgs: new Map(), nudgedAt: -1 }));
    } else this.slots.forEach((s, i) => (s.box = boxes[i]!));
    this.onCard = card;
  }

  private piece(slot: Slot, name: string, key: string, dz: number): Img {
    let img = slot.imgs.get(name);
    if (!img) {
      img = this.scene.add.image(0, 0, key).setDepth((this.onCard ? CARD_DEPTH : DEPTH) + dz).setName(`cue-${name}`);
      slot.imgs.set(name, img);
    } else if (img.texture.key !== key) img.setTexture(key);
    return img;
  }

  private drawAnswers(t: CueTiming, still: boolean): void {
    const guideOnly = (this.outAt === null ? this.form : this.outForm) === 'guide';
    const full = (this.outAt === null ? this.form : this.outForm) === 'full';
    const outAt = this.outAt === null ? null : this.outAt + this.outLag(still);
    this.slots.forEach((slot, i) => {
      const k = guideOnly ? 0 : presence(this.now, i, t, this.answersAt, outAt);
      if (k <= 0) {
        for (const img of slot.imgs.values()) img.setVisible(false);
        return;
      }
      const tap = fade(slot.nudgedAt < 0 ? -1 : this.now - slot.nudgedAt, 620);
      const swing = still ? 0 : Math.sin((this.now - slot.nudgedAt) / 70) * tap;
      if (this.look.idea === 'curtain') this.drawCurtain(slot, i, k, full, still, swing);
      else if (this.look.idea === 'asleep') this.drawAsleep(slot, i, k, full, still, swing, tap);
      else this.drawDusk(slot, k, full);
    });
  }

  /** Option a: a little curtain on a wooden rod in front of the answer. A big answer gets a pelmet along its top. */
  private drawCurtain(slot: Slot, i: number, k: number, full: boolean, still: boolean, swing: number): void {
    const b = slot.box;
    const w = size8(b.w + 20);
    const h = size8(b.big ? 60 : b.h + 16);
    // The short form's curtain is thinner cloth: the answer is plain to see through it. (The second pass's cloth is thin already.)
    const see = this.look.tuned ? 1 : full || b.big ? 0.94 : 0.72;
    const top = b.y - b.h / 2 - 6;
    const cloth = this.piece(slot, 'cloth', this.clothTex(w, h), 0).setOrigin(0.5, 0).setVisible(true);
    const sway = still || this.look.tuned ? 0 : Math.sin(this.now / 900 + i * 1.7) * 0.012;
    cloth.setPosition(b.x, top + 4).setRotation(sway + swing * 0.07);
    // The second pass, after a wrong try: the cloth fades in where it hangs. Nothing comes down on the answer just tapped.
    if (still || (this.look.tuned && this.wrong && this.outAt === null)) cloth.setScale(1).setAlpha(k * see);
    else cloth.setScale(1, Math.max(0.04, outCubic(k))).setAlpha(Math.min(1, k * 2.2) * see);
    this.piece(slot, 'rod', this.rodTex(w), 0.2)
      .setPosition(b.x, top)
      .setAlpha(Math.min(1, k * 2.2))
      .setVisible(true);
  }

  /** Option b: the answer is asleep: dimmed a little, a sleeping moon at its corner and, in the full form, a quilt tucked over its foot. */
  private drawAsleep(slot: Slot, i: number, k: number, full: boolean, still: boolean, swing: number, tap: number): void {
    const b = slot.box;
    this.piece(slot, 'wash', this.duskTex(), 0)
      .setPosition(b.x, b.y)
      .setDisplaySize(b.w + 12, b.h + 12)
      .setAlpha((b.big ? 0.1 : 0.24) * k)
      .setVisible(true);
    const s = Math.min(1.15, Math.max(0.7, Math.min(b.w, b.h) / 190));
    const breathe = still ? 0 : Math.sin(this.now / 1100 + i * 1.3);
    const moon = this.piece(slot, 'moon', this.moonTex(), 0.4).setVisible(true);
    moon.setPosition(b.x + b.w / 2 - 16 * s, b.y - b.h / 2 + 14 * s).setRotation(-0.18 + breathe * 0.07 + swing * 0.32);
    if (still) moon.setScale(s).setAlpha(k);
    else moon.setScale(s * outBack(k) * (1 + breathe * 0.03)).setAlpha(Math.min(1, k * 2));
    const quilt = slot.imgs.get('quilt');
    if (!full) {
      quilt?.setVisible(false);
      return;
    }
    const w = size8(b.big ? b.w : b.w + 16);
    const h = size8(b.big ? 64 : Math.min(96, Math.max(44, b.h * 0.34)));
    const q = this.piece(slot, 'quilt', this.quiltTex(w, h), 0.2).setOrigin(0.5, 1).setVisible(true);
    q.setPosition(b.x, b.y + b.h / 2 + 8 + (still ? 0 : (1 - outCubic(k)) * 20)).setAlpha(Math.min(1, k * 1.6));
    q.setScale(1, 1 + (still ? 0 : tap * 0.08));
  }

  /** Option c: the answer sits in dusk until the light comes. */
  private drawDusk(slot: Slot, k: number, full: boolean): void {
    const b = slot.box;
    this.piece(slot, 'dusk', this.duskTex(), 0)
      .setPosition(b.x, b.y)
      .setDisplaySize(b.w + 18, b.h + 18)
      .setAlpha((b.big ? 0.14 : full ? 0.5 : 0.4) * k)
      .setVisible(true);
  }

  /** The answers come alive, one after another: a ring of light pops on each (a still glow that fades, in Calm). */
  private pops(t: CueTiming, still: boolean, sparks: boolean): void {
    const lag = this.outLag(still);
    this.slots.forEach((slot, i) => {
      const b = slot.box;
      const d = b.big ? Math.min(b.w, b.h) * 0.5 : Math.max(b.w, b.h) + 36;
      const depth = (this.onCard ? CARD_DEPTH : DEPTH) + 0.8;
      const ring = this.scene.add.image(b.x, b.y, this.ringTex()).setDepth(depth).setAlpha(0).setName('cue-pop');
      this.fx.push({
        img: ring,
        from: this.now + lag + i * t.stagger,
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
          from: this.now + lag + i * t.stagger + 40,
          life: t.popMs + 120,
          step: (p, img) =>
            img
              .setPosition(b.x + Math.cos(a) * far * (0.55 + 0.55 * outCubic(p)), b.y + Math.sin(a) * far * (0.55 + 0.55 * outCubic(p)))
              .setScale(0.5 + 0.6 * Math.sin(p * Math.PI))
              .setRotation(p * 1.2)
              .setAlpha(Math.sin(p * Math.PI)),
        });
      }
    });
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
   * The guide's part: a copy of her picture drawn over her (it follows her own hop and bob), a warm
   * glow behind it and, where the option has them, rings of sound while a voice is sounding. In
   * option a the copy is bigger and a step nearer the game: she has stepped forward to speak.
   */
  private drawGuide(t: CueTiming, still: boolean): void {
    const guide = this.guide();
    const rest = this.rest;
    if (!guide || !rest) return;
    const k = presence(this.now, 0, t, this.inAt, this.outAt);
    const e = still ? 1 : outBack(k);
    const step = 1 + this.look.step * (still ? 1 : e);
    const dx = this.look.step ? 6 * e : 0;
    const dy = this.look.step ? 14 * e : 0;
    const speaking = this.host.speaking() && this.outAt === null;
    const talk = speaking && !still && !this.look.tuned ? Math.sin((this.now / 1000) * TAU * 2) * (this.look.step ? 0.03 : 0.02) : 0;
    const glow = this.look.tuned ? 128 : 156;
    this.halo ??= this.scene.add.image(0, 0, this.glowTex()).setDepth(DEPTH + 1.2).setName('cue-halo');
    this.copy ??= this.scene.add.image(0, 0, Tex.Guide).setDepth(DEPTH + 1.5).setName('cue-guide');
    const cx = rest.x + dx;
    const cy = rest.y + dy + (guide.y - rest.y) * step;
    const pulse = this.look.idea === 'light' && !still ? 1 + Math.sin((this.now / 1000) * TAU * 0.8) * 0.06 : 1;
    this.halo
      .setPosition(cx, cy + 4)
      .setDisplaySize(glow * step * pulse, glow * step * pulse)
      .setAlpha(this.look.halo * k);
    this.copy
      .setPosition(cx, cy)
      .setScale(guide.scaleX * step, guide.scaleY * step * (1 + talk))
      .setAlpha(still ? k : Math.min(1, k * 3));
    if (!this.look.rings) return;
    if (still) {
      // Calm: two rings that do not move, there while she speaks.
      if (this.stillRings.length === 0) this.stillRings = [0.62, 0.92].map((s) => this.scene.add.image(0, 0, this.soundTex()).setDepth(DEPTH + 1.3).setScale(s).setName('cue-sound'));
      this.stillRings.forEach((r, i) => r.setPosition(cx, cy - 4).setAlpha(speaking ? k * (i ? 0.4 : 0.7) : 0));
      return;
    }
    if (speaking && this.now - this.lastRing >= (this.look.tuned ? 1000 : 800)) this.ring();
  }

  /** One ring of sound spreading from the guide. */
  private ring(): void {
    const rest = this.rest;
    if (!rest) return;
    this.lastRing = this.now;
    const big = 1 + this.look.step * 0.6;
    const x = rest.x + (this.look.step ? 6 : 0);
    const y = rest.y + (this.look.step ? 10 : -4);
    const img = this.scene.add.image(x, y, this.soundTex()).setDepth(DEPTH + 1.3).setAlpha(0).setName('cue-sound');
    this.fx.push({ img, from: this.now, life: 1600, sound: true, step: (p, i) => i.setScale((0.42 + 0.78 * outCubic(p)) * big).setAlpha(0.8 * (1 - p)) });
  }

  // Option c's light -------------------------------------------------------------------------

  /** The light's way: from the guide's shoulder, up and over, to the middle of the answers. */
  private wayOf(u: number, out: Phaser.Math.Vector2): Phaser.Math.Vector2 {
    const rest = this.rest ?? { x: ACTIVITY_BAR.guide.x, y: ACTIVITY_BAR.guide.y };
    const sx = rest.x + 38;
    const sy = rest.y + 28;
    let tx = AREA.x;
    let ty = AREA.y;
    const n = this.slots.length;
    if (n && !(n === 1 && this.slots[0]!.box.big)) {
      tx = this.slots.reduce((s, a) => s + a.box.x, 0) / n;
      ty = this.slots.reduce((s, a) => s + a.box.y, 0) / n;
    }
    // Under the bar's buttons, never over them: along the top of the play area, then down to the answers.
    const mx = sx + (tx - sx) * 0.62;
    const my = Math.min(252, ty - 40);
    const v = 1 - u;
    return out.set(v * v * sx + 2 * v * u * mx + u * u * tx, v * v * sy + 2 * v * u * my + u * u * ty);
  }

  private drawLight(t: CueTiming, still: boolean): void {
    const k = presence(this.now, 0, t, this.inAt, this.outAt);
    const depth = (this.onCard ? CARD_DEPTH : DEPTH) + 1.7;
    const guideOnly = (this.outAt === null ? this.form : this.outForm) === 'guide';
    const full = (this.outAt === null ? this.form : this.outForm) === 'full';
    const elapsed = this.now - this.lightFrom;
    let along = lightAlong(elapsed, this.host.leftMs());
    if (this.outAt !== null) along = HOVER_AT + (1 - HOVER_AT) * unit((this.now - this.outAt) / 140) ** 2;
    if (this.outAt === null) this.heldAlong = Math.max(this.heldAlong, along);
    else along = Math.max(along, this.heldAlong);
    // The dotted way (the full form): the dots the light has passed are lit.
    const want = full && !guideOnly ? 8 : 0;
    while (this.dots.length < want) this.dots.push(this.scene.add.image(0, 0, this.dotTex(false)).setName('cue-dot'));
    this.dots.forEach((dot, j) => {
      const u = (j + 1) / 9;
      this.wayOf(u, this.pt);
      const lit = this.outAt === null ? (still ? unit((this.heldAlong - u) / 0.08 + 1) : this.heldAlong >= u ? 1 : 0) : 1;
      dot
        .setDepth(depth - 0.2)
        .setTexture(this.dotTex(lit > 0.5))
        .setPosition(this.pt.x, this.pt.y)
        .setAlpha((want ? 1 : 0) * k * (still && lit > 0 && lit < 1 ? 0.4 + 0.6 * lit : 1));
    });
    if (guideOnly) {
      this.fly?.setVisible(false);
      return;
    }
    this.fly ??= this.scene.add.image(0, 0, this.flyTex()).setName('cue-light');
    // Calm: the light stays with the guide and the dots fill; it does not travel.
    const u = still ? 0 : this.outAt === null ? this.heldAlong : along;
    this.wayOf(u, this.pt);
    const bob = still ? 0 : Math.sin((this.now / 1000) * TAU * 1.3) * 3;
    const flare = fade(this.nudgedAt < 0 ? -1 : this.now - this.nudgedAt, 420);
    const landed = this.outAt !== null && this.now - this.outAt >= 140;
    this.fly
      .setDepth(depth)
      .setVisible(true)
      .setPosition(this.pt.x, this.pt.y + bob)
      .setScale((0.9 + (still ? 0 : flare * 0.7)) * (landed && !still ? 1 + unit((this.now - this.outAt! - 140) / 300) * 2.4 : 1))
      .setAlpha(landed ? k * (1 - unit((this.now - this.outAt! - 140) / (still ? t.outMs : 300))) : Math.min(1, k * 2));
  }

  /** How far the light has come: it never goes back when the wait turns out longer. */
  private heldAlong = 0;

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

  /** The curtain: lilac cloth in soft folds, a scalloped hem with a stitched line, seen through. */
  private clothTex(w: number, h: number): string {
    return this.paint(
      `cue.cloth.${this.look.tuned ? 't' : 'p'}.${w}x${h}`,
      w,
      h,
      (c) => {
        const n = Math.max(3, Math.round(w / 40));
        const r = Math.min(w / (2 * n), h * 0.4);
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
        fill.addColorStop(0, rgba(P.lilac, this.look.tuned ? 0.34 : 0.7));
        fill.addColorStop(1, rgba(P.lilac, this.look.tuned ? 0.28 : 0.62));
        c.fillStyle = fill;
        c.fill();
        c.save();
        edge();
        c.clip();
        if (this.look.tuned) {
          // Thin cloth, so the answer is plain to see, between a striped band at the top and a striped hem:
          // cream and lilac, so one of the two shows on any colour under it, and no stripe crosses a letter.
          const stripes = Math.max(3, Math.round(w / 30)) * 2 + 1;
          for (const [y0, y1] of [[0, Math.min(24, h * 0.2)], [h - r - 18, h]] as const)
            for (let j = 0; j < stripes; j++) {
              c.fillStyle = j % 2 ? P.cream : P.lilac;
              c.fillRect((w / stripes) * j, y0, w / stripes + 0.5, y1 - y0);
            }
          c.strokeStyle = rgba(P.night, 0.55);
          c.lineWidth = 2;
          for (const y of [Math.min(24, h * 0.2), h - r - 18]) {
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(w, y);
            c.stroke();
          }
        }
        // Folds: a soft shade and a soft light, side by side, down the cloth.
        const folds = Math.max(2, Math.round(w / 52));
        for (let j = 0; j < folds; j++) {
          const x = (w / folds) * (j + 0.5);
          for (const [dx, colour] of [[-7, rgba(P.night, this.look.tuned ? 0.08 : 0.2)], [7, rgba(P.white, this.look.tuned ? 0.14 : 0.3)]] as const) {
            const g = c.createLinearGradient(x + dx - 9, 0, x + dx + 9, 0);
            g.addColorStop(0, rgba(P.white, 0));
            g.addColorStop(0.5, colour);
            g.addColorStop(1, rgba(P.white, 0));
            c.fillStyle = g;
            c.fillRect(x + dx - 9, 0, 18, h);
          }
        }
        c.setLineDash([7, 7]);
        c.lineWidth = 2.5;
        c.strokeStyle = rgba(P.cream, this.look.tuned ? 0 : 0.95);
        c.beginPath();
        c.moveTo(6, h - r - 9);
        c.lineTo(w - 6, h - r - 9);
        c.stroke();
        c.restore();
        c.setLineDash([]);
        edge();
        c.lineWidth = this.look.tuned ? 3.5 : 3;
        c.strokeStyle = rgba(P.night, this.look.tuned ? 0.7 : 0.5);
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

  /** The quilt: lilac, stitched in diamonds, with a cream turned-down top. */
  private quiltTex(w: number, h: number): string {
    return this.paint(
      `cue.quilt.${w}x${h}`,
      w,
      h,
      (c) => {
        const body = (): void => {
          c.beginPath();
          c.roundRect(2, 8, w - 4, h - 10, [10, 10, 18, 18]);
        };
        body();
        c.fillStyle = rgba(P.lilac, 0.96);
        c.fill();
        c.save();
        body();
        c.clip();
        c.strokeStyle = rgba(P.night, 0.3);
        c.lineWidth = 2;
        c.setLineDash([5, 5]);
        for (let x = -h; x < w + h; x += 30) {
          c.beginPath();
          c.moveTo(x, 8);
          c.lineTo(x + h, h);
          c.moveTo(x + h, 8);
          c.lineTo(x, h);
          c.stroke();
        }
        c.restore();
        c.setLineDash([]);
        // The turned-down top, with a wavy edge.
        c.beginPath();
        c.moveTo(2, 14);
        c.quadraticCurveTo(2, 2, 14, 2);
        c.lineTo(w - 14, 2);
        c.quadraticCurveTo(w - 2, 2, w - 2, 14);
        const waves = Math.max(3, Math.round(w / 36));
        for (let i = 0; i < waves; i++) {
          const x0 = w - 2 - ((w - 4) / waves) * i;
          const x1 = w - 2 - ((w - 4) / waves) * (i + 1);
          c.quadraticCurveTo((x0 + x1) / 2, 30, x1, 20);
        }
        c.closePath();
        c.fillStyle = P.cream;
        c.fill();
        c.lineWidth = 2.5;
        c.strokeStyle = rgba(P.wood, 0.7);
        c.stroke();
        body();
        c.lineWidth = 3;
        c.strokeStyle = rgba(P.night, 0.5);
        c.stroke();
      },
      true,
    );
  }

  /** A sleeping crescent moon: a closed eye, a pink cheek, one small star. */
  private moonTex(): string {
    return this.paint('cue.moon', 68, 68, (c) => {
      c.fillStyle = P.goldDark;
      c.beginPath();
      c.arc(31, 37, 25, 0, TAU);
      c.fill();
      c.fillStyle = P.star;
      c.beginPath();
      c.arc(31, 37, 22, 0, TAU);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(45, 27, 21, 0, TAU);
      c.fill();
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = P.ink;
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(20, 38, 5, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
      c.fillStyle = P.cheek;
      c.beginPath();
      c.arc(19, 48, 3.4, 0, TAU);
      c.fill();
      star(c, 53, 14, 9, P.star, P.goldDark);
    });
  }

  /** A soft patch of dusk, with no hard edge. */
  private duskTex(): string {
    return this.paint('cue.dusk', 128, 128, (c) => {
      c.shadowColor = P.night;
      c.shadowBlur = 12;
      c.shadowOffsetX = 400;
      c.fillStyle = P.night;
      c.beginPath();
      c.roundRect(14 - 400, 14, 100, 100, 26);
      c.fill();
      c.fill();
    });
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

  private sparkTex(): string {
    return this.paint('cue.spark', 40, 40, (c) => star(c, 20, 20, 17, P.star, P.goldDark));
  }

  /** The light: a warm glow with a bright middle and two small wings. */
  private flyTex(): string {
    return this.paint('cue.light', 84, 84, (c) => {
      const g = c.createRadialGradient(42, 42, 3, 42, 42, 42);
      g.addColorStop(0, rgba(P.white, 1));
      g.addColorStop(0.22, rgba(P.flameCore, 0.98));
      g.addColorStop(0.5, rgba(P.flame, 0.6));
      g.addColorStop(1, rgba(P.sun, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, 84, 84);
      c.fillStyle = rgba(P.cream, 0.9);
      c.strokeStyle = rgba(P.goldDark, 0.8);
      c.lineWidth = 1.5;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(42 + s * 11, 31, 9, 5, s * -0.6, 0, TAU);
        c.fill();
        c.stroke();
      }
    });
  }

  private dotTex(lit: boolean): string {
    return this.paint(lit ? 'cue.dot.lit' : 'cue.dot', 22, 22, (c) => {
      if (lit) {
        const g = c.createRadialGradient(11, 11, 1, 11, 11, 11);
        g.addColorStop(0, rgba(P.flameCore, 1));
        g.addColorStop(0.55, rgba(P.sun, 1));
        g.addColorStop(1, rgba(P.sun, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, 22, 22);
        c.strokeStyle = rgba(P.goldDark, 0.9);
        c.lineWidth = 2;
        c.beginPath();
        c.arc(11, 11, 6.5, 0, TAU);
        c.stroke();
        return;
      }
      c.fillStyle = rgba(P.white, 0.95);
      c.strokeStyle = rgba(P.ink, 0.6);
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(11, 11, 6.5, 0, TAU);
      c.fill();
      c.stroke();
    });
  }
}

/** A four-point star. */
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, edge: string): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const d = i % 2 ? r * 0.38 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = edge;
  c.stroke();
}
