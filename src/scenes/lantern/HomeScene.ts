import Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { LANTERN_ASSET_ROOT, LANTERN_ASSETS, signKey } from '../../core/lantern/assets';
import { HOME_MAP, HOME_MAP_HEIGHT, HOME_MAP_WIDTH, HOME_SPOTS, HOME_START, nearestNode, spotForPlace, toScreen, TRAIL_NODES, walkTo, type HomeSpot, type Pt } from '../../core/lantern/homeMap';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import type { Line } from '../../core/lines';
import { findPlace, isOpen, starTotal } from '../../core/places';
import { Tones } from '../../core/sound';
import { SceneKey } from '../../core/worlds';
import { CAST_SKINS, DEFAULT_SKIN, roundCreature } from '../../lantern/rig';
import { PuppetView, type WalkBounds } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig, type WordTiming } from '../../puppet/schema';
import { FIRST_TAP, markScene, markState, services, type Services } from '../../services';

const FONT = '"Baloo 2", "Nunito", "Trebuchet MS", system-ui, sans-serif';
const INK = '#3b2a1c';
const CREAM = 0xfff6e2;
const WOOD = 0x9a6a3c;
const GO_GREEN = 0x3fae5a;
const STAY_BLUE = 0x7f9bb8;

/** How big the walker and friends are on the map (far, near). */
const WALK_BOUNDS: WalkBounds = { minX: 60, maxX: HOME_MAP_WIDTH - 60, minY: HOME_MAP_HEIGHT * 0.22, maxY: HOME_MAP_HEIGHT - 20, scaleRange: [0.5, 0.74] };
const SIGN_HEIGHT = 128;
/** Each sign hops this often (ms), one after another. */
const SIGN_HOP_EVERY = 6500;
const CARD_DEPTH = 50_000;

interface Flake {
  x: number;
  y: number;
  r: number;
  v: number;
  sway: number;
}

/** Rough word timings, so the mouth moves with a spoken line until recorded voice carries real ones. */
function paceWords(text: string): WordTiming[] {
  let t = 0;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const len = 0.12 + 0.07 * w.replace(/[^a-z]/gi, '').length;
      const out = { w, t0: t, t1: t + len };
      t += len + 0.12;
      return out;
    });
}

/**
 * Home base in the lantern look. It takes the hub's place (same scene key),
 * so the top bar, the map button, the sticker book and "who is playing?"
 * work with it unchanged.
 *
 * Tap a sign: the guide walks the trail there and a card asks before going
 * in. Tap the snow, or hold and drag: the guide follows along the trails and
 * the map scrolls with it. Tap the guide for a cheer, or pick it up and let
 * it dangle.
 */
export class LanternHomeScene extends Phaser.Scene {
  private svc!: Services;
  private hero!: PuppetView;
  private friend!: PuppetView;
  private at: string | undefined;
  private walkToken = 0;
  private leaving = false;
  private card: Phaser.GameObjects.Container | null = null;
  private flakes: Flake[] = [];
  private snow: Phaser.GameObjects.Graphics | null = null;
  private markedAt = '';
  private dragging = false;
  private dragNode: keyof typeof TRAIL_NODES | null = null;
  private markedCamX = -1;
  private markedCamY = -1;

  constructor() {
    super(SceneKey.Hub);
  }

  init(data: { at?: string } = {}): void {
    this.at = data.at;
  }

  preload(): void {
    for (const asset of LANTERN_ASSETS) {
      if (!this.textures.exists(asset.key)) this.load.image(asset.key, LANTERN_ASSET_ROOT + asset.file);
    }
  }

  create(): void {
    this.svc = services(this);
    this.leaving = false;
    this.card = null;
    this.walkToken = 0;
    this.dragging = false;

    this.add.image(0, 0, HOME_MAP.texture).setOrigin(0).setScale(HOME_MAP.scale).setDepth(-10);
    HOME_SPOTS.forEach((spot, i) => this.addSign(spot, i));
    this.addFriend();
    this.addHero();
    this.addSnow();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, HOME_MAP_WIDTH, HOME_MAP_HEIGHT);
    cam.startFollow(this.hero, true, 0.08, 0.08);
    cam.fadeIn(250, 255, 255, 255);

