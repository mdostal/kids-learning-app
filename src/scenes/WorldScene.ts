import Phaser from 'phaser';
import { findWorld, gameArt, gameNameLine, SceneKey, signLook, SPOT_SIGN, WORLDS, zonesOf, type ActivitySpot, type WorldDef, type ZoneDef } from '../core/worlds';
import { Tones } from '../core/sound';
import { gameFamily } from '../core/gameList';
import { gameName, line } from '../content';
import { ENTER_AT, GAME_WIDTH, HOME_DOOR, HUD, MIN_TOUCH_TARGET, ZONE_SIGN } from '../core/layout';
import { placeCard } from '../core/lantern/homeMap';
import { placeGames, roomGames } from '../core/lantern/signRooms';
import { CARD_BADGE, showAskCard } from './askCard';
import { STICKER_TEX } from './stickers';
import type { Point, Rect } from '../core/walk';
import { Tex } from './textures';
import { badgeTexture, emptyStar, signTexture } from './spotSign';
import { addSkillLabel, labelList, moveSkillLabel, SKILL_LABEL_DEPTH, skillLabelBox, type SkillLabelSpot } from './skillLabel';
import { kindSkillLabel } from '../core/skills';
import { WalkScene } from './WalkScene';
import { thereAndBack } from './steady';
import { archway, type Archway } from '../core/navigation';
import { critterSpots, HUB_ID, Peekaboo, PEEKABOO_ID, type CritterSpot } from '../core/activities/finds/everywhere';
import { markState } from '../services';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from './activities/ActivityScene';
import { pauseNow } from './pauseNow';

/**
 * A world behind a door, with its activity spots: each is a round sign with
 * the game's own picture. Finishing a spot gives a star
 * (saved on the device), its sticker, and a surprise that stays in the world.
 * A spot with an activity kind opens the activity panel (ActivityScene) over
 * the world; finishing it reports back here. A spot without one is a
 * placeholder: tapping its sign finishes it.
 */
/**
 * Game signs and critters are reached through the guide: the guide can come to
 * rest anywhere (walking into a zone, after a tap on the ground, after catching
 * a critter), and when it rests on the middle of one of these, a tap there is
 * for the thing, not a hello. The arrows and the door home are not: the guide
 * waits in front of those after using them, and a tap on it there says hello.
 */
const SEEN_THROUGH_GUIDE = { underGuide: true } as const;

/** Something to tap in a world, and where the guide stands to use it. */
export interface TapSpot {
  img: Phaser.GameObjects.Image;
  standAt: Point;
}

/** A game's sign in a world: what is tapped, the star pinned to it, and how it comes to rest once the star is earned. */
export interface SpotSign {
  sign: Phaser.GameObjects.Image;
  pin: Phaser.GameObjects.Image;
  standAt: Point;
  rest: () => void;
}

/** The smallest hit area a finger finds (the tap sweep's bar): a star by a sign is kept to this, as signs sit close. */
const FINGER = 44;

type Tappable = Phaser.GameObjects.GameObject & { width: number; height: number; displayWidth: number; displayHeight: number; scaleX: number; scaleY: number };

/**
 * A tap on `from` (a game's name, the star on its sign) is a tap on `to` (the game's sign). They used to take no
 * taps, so a tap on them only walked the guide past the game (t-017). The hit area is at least `min` px a side:
 * grown evenly (`toward: 0`), or only toward the sign (`toward: -1` up, `1` down), so it never reaches past the
 * thing to someone else's sign (a label is drawn over everything, so its hit area would win there).
 */
function passTap(from: Tappable, to: Phaser.GameObjects.GameObject, min: number, toward: -1 | 0 | 1 = 0): void {
  const sx = from.scaleX || 1;
  const sy = from.scaleY || 1;
  const w = Math.max(from.displayWidth, min) / sx;
  const h = Math.max(from.displayHeight, min) / sy;
  const top = toward === 0 ? (from.height - h) / 2 : toward < 0 ? from.height - h : 0;
  from.setInteractive({ hitArea: new Phaser.Geom.Rectangle((from.width - w) / 2, top, w, h), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
  // A label is drawn over everything, so its hit area can lie over a neighbour's sign: a sign under the finger wins,
  // and only a tap on no sign goes to this thing's own game.
  from.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => signUnder(from.scene, p, to).emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, p));
}

