import Phaser from 'phaser';
import { doorStarAt, GAME_WIDTH, HUB_DOOR, HUD } from '../core/layout';
import { Palette } from '../core/palette';
import { CLOSED_DOOR, doorStand, findPlace, HUB_DOOR_Y, HUB_WIDTH, hubStart, isOpen, isWinterSeason, PLACES, starTotal, type PlaceDef } from '../core/places';
import { HUB, SceneKey } from '../core/worlds';
import type { Point } from '../core/walk';
import { Tones } from '../core/sound';
import { line } from '../content';
import { FIRST_TAP, markState } from '../services';
import { DAILY_ID, DAILY_LEVELS, dailyFindId, dailyFinds, DailyHunt, HUB_ID, type DailyFind } from '../core/activities/finds/everywhere';
import { localDateKey } from '../core/activities/finds/daily';
import { lineGroup } from '../content';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';

/** Lights strung over Winter Lane in the winter season: two swags between three posts. */
const LIGHT_SWAGS: readonly [Point, Point, Point][] = [
  [{ x: 40, y: 240 }, { x: 315, y: 290 }, { x: 590, y: 240 }],
  [{ x: 590, y: 240 }, { x: 865, y: 290 }, { x: 1140, y: 240 }],
];
const LIGHT_COLORS = [Palette.berry, Palette.gold, Palette.kwanzaaGreen, Palette.blue, Palette.flame];

/**
 * The hub: two screens wide (plan section 2). Winter Lane on the left holds the
 * three holiday doors; Learning Lane on the right holds the Letter Garden and
 * the shut doors of places still to come. The camera follows Nubbin.
 */
/** Where the cloud button goes: the breathing buddy, in the calm world's Music Pond. */
const BREATHE = { worldId: 'calm', activityId: 'breathing' } as const;

export class HubScene extends WalkScene {
  /** The place whose door Nubbin comes out in front of (from a world, or from the map). */
  private at: string | undefined;

  constructor() {
    super(SceneKey.Hub);
  }

  init(data: { at?: string } = {}): void {
    this.at = data.at;
  }

  protected sceneName(): string {
    return 'hub';
  }

  protected placeWidth(): number {
    return HUB_WIDTH;
  }

  protected colors() {
    return { sky: HUB.sky, ground: HUB.ground };
  }

  protected props() {
    return HUB.props;
  }

  protected guideStart(): Point {
    const place = this.at ? findPlace(this.at) : undefined;
    return place ? doorStand(place) : hubStart(new Date());
  }

  protected buildPlace(): void {
    // Nubbin says hello on the child's very first tap (sound may not start any earlier).
    const welcome = () => this.say(line('guide.welcome'));
    this.game.events.once(FIRST_TAP, welcome);
    this.events.once('shutdown', () => this.game.events.off(FIRST_TAP, welcome));

    const winter = isWinterSeason(new Date());
    markState('season', winter ? 'winter' : 'none');
    if (winter) this.addWinter();
    for (const place of PLACES) {
      if (isOpen(place)) this.addOpenDoor(place);
      else this.addClosedDoor(place);
    }

    this.addDailyFinds();
    this.addBreatheButton();

    // Brought here by the map to a door that isn't open yet: say so once the place is showing.
    const arrivedAt = this.at ? findPlace(this.at) : undefined;
    if (arrivedAt && !isOpen(arrivedAt)) this.time.delayedCall(300, () => this.say(line('guide.door.soon')));
  }

