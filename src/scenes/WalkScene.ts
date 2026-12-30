import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, GUIDE, HUD, touchTargetSize, WALK_AREA } from '../core/layout';
import { Tones } from '../core/sound';
import { clampToArea, distance, stepToward, type Point, type Rect } from '../core/walk';
import { Palette } from '../core/palette';
import type { Prop, PropArt } from '../core/worlds';
import { lineGroup } from '../content';
import { markScene, markState, services, type Services } from '../services';
import { Tex } from './textures';
import { thereAndBack } from './steady';
import { guideScale, paintGuide } from './lantern/guidePortrait';

const WALK_SPEED = 360; // design px per second

const PROP_TEX: Record<PropArt, string> = {
  workbench: Tex.Workbench,
  tree: Tex.Tree,
  bush: Tex.Bush,
  flower: Tex.Flower,
  'fir-tree': Tex.FirTree,
  snowman: Tex.Snowman,
  present: Tex.Present,
  kinara: Tex.Kinara,
  corn: Tex.Corn,
  basket: Tex.Basket,
  mkeka: Tex.Mkeka,
  'menorah-lit': Tex.MenorahLit,
  dreidel: Tex.Dreidel,
  gelt: Tex.Gelt,
  'latke-plate': Tex.LatkePlate,
  'gingerbread-house': Tex.GingerbreadHouse,
  'lamp-post': Tex.LampPost,
  'window-house': Tex.WindowHouse,
  fence: Tex.Fence,
  wreath: Tex.Wreath,
  pinecone: Tex.Pinecone,
  holly: Tex.Holly,
  pouch: Tex.Pouch,
  apple: Tex.Apple,
  wheat: Tex.Wheat,
  carrot: Tex.Carrot,
  'rock-pool': Tex.RockPool,
  shell: Tex.Shell,
  dock: Tex.Dock,
  'shop-stall': Tex.ShopStall,
};

/** Little stars in a night sky (design px), placed by hand so they miss the HUD and the moon. */
const NIGHT_STARS: readonly [number, number, number][] = [
  [300, 60, 9],
  [420, 150, 6],
  [560, 70, 8],
  [700, 170, 6],
  [820, 60, 7],
  [1080, 170, 8],
  [140, 200, 7],
  [620, 250, 5],
  [880, 240, 6],
  [240, 300, 5],
];

/** How the place looks: palette colors, plus optional falling snow or a night sky. */
export interface PlaceLook {
  sky: number;
  ground: number;
  hill?: number;
  snow?: boolean;
  /** Moon and stars instead of the sun and clouds. */
  night?: boolean;
}

/**
 * Shared base for walkable places (hub and worlds): background, the guide,
 * tap-to-walk and drag-to-walk, and tappable spots the guide walks to.
 */
export abstract class WalkScene extends Phaser.Scene {
  protected svc!: Services;
  protected guide!: Phaser.GameObjects.Image;
  protected bubble!: Phaser.GameObjects.Image;
  private talkTimer: Phaser.Time.TimerEvent | null = null;
  private target: Point | null = null;
  private onArrive: (() => void) | null = null;
  private dragging = false;
  protected leaving = false;
  /** Things lying where the guide can come to rest on them (addSpot with `underGuide`). */
  private readonly underGuide = new Set<Phaser.GameObjects.Image>();
  private passed = 0;

  protected abstract sceneName(): string;
  protected abstract colors(): PlaceLook;
  protected abstract props(): readonly Prop[];
  protected abstract buildPlace(): void;

  /** How wide the place is; wider than the screen means the camera follows Nubbin (the hub). */
  protected placeWidth(): number {
    return GAME_WIDTH;
  }

  /** The ground Nubbin can walk on. */
  protected get walkArea(): Rect {
    return { ...WALK_AREA, width: this.placeWidth() - 2 * WALK_AREA.x };
  }

  /** Fewer animations for this child (grown-up setting): no falling snow, no pulsing glows. */
  protected get calm(): boolean {
    return this.svc.progress.child.calm;
  }

  /** Where Nubbin stands when the place opens; null for the usual spot. */
  protected guideStart(): Point | null {
    return null;
  }

