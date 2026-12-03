import Phaser from 'phaser';
import { allActivities, findWorld, SceneKey, WORLDS, zonesOf, type ActivitySpot, type WorldDef, type ZoneDef } from '../core/worlds';
import { Tones } from '../core/sound';
import { line } from '../content';
import { GAME_WIDTH, HUD } from '../core/layout';
import type { Point } from '../core/walk';
import { Palette } from '../core/palette';
import { STICKER_TEX } from './stickers';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';
import { critterSpots, HUB_ID, Peekaboo, PEEKABOO_ID, type CritterSpot } from '../core/activities/finds/everywhere';
import { markState } from '../services';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from './activities/ActivityScene';

/**
 * A world behind a door, with its activity spots. Finishing a spot gives a star
 * (saved on the device), its sticker, and a surprise that stays in the world.
 * A spot with an activity kind opens the activity panel (ActivityScene) over
 * the world; finishing it reports back here. A spot without one is a
 * placeholder: tapping the star finishes it.
 */
/** The arrow signs on a zone's edges (bottom centre), and where Nubbin stands to use them. */
export const ZONE_SIGN = {
  next: { x: GAME_WIDTH - 70, y: 795, standAt: { x: GAME_WIDTH - 90, y: 740 } },
  back: { x: 70, y: 795, standAt: { x: 90, y: 740 } },
} as const;

/** A spot's picture sign: a round disc with the sticker's art, and the star it gives pinned to its corner. */
export const SPOT_SIGN = { size: 132, r: 58, art: 78, pin: { dx: 44, dy: -44, scale: 0.36 } } as const;

/** Where Nubbin appears after walking along a zone path: at the edge it came in by. */
const ENTER_AT = { fromLeft: { x: 170, y: 690 }, fromRight: { x: GAME_WIDTH - 170, y: 690 } } as const;

/** The zone shown last, so the next one knows which edge Nubbin walked in from. */
let lastZone: { worldId: string; zone: number } | null = null;

export class WorldScene extends WalkScene {
  private world: WorldDef = WORLDS[0];
  private zoneIndex = 0;
  private zone!: ZoneDef;
  private enterAt: Point | null = null;
  /** An activity to open as soon as the zone shows (the hub's cloud button). */
  private openOnArrive: string | null = null;

  constructor() {
    super(SceneKey.World);
  }

  init(data: { worldId?: string; zone?: number; open?: string }): void {
    // Once only: a restart (the grown-ups' settings) keeps the scene's data, and must not reopen it.
    this.openOnArrive = data.open ?? null;
    delete data.open;
    this.world = (data.worldId && findWorld(data.worldId)) || WORLDS[0];
    const zones = zonesOf(this.world);
    this.zoneIndex = Math.min(Math.max(data.zone ?? 0, 0), zones.length - 1);
    this.zone = zones[this.zoneIndex];
    const prev = lastZone?.worldId === this.world.id ? lastZone.zone : null;
    this.enterAt = prev === null || prev === this.zoneIndex ? null : prev < this.zoneIndex ? ENTER_AT.fromLeft : ENTER_AT.fromRight;
    lastZone = { worldId: this.world.id, zone: this.zoneIndex };
    this.showDone.clear();
  }

  protected sceneName(): string {
    return this.zoneIndex === 0 ? `world:${this.world.id}` : `world:${this.world.id}:${this.zone.id}`;
  }

  protected colors() {
    const { sky, ground, hill, snow, night } = this.zone;
    return { sky, ground, hill, snow, night };
  }

  protected props() {
    return this.zone.props;
  }

  protected guideStart(): Point | null {
    return this.enterAt;
  }

