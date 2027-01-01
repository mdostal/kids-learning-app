import Phaser from 'phaser';
import { doorStarAt, GAME_HEIGHT, GAME_WIDTH, HUB_DOOR, HUD } from '../core/layout';
import { Palette } from '../core/palette';
import { CLOSED_DOOR, doorStand, findPlace, HUB_DOOR_Y, HUB_WIDTH, hubStart, isOpen, isWinterSeason, NUBBIN_CORNER, PLACES, starTotal, type PlaceDef } from '../core/places';
import { gameNameLine, HUB, SceneKey } from '../core/worlds';
import type { Point } from '../core/walk';
import { Tones } from '../core/sound';
import { line } from '../content';
import { FIRST_TAP, markState } from '../services';
import { DAILY_ID, DAILY_LEVELS, dailyFindId, dailyFinds, DailyHunt, HUB_ID, SEASON_TREE_ID, type DailyFind } from '../core/activities/finds/everywhere';
import { ROOM } from '../core/activities/maker/room';
import { seasonBadgeId } from '../core/activities/maker/season';
import { STAGE } from '../core/activities/maker/levels';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from './activities/ActivityScene';
import { makePiece } from './activities/maker/pieces';
import { drawHubTree, drawRoomStage, HUB_TREE } from './activities/maker/stages';
import { localDateKey } from '../core/activities/finds/daily';
import { lineGroup } from '../content';
import { addPlacePicture } from './placePicture';
import { addSkillLabel, labelList, SKILL_LABEL_DEPTH } from './skillLabel';
import { thereAndBack } from './steady';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';
import { pauseNow } from './pauseNow';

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
  /** The guide's head-shake at a closed door, kept so a new tap ends the one still going (it rests at angle 0). */
  private doorShake?: Phaser.Tweens.Tween;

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
    this.placeLabels = [];
    // The grown-ups' "Words on signs" switch (off by default, triage t-008): off, the door words are not shown.
    this.signWords = this.svc.progress.child.signWords === true;
    markState('signWords', this.signWords ? 'on' : 'off');
    for (const place of PLACES) {
      if (isOpen(place)) this.addOpenDoor(place);
      else this.addClosedDoor(place);
    }
    markState('placeLabels', labelList(this.placeLabels));
    markState('labelsShown', this.signWords && this.placeLabels.length ? '1' : '0');
    // How many doors show their place's own picture (every open one should).
    markState('doorPictures', String(this.children.list.filter((c) => c.name.startsWith('door-picture-')).length));

    this.addDailyFinds();
    this.addBreatheButton();
    this.addCorner();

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
      thereAndBack(this, cloud, { scale: (rest) => rest * 1.12 }, { duration: 90 });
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
      cam.centerOn(stand.x, GAME_HEIGHT / 2);
      cam.fadeIn(200, 255, 255, 255);
      arrive();
    });
  }

  private useDoor(place: PlaceDef): void {
    if (!isOpen(place)) {
      this.say(line('guide.door.soon'));
      this.doorShake?.stop();
      this.guide.setAngle(0);
      // steady-ok: guarded by hand, the rest value is angle 0 (the old shake is stopped above; both ends are fixed from/to)
      this.doorShake = this.tweens.add({ targets: this.guide, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 1, onComplete: () => this.guide.setAngle(0) });
      return;
    }
    this.svc.sound.play(Tones.door);
    this.say(line('guide.door.go'));
    this.leave(() => this.svc.nav.enterWorld(place.id));
  }

  /** A built world's door: colored glow, the portal door with the place's picture in it, and its stars. */
  private addOpenDoor(place: PlaceDef): void {
    // Colored glow behind the door so each world reads by color, not by words.
    const glow = this.add.ellipse(place.doorX, HUB_DOOR_Y - 100, HUB_DOOR.glowWidth, 250, place.color, 0.5).setDepth(0);
    const door = this.add.image(place.doorX, HUB_DOOR_Y, Tex.Door).setOrigin(0.5, 1).setDepth(1);
    if (!this.calm) this.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
    this.addSpot(door, doorStand(place), () => this.useDoor(place));
    door.setName(`door-${place.id}`);
    // The place's own picture in the door's round window (the same picture as on the map).
    const [disc, picture] = addPlacePicture(this, place, { x: place.doorX, y: HUB_DOOR_Y - HUB_DOOR.picture.dy }, HUB_DOOR.picture.radius);
    disc.setStrokeStyle(HUB_DOOR.picture.ring, Palette.ink).setDepth(1).setName(`door-picture-${place.id}`);
    picture.setDepth(1);
    // A tapped door squishes up from its foot (addSpot); its picture rides along, so the old window never shows.
    const rest = { y: disc.y, disc: disc.scale, picture: picture.scale };
    door.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.leaving) return;
      thereAndBack(this, [disc, picture], { y: rest.y - HUB_DOOR.picture.dy * 0.08 }, { duration: 90 });
      thereAndBack(this, disc, { scale: rest.disc * 1.08 }, { duration: 90 });
      thereAndBack(this, picture, { scale: rest.picture * 1.08 }, { duration: 90 });
    });
    this.addDoorStars(place.id, starTotal(place), place.doorX, HUB_DOOR_Y - 250);
    // The place's skill in big words over its stars (playtest check C7). Game size: the doors stand close.
    const rows = Math.ceil(starTotal(place) / HUB_DOOR.perRow);
    addSkillLabel(this, { id: place.id, x: place.doorX, y: HUB_DOOR_Y - 250 - (rows - 1) * HUB_DOOR.rowGap - 26, text: place.skill, size: 'game', side: 'over', depth: SKILL_LABEL_DEPTH }).setVisible(this.signWords);
    this.placeLabels.push({ id: place.id, text: place.skill });
  }

  /** The skill labels over the open doors (tests read them as data-place-labels). */
  private placeLabels: { id: string; text: string }[] = [];
  private signWords = false;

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
    // A find lies on the grass where Nubbin walks, so he can come to rest on it: a tap on him there is for the find.
    this.addSpot(
      img,
      { x: f.at.x - 80, y: f.at.y + 10 },
      () => {
        this.flyToBook(img);
        onFind();
      },
      { underGuide: true },
    );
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

  /**
   * Nubbin's corner at the end of Learning Lane (story K16): Nubbin's house,
   * whose window shows the room this child furnished (BD-07), and the
   * seasonal tree (BD-10), which opens its decorating panel over the hub.
   */
  private addCorner(): void {
    const { room, window: win, tree } = NUBBIN_CORNER;
    const pieces = this.svc.progress.room;
    markState('room', String(pieces.length));
    // Where the window and the tree are (hub coordinates), for the tests.
    markState('corner', `${win.x},${win.y} ${tree.x},${tree.y - HUB_TREE.height / 2}`);

    // The house: a wall, a roof and a round door, drawn in palette colors.
    const house = this.add.graphics().setDepth(1);
    const left = room.x - room.width / 2;
    const top = room.y - room.height;
    house.fillStyle(Palette.cream, 1).fillRect(left, top, room.width, room.height);
    house.lineStyle(6, Palette.ink, 1).strokeRect(left, top, room.width, room.height);
    house.fillStyle(Palette.coral, 1).fillTriangle(left - 30, top + 4, room.x, top - 120, left + room.width + 30, top + 4);
    house.lineStyle(6, Palette.ink, 1).strokeTriangle(left - 30, top + 4, room.x, top - 120, left + room.width + 30, top + 4);
    house.fillStyle(Palette.guide, 1).fillRoundedRect(room.x + 85, room.y - 80, 44, 80, { tl: 22, tr: 22, bl: 0, br: 0 });

    // The window: the room at a quarter size, drawn into a texture.
    const key = 'hub-room-window';
    if (this.textures.exists(key)) this.textures.remove(key);
    const crop = { left: ROOM.left - 30, top: ROOM.top - 20, right: ROOM.right + 30, bottom: STAGE.bottom - 20 };
    const k = win.width / (crop.right - crop.left);
    const tex = this.textures.addDynamicTexture(key, win.width, win.height);
    if (!tex) return;
    tex.fill(Palette.sky);
    const dy = (win.height - (crop.bottom - crop.top) * k) / 2;
    const g = this.make.graphics({}, false);
    drawRoomStage(g);
    g.setScale(k);
    tex.draw(g, -crop.left * k, -crop.top * k + dy);
    g.destroy();
    for (const p of pieces) {
      const c = makePiece(this, p.kind, 0, 0).setScale(p.scale * k).setAngle(p.angle);
      tex.draw(c, (p.x - crop.left) * k, (p.y - crop.top) * k + dy);
      c.destroy();
    }
    const view = this.add.image(win.x, win.y, key).setDepth(2).setName('nubbin-window');
    const frame = this.add.graphics().setDepth(3);
    frame.lineStyle(10, Palette.white, 1).strokeRect(win.x - win.width / 2, win.y - win.height / 2, win.width, win.height);
    frame.lineStyle(4, Palette.ink, 1).strokeRect(win.x - win.width / 2 - 5, win.y - win.height / 2 - 5, win.width + 10, win.height + 10);
    this.addSpot(view, { x: win.x, y: HUB_DOOR_Y + 40 }, () => this.say(pieces.length ? line('maker.my-room.window') : line('maker.my-room.window-empty')));

    // The seasonal tree: the device date's season, or the one a grown-up picked.
    const season = this.svc.season.season(new Date());
    markState('seasonTree', season);
    const treeKey = 'hub-season-tree';
    if (this.textures.exists(treeKey)) this.textures.remove(treeKey);
    const treeTex = this.textures.addDynamicTexture(treeKey, HUB_TREE.width, HUB_TREE.height);
    if (!treeTex) return;
    const tg = this.make.graphics({}, false);
    drawHubTree(tg, season);
    treeTex.draw(tg, 0, 0);
    tg.destroy();
    const treeImg = this.add.image(tree.x, tree.y, treeKey).setOrigin(0.5, 1).setDepth(1).setName(`season-tree-${season}`);
    // The guide says the game's name on the way over, as in every world.
    treeImg.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => !this.leaving && this.say(gameNameLine('season-tree')));
    this.addSpot(treeImg, { x: tree.x - 150, y: HUB_DOOR_Y + 40 }, () => {
      const launch: ActivityLaunch = { worldId: HUB_ID, activityId: SEASON_TREE_ID, kind: 'season-tree', from: SceneKey.Hub, art: 'season-badge' };
      this.scene.launch(SceneKey.Activity, launch);
      pauseNow(this);
    });

    // A finished tree earns this season's badge (once per season), back here in the hub.
    const onDone = (d: ActivityDone) => {
      if (d.worldId !== HUB_ID || d.activityId !== SEASON_TREE_ID) return;
      this.svc.sound.play(Tones.sparkle);
      this.dance();
      if (this.svc.progress.complete(HUB_ID, seasonBadgeId(season))) markState('seasonBadge', season);
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    // (The two textures are replaced the next time the hub is built.)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(ACTIVITY_DONE, onDone));
  }
}