  create(): void {
    this.svc = services(this);
    this.target = null;
    this.onArrive = null;
    this.dragging = false;
    this.leaving = false;

    this.drawBackground();
    this.buildPlace();
    this.addGuide();
    this.followGuide();

    // Tap or drag on open ground moves the guide.
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return; // a spot or button handled it
      this.dragging = true;
      this.walkTo({ x: p.worldX, y: p.worldY });
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown) this.walkTo({ x: p.worldX, y: p.worldY });
    });
    const endWalk = (): void => {
      this.dragging = false;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, endWalk);
    // A game or a sheet opened while a finger walked the guide: its lift is not heard here, so the walk ends now.
    this.events.on(Phaser.Scenes.Events.PAUSE, endWalk);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.PAUSE, endWalk));

    this.cameras.main.fadeIn(250, 255, 255, 255);
    markState('leaving', 'no');
    markScene(this.sceneName());
    this.svc.nav.arrived();
  }

  /**
   * A place wider than the screen: the camera follows Nubbin, but only once
   * Nubbin nears the edge of the screen (a wide dead zone), so short walks
   * keep everything still and the doors stay where the child tapped them.
   */
  private followGuide(): void {
    const cam = this.cameras.main;
    const width = this.placeWidth();
    cam.setBounds(0, 0, width, GAME_HEIGHT);
    if (width <= GAME_WIDTH) return;
    cam.startFollow(this.guide, true, this.calm ? 1 : 0.12, 1);
    cam.setDeadzone(GAME_WIDTH - 600, GAME_HEIGHT);
    cam.centerOn(this.guide.x, GAME_HEIGHT / 2);
    markState('scroll', Math.round(cam.scrollX));
    const track = () => markState('scroll', Math.round(cam.scrollX));
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, track);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.POST_UPDATE, track));
  }

  /**
   * The default world style (docs/art/README.md): flat sky, soft clouds, two
   * rounded hills, props from docs/art. A night world gets a moon and stars.
   */
  protected drawBackground(): void {
    const { sky, ground, hill, snow, night = false } = this.colors();
    const width = this.placeWidth();
    this.add.rectangle(0, 0, width, GAME_HEIGHT, sky).setOrigin(0).setDepth(-10);
    if (night) {
      // A crescent moon: a pale disc with a sky-colored disc over one side.
      this.add.circle(GAME_WIDTH - 230, 110, 46, Palette.star).setDepth(-9.5);
      this.add.circle(GAME_WIDTH - 210, 96, 40, sky).setDepth(-9.4);
      for (const [x, y, r] of NIGHT_STARS) {
        const s = this.add.star(x, y, 4, r * 0.4, r, Palette.star).setDepth(-9.5);
        this.tweens.add({ targets: s, alpha: 0.4, duration: 900 + (x % 7) * 150, yoyo: true, repeat: -1 });
      }
    } else {
      this.add.circle(GAME_WIDTH - 230, 110, 46, Palette.sun).setDepth(-9.5);
      this.add.image(220, 120, Tex.Cloud).setDepth(-9);
      this.add.image(760, 90, Tex.Cloud).setScale(0.8).setDepth(-9);
    }
    for (let x = 0; x < width; x += GAME_WIDTH) {
      this.add.ellipse(x + 260, 520, 900, 300, hill ?? Palette.grassDark).setDepth(-8.5);
      this.add.ellipse(x + GAME_WIDTH / 2, GAME_HEIGHT + 120, GAME_WIDTH * 1.6, 820, ground).setDepth(-8);
    }
    for (const p of this.props()) this.addProp(p);
    if (snow) this.addSnow(0, width);
  }

  /** Soft snowflakes drifting down behind the guide (white dots, palette colors only), between `left` and `right`. */
  protected addSnow(left: number, right: number): void {
    if (this.calm) return;
    const count = Math.round((28 * (right - left)) / GAME_WIDTH);
    for (let i = 0; i < count; i++) {
      const x = Phaser.Math.Between(left, right);
      const flake = this.add.circle(x, Phaser.Math.Between(-40, GAME_HEIGHT), Phaser.Math.Between(4, 9), Palette.white, 0.9).setDepth(-4);
      const fall = () => {
        flake.setPosition(Phaser.Math.Between(left, right), -20);
        this.tweens.add({ targets: flake, y: GAME_HEIGHT + 20, x: flake.x + Phaser.Math.Between(-60, 60), duration: Phaser.Math.Between(7000, 12000), onComplete: fall });
      };
      this.tweens.add({
        targets: flake,
        y: GAME_HEIGHT + 20,
        duration: Phaser.Math.Between(3000, 11000),
        onComplete: fall,
      });
    }
  }

  /** Place a docs/art prop standing on the ground. */
  protected addProp(p: Prop): Phaser.GameObjects.Image {
    const art = PROP_TEX[p.art];
    // Things further up the screen sit behind the guide; flowers near the bottom sit in front.
    return this.add.image(p.x, p.y, art).setOrigin(0.5, 1).setScale(p.scale ?? 1).setDepth(p.y > 700 ? 20 : -5);
  }

  /**
   * A find picked up off the ground (a daily find, a critter): it hops, then
   * flies to the sticker book button in the corner, where its shelf is.
   */
  protected flyToBook(img: Phaser.GameObjects.Image): void {
    img.disableInteractive().setDepth(60);
    const cam = this.cameras.main;
    this.tweens.chain({
      targets: img,
      tweens: [
        { y: img.y - 60, duration: 220, ease: 'Quad.easeOut' },
        { x: cam.scrollX + HUD.book.x, y: cam.scrollY + HUD.book.y, scale: img.scale * 0.3, duration: 650, ease: 'Cubic.easeIn' },
      ],
      onComplete: () => img.destroy(),
    });
  }

  /** Nubbin's happy dance: two hops and a wiggle. */
  protected dance(): void {
    const guide = this.guide;
    // Each step is a there-and-back of its own (steady.ts): a tap on Nubbin or a second dance in the middle cannot leave Nubbin off the ground.
    const hop = (then?: () => void) => thereAndBack(this, guide, { y: (rest) => rest - 50 }, { duration: 180, ease: 'Quad.easeOut', onComplete: then });
    const lean = (angle: number, then: () => void) => thereAndBack(this, guide, { angle }, { duration: 120, onComplete: then });
    hop(() => lean(-12, () => lean(12, () => hop())));
  }

  /** Nubbin, the guide. Tap Nubbin to hear hello; while a line plays the mouth moves and a picture bubble shows. */
  protected addGuide(): void {
    paintGuide(this);
    const start = this.guideStart() ?? { x: GAME_WIDTH / 2 - 200, y: 640 };
    // In the painted look the picture is the painted walker on a bigger texture (lantern/guidePortrait.ts): shown at GUIDE's size.
    const k = guideScale(this);
    this.guide = this.add.image(start.x, start.y, Tex.Guide).setOrigin(0.5, GUIDE.feet).setScale(k).setDepth(10).setName('guide');
    // The tallest the guide gets, marked each breath: a browser test reads it to see the picture is at GUIDE's size.
    const tall = () => markState('guideHeight', Math.round(this.guide.displayHeight));
    this.tweens.add({ targets: this.guide, scaleY: 0.96 * k, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onRepeat: tall });
    tall();
    this.bubble = this.add.image(0, 0, Tex.Bubble).setOrigin(0, 1).setDepth(30).setVisible(false);
    this.guide.setInteractive({ useHandCursor: true }); // 140x170, above the 64 px minimum
    this.guide.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.leaving) return;
      if (this.tapUnderGuide(pointer)) return;
      this.svc.lines.sayOneOf(lineGroup('guide.hello.'));
      thereAndBack(this, this.guide, { y: (rest) => rest - 30 }, { duration: 160, ease: 'Quad.easeOut' });
    });

    this.showTalking(this.svc.lines.speaking !== null);
    const off = this.svc.lines.onSpeak((_line, speaking) => this.showTalking(speaking));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      this.talkTimer = null;
    });
  }

  private showTalking(on: boolean): void {
    this.talkTimer?.remove();
    this.talkTimer = null;
    this.bubble.setVisible(on);
    this.guide.setTexture(Tex.Guide);
    // The talking picture is the flat guide's; the painted walker keeps its own face while a line plays.
    if (on && guideScale(this) === 1) {
      this.talkTimer = this.time.addEvent({
        delay: 180,
        loop: true,
        callback: () => this.guide.setTexture(this.guide.texture.key === Tex.Guide ? Tex.GuideTalk : Tex.Guide),
      });
    }
    document.getElementById('game')!.dataset.speaking = on ? '1' : '0';
  }

  /** Speak a line through the one line helper. */
  protected say(id: string): void {
    this.svc.lines.say(id);
  }

  update(_time: number, delta: number): void {
    if (this.bubble.visible) this.bubble.setPosition(this.guide.x + 40, this.guide.y - 150);
    if (!this.target) return;
    const from = { x: this.guide.x, y: this.guide.y };
    const { pos, arrived } = stepToward(from, this.target, WALK_SPEED, delta);
    if (pos.x !== from.x) this.guide.setFlipX(pos.x < from.x);
    this.guide.setPosition(pos.x, pos.y);
    if (arrived) {
      this.target = null;
      // For the end-to-end tests: where the guide came to rest.
      markState('guideRest', `${Math.round(pos.x)},${Math.round(pos.y)}`);
      const cb = this.onArrive;
      this.onArrive = null;
      cb?.();
    }
  }

  protected walkTo(p: Point, onArrive?: () => void): void {
    if (this.leaving) return;
    this.target = clampToArea(p, this.walkArea);
    this.onArrive = onArrive ?? null;
  }

  /**
   * The guide is drawn on top of what lies on the ground, so when it comes to
   * rest on a find, a tap there lands on the guide. For the things marked
   * `underGuide` (addSpot): when the thing's middle is hidden behind the guide
   * and the tap is on the thing too, the tap is passed to it. True when it was.
   *
   * Marked: the finds on the ground at home, and a world's game signs and
   * critters (the guide can come to rest on those when it walks into a zone).
   * Not marked: doors and arrows. The guide waits in front of those after
   * using them, and a tap on the guide there is a hello. (In a painted room the way out wins that
   * tap: `waysFirst` in lantern/WorldScene.ts.)
   */
  protected tapUnderGuide(pointer: Phaser.Input.Pointer): boolean {
    if (this.leaving || this.underGuide.size === 0) return false;
    const cover = this.guide.getBounds();
    const hidden = [...this.underGuide].filter((spot) => {
      const mid = spot.getCenter();
      return cover.contains(mid.x, mid.y);
    });
    if (hidden.length === 0) return false;
    // A hit test of our own into our own list: Phaser is part-way through its shared list for this very tap.
    const [under] = this.input.manager.hitTest(pointer, hidden, this.cameras.main, []) as Phaser.GameObjects.Image[];
    if (!under) return false;
    under.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, pointer);
    // For the end-to-end tests: how many taps were passed on, and the last thing that got one.
    markState('tapPassed', `${++this.passed}:${under.name}`);
    return true;
  }

  /**
   * Make an image a tappable spot: hit area at least 64 px, a squish on tap,
   * then the guide walks to `standAt` and `action` runs. `underGuide`: the
   * thing lies where the guide can stand on it, so a tap on the guide passes
   * to it (tapUnderGuide).
   */
  protected addSpot(img: Phaser.GameObjects.Image, standAt: Point, action: () => void, opts: { underGuide?: boolean } = {}): void {
    if (opts.underGuide) {
      this.underGuide.add(img);
      img.once(Phaser.GameObjects.Events.DESTROY, () => this.underGuide.delete(img));
    }
    const size = touchTargetSize({ width: img.width, height: img.height });
    img.setInteractive({
      hitArea: new Phaser.Geom.Rectangle((img.width - size.width) / 2, (img.height - size.height) / 2, size.width, size.height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.leaving) return;
      this.svc.sound.play(Tones.tap);
      thereAndBack(this, img, { scale: (rest) => rest * 1.08 }, { duration: 90 });
      const here = { x: this.guide.x, y: this.guide.y };
      const stand = clampToArea(standAt, this.walkArea);
      if (distance(here, stand) < 4) action();
      else this.walkTo(stand, action);
    });
  }

  /** Fade out, then let the navigator switch scenes. */
  protected leave(go: () => boolean): void {
    if (this.leaving) return;
    this.leaving = true;
    markState('leaving', 'yes');
    this.cameras.main.fadeOut(250, 255, 255, 255);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!go()) this.leaving = false;
    });
  }
}
