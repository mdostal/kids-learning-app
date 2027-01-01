import Phaser from 'phaser';
import { MAP_ARROW, MAP_LANTERN, MAP_SHEET, type Box } from '../core/layout';
import type { Pt } from '../core/lantern/homeMap';
import { MAP_ARROW_ART, MAP_ARROW_FRAMES as FRAME, stopLook } from '../core/lantern/mapArrows';
import { dragAxis, dragTo, hintSeen, settleMs, SLIDE, stopAfterDrag, stopStep, wantsHint, type SlideAxis } from '../core/lantern/mapSlide';
import { nextStop, type MapSide, type MapStop } from '../core/lantern/mapStops';
import { FOCUS } from '../core/mirrorLayout';
import { Palette } from '../core/palette';
import { markState } from '../services';
import { mirror, mirrors } from '../ui/a11yMirrors';
import { screenAt } from './hiDpi';

const SIDES: readonly MapSide[] = ['left', 'right', 'up', 'down'];
/** The dark line round everything cream on the map that says "press me". */
const LINE = 0x3a2415;
const PRESSED_FACE = 0xe8c88a;
/** The pale land colour the map fades through where nothing may slide (Calm, reduced motion). */
const PALE = 0xdbe6d5;

/** A pin that stands on one stop only is faded out over this part of the way, next to the stop that has it not. */
const FADE = 0.3;

const inBox = (p: Pt, b: Box): boolean => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;

/** Something that stands on the land: a pin, or the guide's marker. */
export interface SlideMark {
  /** Where it is on the sheet when the map rests on a stop, or null when it is not on that land. */
  at(stop: MapStop): Pt | null;
  /** `alpha`: what stands on one stop only fades as the land takes it away, so it does not vanish at the edge. */
  put(p: Pt, alpha: number): void;
  /** Whether it is on the sheet at all, and whether a finger can press it. */
  show(on: boolean): void;
}

/** What the map lends its slider. */
export interface SlideHost {
  readonly stops: readonly MapStop[];
  readonly start: MapStop;
  /** Every mark on the land, in `layer`; `land` is the picture, drawn for the first stop. */
  readonly marks: readonly SlideMark[];
  readonly layer: Phaser.GameObjects.Container;
  readonly land: Phaser.GameObjects.Container;
  /** What lies over the marks and under the way out: the arrows go in here. */
  readonly over: Phaser.GameObjects.Container;
  readonly clip: Phaser.Display.Masks.GeometryMask;
  /** The side today's place lies on from a stop, or null when it is on it (or there is none). */
  todaysSide(stop: MapStop): MapSide | null;
  /** The side the child stands on from a stop, or null when they are on it. */
  childSide(stop: MapStop): MapSide | null;
  /** The guide's face, for a disc of radius `r`. */
  face(r: number): Phaser.GameObjects.Image;
  /** Calm or reduced motion: nothing slides by itself. */
  still(): boolean;
  /** No card is open and the map is not going away. */
  free(): boolean;
  /** The sheet's offset while it slides in. */
  sheetY(): number;
  closeBox(): Box;
  /** A drag began: no finger that is down may still tap. */
  dropPresses(): void;
  onTap(target: Phaser.GameObjects.GameObject, act: () => void, look?: (pressed: boolean) => void): void;
  /** Runs `move` from `from` to 0; returns its stop. */
  glide(from: number, ms: number, overshoot: number, move: (v: number) => void, done: () => void, ease?: string): () => void;
  sound(): void;
  /** The map has come to rest on a stop. */
  rested(stop: MapStop): void;
  /** The guide's marker stops bobbing while the land moves. */
  hold(on: boolean): void;
  /** Today's lantern on a pin, if it is on one. */
  pinLantern(): Phaser.GameObjects.Image | null;
  /** Open the pin a child pressed (at `at`) while the land was moving. */
  open(id: string, at: Pt): void;
}

