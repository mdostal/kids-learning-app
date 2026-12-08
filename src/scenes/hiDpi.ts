import Phaser from 'phaser';
import { pickDpr } from '../core/screen';

/**
 * Drawing the game at the screen's resolution (PANT-2076).
 *
 * The canvas is DPR times the design size in each direction (main.ts), and every camera draws DPR
 * times bigger, so on a tablet the guide, the map and the text get the screen's pixels instead of
 * being upscaled from 1180 x 820.
 *
 * Scenes keep working in design px. A camera's own sums (scroll, following, bounds, centring and
 * the world view) are done as if it were the old 1180 x 820 camera at the scene's own zoom, and
 * only the finished camera matrix is scaled by DPR. So `scrollX`, `worldView`, `setZoom(1)`, hit
 * tests, `pointer.worldX` and things that never scroll (scroll factor 0) all mean what they did.
 * What does change: a pointer's `x`, `y` and `getDistance()` are in canvas pixels, so read them
 * through `screenAt` and `pointerTravel`.
 */
export const DPR = typeof window === 'undefined' ? 1 : pickDpr(window.location.search, window.devicePixelRatio);

/** A pointer's place on the screen in design px: what `pointer.x` and `pointer.y` were before PANT-2076. */
export function screenAt(p: { x: number; y: number }): { x: number; y: number } {
  return { x: p.x / DPR, y: p.y / DPR };
}

/** How far a pointer has moved since it went down, in design px (`pointer.getDistance()` is in canvas pixels). */
export function pointerTravel(p: Phaser.Input.Pointer): number {
  return p.getDistance() / DPR;
}

/** The fields of a camera that hold its size in canvas pixels and its zoom, behind their setters. */
type RawCamera = Phaser.Cameras.Scene2D.Camera & { _width: number; _height: number; _zoomX: number; _zoomY: number };

/** Camera methods that work from its size and zoom: run as the design-size camera at the scene's zoom. */
const DESIGN_SIZED = ['preRender', 'getScroll', 'centerOnX', 'centerOnY', 'centerOn', 'centerToBounds', 'centerToSize', 'cull', 'clampX', 'clampY', 'setDeadzone', 'startFollow'] as const;

const inDesignSize = new WeakSet<object>();

/** Make one camera draw DPR times bigger while its sums stay in design px. */
export function hiDpiCamera(camera: Phaser.Cameras.Scene2D.Camera, dpr = DPR): void {
  if (dpr === 1) return;
  const cam = camera as RawCamera;
  const methods = cam as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of DESIGN_SIZED) {
    const own = methods[name];
    methods[name] = function (this: RawCamera, ...args: unknown[]) {
      if (inDesignSize.has(this)) return own.apply(this, args);
      const { _width: w, _height: h, _zoomX: zx, _zoomY: zy } = this;
      this._width = w / dpr;
      this._height = h / dpr;
      this._zoomX = zx / dpr;
      this._zoomY = zy / dpr;
      inDesignSize.add(this);
      try {
        return own.apply(this, args);
      } finally {
        inDesignSize.delete(this);
        this._width = w;
        this._height = h;
        this._zoomX = zx;
        this._zoomY = zy;
      }
    };
  }
  // The finished matrix maps the world onto the design-size screen; scale that onto the canvas.
  const preRender = methods.preRender;
  methods.preRender = function (this: RawCamera) {
    preRender.call(this);
    const m = (this as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix.matrix;
    for (let i = 0; i < 4; i++) m[i] *= dpr;
    m[4] = (m[4] - this.x) * dpr + this.x;
    m[5] = (m[5] - this.y) * dpr + this.y;
  };
  // The real zoom carries DPR (getWorldPoint, and so every hit test, divides it back out); scenes set their own on top.
  const setZoom = methods.setZoom;
  methods.setZoom = function (this: RawCamera, x = 1, y = x) {
    return setZoom.call(this, (x as number) * dpr, (y as number) * dpr);
  };
  cam.setZoom(1);
}

let installed = false;

/**
 * Every camera any scene makes draws at DPR, and every text is drawn at DPR too (a text is a
 * picture of itself, made at its own resolution). Call once, before the game starts.
 */
export function installHiDpi(dpr = DPR): void {
  if (dpr === 1 || installed) return;
  installed = true;
  const cameras = Phaser.Cameras.Scene2D.CameraManager.prototype;
  const add = cameras.add;
  cameras.add = function (this: Phaser.Cameras.Scene2D.CameraManager, ...args: Parameters<typeof add>) {
    const camera = add.apply(this, args);
    hiDpiCamera(camera, dpr);
    return camera;
  };
  const factory = Phaser.GameObjects.GameObjectFactory.prototype;
  const text = factory.text;
  factory.text = function (this: Phaser.GameObjects.GameObjectFactory, x, y, value, style) {
    return text.call(this, x, y, value, { resolution: dpr, ...style });
  };
}