  protected buildPlace(): void {
    if (this.zoneIndex === 0) {
      const home = this.add.image(140, 620, Tex.HomeDoor).setOrigin(0.5, 1).setDepth(1).setName('home');
      this.addSpot(home, { x: 170, y: 660 }, () => {
        this.svc.sound.play(Tones.door);
        this.say(line('guide.home.back'));
        this.leave(() => this.svc.nav.goHome());
      });
    } else {
      this.addZoneSign('back', this.zoneIndex - 1);
    }
    if (this.zoneIndex < zonesOf(this.world).length - 1) this.addZoneSign('next', this.zoneIndex + 1);

    this.earned = [];
    markState('earned', '');
    for (const spot of this.zone.activities) this.addActivity(spot);
    this.addCritter();

    // A finished activity panel reports back; the reward happens here in the world.
    const onDone = (d: ActivityDone) => {
      if (d.worldId !== this.world.id) return;
      const spot = this.zone.activities.find((a) => a.id === d.activityId);
      const star = spot && this.children.getByName(`activity-${spot.id}`);
      if (spot && star) this.reward(spot, star as Phaser.GameObjects.Image);
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(ACTIVITY_DONE, onDone));

    // Sent here to one activity (the hub's cloud button): open it once the zone has faded in.
    const open = this.openOnArrive && this.zone.activities.find((a) => a.id === this.openOnArrive && a.kind);
    if (open) {
      this.time.delayedCall(400, () => this.launch(open));
      return;
    }

    // Let the door's line finish first, then Nubbin introduces the new place.
    this.time.delayedCall(this.zoneIndex === 0 ? 900 : 300, () => this.say(this.zone.arriveLine));
  }

  /**
   * A big arrow sign at the screen's edge (no words): walk to it to follow the
   * path to the next zone (or back). It glows in the world's color so the way on is easy to see.
   */
  private addZoneSign(side: 'next' | 'back', toZone: number): void {
    const at = ZONE_SIGN[side];
    const glow = this.add.ellipse(at.x, at.y - 70, 150, 170, this.world.door, 0.45).setDepth(0);
    if (!this.calm) this.tweens.add({ targets: glow, alpha: 0.15, duration: 900, yoyo: true, repeat: -1 });
    const sign = this.add
      .image(at.x, at.y, Tex.ArrowSign)
      .setOrigin(0.5, 1)
      .setDepth(1)
      .setFlipX(side === 'back')
      .setName(`zone-${side}`);
    this.addSpot(sign, at.standAt, () => {
      this.svc.sound.play(Tones.door);
      this.leave(() => this.svc.nav.goZone(toZone));
    });
  }

  private readonly showDone = new Map<string, () => void>();
  /** Spots of this zone whose star shows as earned (tests read it as data-earned). */
  private earned: string[] = [];

  /**
   * A round picture sign for a spot: the art of the sticker the game gives, so
   * a child can tell the games apart before tapping (founder playtest: a row
   * of the same star says nothing about what each one is). Drawn once per art.
   */
  private signTexture(spot: ActivitySpot): string {
    const key = `sign-${spot.sticker}`;
    if (this.textures.exists(key)) return key;
    const { size, r } = SPOT_SIGN;
    const mid = size / 2;
    const disc = this.make.graphics({}, false);
    disc.fillStyle(Palette.ink, 0.16).fillCircle(mid, mid + 6, r);
    disc.fillStyle(Palette.white, 1).fillCircle(mid, mid, r);
    disc.lineStyle(5, Palette.ink, 1).strokeCircle(mid, mid, r);
    const art = this.make.image({ key: STICKER_TEX[spot.sticker] }, false);
    art.setScale(Math.min(SPOT_SIGN.art / art.width, SPOT_SIGN.art / art.height)).setPosition(mid, mid);
    this.textures.addDynamicTexture(key, size, size + 8)!.draw([disc, art]);
    disc.destroy();
    art.destroy();
    return key;
  }