  /**
   * The cloud button (CA-08): fixed on screen beside the map, it takes the
   * child straight to the breathing buddy in Music Pond, whenever they want a
   * calm moment. No door to find first.
   */
  private addBreatheButton(): void {
    const cloud = this.add
      .image(HUD.breathe.x, HUD.breathe.y, Tex.BreathCloud)
      .setDisplaySize(96, 96)
      .setScrollFactor(0)
      .setDepth(1000)
      .setName('breathe')
      .setInteractive({ useHandCursor: true });
    cloud.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.tweens.add({ targets: cloud, scale: cloud.scale * 1.12, duration: 90, yoyo: true });
      this.svc.sound.play(Tones.door);
      this.leave(() => this.svc.nav.openActivity(BREATHE.worldId, BREATHE.activityId));
    });
  }

  /**
   * The map, in the hub: Nubbin walks to the place's door, then goes in (or
   * says it is coming soon). A door more than a screen away is a jump: a quick
   * fade, and Nubbin is there.
   */
  goToPlace(id: string): void {
    const place = findPlace(id);
    if (!place) return;
    const stand = doorStand(place);
    const arrive = () => this.useDoor(place);
    if (Math.abs(stand.x - this.guide.x) <= GAME_WIDTH) {
      this.walkTo(stand, arrive);
      return;
    }
    const cam = this.cameras.main;
    cam.fadeOut(200, 255, 255, 255);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.guide.setPosition(stand.x, stand.y);
      cam.centerOn(stand.x, cam.height / 2);
      cam.fadeIn(200, 255, 255, 255);
      arrive();
    });
  }

  private useDoor(place: PlaceDef): void {
    if (!isOpen(place)) {
      this.say(line('guide.door.soon'));
      this.tweens.add({ targets: this.guide, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 1, onComplete: () => this.guide.setAngle(0) });
      return;
    }
    this.svc.sound.play(Tones.door);
    this.say(line('guide.door.go'));
    this.leave(() => this.svc.nav.enterWorld(place.id));
  }

  /** A built world's door: colored glow, the portal door, and its stars. */
  private addOpenDoor(place: PlaceDef): void {
    // Colored glow behind the door so each world reads by color, not by words.
    const glow = this.add.ellipse(place.doorX, HUB_DOOR_Y - 100, HUB_DOOR.glowWidth, 250, place.color, 0.5).setDepth(0);
    const door = this.add.image(place.doorX, HUB_DOOR_Y, Tex.Door).setOrigin(0.5, 1).setDepth(1);
    if (!this.calm) this.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
    this.addSpot(door, doorStand(place), () => this.useDoor(place));
    door.setName(`door-${place.id}`);
    this.addDoorStars(place.id, starTotal(place), place.doorX, HUB_DOOR_Y - 250);
  }

  /** A place not built yet: a smaller shut door with a still, faint glow in its color. Tapping it says "coming soon". */
  private addClosedDoor(place: PlaceDef): void {
    this.add.ellipse(place.doorX, HUB_DOOR_Y - 80, CLOSED_DOOR.glowWidth, 200, place.color, 0.35).setDepth(0);
    const door = this.add.image(place.doorX, HUB_DOOR_Y, Tex.DoorClosed).setOrigin(0.5, 1).setScale(CLOSED_DOOR.scale).setDepth(1);
    this.addSpot(door, doorStand(place), () => this.useDoor(place));
    door.setName(`door-${place.id}`);
  }

  /** Small stars over a door: bright for each one found in that world, faint for the rest. */
  private addDoorStars(worldId: string, total: number, x: number, y: number): void {
    const found = this.svc.progress.starsIn(worldId);
    for (let i = 0; i < total; i++) {
      const at = doorStarAt(i, total);
      this.add
        .image(x + at.dx, y + at.dy, Tex.Star)
        .setScale(0.32)
        .setAlpha(i < found ? 1 : 0.3)
        .setDepth(2)
        .setName(`door-star-${worldId}-${i}`);
    }
  }

  /**
   * Today's finds (CO-07): three things lying about the hub, the same all day
   * for this child and new tomorrow (seeded by the local date, no network).
   * Tapping one walks Nubbin over and puts it on the "My finds" shelf; the
   * last of the day earns the magnifier sticker the first time.
   */
  private addDailyFinds(): void {
    const { progress } = this.svc;
    // Easy has everything in plain sight; Hard tucks one behind a bush.
    const level = Math.min(progress.mode === 'hard' ? 1 : 0, DAILY_LEVELS.length - 1);
    const hunt = new DailyHunt(progress.mode, dailyFinds(localDateKey(), progress.childId, level), (item) => progress.hasFind(dailyFindId(item)));
    const found = new Set(lineGroup('finds.daily.found.'));
    const mark = () => {
      markState('daily', hunt.left.map((f) => f.item).join(' ') || 'none');
      // Where they lie (hub coordinates), for the tests.
      markState('dailyAt', hunt.left.map((f) => `${f.at.x},${f.at.y}`).join(' ') || 'none');
    };
    mark();
    for (const f of hunt.left) this.addDailyFind(f, () => {
      if (hunt.find(f.item).verdict !== 'right') return;
      progress.addFind(dailyFindId(f.item));
      this.svc.sound.play(Tones.sparkle);
      mark();
      if (!hunt.done) {
        const id = `finds.daily.found.${f.item}`;
        if (found.has(id)) this.say(id);
        return;
      }
      this.dance();
      this.say(progress.complete(HUB_ID, DAILY_ID) ? line('finds.daily.star') : line('finds.daily.all'));
    });
  }

  private addDailyFind(f: DailyFind, onFind: () => void): void {
    const img = this.add.image(f.at.x, f.at.y, f.item).setDepth(2).setName(`daily-${f.item}`);
    img.setScale(Math.min(96 / img.width, 96 / img.height));
    if (f.hidden) {
      // Tucked behind a bush: only a corner shows.
      this.add.image(f.at.x + 34, f.at.y + 40, Tex.Bush).setOrigin(0.5, 1).setScale(0.75).setDepth(3);
    } else if (!this.calm) {
      this.tweens.add({ targets: img, angle: { from: -6, to: 6 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.addSpot(img, { x: f.at.x - 80, y: f.at.y + 10 }, () => {
      this.flyToBook(img);
      onFind();
    });
  }

  /** Dec 1 to Jan 6: snow on Winter Lane's ground, snow falling, and strings of lights. */
  private addWinter(): void {
    this.add.ellipse(GAME_WIDTH / 2, 900, 1500, 820, Palette.snow).setDepth(-7.9);
    this.addSnow(0, GAME_WIDTH);
    const string = this.add.graphics().setDepth(-6);
    string.lineStyle(4, Palette.ink, 1);
    let n = 0;
    for (const [a, c, b] of LIGHT_SWAGS) {
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(a.x, a.y), new Phaser.Math.Vector2(c.x, c.y), new Phaser.Math.Vector2(b.x, b.y));
      curve.draw(string, 32);
      for (const p of curve.getSpacedPoints(10).slice(1, -1)) {
        const bulb = this.add.circle(p.x, p.y + 10, 9, LIGHT_COLORS[n % LIGHT_COLORS.length]).setStrokeStyle(3, Palette.ink).setDepth(-5.9);
        if (!this.calm) this.tweens.add({ targets: bulb, alpha: 0.45, duration: 700 + (n % 3) * 250, delay: (n % 4) * 180, yoyo: true, repeat: -1 });
        n++;
      }
    }
  }
}