    // Tap open snow, or hold a finger down and drag: the guide follows along the trails, junction
    // by junction, and the camera follows the guide. That is how a child scrolls the world.
    const follow = (p: Phaser.Input.Pointer): void => {
      const node = nearestNode({ x: p.worldX / HOME_MAP.scale, y: p.worldY / HOME_MAP.scale });
      if (node === this.dragNode) return;
      this.dragNode = node;
      this.walkAlong(node);
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || this.card || this.leaving) return;
      this.dragging = true;
      this.dragNode = null;
      follow(p);
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown && !this.card && !this.leaving) follow(p);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      this.dragging = false;
    });

    const welcome = () => this.say(line('lantern.welcome'));
    const arrivedFrom = this.at ? spotForPlace(this.at) : undefined;
    if (arrivedFrom) this.time.delayedCall(350, () => this.say(line('lantern.home.back')));
    else if (!this.svc.sound.unlocked) {
      this.game.events.once(FIRST_TAP, welcome);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(FIRST_TAP, welcome));
    }

    // The guide's mouth and arm move while any line is spoken.
    const off = this.svc.lines.onSpeak((spoken, speaking) => this.showTalking(spoken, speaking));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      markState('card', 'none');
    });

    markScene('home');
    markState('look', 'lantern');
    markState('card', 'none');
    markState('signs', HOME_SPOTS.map((s) => `${s.id}:${Math.round(toScreen(s.sign).x)},${Math.round(toScreen(s.sign).y - SIGN_HEIGHT / 2)}`).join(' '));
    this.svc.nav.arrived();
  }

  override update(_time: number, deltaMs: number): void {
    // Leaving happens in the middle of a frame (the fade ends, the navigator stops this scene and
    // everything in it is destroyed), and Phaser still calls update once more for that frame.
    if (!this.sys.isActive()) return;
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    this.hero.tick(dt);
    this.friend.tick(dt);
    const at = `${Math.round(this.hero.x)},${Math.round(this.hero.y)}`;
    if (at !== this.markedAt) markState('guideAt', (this.markedAt = at));
    const camX = Math.round(this.cameras.main.scrollX);
    const camY = Math.round(this.cameras.main.scrollY);
    if (camX !== this.markedCamX) markState('camX', (this.markedCamX = camX));
    if (camY !== this.markedCamY) markState('camY', (this.markedCamY = camY));
    this.tickSnow(dt);
  }

  /** The map button, while at home: walk to the place's sign and ask there. */
  goToPlace(id: string): void {
    const spot = spotForPlace(id);
    if (spot) this.visit(spot);
  }

  private get calm(): boolean {
    return this.svc.progress.child.calm;
  }

  private say(id: string): void {
    this.svc.lines.say(id);
  }

  private showTalking(spoken: Line, speaking: boolean): void {
    const puppet = this.hero.puppet;
    if (speaking) {
      puppet.say(paceWords(spoken.text));
      puppet.play('talk');
    } else {
      puppet.stop('talk');
    }
  }

  private addHero(): void {
    const spot = this.at ? spotForPlace(this.at) : undefined;
    const start = toScreen(TRAIL_NODES[spot?.id ?? HOME_START]);
    const rig = parseRig(roundCreature);
    this.hero = new PuppetView(this, start.x, start.y, new Puppet(rig, DEFAULT_SKIN, { seed: 11 }), { bounds: WALK_BOUNDS });
    this.hero.setDepth(this.hero.y);
    this.hero.setName('guide');
    const hello = lineGroup('lantern.hello.');
    this.hero.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.card && !this.svc.lines.speaking) this.say(Phaser.Utils.Array.GetRandom(hello));
    });
  }

  /** Bramble the fox waits by the trail to the woods and waves when tapped. */
  private addFriend(): void {
    const at = toScreen({ x: 668, y: 350 });
    const rig = parseRig(roundCreature);
    this.friend = new PuppetView(this, at.x, at.y, new Puppet(rig, CAST_SKINS[1], { seed: 5 }), { interactive: false, bounds: WALK_BOUNDS });
    this.friend.facing = -1;
    this.friend.setDepth(this.friend.y);
    this.friend.setName('friend-bramble');
    this.friend.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card) return;
      this.svc.sound.play(Tones.sparkle);
      this.say(line('lantern.friend.bramble'));
    });
  }

  /**
   * A signpost: the symbol only. Its word shows on the card after a tap, so the
   * map stays a picture. Every sign sways a little and takes a small hop now
   * and then, so a child can see it is something to tap.
   */
  private addSign(spot: HomeSpot, index: number): void {
    const foot = toScreen(spot.sign);
    const sign = this.add.image(foot.x, foot.y, signKey(spot.id)).setOrigin(0.5, 1).setDepth(foot.y).setName(`sign-${spot.id}`);
    const scale = SIGN_HEIGHT / sign.height;
    sign.setScale(scale);
    const hit = this.add.zone(foot.x, foot.y - SIGN_HEIGHT / 2, Math.max(150, sign.displayWidth + 30), SIGN_HEIGHT + 30).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving) return;
      this.svc.sound.play(Tones.tap);
      this.tweens.add({ targets: sign, scaleX: scale * 1.12, scaleY: scale * 0.9, duration: 90, yoyo: true });
      this.visit(spot);
    });
    if (this.calm) return;
    this.tweens.add({ targets: sign, angle: { from: -2, to: 2 }, duration: 1700 + index * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // One sign after another takes a hop, like a wave going round the map.
    this.time.addEvent({
      delay: SIGN_HOP_EVERY,
      startAt: SIGN_HOP_EVERY - 900 - index * 450,
      loop: true,
      callback: () => {
        if (this.card || this.leaving) return;
        this.tweens.add({ targets: sign, y: foot.y - 14, scaleX: scale * 0.95, scaleY: scale * 1.07, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
      },
    });
  }

  /** Walk the trail to a sign, then ask before going in. */
  private visit(spot: HomeSpot): void {
    this.walkAlong(spot.id, () => this.ask(spot));
  }

  private walkAlong(to: keyof typeof TRAIL_NODES, done?: () => void): void {
    const token = ++this.walkToken;
    const from = { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
    const points = walkTo(from, to).map(toScreen);
    const step = (i: number): void => {
      if (token !== this.walkToken) return;
      const next: Pt | undefined = points[i];
      if (!next) {
        done?.();
        return;
      }
      this.hero.walkTo(next.x, next.y, () => step(i + 1));
    };
    step(0);
  }

  /**
   * The "go in?" card: the sign's picture and word, this child's stars there,
   * and two big buttons. It waits as long as the child likes; nothing is on a
   * timer, and tapping outside it means stay.
   */
  private ask(spot: HomeSpot): void {
    if (this.card || this.leaving) return;
    const place = spot.placeId ? findPlace(spot.placeId) : undefined;
    const open = place !== undefined && isOpen(place);
    if (!open) {
      this.hero.puppet.play('wave');
      this.say(line('lantern.soon'));
      return;
    }

    const asks = lineGroup('lantern.ask.');
    const askId = `lantern.ask.${spot.id}`;
    this.say(asks.includes(askId) ? askId : line('lantern.ask.any'));

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 + 10;
    const card = this.add.container(0, 0).setDepth(CARD_DEPTH);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x1d2b3a, 0.35).setOrigin(0).setInteractive();
    shade.on(Phaser.Input.Events.POINTER_UP, () => this.closeCard('stay'));
    const panel = this.add.graphics();
    panel.fillStyle(WOOD, 1).fillRoundedRect(cx - 294, cy - 254, 588, 508, 48);
    panel.fillStyle(CREAM, 1).fillRoundedRect(cx - 280, cy - 240, 560, 480, 38);
    const block = this.add.zone(cx, cy, 588, 508).setInteractive();
    const picture = this.add.image(cx, cy - 78, signKey(spot.id));
    picture.setScale(250 / picture.height);
    const word = this.add.text(cx, cy + 56, spot.word, { fontFamily: FONT, fontSize: '46px', fontStyle: 'bold', color: INK }).setOrigin(0.5, 0);
    card.add([shade, panel, block, picture, word]);

    // Stars this child has found there, out of all of them.
    const total = starTotal(place);
    const found = Math.min(this.svc.progress.starsIn(place.id), total);
    const stars = this.add.graphics();
    const gap = Math.min(26, 420 / Math.max(total, 1));
    for (let i = 0; i < total; i++) {
      const x = cx - ((total - 1) * gap) / 2 + i * gap;
      stars.fillStyle(i < found ? 0xf4b942 : 0xd9cdb8, 1).fillCircle(x, cy + 124, Math.min(9, gap / 2 - 2));
    }
    card.add(stars);

    const go = this.cardButton(cx + 110, cy + 190, 62, GO_GREEN, 'go', () => this.closeCard('go', place.id));
    card.add(go);
    if (!this.calm) this.tweens.add({ targets: go[0], alpha: { from: 1, to: 0.72 }, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    card.add(this.cardButton(cx - 120, cy + 190, 46, STAY_BLUE, 'stay', () => this.closeCard('stay')));

    // The card stays put while the map scrolls. Each child is pinned by hand: Phaser hit-tests a
    // child by its own scroll factor (so unpinned buttons drift away from their pictures), and
    // the container's own "update children" switch skips objects that still hold the default.
    card.setScrollFactor(0);
    for (const child of card.list) (child as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
    card.setAlpha(0);
    this.tweens.add({ targets: card, alpha: 1, duration: 160 });
    this.card = card;
    markState('card', spot.id);
  }

  /** A round button with a picture and no words: an arrow for go, a cross for stay. */
  private cardButton(x: number, y: number, r: number, color: number, kind: 'go' | 'stay', action: () => void): Phaser.GameObjects.GameObject[] {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.15).fillCircle(x, y + 6, r);
    g.fillStyle(color, 1).fillCircle(x, y, r);
    g.lineStyle(6, 0xffffff, 0.9).strokeCircle(x, y, r - 5);
    g.fillStyle(0xffffff, 1);
    if (kind === 'go') {
      g.fillTriangle(x - r * 0.28, y - r * 0.42, x - r * 0.28, y + r * 0.42, x + r * 0.46, y);
    } else {
      g.lineStyle(10, 0xffffff, 1);
      g.lineBetween(x - r * 0.32, y - r * 0.32, x + r * 0.32, y + r * 0.32);
      g.lineBetween(x - r * 0.32, y + r * 0.32, x + r * 0.32, y - r * 0.32);
    }
    const hit = this.add.zone(x, y, Math.max(2 * r, 112), Math.max(2 * r, 112)).setInteractive({ useHandCursor: true }).setName(`card-${kind}`);
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      this.svc.sound.play(Tones.tap);
      action();
    });
    return [g, hit];
  }

  private closeCard(answer: 'go' | 'stay', placeId?: string): void {
    const card = this.card;
    if (!card) return;
    this.card = null;
    card.destroy(true);
    markState('card', 'none');
    if (answer === 'stay' || !placeId) {
      this.say(line('lantern.stay'));
      return;
    }
    this.leaving = true;
    this.svc.sound.play(Tones.door);
    this.say(line('lantern.go'));
    this.hero.puppet.play('cheer');
    const cam = this.cameras.main;
    cam.fadeOut(350, 255, 255, 255);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.svc.nav.enterWorld(placeId)) this.leaving = false;
    });
  }

  private addSnow(): void {
    this.flakes = [];
    this.snow = null;
    if (this.calm) return;
    this.snow = this.add.graphics().setDepth(40_000).setScrollFactor(0);
    for (let i = 0; i < 70; i++) this.flakes.push(this.newFlake(Math.random() * GAME_HEIGHT));
  }

  private newFlake(y = -10): Flake {
    return { x: Math.random() * GAME_WIDTH, y, r: 1.5 + Math.random() * 3, v: 24 + Math.random() * 40, sway: Math.random() * Math.PI * 2 };
  }

  private tickSnow(dt: number): void {
    if (!this.snow) return;
    this.snow.clear();
    this.snow.fillStyle(0xffffff, 0.85);
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i]!;
      f.y += f.v * dt;
      f.sway += dt;
      if (f.y > GAME_HEIGHT + 10) this.flakes[i] = this.newFlake();
      this.snow.fillCircle(f.x + Math.sin(f.sway) * 12, f.y, f.r);
    }
  }
}