  private addActivity(spot: ActivitySpot): void {
    const { progress } = this.svc;
    const star = this.add.image(spot.x, spot.y, this.signTexture(spot)).setDepth(1).setName(`activity-${spot.id}`);
    // The star this game gives: faint until it is earned, then gold, pinned to the sign's corner.
    const pin = this.add
      .image(spot.x + SPOT_SIGN.pin.dx, spot.y + SPOT_SIGN.pin.dy, Tex.Star)
      .setDepth(2)
      .setScale(SPOT_SIGN.pin.scale)
      .setAlpha(0.4)
      .setName(`star-${spot.id}`);
    const bob = this.calm ? null : this.tweens.add({ targets: [star, pin], y: '-=15', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.showDone.set(spot.id, () => {
      bob?.stop();
      star.setY(spot.y);
      pin.setY(spot.y + SPOT_SIGN.pin.dy).setAlpha(1);
      this.earned.push(spot.id);
      markState('earned', this.earned.join(' '));
    });
    // Surprises already earned are simply there when the child comes back.
    if (progress.isDone(this.world.id, spot.id)) {
      this.showDone.get(spot.id)!();
      spot.surprise.forEach((p) => this.addProp(p));
    }

    this.addSpot(star, spot.standAt, () => {
      // A little wobble, not a full spin: the picture stays readable.
      this.tweens.add({ targets: star, angle: { from: -12, to: 0 }, duration: 500, ease: 'Elastic.easeOut' });
      if (spot.kind) return this.launch(spot);
      this.reward(spot, star);
    });
  }

  /** The activity panel opens over the world (which pauses until it closes). */
  private launch(spot: ActivitySpot): void {
    if (!spot.kind) return;
    const launch: ActivityLaunch = { worldId: this.world.id, activityId: spot.id, kind: spot.kind };
    this.scene.launch(SceneKey.Activity, launch);
    this.scene.pause();
  }

  /**
   * Peek-a-boo (CO-08): one shy critter peeks out somewhere in every zone.
   * Tapping it puts it in the parade on the "My finds" shelf; once every
   * critter of the built worlds is found, the parade sticker. A world added
   * later brings new critters, but never takes that sticker away.
   */
  private addCritter(): void {
    const { progress } = this.svc;
    const all = critterSpots(WORLDS);
    const parade = new Peekaboo(progress.mode, all, (id) => progress.hasFind(id));
    const c = all.find((s) => s.worldId === this.world.id && s.zoneId === this.zone.id);
    // Every critter's id, for the tests (the parade's size grows as worlds are built).
    markState('critters', all.map((s) => s.id).join(' '));
    if (!c || parade.isFound(c.id)) {
      markState('critter', 'none');
      markState('critterAt', 'none');
      return;
    }
    markState('critter', c.id);
    markState('critterAt', `${c.at.x},${c.at.y}`);
    const img = this.critterImage(c);
    this.addSpot(img, { x: c.at.x - 90, y: Math.max(c.at.y + 40, 520) }, () => {
      if (parade.find(c.id).verdict !== 'right') return;
      progress.addFind(c.id);
      markState('critter', 'none');
      this.svc.sound.play(Tones.sparkle);
      this.tweens.killTweensOf(img);
      this.flyToBook(img);
      const star = parade.done && progress.complete(HUB_ID, PEEKABOO_ID);
      if (star) this.dance();
      this.say(star ? line('finds.peekaboo.star') : line('finds.peekaboo.found'));
    });
  }

  /** A critter half hidden in the grass, peeking up now and then (still in calm mode). */
  private critterImage(c: CritterSpot): Phaser.GameObjects.Image {
    const img = this.add.image(c.at.x, c.at.y, `critter-${c.art}`).setDepth(2).setName(c.id);
    img.setScale(Math.min(96 / img.width, 96 / img.height));
    this.add.ellipse(c.at.x, c.at.y + 38, 110, 34, this.zone.hill, 0.9).setDepth(2.5);
    if (!this.calm) this.tweens.add({ targets: img, y: c.at.y - 14, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    return img;
  }

  /** The activity is finished: a new star (with sticker and surprise), or a cheer if it was already earned. */
  private reward(spot: ActivitySpot, star: Phaser.GameObjects.Image): void {
    const { progress } = this.svc;
    if (!progress.complete(this.world.id, spot.id)) {
      this.say(this.world.againLine);
      return;
    }
    this.svc.sound.play(Tones.sparkle);
    this.showDone.get(spot.id)?.();
    this.flyStarToCounter(star);
    this.popSurprise(spot);
    this.dance();
    const allDone = allActivities(this.world).every((a) => progress.isDone(this.world.id, a.id));
    this.say(allDone ? this.world.allDoneLine : this.world.starLine);
  }

  /** A copy of the star zooms up to the star counter in the corner. */
  private flyStarToCounter(from: Phaser.GameObjects.Image): void {
    const flyer = this.add.image(from.x, from.y, Tex.Star).setDepth(50);
    this.tweens.add({
      targets: flyer,
      x: HUD.stars.x,
      y: HUD.stars.y,
      scale: 0.4,
      duration: 700,
      ease: 'Cubic.easeIn',
      onComplete: () => flyer.destroy(),
    });
  }

  /** Decorations pop up out of the ground. */
  private popSurprise(spot: ActivitySpot): void {
    spot.surprise.forEach((p, i) => {
      const img = this.addProp(p);
      const scale = img.scale;
      img.setScale(0);
      this.tweens.add({ targets: img, scale, duration: 450, delay: 250 + i * 150, ease: 'Back.easeOut' });
    });
  }
}