interface Arrow {
  side: MapSide;
  all: Phaser.GameObjects.Container;
  button: Phaser.GameObjects.Container;
  lantern: Phaser.GameObjects.Image | null;
  /** Drawn with its picture, not with the shapes that stand in for it. */
  painted: boolean;
  pressed: boolean;
}

/**
 * The picture map going from stop to stop (ow-16): a tap on an arrow or a drag of the land, and the arrows
 * themselves. The rules of a drag are in core/lantern/mapSlide.ts; what it should look and feel like in
 * .pHive/design/picture-map-slides/. Made only where the land has more than one stop.
 *
 * The land always rests on a stop. Once one finger drags it, every other finger that is down (a resting palm) is
 * spent: its lift does nothing. What a child presses while the land moves is kept (a pin opens when it stops) or
 * answered with a ring (the ground: the guide must not walk off to a place that was under the finger by chance),
 * however late the finger lifts.
 */
export class MapSlider {
  /** The stop the map rests on, or the one a move began from. */
  private base: MapStop;
  /** How far the land is from `base`. */
  private off: Pt = { x: 0, y: 0 };
  private touches = new Map<number, { from: Pt; pointer: Phaser.Input.Pointer }>();
  private owner: number | null = null;
  private axis: SlideAxis = 'x';
  private from = 0;
  private sliding = false;
  private arrows: Arrow[] = [];
  private cover: Phaser.GameObjects.Graphics;
  private stopEase?: () => void;
  private hintWait?: Phaser.Time.TimerEvent;
  private hinting = false;
  private kept: { id: string; at: Pt } | null = null;
  private keptSide: { side: MapSide; byKey: boolean } | null = null;
  private stale = false;
  private stopSwing?: () => void;
  private guard: { box: Box; until: number } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: SlideHost,
  ) {
    this.base = host.start;
    const P = MAP_SHEET.paper;
    this.cover = scene.add.graphics();
    this.cover.fillStyle(PALE, 1).fillRoundedRect(P.left, P.top, P.right - P.left, P.bottom - P.top, MAP_SHEET.sheet.radius - MAP_SHEET.sheet.rim);
    this.cover.setVisible(false);
    host.over.add(this.cover);
    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => this.down(p));
    input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.move(p));
    const lift = (p: Phaser.Input.Pointer): void => this.lift(p);
    input.on(Phaser.Input.Events.POINTER_UP, lift);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, lift);
    this.draw();
    this.showMarks();
    this.makeArrows();
    this.say('still');
  }

  get stop(): MapStop {
    return this.base;
  }

  /** The land is on its way, under a finger or by itself: no card opens and nobody walks. */
  get moving(): boolean {
    return this.sliding;
  }

  /** A finger has the land: another finger's press is nobody's tap. */
  get dragged(): boolean {
    return this.owner !== null;
  }

  /** The arrow's picture has loaded, or the map's card came or went. */
  redraw(): void {
    if (this.sliding || this.arrows.every((a) => a.painted)) return; // after a move they are made new anyway
    // Never from under a finger: it waits for the lift.
    this.stale = this.arrows.some((a) => a.pressed);
    if (!this.stale) this.makeArrows();
  }

  /** A card is about to cover the map: the hint is over and the land is home at once. */
  settle(): void {
    this.hintWait?.remove();
    if (this.sliding || !(this.hinting || this.off.x || this.off.y)) return;
    this.stopEase?.();
    this.hinting = false;
    this.draw({ x: 0, y: 0 });
    this.showMarks();
  }

  arrowsShown(on: boolean): void {
    if (!on) {
      this.endHint();
      this.hang();
    }
    for (const a of this.arrows) a.all.setVisible(on);
  }

  /** A pin pressed while the land moves opens when it stands still, which may be now. */
  keep(id: string, at: Pt): void {
    if (this.sliding) this.kept = { id, at };
    else this.host.open(id, at);
  }

  /** A second tap where an arrow just was: it was meant for the arrow. */
  guarded(at: Pt): boolean {
    return !!this.guard && this.scene.time.now < this.guard.until && inBox(at, this.guard.box);
  }

  /** "I felt that": a cream ring where a finger pressed something that can't act now. */
  answer(at: Pt): void {
    const r = 36;
    const ring = this.scene.add.graphics().setPosition(at.x, at.y);
    ring.lineStyle(8, LINE, 0.5).strokeCircle(0, 0, r);
    ring.lineStyle(5, Palette.cream, 1).strokeCircle(0, 0, r);
    this.host.over.add(ring);
    const grows = !this.host.still();
    this.host.sound();
    markState('mapAnswer', `${Math.round(at.x)},${Math.round(at.y)}`);
    this.host.glide(1, 240, 0, (v) => void ring.setAlpha(v).setScale(grows ? 1 - 0.4 * v : 1), () => ring.destroy(), 'Sine.easeOut');
  }

  /** The sheet stands still: the land may show how it moves, a few times and never again after a child has dragged it. */
  opened(): void {
    if (this.host.still() || !wantsHint(localStore())) return this.swing();
    this.hintWait = this.scene.time.delayedCall(600, () => this.hint());
  }

  private hint(): void {
    if (!this.host.free() || this.sliding || this.touches.size) return;
    hintSeen(localStore());
    const side = this.arrows.find((a) => a.side === 'right')?.side ?? this.arrows[0]?.side;
    if (!side) return;
    const to = { x: side === 'right' ? -32 : side === 'left' ? 32 : 0, y: side === 'down' ? -32 : side === 'up' ? 32 : 0 };
    this.hinting = true;
    this.showMarks();
    const put = (v: number): void => this.draw({ x: to.x * v, y: to.y * v });
    this.stopEase = this.host.glide(1, 320, 0, (v) => put(1 - v), () => {
      this.hintWait = this.scene.time.delayedCall(120, () => {
        this.stopEase = this.host.glide(1, 420, 0, put, () => {
          this.hinting = false;
          this.showMarks();
          this.swing();
        }, 'Sine.easeInOut');
      });
    }, 'Sine.easeInOut');
  }

  /** Today's lantern swings twice and hangs still: after the sheet and the hint, never with them, so a child sees it. */
  private swing(): void {
    this.hang();
    if (this.host.still() || !this.host.free()) return;
    const lanterns = [this.host.pinLantern(), ...this.arrows.map((a) => a.lantern)].filter((l) => l !== null);
    if (!lanterns.length) return;
    const turn = (angle: number): void => lanterns.forEach((l) => l.active && l.setAngle(angle));
    const stop = this.host.glide(1, 4800, 0, (v) => turn(9 * v * Math.sin(4 * Math.PI * (1 - v))), () => undefined, 'Linear');
    this.stopSwing = () => {
      stop();
      turn(0);
    };
  }

  private hang(): void {
    this.stopSwing?.();
    this.stopSwing = undefined;
  }

  /** The hint stops where it is and the land goes back, unless a drag takes it from there. */
  private endHint(): void {
    this.hintWait?.remove();
    this.hintWait = undefined;
    if (!this.hinting) return;
    this.stopEase?.();
    this.hinting = false;
    const a = { ...this.off };
    this.stopEase = this.host.glide(1, 160, 0, (v) => this.draw({ x: a.x * v, y: a.y * v }), () => this.showMarks(), 'Quad.easeOut');
  }

  private down(p: Phaser.Input.Pointer): void {
    if (!this.host.free()) return;
    this.endHint();
    const at = screenAt(p);
    if (this.dragged || !inBox(at, MAP_SHEET.paper) || inBox(at, this.host.closeBox()) || this.arrows.some((a) => inBox(at, MAP_ARROW.box[a.side]))) return;
    this.touches.set(p.id, { from: at, pointer: p });
  }

  private move(p: Phaser.Input.Pointer): void {
    const touch = this.touches.get(p.id);
    if (!touch || !this.host.free()) return;
    const at = screenAt(p);
    const moved = { x: at.x - touch.from.x, y: at.y - touch.from.y };
    if (this.owner === null) {
      if (this.sliding) return;
      const can = (a: MapSide, b: MapSide): boolean => !!this.beside(a) || !!this.beside(b);
      const axis = dragAxis(can('left', 'right') ? moved.x : 0, can('up', 'down') ? moved.y : 0);
      if (!axis) return;
      this.owner = p.id;
      this.axis = axis;
      this.stopEase?.();
      this.from = this.off[axis];
      this.touches = new Map([[p.id, touch]]);
      this.startMove();
    }
    if (this.owner !== p.id) return;
    const size = (side: MapSide): number => {
      const to = this.beside(side);
      return to ? Math.abs(stopStep(this.base, to)[this.axis]) : 0;
    };
    const v = dragTo({ from: this.from, moved: moved[this.axis], back: size(this.axis === 'x' ? 'left' : 'up'), on: size(this.axis === 'x' ? 'right' : 'down') });
    this.draw(this.axis === 'x' ? { x: v, y: 0 } : { x: 0, y: v });
  }

  private lift(p: Phaser.Input.Pointer): void {
    const touch = this.touches.get(p.id);
    this.touches.delete(p.id);
    if (this.owner !== p.id || !touch) return;
    this.owner = null;
    // A touch the tablet took away is nobody's decision: the land goes to the stop it is nearest.
    const v = this.off[this.axis];
    const near = this.towards();
    const to = p.wasCanceled
      ? near && Math.abs(v) > Math.abs(stopStep(this.base, near)[this.axis]) / 2 ? near : this.base
      : stopAfterDrag(this.host.stops, this.base, this.axis, screenAt(p)[this.axis] - touch.from[this.axis]);
    if (to !== this.base) hintSeen(localStore(), true);
    const left = Math.abs(v + stopStep(this.base, to)[this.axis]);
    if (this.host.still() && left <= SLIDE.give) return this.rest(to);
    this.go(to, settleMs(left), 'Quad.easeOut');
  }

  private press(side: MapSide, byKey: boolean): void {
    const to = this.beside(side);
    if (!to || !this.host.free()) return;
    if (this.sliding) {
      this.keptSide = { side, byKey }; // the way back already shows while the cover lifts (Calm): it goes when the land is there
      return;
    }
    this.endHint();
    this.stopEase?.();
    this.startMove();
    this.go(to, SLIDE.ms, 'Sine.easeInOut', side, byKey);
  }

  private beside(side: MapSide): MapStop | null {
    return nextStop(this.host.stops, this.base, side);
  }

  /** The stop the land is being moved towards. */
  private towards(): MapStop | null {
    const { x, y } = this.off;
    if (x) return this.beside(x < 0 ? 'right' : 'left');
    return y ? this.beside(y < 0 ? 'down' : 'up') : null;
  }

  private startMove(): void {
    this.sliding = true;
    this.kept = null;
    this.keptSide = null;
    this.guard = null;
    this.hang();
    this.host.dropPresses(); // a palm that was down before the land went taps nothing after
    this.host.hold(true);
    this.say('moving');
    this.host.layer.setMask(this.host.clip);
    this.showMarks();
    for (const a of this.arrows) if (a.button.input) a.button.input.enabled = false;
    const going = this.arrows;
    if (this.host.still()) going.forEach((a) => a.all.setAlpha(0));
    else this.host.glide(1, 120, 0, (v) => going.forEach((a) => a.all.active && a.all.setAlpha(v)), () => undefined, 'Sine.easeOut');
  }

  private go(to: MapStop, ms: number, ease: string, pressed?: MapSide, byKey = false): void {
    const a = { ...this.off };
    const step = stopStep(this.base, to);
    if (this.host.still()) {
      this.cover.setVisible(true);
      this.host.glide(1, 80, 0, (v) => void this.cover.setAlpha(1 - v), () => {
        const moved = to !== this.base;
        this.base = to;
        this.draw({ x: 0, y: 0 });
        this.makeArrows(pressed, byKey);
        this.host.glide(1, 120, 0, (v) => void this.cover.setAlpha(v), () => {
          this.cover.setVisible(false);
          this.rest(to, pressed, byKey, moved);
        }, 'Linear');
      }, 'Linear');
      return;
    }
    this.host.glide(1, ms, 0, (v) => this.draw({ x: -step.x + (a.x + step.x) * v, y: -step.y + (a.y + step.y) * v }), () => this.rest(to, pressed, byKey), ease);
  }

  private rest(to: MapStop, pressed?: MapSide, byKey = false, moved = to !== this.base): void {
    const faded = this.base === to && moved;
    this.base = to;
    this.sliding = false;
    this.host.layer.clearMask();
    this.draw({ x: 0, y: 0 });
    this.showMarks();
    if (!faded) this.makeArrows(pressed, byKey, true);
    if (pressed) this.guard = { box: MAP_ARROW.box[pressed], until: this.scene.time.now + SLIDE.guard };
    // A finger that landed on the way drags from where it is now.
    for (const t of this.touches.values()) t.from = screenAt(t.pointer);
    if (moved) mirrors.announce(capital(stopLook(to).name));
    this.host.rested(to);
    this.say('still');
    this.host.hold(false);
    const { kept, keptSide } = this;
    this.kept = null;
    this.keptSide = null;
    if (kept) this.host.open(kept.id, kept.at);
    else if (keptSide) this.press(keptSide.side, keptSide.byKey);
    else this.swing();
  }

  /** Put the land and everything on it where they are, `off` from the stop. A pin on both stops goes from its one place to its other in step with the land. */
  private draw(off: Pt = this.off): void {
    this.off = off;
    const { stops, land, marks } = this.host;
    const home = stopStep(stops[0]!, this.base);
    land.setPosition(off.x - home.x, off.y - home.y);
    const next = this.towards();
    const step = next ? stopStep(this.base, next) : { x: 0, y: 0 };
    const t = next ? Math.min(1, Math.hypot(off.x, off.y) / Math.hypot(step.x, step.y)) : 0;
    for (const m of marks) {
      const a = m.at(this.base);
      const there = next && m.at(next);
      const b = there ? { x: there.x + step.x, y: there.y + step.y } : null;
      const p = a && b ? { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } : (a ?? b);
      if (p) m.put({ x: p.x + off.x, y: p.y + off.y }, a && b ? 1 : Math.min(1, (a ? 1 - t : t) / FADE));
    }
  }

  /** At rest only what stands on this land is there; on the way, what stands on the next as well. */
  private showMarks(): void {
    const wide = this.sliding || this.hinting;
    const near = wide ? SIDES.map((s) => this.beside(s)).filter((s): s is MapStop => !!s) : [];
    for (const m of this.host.marks) m.show([this.base, ...near].some((s) => m.at(s) !== null));
  }

  private say(state: 'still' | 'moving'): void {
    markState('mapStop', this.base.id);
    markState('mapSlide', state);
  }

  /** The arrows of the stop the map is on. `pressed`: the arrow that led here; by key, focus goes to the one that leads back. */
  private makeArrows(pressed?: MapSide, byKey = false, fade = false): void {
    const old = this.arrows;
    const focused = old.find((a) => mirrors.isOn(a.button))?.side;
    const lit = this.host.todaysSide(this.base);
    const child = this.host.childSide(this.base);
    this.arrows = SIDES.flatMap((side) => {
      const to = this.beside(side);
      return to ? [this.makeArrow(side, to, side === lit, side === child)] : [];
    });
    if (!this.host.free()) for (const a of this.arrows) a.all.setVisible(false);
    const back = pressed && byKey ? ({ left: 'right', right: 'left', up: 'down', down: 'up' } as const)[pressed] : focused;
    const way = back && this.arrows.find((a) => a.side === back);
    if (way) mirrors.focusOn(way.button);
    for (const a of old) a.all.destroy(true);
    if (fade && !this.host.still()) {
      const here = this.arrows;
      this.host.glide(1, 160, 0, (v) => here.forEach((a) => a.all.active && a.all.setAlpha(1 - v)), () => undefined, 'Sine.easeOut');
    }
    markState('mapArrows', this.arrows.map((a) => `${a.side}${a.side === lit ? '*' : ''}${a.side === child ? '@' : ''}:${a.button.x},${a.button.y}`).join(' ') || 'none');
  }

  private makeArrow(side: MapSide, to: MapStop, lit: boolean, child: boolean): Arrow {
    const { scene, host } = this;
    const box = MAP_ARROW.box[side];
    const size = { w: box.right - box.left, h: box.bottom - box.top };
    const parts = MAP_ARROW.parts[side];
    const local = (p: Pt): Pt => ({ x: p.x - size.w / 2, y: p.y - size.h / 2 });
    const painted = scene.textures.exists(MAP_ARROW_ART.key);
    const cell = (frame: number, at: Pt): Phaser.GameObjects.Image => scene.add.image(at.x, at.y, MAP_ARROW_ART.key, frame).setScale(MAP_ARROW.ring / MAP_ARROW_ART.frame.frameWidth);

    const ringAt = local(parts.ring);
    const tabAt = local(parts.tab);
    const turned = side === 'up' ? -90 : side === 'down' ? 90 : 0;
    const face = side === 'left' ? [FRAME.left, FRAME.leftPressed] as const : [FRAME.right, FRAME.rightPressed] as const;
    const things: Phaser.GameObjects.GameObject[] = [];
    let look: (pressed: boolean) => void;
    if (painted) {
      const { frame } = stopLook(to);
      const tab = cell(face[0], tabAt).setAngle(turned);
      things.push(cell(FRAME.ring, ringAt), ...(frame === null ? [] : [cell(frame, ringAt)]), tab);
      look = (on) => void tab.setFrame(face[on ? 1 : 0]);
    } else {
      // Until its picture has loaded: the same shapes, drawn.
      const ring = scene.add.graphics();
      ring.fillStyle(LINE, 1).fillCircle(ringAt.x, ringAt.y, 56).fillStyle(Palette.cream, 1).fillCircle(ringAt.x, ringAt.y, 53).fillStyle(0x1b2239, 1).fillCircle(ringAt.x, ringAt.y, 46);
      const tab = scene.add.graphics().setPosition(tabAt.x, tabAt.y).setAngle(side === 'left' ? 180 : turned);
      const draw = (color: number): void => {
        tab.clear().fillStyle(color, 1).fillTriangle(-24, -36, 24, 0, -24, 36).lineStyle(3, LINE, 1).strokeTriangle(-24, -36, 24, 0, -24, 36);
        tab.lineStyle(10, LINE, 1).beginPath().moveTo(-12, -14).lineTo(2, 0).lineTo(-12, 14).strokePath();
      };
      draw(Palette.cream);
      things.push(ring, tab);
      look = (on) => draw(on ? PRESSED_FACE : Palette.cream);
    }
    const badge = lit ? todaysLantern(scene, local(parts.lantern), MAP_LANTERN.arrow.r, MAP_LANTERN.arrow.height) : null;
    if (badge) things.push(badge.all);
    // The child never goes missing: the way to where they stand wears their guide's face.
    if (child) {
      const r = MAP_LANTERN.arrow.r;
      const me = local(parts.child);
      const disc = scene.add.graphics();
      disc.fillStyle(LINE, 1).fillCircle(0, 0, r).fillStyle(Palette.gold, 1).fillCircle(0, 0, r - 2).fillStyle(Palette.cream, 1).fillCircle(0, 0, r - 5);
      things.push(scene.add.container(me.x, me.y, [disc, host.face(r)]).setName('map-child-there'));
    }

    const button = scene.add.container((box.left + box.right) / 2, (box.top + box.bottom) / 2, things).setSize(size.w, size.h).setName(`map-arrow-${side}`).setInteractive({ useHandCursor: true });
    const all = scene.add.container(0, 0, [button]);
    if (side === 'left' || side === 'right') all.addAt(cord(scene, MAP_ARROW.peg[side], { x: box.left + parts.ring.x, y: box.top + parts.ring.y }), 0);
    host.over.add(all);

    const arrow: Arrow = { side, all, button, lantern: badge?.lantern ?? null, painted, pressed: false };
    const squash = (on: boolean): void => {
      arrow.pressed = on;
      if (!button.active) return;
      if (!on && this.stale) scene.time.delayedCall(0, () => this.redraw());
      if (host.still()) look(on);
      else scene.tweens.add({ targets: button, scale: on ? 0.9 : 1, duration: 70, ease: 'Sine.easeOut' });
    };
    host.onTap(
      button,
      () => {
        if (this.guarded({ x: button.x, y: button.y })) return this.answer({ x: button.x, y: button.y });
        host.sound();
        this.press(side, false);
      },
      squash,
    );
    const { name } = stopLook(to);
    mirror(scene, button, {
      label: [`See ${name}`, child ? 'you are there' : '', lit ? "today's place is there" : ''].filter(Boolean).join(', '),
      order: lit ? FOCUS.sheet : FOCUS.sheetBody,
      // It stays in the page until the land has come to rest, so the focus on it is not lost on the way.
      box: () => ({ left: box.left, right: box.right, top: box.top + host.sheetY(), bottom: box.bottom + host.sheetY() }),
      when: () => host.free(),
      activate: () => {
        host.sound();
        this.press(side, true);
      },
    });
    return arrow;
  }
}

