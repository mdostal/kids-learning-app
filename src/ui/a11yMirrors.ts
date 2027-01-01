import Phaser from 'phaser';
import type { Box } from '../core/layout';
import { boxToScreen, focusCompare, layerTransform, mirrorName, onScreen, transformBox, transformCss, type CameraView, type Rect } from '../core/mirrorLayout';
import { DPR } from '../scenes/hiDpi';
import { pageRect } from './stayWide';

/**
 * The page's accessible mirrors of the canvas controls (ui-redo slice 5, AC1).
 *
 * A child taps the canvas; a keyboard, a switch or a screen reader can't see
 * what Phaser draws. So each control a child can tap is registered where it is
 * made (`mirror(scene, obj, spec)`), and this layer keeps a real `<button>`
 * with an `aria-label` over it:
 *
 * - **Where:** one layer the game's design size, laid over the canvas with one
 *   CSS transform (src/core/mirrorLayout.ts). A mirror's box is the control's
 *   own hit area through its world matrix and its scene's camera, in design px,
 *   so a resize, a sliding sheet or a scrolling map can't make it drift.
 * - **When:** only while the control can be tapped: its scene is running (a
 *   scene paused under the book or the map hides its mirrors), the control and
 *   every container round it are shown, its input is on, it is on screen, and
 *   no DOM sheet covers the game (src/core/domCover.ts). A modal scene (who is
 *   playing?) hides every other mirror.
 * - **Touch is untouched:** the buttons take no pointer events (`pointer-events:
 *   none`), so a finger still reaches the canvas and a tap never fires twice. A
 *   button only acts on `click`, which a keyboard (Enter, Space) or assistive
 *   tech sends.
 * - **Doing what the tap does:** by default activating a mirror sends its
 *   control the same `pointerdown` then `pointerup` a finger would, at its
 *   middle, so the scene's own handler runs. A spec can give its own `activate`
 *   (a tray sticker's "put it on the page").
 * - **Focus:** buttons go in the page in focus order (FOCUS in mirrorLayout.ts).
 *   When the focused control goes (a sheet closed), focus goes back to the
 *   button that opened it if it is still there, or to the first one showing.
 */

export interface MirrorSpec {
  /** What a screen reader says: a few words, the child's own (the line the guide would say). */
  label: string | (() => string);
  /** Focus group (FOCUS in src/core/mirrorLayout.ts). */
  order: number;
  /** A toggle's state, read each sync (aria-pressed). */
  pressed?: () => boolean;
  /** Instead of tapping the control. */
  activate?: () => void;
  /** The box on screen in design px, instead of the control's hit area. */
  box?: () => Box | null;
  /** Shown only while this also holds. */
  when?: () => boolean;
  /** A key pressed on the focused mirror; return true when it was used. */
  onKey?: (key: string) => boolean;
  /** The mirror got keyboard focus (a tray sticker scrolls itself into view). */
  onFocus?: () => void;
  /** A longer hint for grown-ups (aria-description). */
  hint?: string;
  /** This scene covers everything: while one of its mirrors shows, no other does. */
  modal?: boolean;
}

interface Entry {
  scene: Phaser.Scene;
  obj: Phaser.GameObjects.GameObject;
  spec: MirrorSpec;
  el: HTMLButtonElement;
  seq: number;
  shown: boolean;
  /** The last box written, as a key, so an unchanged mirror writes no style. */
  at: string;
  label: string;
  pressed: string;
}

/** A game object with the parts this layer reads (every interactive one has them). */
type Obj = Phaser.GameObjects.GameObject & {
  visible?: boolean;
  alpha?: number;
  displayOriginX?: number;
  displayOriginY?: number;
  scrollFactorX?: number;
  parentContainer?: Phaser.GameObjects.Container | null;
  getWorldTransformMatrix?: () => Phaser.GameObjects.Components.TransformMatrix;
};

export interface MirrorDeps {
  /** A DOM sheet covers the game (today's path, the grown-ups' area): canvas mirrors hide. */
  covered: () => boolean;
  /** A mirror was used: the same as a child's first tap (sound may start). */
  onUse: () => void;
}