/** The game sign (`activity-<id>`) under the pointer, else `fallback`. */
function signUnder(scene: Phaser.Scene, p: Phaser.Input.Pointer, fallback: Phaser.GameObjects.GameObject): Phaser.GameObjects.GameObject {
  const at = p.positionToCamera(scene.cameras.main) as Phaser.Math.Vector2;
  const hit = scene.children.list.find(
    (o) => o.name.startsWith('activity-') && o.active && (o as Phaser.GameObjects.Image).visible && (o as Phaser.GameObjects.Image).getBounds().contains(at.x, at.y),
  );
  return hit ?? fallback;
}

/** The ids of the lines that name the games (content/lines/games.json). */
const GAME_NAME_LINES = 'games.name.';

/** The name card sits over everything in the world, under the top bar (its own scene). */
const CARD_DEPTH = 50_000;

/** The top bar's buttons reach down to here (screen px); a skill label must not go under them. */
const HUD_BOTTOM = 124;
/** Two skill labels keep at least this far apart. */
const LABEL_GAP = 6;

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

/** The zone shown last, so the next one knows which edge Nubbin walked in from. */
let lastZone: { worldId: string; zone: number } | null = null;

export class WorldScene extends WalkScene {
  protected world: WorldDef = WORLDS[0];
  protected zoneIndex = 0;
  protected zone!: ZoneDef;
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
    this.enterAt = prev === null || prev === this.zoneIndex ? null : this.enterFrom(prev < this.zoneIndex ? 'fromLeft' : 'fromRight');
    lastZone = { worldId: this.world.id, zone: this.zoneIndex };
    this.showDone.clear();
    this.card = null;
  }

  /**
   * The games in this room for this child: the room's own, but for one that lives at a door on the home map
   * (`livesAtDoor` in src/core/lantern/homeMap.ts, ow-14). Signs, labels, stars and rewards all go by this list.
   */
  protected games(): ActivitySpot[] {
    return roomGames(this.world.id, this.zone, this.svc.visitor());
  }

  /** Where the guide stands on coming in through an archway on that side. */
  protected enterFrom(side: keyof typeof ENTER_AT): Point {
    return ENTER_AT[side];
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
    const { areaLock } = this.svc;
    const zones = zonesOf(this.world);
    this.buildWays();
    const medallion = this.zoneIndex > 0 && areaLock.allowsZoneChange(this.world.id, zones[0].id) ? this.medallionSpot() : null;
    if (medallion) {
      this.addSpot(medallion.img.setName('medallion'), medallion.standAt, () => {
        this.svc.sound.play(Tones.door);
        this.say(line('letters.cabin.medallion'));
        this.leave(() => this.svc.nav.goZone(0));
      });
    }
    markState('medallion', medallion ? `${Math.round(medallion.img.x)},${Math.round(medallion.img.y - medallion.img.displayHeight / 2)}` : 'none');

    this.earned = [];
    markState('earned', '');
    markState('gameCard', 'none');
    const avoid = this.skillLabelAvoid();
    const labels: { id: string; text: string; box: Rect }[] = [];
    const seenTexts = new Set<string>();
    for (const spot of this.games()) {
      this.addActivity(spot);
      const label = this.addSkillLabel(spot, [...avoid, ...labels.map((l) => l.box)], seenTexts);
      if (label) labels.push(label);
    }
    markState('gameLabels', labelList(labels));
    // Where each game's label is (its middle), for the tests: a tap on it opens its game as its sign does.
    markState('gameLabelsAt', labels.map((l) => `${l.id}@${Math.round(l.box.x + l.box.width / 2)},${Math.round(l.box.y + l.box.height / 2)}`).join(' ') || 'none');
    // Where a child taps each game, and the way on, so a walk can open every one without a second list of spots.
    markState(
      'spots',
      this.games()
        .map((a) => {
          const img = this.children.getByName(`activity-${a.id}`) as Phaser.GameObjects.Image | null;
          return `${a.id}@${a.kind ?? 'none'}@${Math.round(img?.x ?? a.x)},${Math.round(img?.y ?? a.y)}`;
        })
        .join(' '),
    );
    const next = this.children.getByName('zone-next') as Phaser.GameObjects.Image | null;
    markState('zoneNext', next ? `${Math.round(next.x)},${Math.round(next.y)}` : 'none');
    const back = this.children.getByName('zone-back') as Phaser.GameObjects.Image | null;
    markState('zoneBack', back ? `${Math.round(back.x)},${Math.round(back.y)}` : 'none');
    const home = this.children.getByName('home') as Phaser.GameObjects.Image | null;
    // A door drawn from its foot is tapped above that foot (the opening). A painted way out is tapped at its middle.
    markState('wayHome', home ? `${Math.round(home.x)},${Math.round(home.y - (home.originY > 0.6 ? 80 : 0))}` : 'none');
    // A second way outside, where there is one: the far archway in the flat rooms, the other painted opening in the painted ones.
    const wayOut = this.children.getByName('way-out') as Phaser.GameObjects.Image | null;
    markState('wayOut', wayOut ? `${Math.round(wayOut.x)},${Math.round(wayOut.y)}` : 'none');
    this.addCritter();

    // A finished activity panel reports back; the reward happens here in the world.
    const onDone = (d: ActivityDone) => {
      if (d.worldId !== this.world.id) return;
      // Not `games()`: a grown-up may have taken the lock off during a drawing game, whose sign is then in the orchard
      // and no longer here (ow-14 review). What was played is rewarded all the same.
      const spot = this.zone.activities.find((a) => a.id === d.activityId);
      if (spot) this.reward(spot);
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(ACTIVITY_DONE, onDone));

    // Sent here to one activity (the hub's cloud button): open it once the zone has faded in.
    const open = this.openOnArrive && this.games().find((a) => a.id === this.openOnArrive && a.kind);
    if (open) {
      markState('welcome', 'none');
      // Taps wait until it is open: a second tap on the map's tile would land on the room behind it
      // (a way out, a sign) and be acted on when the game closed (t-110 review).
      this.input.enabled = false;
      this.time.delayedCall(400, () => {
        this.input.enabled = true;
        this.launch(open);
      });
      return;
    }
    // Sent here to something else that opens at once (a studio, in the painted look): it speaks first, so no welcome.
    if (this.opensOnArrival()) {
      markState('welcome', 'none');
      return;
    }

    // Let the door's line finish first, then Nubbin introduces the new place (unless a sign was
    // tapped already: its name card is up, or its game's name is being said).
    // (data-welcome tells the tests when the welcome is over, so their first tap does not race it.)
    markState('welcome', 'pending');
    this.time.delayedCall(this.zoneIndex === 0 ? 900 : 300, () => {
      const naming = this.card !== null || (this.svc.lines.speaking?.id.startsWith(GAME_NAME_LINES) ?? false);
      if (!naming) this.say(this.arriveLine());
      markState('welcome', naming ? 'skipped' : 'said');
    });
  }

  /** The ways out: the door home in the first room, and the arrow signs to the rooms next door. */
  protected buildWays(): void {
    const behind = this.archway('back');
    if (behind?.to === 'room') this.addZoneSign('back', behind.zone);
    else if (behind) this.addWayOut(this.zoneIndex === 0 ? this.homeDoor() : this.zoneSign('back'), 'home');
    const ahead = this.archway('next');
    if (ahead?.to === 'room') this.addZoneSign('next', ahead.zone);
    else if (ahead) this.addWayOut(this.zoneSign('next'), 'way-out');
  }

  /** What the guide says on arriving in this room. */
  protected arriveLine(): string {
    return this.zone.arriveLine;
  }

  /** True when this arrival opens something over the room at once, other than a game (the painted look's studios). */
  protected opensOnArrival(): boolean {
    return false;
  }

  /** The door home, in a world's first zone, and where the guide stands to use it. */
  protected homeDoor(): TapSpot {
    return { img: this.add.image(HOME_DOOR.x, HOME_DOOR.y, Tex.HomeDoor).setOrigin(0.5, 1).setDepth(1), standAt: HOME_DOOR.standAt };
  }

  /** The zone's reading medallion (PANT-2636), standing on its post; the guide waits beside it. */
  protected medallionSpot(): TapSpot | null {
    const at = this.zone.medallion;
    if (!at) return null;
    const img = this.add.image(at.x, at.y, Tex.ReadingMedallion).setOrigin(0.5, 1).setDepth(1);
    if (!this.calm) this.tweens.add({ targets: img, angle: { from: -4, to: 4 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return { img, standAt: { x: at.x + 90, y: at.y + 60 } };
  }

  /**
   * A big arrow sign at the screen's edge (no words): walk to it to follow the
   * path to the next zone (or back). It glows in the world's color so the way on is easy to see.
   */
  protected zoneSign(side: 'next' | 'back'): TapSpot {
    const at = ZONE_SIGN[side];
    const glow = this.add.ellipse(at.x, at.y - 70, 150, 170, this.world.door, 0.45).setDepth(0);
    if (!this.calm) this.tweens.add({ targets: glow, alpha: 0.15, duration: 900, yoyo: true, repeat: -1 });
    const img = this.add
      .image(at.x, at.y, Tex.ArrowSign)
      .setOrigin(0.5, 1)
      .setDepth(1)
      .setFlipX(side === 'back');
    return { img, standAt: at.standAt };
  }

  /**
   * Where the way out on `side` leads. The flat look's rooms are all joined; the painted look cuts the row
   * where the next room has its own sign on the map (lantern/WorldScene.ts).
   */
  protected archway(side: 'back' | 'next'): Archway | null {
    return archway(this.world.id, this.zoneIndex, side, this.svc.areaLock.lock, false);
  }

  /** A way out to the map: the first room's door, or an archway where the row of rooms is cut. */
  protected addWayOut(way: TapSpot, name: 'home' | 'way-out'): void {
    this.addSpot(way.img.setName(name), way.standAt, () => {
      this.svc.sound.play(Tones.door);
      this.say(line('guide.home.back'));
      // Out at a cut, the next room is come into from the map and not from this one: the guide starts at its door.
      if (this.zoneIndex > 0 || name === 'way-out') lastZone = null;
      this.leave(() => this.svc.nav.goHome());
    });
  }

  protected addZoneSign(side: 'next' | 'back', toZone: number, sign = this.zoneSign(side)): void {
    this.addSpot(sign.img.setName(`zone-${side}`), sign.standAt, () => {
      this.svc.sound.play(Tones.door);
      this.leave(() => this.svc.nav.goZone(toZone));
    });
  }

  private readonly showDone = new Map<string, () => void>();
  /** Spots of this zone whose star shows as earned (tests read it as data-earned). */
  private earned: string[] = [];

  /** The star a game has yet to give (see spotSign.ts). */
  protected emptyStar(): string {
    return emptyStar(this);
  }

  /**
   * A spot's sign: the round picture sign, with the star this game gives pinned
   * to its corner (pale until it is earned). Both bob, so a child sees they can be tapped.
   */
  protected spotSign(spot: ActivitySpot): SpotSign {
    const sign = this.add.image(spot.x, spot.y, signTexture(this, signLook(this.world.id, spot))).setDepth(1);
    const pin = this.add
      .image(spot.x + SPOT_SIGN.pin.dx, spot.y + SPOT_SIGN.pin.dy, this.emptyStar())
      .setDepth(2)
      .setScale(SPOT_SIGN.pin.scale);
    const bob = this.calm ? null : this.tweens.add({ targets: [sign, pin], y: '-=15', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const rest = () => {
      bob?.stop();
      sign.setY(spot.y);
      pin.setY(spot.y + SPOT_SIGN.pin.dy);
    };
    return { sign, pin, standAt: spot.standAt, rest };
  }

  /**
   * Where a game's skill label may go, best first: over its round sign, clear
   * of the sign's bob. A painted place offers spots round the thing in the room instead.
   */
  protected skillLabelSpots(spot: ActivitySpot): SkillLabelSpot[] {
    return [{ x: spot.x, y: spot.y - SPOT_SIGN.size / 2 - 18, side: 'over' }];
  }

  /** Extra screen boxes (such as painted room plaques) that game skill labels should stay clear of. */
  protected skillLabelAvoid(): Rect[] {
    return [];
  }

  /**
   * The game's skill in big words by its sign (playtest check C7), e.g. "Letter
   * sounds": at the first of its spots that keeps clear of the top bar and of
   * the labels already drawn (`taken`), or the first spot when none does.
   */
  /** Hook for painted rooms to hide duplicate skill pills at rest and reveal them on hover/focus. */
  protected styleSkillLabel(label: Phaser.GameObjects.Container, duplicate: boolean): void {
    if (duplicate) label.setData('duplicate', true);
  }

  private addSkillLabel(spot: ActivitySpot, taken: readonly Rect[], seenTexts: Set<string>): { id: string; text: string; box: Rect } | null {
    if (!spot.kind) return null;
    const text = kindSkillLabel(spot.kind);
    const duplicate = seenTexts.has(text);
    seenTexts.add(text);
    const [first, ...rest] = this.skillLabelSpots(spot);
    const label = addSkillLabel(this, { id: spot.id, text, size: 'game', depth: SKILL_LABEL_DEPTH, ...first });
    const clear = () => {
      const box = skillLabelBox(label);
      return (
        box.y >= HUD_BOTTOM &&
        box.x >= 8 &&
        box.x + box.width <= GAME_WIDTH - 8 &&
        !taken.some((t) => overlaps(box, t, LABEL_GAP))
      );
    };
    if (!clear() && !rest.some((at) => (moveSkillLabel(label, at), clear()))) moveSkillLabel(label, first);
    this.styleSkillLabel(label, duplicate);
    // A tap on a game's label is a tap on its sign.
    const sign = this.children.getByName(`activity-${spot.id}`) as Phaser.GameObjects.Image | null;
    if (sign) passTap(label, sign, MIN_TOUCH_TARGET, label.y > sign.y ? -1 : 1);
    return { id: spot.id, text, box: skillLabelBox(label) };
  }

  /** What a finished game leaves in the world: its decorations, popping up out of the ground when just earned. */
  protected addSurprise(spot: ActivitySpot, pop: boolean): void {
    spot.surprise.forEach((p, i) => {
      const img = this.addProp(p);
      if (!pop) return;
      const scale = img.scale;
      img.setScale(0);
      this.tweens.add({ targets: img, scale, duration: 450, delay: 250 + i * 150, ease: 'Back.easeOut' });
    });
  }

  private addActivity(spot: ActivitySpot): void {
    const { progress } = this.svc;
    const { sign, pin, standAt, rest } = this.spotSign(spot);
    sign.setName(`activity-${spot.id}`);
    pin.setName(`star-${spot.id}`);
    // The star on a game's sign is part of the sign.
    passTap(pin, sign, FINGER);
    this.showDone.set(spot.id, () => {
      rest();
      pin.setTexture(Tex.Star);
      this.earned.push(spot.id);
      markState('earned', this.earned.join(' '));
    });
    // Surprises already earned are simply there when the child comes back.
    if (progress.isDone(this.world.id, spot.id)) {
      this.showDone.get(spot.id)!();
      this.addSurprise(spot, false);
    }

    const kind = spot.kind;
    this.addSpot(sign, standAt, () => {
      // The star pin squishes with its sign (addSpot squishes the sign); no spin, so the picture stays readable.
      thereAndBack(this, pin, { scale: SPOT_SIGN.pin.scale * 1.2 }, { duration: 90 });
      if (!kind) return this.reward(spot);
      this.askGame(spot, kind);
    }, SEEN_THROUGH_GUIDE);
  }

  /** The name card while it is up. */
  protected card: Phaser.GameObjects.Container | null = null;

  /**
   * The name card before a game (W21c, PANT-1832): once the guide is at the
   * sign, the card shows the game's big picture and its name, and the guide
   * says the name. Play opens the game; Not now (or a tap outside) stays.
   * The same card as before a place on the Lantern map, placed off the guide.
   */
  private askGame(spot: ActivitySpot, kind: NonNullable<ActivitySpot['kind']>): void {
    if (this.card || this.leaving) return;
    const name = gameNameLine(kind);
    if (this.svc.lines.speaking?.id !== name) this.svc.lines.say(name);
    const placed = placeCard(this.guide.x, this.cameras.main.scrollX, GAME_WIDTH, this.cameras.main.scrollX, this.cameras.main.scrollX);
    const shown = showAskCard(this, {
      cardX: placed.cardX,
      picture: STICKER_TEX[gameArt(this.world.id, spot.id) ?? spot.sticker],
      badge: badgeTexture(this, gameFamily(kind), CARD_BADGE),
      word: gameName(kind),
      depth: CARD_DEPTH,
      calm: this.calm,
      onTap: () => this.svc.sound.play(Tones.tap),
      onGo: () => {
        this.closeCard();
        this.launch(spot);
      },
      onStay: () => {
        this.closeCard();
        this.say(line('lantern.stay'));
      },
    });
    this.card = shown.container;
    markState('gameCardGo', `${shown.goAt.x},${shown.goAt.y}`);
    markState('gameCardStay', `${shown.stayAt.x},${shown.stayAt.y}`);
    markState('gameCardName', gameName(kind));
    markState('gameCardKind', gameFamily(kind).kind);
    markState('gameCard', `${this.world.id}/${spot.id}`);
  }

  private closeCard(): void {
    this.card?.destroy(true);
    this.card = null;
    markState('gameCard', 'none');
  }

  /** The activity panel opens over the world (which pauses until it closes). */
  private launch(spot: ActivitySpot): void {
    if (!spot.kind) return;
    const launch: ActivityLaunch = { worldId: this.world.id, activityId: spot.id, kind: spot.kind };
    this.scene.launch(SceneKey.Activity, launch);
    pauseNow(this);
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
    const img = this.critterImage(c).setName(c.id);
    markState('critterAt', `${img.x},${img.y}`);
    this.addSpot(img, { x: img.x - 90, y: Math.max(img.y + 40, 520) }, () => {
      if (parade.find(c.id).verdict !== 'right') return;
      progress.addFind(c.id);
      markState('critter', 'none');
      this.svc.sound.play(Tones.sparkle);
      this.tweens.killTweensOf(img);
      this.flyToBook(img);
      const star = parade.done && progress.complete(HUB_ID, PEEKABOO_ID);
      if (star) this.dance();
      this.say(star ? line('finds.peekaboo.star') : line('finds.peekaboo.found'));
    }, SEEN_THROUGH_GUIDE);
  }

  /** A critter half hidden in the grass, peeking up now and then (still in calm mode). */
  protected critterImage(c: CritterSpot): Phaser.GameObjects.Image {
    const img = this.add.image(c.at.x, c.at.y, `critter-${c.art}`).setDepth(2);
    img.setScale(Math.min(96 / img.width, 96 / img.height));
    this.add.ellipse(c.at.x, c.at.y + 38, 110, 34, this.zone.hill, 0.9).setDepth(2.5);
    if (!this.calm) this.tweens.add({ targets: img, y: c.at.y - 14, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    return img;
  }

  /** The activity is finished: a new star (with sticker and surprise), or a cheer if it was already earned. */
  private reward(spot: ActivitySpot): void {
    const { progress } = this.svc;
    if (!progress.complete(this.world.id, spot.id)) {
      progress.replayed(this.world.id, spot.id); // a heart for playing again (PANT-2640)
      this.say(this.world.againLine);
      return;
    }
    this.svc.sound.play(Tones.sparkle);
    this.showDone.get(spot.id)?.();
    const pin = this.children.getByName(`star-${spot.id}`) as Phaser.GameObjects.Image | null;
    if (pin) this.flyStarToCounter({ x: pin.x, y: pin.y });
    this.addSurprise(spot, true);
    this.dance();
    // Every game a child finds in this place: one that lives at a door on the map is not asked for here (ow-14).
    // And one that does, finished here after an unlock, is not what completes the place.
    const here = placeGames(this.world, this.svc.visitor());
    const allDone = here.some((a) => a.id === spot.id) && here.every((a) => progress.isDone(this.world.id, a.id));
    this.say(allDone ? this.world.allDoneLine : this.world.starLine);
  }

  /** A copy of the star lifts off the sign's pin and zooms up to the star counter in the corner. */
  private flyStarToCounter(from: Point): void {
    const flyer = this.add.image(from.x, from.y, Tex.Star).setDepth(50).setScale(SPOT_SIGN.pin.scale);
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
}