/** The lantern that marks today's place: a cream disc with the red lantern of today's path (the slider swings it). */
export function todaysLantern(scene: Phaser.Scene, at: Pt, r: number, height: number): { all: Phaser.GameObjects.Container; lantern: Phaser.GameObjects.Image | null } {
  const disc = scene.add.graphics();
  disc.fillStyle(LINE, 1).fillCircle(0, 0, r).fillStyle(Palette.cream, 1).fillCircle(0, 0, r - 3);
  const all = scene.add.container(at.x, at.y, [disc]).setName('map-todays-lantern');
  return { all, lantern: hangLantern(scene, all, height) };
}

/** The red lantern in its disc, or null while its picture is not here yet. */
export function hangLantern(scene: Phaser.Scene, all: Phaser.GameObjects.Container, height: number): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(MAP_ARROW_ART.key)) return null;
  // The lantern fills half of its cell, 140 of 280 px, and turns round the top it hangs from.
  const lantern = scene.add.image(0, -height / 2, MAP_ARROW_ART.key, FRAME.lantern).setOrigin(0.5, 0.25).setScale(height / 140);
  all.add(lantern);
  return lantern;
}

/** The cord the window hangs by. It stays where it is when the window is pressed. */
function cord(scene: Phaser.Scene, peg: Pt, ring: Pt): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const ends = [-26, 26].map((dx) => ({ x: ring.x + dx, y: ring.y - 46 }));
  for (const [width, color] of [[9, LINE], [5, PRESSED_FACE]] as const) for (const e of ends) g.lineStyle(width, color, 1).lineBetween(peg.x, peg.y, e.x, e.y);
  for (const e of ends) {
    for (let t = 0.12; t < 1; t += 0.14) {
      const x = peg.x + (e.x - peg.x) * t;
      const y = peg.y + (e.y - peg.y) * t;
      g.lineStyle(2, 0xb98a4e, 1).lineBetween(x - 2.5, y - 1.5, x + 2.5, y + 1.5);
    }
  }
  g.fillStyle(LINE, 1).fillCircle(peg.x, peg.y, 7.5).fillStyle(0xc98a55, 1).fillCircle(peg.x, peg.y - 1, 5).fillStyle(0xf0c79a, 1).fillCircle(peg.x - 2, peg.y - 2, 1.8);
  return g;
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function localStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