/** The control's hit area as a local rectangle, or null when it has none. */
function hitRect(obj: Obj): Rect | null {
  const h = obj.input?.hitArea as { x?: number; y?: number; width?: number; height?: number; radius?: number } | undefined;
  if (!h || typeof h.x !== 'number' || typeof h.y !== 'number') return null;
  let r: Rect;
  if (typeof h.radius === 'number') r = { x: h.x - h.radius, y: h.y - h.radius, width: 2 * h.radius, height: 2 * h.radius };
  else if (h instanceof Phaser.Geom.Ellipse) r = { x: h.x - h.width / 2, y: h.y - h.height / 2, width: h.width, height: h.height };
  else if (typeof h.width === 'number' && typeof h.height === 'number') r = { x: h.x, y: h.y, width: h.width, height: h.height };
  else return null;
  // Phaser tests a hit against the local point plus the display origin (InputPlugin.pointWithinHitArea).
  return { ...r, x: r.x - (obj.displayOriginX ?? 0), y: r.y - (obj.displayOriginY ?? 0) };
}

/** The scene's main camera, in design px (src/scenes/hiDpi.ts). */
function cameraView(scene: Phaser.Scene): CameraView {
  const cam = scene.cameras.main;
  return {
    x: cam.x / DPR,
    y: cam.y / DPR,
    width: cam.width / DPR,
    height: cam.height / DPR,
    scrollX: cam.scrollX,
    scrollY: cam.scrollY,
    zoom: cam.zoomX / DPR,
    originX: cam.originX,
    originY: cam.originY,
  };
}

/** The outermost container's scroll factor: a thing inside a fixed container is fixed too. */
function scrollFactor(obj: Obj): number {
  let o: Obj = obj;
  while (o.parentContainer) o = o.parentContainer as unknown as Obj;
  return o.scrollFactorX ?? 1;
}

/** The control's hit area in the world (design px, before the camera). */
function worldBox(obj: Obj): Box | null {
  const r = hitRect(obj);
  if (!r || !obj.getWorldTransformMatrix) return null;
  return transformBox(obj.getWorldTransformMatrix(), r);
}

/** Whether the control and every container round it are shown and it takes taps. */
function tappable(obj: Obj): boolean {
  if (!obj.active || !obj.input?.enabled) return false;
  let o: Obj | null | undefined = obj;
  while (o) {
    if (!o.active || o.visible === false || (o.alpha ?? 1) <= 0.01) return false;
    o = o.parentContainer as unknown as Obj | null | undefined;
  }
  return true;
}

export class MirrorLayer {
  private root: HTMLDivElement | null = null;
  private status: HTMLDivElement | null = null;
  private readonly stages: HTMLElement[] = [];
  private entries: Entry[] = [];
  private seq = 0;
  private game: Phaser.Game | null = null;
  private deps: MirrorDeps | null = null;
  private transform = '';
  private frame = 0;
  /** The mirrors used, latest last: focus goes back down this list when the focused control goes. */
  private used: Entry[] = [];
  private focused: Entry | null = null;

  /** Whether the layer is on the page (false in unit tests and before boot). */
  get installed(): boolean {
    return this.root !== null;
  }

  install(game: Phaser.Game, host: HTMLElement, deps: MirrorDeps): HTMLDivElement {
    this.game = game;
    this.deps = deps;
    const root = document.createElement('div');
    root.id = 'a11y-mirrors';
    host.append(root);
    const status = document.createElement('div');
    status.className = 'a11y-status';
    status.setAttribute('role', 'status');
    root.append(status);
    this.status = status;
    this.root = root;
    this.stages.push(root);
    // A frame after Phaser draws: cheap when nothing moved (no style is written), every frame while a mirror has focus.
    game.events.on(Phaser.Core.Events.POST_RENDER, () => this.tick());
    game.scale.on(Phaser.Scale.Events.RESIZE, () => this.sync());
    window.addEventListener('resize', () => this.sync());
    return root;
  }

  /** Put keyboard focus on a control's mirror: after a press that took the pressed control away (the map's arrows). */
  focusOn(obj: Phaser.GameObjects.GameObject): void {
    this.sync();
    this.entries.find((e) => e.obj === obj && e.shown)?.el.focus({ preventScroll: true });
  }

  /** Whether keyboard focus is on a control's mirror. */
  isOn(obj: Phaser.GameObjects.GameObject): boolean {
    return this.entries.some((e) => e.obj === obj && e.el === document.activeElement);
  }

