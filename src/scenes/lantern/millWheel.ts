/**
 * The mill wheel turns when it is tapped (ow-12). At rest the painting itself shows. For one turn, pictures made from
 * the painted tiles lie over the oval inside the rim: a dark plate, eight copies of one clean painted spoke that go
 * round, the light on the wheel, which does not, and on top the rim and the hub just as they are painted.
 *
 * Nothing is painted while it turns: the spokes are eight small pictures in a squashed and leaning container, so a
 * circle there is the painted oval. The river comes down past the mill to the stone bridge, to the left here, and
 * pushes the wheel's lower edge that way: it turns clockwise.
 */
import Phaser from 'phaser';
import { HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import { MILL_WHEEL, TAP_MS } from '../../core/lantern/worldThings';
import { createCanvasTexture } from '../canvasTexture';
import { DPR } from '../hiDpi';
import type { ThingMoved } from './southThings';

/** The wheel as measured on the painting. Everything is in painting px from the middle of the oval; angles are clockwise from the right. */
const OVAL = { ...MILL_WHEEL.parts[0]!.cut!, long: 75.3, short: 50.8, lean: -63.5 };
const points = (...at: (readonly [number, number])[]): Pt[] => at.map(([x, y]) => ({ x, y }));
/** The inner edge of the rim. It is not quite an oval. */
const OPENING = points(
  [-3.6, -61.2], [6.9, -66.6], [17, -69.5], [27.7, -68.9], [38, -64.7], [45.9, -59.5], [51.9, -52.9], [54.6, -41.3],
  [55.6, -27.8], [54.1, -11.2], [51.5, 3], [46.4, 17.5], [38.8, 30.4], [30, 39.6], [19.9, 49.6], [7.7, 59.4],
  [-1.7, 64.8], [-13, 68.5], [-24, 69.9], [-32.4, 68.3], [-40.5, 64.3], [-47.2, 58.1], [-52.2, 47.2], [-55.1, 32.7],
  [-55.6, 21.8], [-54, 9.2], [-50.3, -5.1], [-44.8, -17], [-38.5, -27.7], [-29.5, -38], [-20.7, -47.2], [-12, -55.3],
);
const HUB = points(
  [-6.8, -2.5], [-3.5, -8.3], [1.8, -14.2], [8.5, -15.8], [14.3, -14.7], [17.5, -10.5], [23.5, -5.5], [26.2, 0.8],
  [26.2, 9.2], [22.5, 16.7], [16, 21.2], [9.3, 22], [4.3, 18.3], [-1.5, 13.3], [-6.8, 16.7], [-9.5, 13.3], [-8.2, 5.8],
);
/** Where the eight painted spokes point, seen on the circle: not quite evenly. A turn starts and ends just there. */
const SPOKES = [1, 48, 96.5, 137.5, 175, 226.5, 280, 317] as const;
/** The spoke the copies are made from: it lies in the sun and nothing covers it. */
const CLEAN_SPOKE = 4;
/** How much of the light is left across the wheel, from its sunny side to the one in the shade, which lies this way. */
const LIGHT = [[0, 1], [0.12, 1], [0.28, 0.8], [0.42, 0.8], [0.62, 0.52], [1, 0.38]] as const;
const SHADE_TO = 20;
const PLATE = [50, 35, 29] as const;
/** The pictures reach this far past the oval, under the rim, whose opening is a little wider in places. */
const UNDER_RIM = 1.06;
/** A turn takes the wheel on by this many spokes. */
const PASSES = 4;
/** The change from the painted spokes to the copies, and back, is over in this long (ms), while the wheel moves slowly. */
const FADE_IN = 260;
const FADE_OUT = 450;
/** Where the rim dips into the river (painting px from the middle), and when the water splashes there on a turn (ms). */
const SPLASHES = [{ x: 8, y: 87, at: 200 }, { x: -29, y: 101, at: 560 }, { x: 34, y: 66, at: 900 }, { x: -8, y: 96, at: 1260 }, { x: -31, y: 101, at: 1700 }] as const;
const SPLASH_MS = 650;
/** All along the foot, with no motion: they come and go in place, together, so the answer is seen with the sound off too. */
const STILL_SPLASHES = [{ x: -44, y: 99 }, { x: -8, y: 96 }, { x: 28, y: 74 }] as const;
const STILL_SIZE = 1.5;
const STILL_MS = 1100;
/** The drops of a splash: how far each goes to the side and up (painting px), and its size. */
const DROPS = [[-19, 11, 1.7], [-13, 19, 2.3], [-6, 25, 1.8], [-1, 15, 2.6], [5, 28, 2.1], [11, 18, 2.4], [18, 12, 1.6]] as const;
const WATER = 0xe4f4f3;

/** The painted tiles under the wheel. `draw` puts the middle of the oval at the canvas's origin, in painting px. */
export interface WheelPaint {
  tiles: readonly string[];
  /** Canvas px for each painting px: 2 where a large picture is on show. */
  px: number;
  draw(ctx: CanvasRenderingContext2D): void;
  /** The same tiles just as they stand on the map, in the map's screen px. */
  drawShown(ctx: CanvasRenderingContext2D): void;
}

interface WheelOptions {
  /** Null while a tile is not loaded: the water splashes all the same. */
  paint: WheelPaint | null;
  /** Draw order of the pictures: just over the tiles, under everyone who walks. */
  depth: number;
  /** Calm, or the device asks for reduced motion. */
  still: boolean;
  /** Hears how far it went, once, when it rests again or is let go. */
  done: (most: ThingMoved) => void;
}

const trace = (ctx: CanvasRenderingContext2D, outline: readonly Pt[]): void => {
  outline.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
};
/** Gentle away, quickest after a third of the way, and slower and slower to a stop. */
const eased = (t: number): number => t * t * (6 - 8 * t + 3 * t * t);

/** One turn of the wheel, from the tap until it rests. */
export class MillWheel {
  private readonly most: ThingMoved = { angle: 0, lift: 0, lines: 0 };
  private readonly shown = new Set<Phaser.GameObjects.GameObject>();
  private readonly tweens = new Set<Phaser.Tweens.Tween>();
  private readonly textures: string[] = [];
  /** The splash of a tap while it turns is in the air; and the wheel itself has come to rest. */
  private extra = false;
  private rested = false;
  private over = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: WheelOptions,
  ) {
    if (options.still) {
      const [last, ...others] = STILL_SPLASHES;
      for (const at of others) this.splash(at);
      this.splash(last, () => this.stop());
      return;
    }
    const wheel = options.paint && this.build(options.paint);
    const waiting = [...SPLASHES];
    const ms = TAP_MS.turn;
    this.run(ms, (t) => {
      const now = t * ms;
      if (wheel) {
        wheel.turn(eased(t));
        wheel.face.setAlpha(Math.min(1, now / FADE_IN, (ms - now) / FADE_OUT));
        this.most.angle = Math.max(this.most.angle, eased(t) * PASSES * 45);
      }
      while (waiting.length > 0 && waiting[0]!.at <= now) this.splash(waiting.shift()!);
    }, () => {
      // The splash of a late tap falls back into the water first.
      this.rested = true;
      if (!this.extra) this.stop();
    });
  }

  /** Whether this turn shows a piece of the tile. */
  liesOn(tile: string): boolean {
    return this.options.paint?.tiles.includes(tile) ?? false;
  }

  /** A tap while it turns: one more small splash, unless the last one is still in the air. With motion still the splashes are on show already. */
  tapAgain(): void {
    if (this.extra || this.over || this.options.still) return;
    this.extra = true;
    this.splash({ x: 20, y: 78 }, () => {
      this.extra = false;
      if (this.rested) this.stop();
    });
  }

  /** It rests, its tile goes or the scene closes: everything made for the turn is let go. */
  stop(): void {
    if (this.over) return;
    this.over = true;
    for (const tween of this.tweens) tween.remove();
    for (const o of this.shown) o.destroy();
    for (const key of this.textures) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.options.done(this.most);
  }

  /** Calls `step` with 0 to 1 over `ms`, then `end`. */
  private run(ms: number, step: (t: number) => void, end: () => void): void {
    const tween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      onUpdate: (_, at) => {
        if (!this.over) step(at.value ?? 0);
      },
      onComplete: () => {
        this.tweens.delete(tween);
        if (!this.over) end();
      },
    });
    this.tweens.add(tween);
  }

  /** Drops jump out of the water and fall back into a ring that spreads. With motion still they only fade in and out where they are. */
  private splash(from: Pt, end?: () => void): void {
    const { still, depth } = this.options;
    const s = HOME_MAP.scale * (still ? STILL_SIZE : 1);
    const at = toScreen({ x: OVAL.x + from.x, y: OVAL.y + from.y });
    const ring = this.scene.add.ellipse(at.x, at.y, 44 * s, 15 * s, WATER, 0.3).setStrokeStyle(2, WATER, 0.6).setDepth(depth + 0.02);
    const drops = DROPS.map(([, , r]) => this.scene.add.circle(at.x, at.y, r * s, WATER, 0.95).setDepth(depth + 0.03));
    const all = [ring, ...drops];
    for (const o of all) this.shown.add(o);
    this.most.lines++;
    /** The drops `t` of the way along their arcs. */
    const fly = (t: number): void => drops.forEach((drop, i) => drop.setPosition(at.x + DROPS[i]![0] * s * t, at.y - DROPS[i]![1] * s * 4 * t * (1 - t)));
    const step = (t: number): void => {
      if (still) return all.forEach((o) => o.setAlpha(Math.sin(Math.PI * t)));
      fly(t);
      ring.setScale(0.35 + 0.65 * t).setAlpha(Math.min(1, 5 * t, 2 * (1 - t)));
      for (const drop of drops) drop.setAlpha(Math.min(1, 6 * t, 4 * (1 - t)));
    };
    if (still) fly(0.5);
    step(0);
    this.run(still ? STILL_MS : SPLASH_MS, step, () => {
      for (const o of all) {
        this.shown.delete(o);
        o.destroy();
      }
      end?.();
    });
  }

  /** The pictures of the turning wheel: `turn` takes it 0 to 1 of the way, and `face` is what fades over the painted spokes. */
  private build(paint: WheelPaint): { face: Phaser.GameObjects.Container; turn: (way: number) => void } | null {
    const { scene } = this;
    const { px } = paint;
    const { depth } = this.options;
    const s = HOME_MAP.scale;
    // On the circle's own pictures the radius is this many px.
    const r = Math.round(OVAL.long * px);
    const out = UNDER_RIM * r;
    const plate = this.picture('plate', 2 * out, 2 * out, (ctx) => {
      ctx.translate(out, out);
      ctx.fillStyle = this.across(ctx, r, (left) => `rgb(${PLATE.map((c) => Math.round(c / left)).join(', ')})`);
      ctx.arc(0, 0, out, 0, Math.PI * 2);
      ctx.fill();
    });
    const shade = this.picture('shade', 2 * out, 2 * out, (ctx) => {
      ctx.translate(out, out);
      ctx.arc(0, 0, out, 0, Math.PI * 2);
      ctx.fillStyle = this.across(ctx, r, (left) => `rgba(0, 0, 0, ${1 - left})`);
      ctx.fill();
      // The rim throws a little shadow inwards.
      const rim = ctx.createRadialGradient(0, 0, 0.84 * r, 0, 0, r);
      rim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rim.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
      ctx.fillStyle = rim;
      ctx.fill();
    });
    const spoke = this.spokePicture(paint, r);
    // The front lies px on px over what is on the screen: the rim and hub neither shift nor turn soft at a tap.
    const at = toScreen(OVAL);
    const [halfWidth, halfHeight] = [Math.ceil((OVAL.width / 2 + 10) * s), Math.ceil((OVAL.height / 2 + 10) * s)];
    const [left, top] = [Math.round(at.x) - halfWidth, Math.round(at.y) - halfHeight];
    const front = this.picture('front', 2 * halfWidth * DPR, 2 * halfHeight * DPR, (ctx) => {
      ctx.scale(DPR, DPR);
      ctx.translate(-left, -top);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.scale(s, s);
      // The rim round its opening, a little wider than the oval, and the hub.
      ctx.ellipse(0, 0, OVAL.long * 1.1, OVAL.short * 1.1, (OVAL.lean * Math.PI) / 180, 0, Math.PI * 2);
      ctx.closePath();
      trace(ctx, OPENING);
      trace(ctx, HUB);
      ctx.restore();
      ctx.clip('evenodd');
      paint.drawShown(ctx);
    });
    if (!plate || !shade || !spoke || !front) return null;
    const image = (key: string): Phaser.GameObjects.Image => scene.add.image(0, 0, key).setAngle(-OVAL.lean);
    // The spokes lie in the picture from the middle to its left edge.
    const spokes = SPOKES.map(() => image(spoke).setOrigin(1, 0.5));
    const face = scene.add
      .container(at.x, at.y, [image(plate), ...spokes, image(shade)])
      .setAngle(OVAL.lean)
      .setScale((OVAL.long * s) / r, (OVAL.short * s) / r)
      .setDepth(depth)
      .setAlpha(0);
    this.shown.add(face);
    this.shown.add(scene.add.image(left, top, front).setOrigin(0).setScale(1 / DPR).setDepth(depth + 0.01));
    const turn = (way: number): void =>
      spokes.forEach((o, i) => {
        // Each goes from where one spoke is painted to where another is, so there is no jump at either end.
        const to = i + PASSES;
        const [a, b] = [SPOKES[i]!, SPOKES[to % SPOKES.length]! + (to >= SPOKES.length ? 360 : 0)];
        o.setAngle(-OVAL.lean + a + (b - a) * way - 180);
      });
    turn(0);
    return { face, turn };
  }

  /** The light across the wheel as a fill for the circle's pictures; `color` is given how much light is left. */
  private across(ctx: CanvasRenderingContext2D, r: number, color: (left: number) => string): CanvasGradient {
    const a = (SHADE_TO * Math.PI) / 180;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    const fill = ctx.createLinearGradient(-x, -y, x, y);
    for (const [at, left] of LIGHT) fill.addColorStop(at, color(left));
    return fill;
  }

  /** The clean spoke as it is on the circle, laid flat with its rim end to the left, and the thin shadow beside it. */
  private spokePicture(paint: WheelPaint, r: number): string | null {
    const [w, h] = [Math.round(UNDER_RIM * r), Math.round(0.44 * r)];
    // The painted spoke, stretched from the leaning oval onto the circle and turned to lie flat.
    const painted = this.picture('painted', w, h, (ctx) => {
      ctx.translate(w, h / 2);
      ctx.rotate(((180 - SPOKES[CLEAN_SPOKE]) * Math.PI) / 180);
      const lean = (OVAL.lean * Math.PI) / 180;
      ctx.rotate(lean);
      ctx.scale(r / OVAL.long, r / OVAL.short);
      ctx.rotate(-lean);
      paint.draw(ctx);
    });
    if (!painted) return null;
    return this.picture('spoke', w, h, (ctx) => {
      const mid = h / 2;
      const shadow = ctx.createLinearGradient(0, mid + 0.02 * r, 0, mid + 0.18 * r);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
      shadow.addColorStop(0.5, 'rgba(0, 0, 0, 0.35)');
      shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(0, mid, w - 0.2 * r, 0.18 * r);
      const [rim, hub] = [w - 0.92 * r, w - 0.42 * r];
      ctx.beginPath();
      trace(ctx, points([0, mid - 0.115 * r], [hub, mid - 0.08 * r], [w - 0.1 * r, mid - 0.05 * r], [w - 0.1 * r, mid + 0.05 * r], [hub, mid + 0.08 * r], [0, mid + 0.115 * r]));
      ctx.clip();
      const from = this.scene.textures.get(painted).getSourceImage() as HTMLCanvasElement;
      // Its ends lie in the shade of the hub and under the rim: the clean wood between them is drawn out both ways.
      ctx.drawImage(from, rim, 0, hub - rim, h, rim, 0, hub - rim, h);
      ctx.drawImage(from, rim, 0, 3, h, 0, 0, rim + 0.5, h);
      ctx.drawImage(from, hub - 3, 0, 3, h, hub - 0.5, 0, w - hub, h);
    });
  }

  /** A picture made for this turn; null when the device has no canvas to give. */
  private picture(name: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void): string | null {
    const key = `lantern.mill.${name}`;
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    const tex = createCanvasTexture(this.scene, key, Math.ceil(width), Math.ceil(height));
    if (!tex) return null;
    this.textures.push(key);
    const ctx = tex.getContext();
    ctx.save();
    ctx.beginPath();
    paint(ctx);
    ctx.restore();
    tex.refresh();
    return key;
  }
}