  /** Say something that changed on screen and is not under the focus ("The beach side"), when a screen reader is free. */
  announce(text: string): void {
    if (this.status) this.status.textContent = text;
  }

  /** Another element laid over the canvas the same way (the caption bubble's stage). */
  addStage(el: HTMLElement): void {
    this.stages.push(el);
    this.transform = '';
  }

  /** Register a control; it goes when the control is destroyed or its scene shuts down. Returns the remove. */
  add(scene: Phaser.Scene, obj: Phaser.GameObjects.GameObject, spec: MirrorSpec): () => void {
    if (!this.root) return () => {};
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'a11y-mirror';
    el.hidden = true;
    if (spec.hint) el.setAttribute('aria-description', spec.hint);
    const entry: Entry = { scene, obj, spec, el, seq: this.seq++, shown: false, at: '', label: '', pressed: '' };
    el.addEventListener('click', (e) => {
      e.preventDefault();
      this.use(entry);
    });
    el.addEventListener('keydown', (e) => {
      if (entry.spec.onKey?.(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        this.sync();
      }
    });
    el.addEventListener('focus', () => {
      this.focused = entry;
      entry.spec.onFocus?.();
    });
    el.addEventListener('blur', () => {
      if (this.focused === entry) this.focused = null;
    });
    this.label(entry);
    this.insert(entry);
    const remove = () => this.remove(entry);
    obj.once(Phaser.GameObjects.Events.DESTROY, remove);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, remove);
    return remove;
  }

  /**
   * A DOM sheet went away (today's path, the grown-ups' area): if a keyboard
   * opened it from a mirror, focus comes back to that mirror. A finger never
   * uses a mirror, so a touch player's focus is never moved.
   */
  refocus(): void {
    this.sync();
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active && active !== document.body) return;
    const back = [...this.used].reverse().find((u) => u.shown);
    back?.el.focus({ preventScroll: true });
  }

  /** The mirrors showing now, in page order: for the tests and the a11y check. */
  shownLabels(): string[] {
    return this.entries.filter((e) => e.shown).map((e) => e.label);
  }

  /** Bring everything up to date now. */
  sync(): void {
    if (!this.root || !this.game) return;
    const canvas = this.game.canvas;
    if (canvas) {
      const r = pageRect(canvas);
      const css = transformCss(layerTransform({ x: r.left, y: r.top, width: r.width, height: r.height }));
      if (css !== this.transform) {
        this.transform = css;
        for (const s of this.stages) s.style.transform = css;
      }
    }
    const covered = this.deps?.covered() ?? false;
    const show = new Map<Entry, Box>();
    if (!covered) {
      for (const e of this.entries) {
        const box = this.boxOf(e);
        if (box) show.set(e, box);
      }
    }
    const modal = [...show.keys()].some((e) => e.spec.modal);
    const had = this.focused;
    for (const e of this.entries) {
      const box = show.get(e);
      const on = !!box && (!modal || !!e.spec.modal);
      if (on && box) {
        const at = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.right - box.left)},${Math.round(box.bottom - box.top)}`;
        if (at !== e.at) {
          e.at = at;
          const s = e.el.style;
          s.left = `${box.left}px`;
          s.top = `${box.top}px`;
          s.width = `${box.right - box.left}px`;
          s.height = `${box.bottom - box.top}px`;
        }
        this.label(e);
      }
      if (on !== e.shown) {
        e.shown = on;
        e.el.hidden = !on;
      }
    }
    if (had && !had.shown) this.rescueFocus();
  }

  private tick(): void {
    // Every frame while a mirror has focus (its ring follows a sliding sheet); about ten times a second otherwise.
    this.frame++;
    if (this.focused || this.frame % 6 === 0) this.sync();
  }

  /** Where a mirror goes on screen, or null when its control can't be tapped now. */
  private boxOf(e: Entry): Box | null {
    const { scene, obj, spec } = e;
    const sys = scene.sys;
    if (!sys || !sys.isActive() || !sys.settings.visible) return null;
    if (scene.cameras.main.alpha <= 0.01) return null;
    if (spec.when && !spec.when()) return null;
    if (!spec.box && !tappable(obj as Obj)) return null;
    let box: Box | null;
    if (spec.box) box = spec.box();
    else {
      const w = worldBox(obj as Obj);
      box = w ? boxToScreen(cameraView(scene), w, scrollFactor(obj as Obj)) : null;
    }
    return box && onScreen(box) ? box : null;
  }

  private label(e: Entry): void {
    const label = mirrorName(typeof e.spec.label === 'function' ? e.spec.label() : e.spec.label);
    if (label !== e.label) {
      e.label = label;
      e.el.setAttribute('aria-label', label);
    }
    const pressed = e.spec.pressed ? String(e.spec.pressed()) : '';
    if (pressed !== e.pressed) {
      e.pressed = pressed;
      if (pressed) e.el.setAttribute('aria-pressed', pressed);
      else e.el.removeAttribute('aria-pressed');
    }
  }

  /** Put a new mirror's button in the page in focus order. */
  private insert(entry: Entry): void {
    const i = this.entries.findIndex((e) => focusCompare({ order: entry.spec.order, seq: entry.seq }, { order: e.spec.order, seq: e.seq }) < 0);
    if (i < 0) {
      this.entries.push(entry);
      this.root!.append(entry.el);
    } else {
      this.root!.insertBefore(entry.el, this.entries[i]!.el);
      this.entries.splice(i, 0, entry);
    }
  }

  private remove(entry: Entry): void {
    const i = this.entries.indexOf(entry);
    if (i < 0) return;
    this.entries.splice(i, 1);
    const hadFocus = this.focused === entry;
    entry.el.remove();
    this.used = this.used.filter((u) => u !== entry);
    if (hadFocus) {
      this.focused = null;
      // The next sync knows what shows now; then focus goes somewhere sensible, not to the page's body.
      queueMicrotask(() => {
        this.sync();
        this.rescueFocus();
      });
    }
  }

  /**
   * The focused control went away: focus goes back to the latest mirror used
   * that still shows (the book button after the book's chevron), or to the
   * first one showing, never to the page's body.
   */
  private rescueFocus(): void {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active && active !== document.body && this.root?.contains(active) && !(active as HTMLElement).hidden) return;
    if (active && active !== document.body && !this.root?.contains(active)) return; // focus moved into a DOM sheet: leave it
    const back = [...this.used].reverse().find((u) => u.shown);
    const target = back ?? this.entries.find((e) => e.shown);
    target?.el.focus({ preventScroll: true });
  }

  private use(e: Entry): void {
    if (!e.shown) return;
    this.used = [...this.used.filter((u) => u !== e), e].slice(-20);
    this.deps?.onUse();
    if (e.spec.activate) e.spec.activate();
    else this.tap(e);
    this.sync();
  }

  /** Send the control the press and release a finger would, at the middle of its hit area. */
  private tap(e: Entry): void {
    const obj = e.obj as Obj;
    const w = worldBox(obj);
    const r = hitRect(obj);
    if (!w || !r) return;
    const screen = boxToScreen(cameraView(e.scene), w, scrollFactor(obj));
    const sx = ((screen.left + screen.right) / 2) * DPR;
    const sy = ((screen.top + screen.bottom) / 2) * DPR;
    const wx = (w.left + w.right) / 2;
    const wy = (w.top + w.bottom) / 2;
    const pointer = Object.create(e.scene.input.activePointer) as Phaser.Input.Pointer;
    Object.assign(pointer, { x: sx, y: sy, worldX: wx, worldY: wy, downX: sx, downY: sy, upX: sx, upY: sy, isDown: true, primaryDown: true, wasTouch: false, wasCanceled: false });
    const lx = r.x + r.width / 2 + (obj.displayOriginX ?? 0);
    const ly = r.y + r.height / 2 + (obj.displayOriginY ?? 0);
    const data = { cancelled: false, stopPropagation() { this.cancelled = true; } };
    obj.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, pointer, lx, ly, data);
    if (!obj.active) return;
    Object.assign(pointer, { isDown: false, primaryDown: false });
    obj.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, pointer, lx, ly, { cancelled: false, stopPropagation() {} });
  }
}

/** The one layer (installed by main.ts; before that, and in unit tests, registering does nothing). */
export const mirrors = new MirrorLayer();

/** Give a canvas control an accessible mirror (see MirrorLayer). Returns the remove. */
export function mirror(scene: Phaser.Scene, obj: Phaser.GameObjects.GameObject, spec: MirrorSpec): () => void {
  return mirrors.add(scene, obj, spec);
}
