import Phaser from 'phaser';
import { line } from '../content';
import { zoneLabel } from '../core/areaLock';
import { gameCard } from '../core/gameList';
import { boxMiddle, GAME_HEIGHT, GAME_WIDTH, MAP_LANTERN, MAP_PINS, MAP_SHEET, mapPinBottom, PLACE_CARD, placeCardLayout, type Box, type MapPinId } from '../core/layout';
import { reducedMotion } from '../core/motion';
import { paintGuide, guideScale } from './lantern/guidePortrait';
import { studioSignTexture } from './lantern/studioSign';
import { STUDIO_SIGNS } from './lantern/studioSigns';
import { findWorld, SceneKey, zonesOf, type ActivitySpot, type WorldDef, type ZoneDef } from '../core/worlds';
import { GEO } from '../core/geography';
import { findPlace, isOpen, MAIN_ROOM_NAMES, PLACES, placeCaption, starTotal, type PlaceDef } from '../core/places';
import { Palette, PaletteHex } from '../core/palette';
import { LANTERN_ASSET_ROOT, signKey } from '../core/lantern/assets';
import { findSpot, HOME_MAP, HOME_SPOTS, playedAtHome, spotFor, type HomeSpot, type Pt } from '../core/lantern/homeMap';
import { MAP_ARROW_ART } from '../core/lantern/mapArrows';
import { allPins, childSide, guideSpots, MAP_STOPS, mapToPainting, paintingToMap, sideTowards, SIGN_PINS } from '../core/lantern/mapPins';
import { SLIDE } from '../core/lantern/mapSlide';
import { mapSheets, nearestStop, type MapSheet, type MapStop } from '../core/lantern/mapStops';
import { roomGames, signCaption, signDoors, signRooms, signSkill, signStars, spotForActivity } from '../core/lantern/signRooms';
import { paintedPlace } from '../core/lantern/places';
import { studioRoom, studiosOf, type StudioDef } from '../core/lantern/studioList';
import type { TileBlock } from '../core/lantern/tileBlocks';
import { findTile, MAP_OPENS, OPEN_BLOCK, PAINTED_BOUNDS, tileAt, WORLD_BACKDROP } from '../core/lantern/worldMap';
import { Tones } from '../core/sound';
import { markState, services } from '../services';
import { tapNudge } from './tapNudge';
import { drawGoButton } from './askCard';
import { HudTex } from './hudArt';
import { STICKER_TEX } from './stickers';
import { Tex } from './textures';
import { addPlacePicture } from './placePicture';
import { hangLantern, MapSlider, todaysLantern, type SlideMark } from './mapSlider';
import { thereAndBack } from './steady';
import { FOCUS } from '../core/mirrorLayout';
import { mirror } from '../ui/a11yMirrors';
import { screenAt } from './hiDpi';

/** Scenes the map opens over; they pause while it is open. */
const WALK_SCENES = [SceneKey.Hub, SceneKey.World, SceneKey.Activity] as const;

interface MapHub extends Phaser.Scene {
  goToPlace(id: string): void;
  currentMapPt?: () => Pt;
  hopToMapPoint?: (mapPt: Pt) => void;
  openHomeActivity?: (placeId: string, activityId: string) => boolean;
}

/** The world scene of the painted look puts up studio signs (lantern/WorldScene.ts); the flat look's has none. */
interface MapWorld extends Phaser.Scene {
  opensStudios?: boolean;
}

/** Said on the map's own events when its sheet has slid in. */
const SHEET_OPEN = 'sheet-open';

/** How strongly the land beyond the open block shows on the paper. */
const LAND_BEYOND = 0.45;

const FONT = '"Baloo 2", "Nunito", ui-rounded, system-ui, sans-serif';

/**
 * One pin and its card. In the painted look a pin is a sign on the home map and speaks for that sign's rooms
 * (ow-02: `spot`); in the classic look it is a place, with all its rooms.
 */
interface MapPin {
  /** The sign's id, or the place's. */
  id: string;
  /** The place behind it (an open-air sign has none: its own id again, which is no world). */
  worldId: string;
  caption: string;
  skill: string;
  /** The rooms on its card, in walking order, and the one the card opens with. */
  zones: ZoneDef[];
  room: string;
  spot?: HomeSpot;
  /** An open-air sign's games (ow-10): each belongs to another place and is played on the home map, by this sign. */
  doors?: MapGame[];
}

/** A game on a pin's card, with the place it belongs to: its star and its name are that place's. */
interface MapGame {
  world: WorldDef;
  game: ActivitySpot;
}

/** A thing that stands on the land, with what it is made of and how far each part is from where it stands. */
interface Mark extends SlideMark {
  id: string;
  /** Its foot, below where it stands. */
  foot: number;
  pos: Pt;
  /** On the land the map shows now. */
  on: boolean;
  parts: { obj: Phaser.GameObjects.Container | Phaser.GameObjects.Zone; dx: number; dy: number }[];
}

/** What `data-map-rooms` calls the one card of an open-air sign, which has no rooms. */
const OUTDOORS = 'outdoors';

function signPin(spot: HomeSpot): MapPin {
  const worldId = spot.placeId ?? spot.id;
  if (spot.doors) return { id: spot.id, worldId, caption: signCaption(spot), skill: signSkill(spot), zones: [], room: OUTDOORS, spot, doors: signDoors(spot) };
  const zones = spot.placeId ? signRooms(spot) : zonesOf(findWorld(worldId)!);
  return { id: spot.id, worldId, caption: signCaption(spot), skill: spot.room ? 'Dressing up' : signSkill(spot), zones, room: spot.zoneId ?? 'main', spot };
}

function placePin(place: PlaceDef): MapPin {
  const world = findWorld(place.id);
  return { id: place.id, worldId: place.id, caption: placeCaption(place.id), skill: place.skill, zones: world ? zonesOf(world) : [], room: 'main' };
}

/** Outdoor home-map worlds use their painted world tile as their room picture. */
const OUTDOOR_PREVIEW_TILE: Readonly<Record<string, readonly [number, number]>> = {
  maker: [0, 1],
  shore: [1, 0],
};

function roomTitle(worldId: string, zoneId: string): string {
  if (zoneId === 'main') return MAIN_ROOM_NAMES[worldId] ?? 'Main Room';
  return zoneLabel(zoneId);
}

/** How long a finger lies on the map before it counts as resting, not as a slow press. */
const RESTS_MS = 700;

/** What one finger went down on, where, and what its lift does if the land was moving then (see `onTap`). */
interface Press {
  target: Phaser.GameObjects.GameObject;
  at: Pt;
  look?: (pressed: boolean) => void;
  slid?: (at: Pt) => void;
  wayOut?: boolean;
  under?: boolean;
  /** Which press it was: a later one has a higher number. */
  nth: number;
  /** When it came down (scene time). */
  since: number;
}

/**
 * The picture map (HUD map button, ui-redo slice 3). A paper sheet with a
 * wooden rim slides up under the top bar, filled with the painted
 * world. Each signpost has one 96 px pin where it stands: its picture,
 * its name on a plate under it (for grown-ups and for a child who can't hear
 * it said) and, once it has given stars, a star-and-number chip. The guide's
 * medallion bobs where the child stands. One way in: tap a pin, and the place
 * card rises from the bottom, with the place's picture, one green "go there"
 * button, its rooms as picture tabs and its games as big tiles that play when
 * tapped; each tile's speech-bubble button says the game's name. A room's
 * studios (the train table, the band jam) are tiles on the room's picture,
 * each showing the sign it has in the room; a tap goes there and opens it. A
 * cream chevron on the child's hand side puts the card, then the map, away.
 */
export class MapScene extends Phaser.Scene {
  private paused: string[] = [];
  /** What each finger went down on, and where (see `onTap`). */
  private readonly presses = new Map<number, Press>();
  private pressCount = 0;
  /** A tap that gave way to a finger that came down after it, and waits to see what that one does (`giveWay`). */
  private yielded: { press: Press; timer: Phaser.Time.TimerEvent } | null = null;
  /** Where the map can rest, in the painted look: one stop while the open land fits the sheet. */
  private stops: readonly MapStop[] = MAP_STOPS;
  private slider?: MapSlider;
  /** The sign of today's place, when there is more land than the sheet shows. */
  private todays?: HomeSpot;
  private settled?: Readonly<Record<string, Readonly<Record<string, Pt>>>>;
  /** Runs when the map next comes to rest. */
  private atRest: Array<() => void> = [];
  private bob?: Phaser.Tweens.Tween;
  private pinLantern: Phaser.GameObjects.Image | null = null;
  private pinBadge: Phaser.GameObjects.Container | null = null;
  /** Where the guide's marker stands, by stop (on the home map only). */
  private guideAt: ReadonlyMap<string, Pt> | null = null;
  /** Everything on the sheet: it slides in as one. */
  private sheet?: Phaser.GameObjects.Container;
  /** Geometry masks (drawn at y = 0) that move with the sheet (`slide`). */
  private sheetMasks: Phaser.GameObjects.Graphics[] = [];
  /** Things that stand on the map (pins with their plates, medallions) and where they end, so an open card can hide what it would cut. */
  private marks: Mark[] = [];
  private markLayer?: Phaser.GameObjects.Container;
  private pins: MapPin[] = [];
  private card?: Phaser.GameObjects.Container;
  private cardMasks: Phaser.GameObjects.Graphics[] = [];
  private cardCleanups: Array<() => void> = [];
  private caption?: Phaser.GameObjects.Container;
  private offSpeak?: () => void;
  private closing = false;

  /** True while the map fades away after a close: it is going, so the top bar treats it as gone. */
  get isClosing(): boolean {
    return this.closing;
  }

  constructor() {
    super(SceneKey.Map);
  }

  private still(): boolean {
    return reducedMotion(services(this).progress.child.calm);
  }

  private hand(): 'left' | 'right' {
    return services(this).progress.child.hand === 'left' ? 'left' : 'right';
  }

  create(): void {
    const { lines, nav, sound } = services(this);
    paintGuide(this);
    this.paused = WALK_SCENES.filter((key) => this.scene.isActive(key));
    for (const key of this.paused) this.scene.pause(key);
    this.closing = false;
    this.sheetMasks = [];
    this.marks = [];
    this.card = undefined;
    this.input.enabled = true;
    this.cameras.main.setAlpha(1);

    this.presses.clear();
    this.yielded = null;
    this.slider = undefined;
    this.settled = undefined;
    this.atRest = [];
    this.bob = undefined;
    this.pinLantern = null;
    this.pinBadge = null;
    this.guideAt = null;
    const letGo = (pointer: Phaser.Input.Pointer): void => {
      const press = this.presses.get(pointer.id);
      this.presses.delete(pointer.id);
      press?.look?.(false);
      if (!press || pointer.wasCanceled || this.closing) return;
      // The finger that came down last has ended without a tap: a hand that lay on the map before it chose nothing either.
      if (press.nth === this.pressCount) this.dropPresses();
      if (!(press.slid || press.under) || this.card) return;
      const at = screenAt(pointer);
      if (Phaser.Math.Distance.Between(press.at.x, press.at.y, at.x, at.y) > SLIDE.tap) return;
      // Pressed the ground and lifted on an arrow (or a pin) that came there under the finger: neither of them takes it, so it is answered here.
      if (!press.slid) return this.slider?.answer(at);
      if (this.chosenAfter(press)) this.giveWay(press, at, () => press.slid?.(at));
      else press.slid(at);
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);

    // Dim the place behind (one flat rectangle on every tier; no blur) and catch every tap. A tap outside the sheet puts the map away.
    const S = MAP_SHEET.sheet;
    const onSheet = new Phaser.Geom.Rectangle(S.left, S.top, S.right - S.left, S.bottom - S.top);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45).setOrigin(0).setInteractive();
    this.onTap(shade, (p) => {
      if (!onSheet.contains(p.x, p.y)) this.close();
    }, { wayOut: true, under: true });

    const sheet = (this.sheet = this.add.container(0, 0).setName('map-sheet'));
    const P = MAP_SHEET.paper;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.35).fillRoundedRect(S.left, S.top + 8, S.right - S.left, S.bottom - S.top, S.radius);
    g.fillStyle(Palette.wood, 1).fillRoundedRect(S.left, S.top, S.right - S.left, S.bottom - S.top, S.radius);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(P.left, P.top, P.right - P.left, P.bottom - P.top, S.radius - S.rim);
    sheet.add(g);
    // The sheet swallows taps that miss everything on it.
    sheet.add(this.add.zone((S.left + S.right) / 2, (S.top + S.bottom) / 2, S.right - S.left, S.bottom - S.top).setInteractive());

    const painted = this.textures.exists(WORLD_BACKDROP.texture); // the painted look's world is loaded; the village's own tile may be let go (ow-22)
    this.scene.get(SceneKey.Hub)?.events.emit(MAP_OPENS); // it lets a large tile go before the map's sheets are loaded
    const here = nav.place;
    const inHub = here.scene === SceneKey.Hub;
    const hereWorld = here.scene === SceneKey.World ? findWorld(here.worldId) : undefined;
    const hereRoom = hereWorld && here.scene === SceneKey.World ? zonesOf(hereWorld)[here.zone]?.id : undefined;
    const hereSpot = hereWorld && painted ? spotFor(hereWorld.id, hereRoom) : undefined;
    const hereId = hereSpot?.id || hereWorld?.id;
    const block = OPEN_BLOCK;
    this.stops = MAP_STOPS;
    const slides = painted && this.stops.length > 1;
    const childAt = (inHub ? (this.scene.get(SceneKey.Hub) as MapHub | undefined)?.currentMapPt?.() : undefined) ?? hereSpot?.sign ?? { x: HOME_MAP.image.width / 2, y: HOME_MAP.image.height / 2 };
    const start = slides ? nearestStop(this.stops, childAt) : this.stops[0]!;
    const next = slides ? services(this).todaysNext?.() : null;
    this.todays = (next && spotForActivity(next.worldId, next.activityId, services(this).visitor())) || undefined;
    const clip = this.mask((m) => m.fillRoundedRect(P.left, P.top, P.right - P.left, P.bottom - P.top, S.radius - S.rim));
    const land = this.drawWorld(painted, clip, block, start);

    // Tap open painted ground to hop right there (on the home map). Where the map slides it also answers a press it can't act on.
    if (painted && (inHub || slides)) {
      const W = MAP_SHEET.world;
      const worldZone = this.add
        .zone((P.left + P.right) / 2, (P.top + P.bottom) / 2, P.right - P.left, P.bottom - P.top)
        .setName('map-world-tap')
        .setInteractive({ useHandCursor: inHub });
      sheet.add(worldZone);
      this.onTap(worldZone, (at, from) => {
        if (this.card || Phaser.Math.Distance.Between(from.x, from.y, at.x, at.y) > SLIDE.tap) return;
        if (this.slider?.guarded(at)) return this.slider.answer(at);
        if (!inHub) return;
        sound.play(Tones.tap);
        // A tap on the pale land beyond goes as far as the open land does.
        this.hopToPoint(mapToPainting({ x: Phaser.Math.Clamp(at.x, W.x + 1, W.x + W.width - 1), y: Phaser.Math.Clamp(at.y, W.y + 1, W.y + W.height - 1) }, this.slider?.stop));
      }, { slid: (at) => this.slider?.answer(at), under: true });
    }

    // One pin for every sign on the home map (one for every place in the classic look, which has no signs).
    sheet.add((this.markLayer = this.add.container(0, 0).setName('map-marks')));
    this.pins = painted ? HOME_SPOTS.map(signPin) : PLACES.map(placePin);
    const chips = this.pins.map((pin) => this.addPin(pin, pin.id === hereId));
    markState('mapChips', chips.filter(Boolean).join(' ') || 'none');

    // "You are here": the guide's medallion, bobbing, where the child stands on the home map.
    if (painted && inHub) this.addGuideMarker(childAt);

    // World Globe button (GeographyScene + 8 country villages): hidden from kids until painted; `?globe=1` shows it.
    const showGlobe = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('globe') === '1';
    if (showGlobe) this.addGlobe();

    if (slides) this.addSlider(start, childAt, land, clip);
    else this.tellPins();
    this.showMarksAbove(Number.POSITIVE_INFINITY);
    this.addClose();

    // Slide up from below with a little overshoot (the book's sheet), or fade in under reduced motion.
    // data-map-sheet says "opening" while it moves and "open" once it has settled, so a tap (or a test) waits for it.
    const settled = () => {
      if (!this.sys.isActive() || this.closing) return;
      markState('mapSheet', 'open');
      this.events.emit(SHEET_OPEN);
      this.slider?.opened();
    };
    if (this.still()) {
      const cam = this.cameras.main.setAlpha(0);
      this.glide(1, 120, 0, (v) => cam.setAlpha(1 - v), settled, 'Sine.easeOut');
    } else {
      this.glide(GAME_HEIGHT - S.top, 380, 1.1, (y) => this.slideSheet(y), settled);
    }
    // The map button (UiScene) asks the open map to close.
    this.events.on('close-request', () => this.close());

    lines.say(line('guide.map.open'));
    markState('map', '1');
    markState('mapSheet', 'opening');
    markState('mapRooms', '0');
    markState('mapCard', 'none');
    markState('mapStudios', 'none');
    markState('mapClose', this.hand());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('close-request');
      this.events.off(SHEET_OPEN);
      this.closeCard(true);
      this.sheetMasks = [];
      markState('map', '0');
      markState('mapSheet', 'closed');
    });
  }

  /** Move the sheet (and the masks that clip things on it) to `y` below its place. */
  private slideSheet(y: number): void {
    this.sheet?.setY(y);
    for (const m of this.sheetMasks) m.setY(y);
  }

  /** A geometry mask drawn by `draw` at the sheet's resting place, that follows the sheet (or the card) as it slides. */
  private mask(draw: (g: Phaser.GameObjects.Graphics) => void, onCard = false): Phaser.Display.Masks.GeometryMask {
    const shape = this.make.graphics({}, false);
    shape.fillStyle(0xffffff);
    draw(shape);
    if (onCard) {
      shape.setY(this.card?.y ?? 0);
      this.cardMasks.push(shape);
      this.cardCleanups.push(() => shape.destroy());
    } else {
      shape.setY(this.sheet?.y ?? 0);
      this.sheetMasks.push(shape);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => shape.destroy());
    }
    return shape.createGeometryMask();
  }

  /**
   * The land, as its small sheets (`npm run map-sheets`), with the land beyond the open part pale round it; or an
   * illustrated storybook backdrop in the classic look. Returns what slides: the land as the first stop shows it.
   */
  private drawWorld(painted: boolean, clip: Phaser.Display.Masks.GeometryMask, block: TileBlock, start: MapStop): Phaser.GameObjects.Container {
    const P = MAP_SHEET.paper;
    const W = MAP_SHEET.world;
    const group = this.add.container(0, 0).setName('map-painted-world');
    group.setMask(clip);
    this.sheet!.add(group);
    const land = this.add.container(0, 0);

    if (!painted) {
      // Illustrated biome backdrop for the classic look (`?look=classic`).
      const art = this.add.graphics();
      const { x, y, width, height } = MAP_SHEET.classicWorld;
      art.fillStyle(Palette.grassLight, 1).fillRect(x, y, width, height);
      art.fillStyle(Palette.snow, 1).fillRect(x, y, width, height * 0.52);
      art.fillStyle(Palette.snow, 1).fillEllipse(x + width * 0.35, y + height * 0.48, width * 0.55, 110);
      art.fillStyle(0xf2d9a0, 1).fillEllipse(x + width - 110, y + height * 0.47, 250, 290);
      art.fillStyle(Palette.skyHigh, 0.72).fillRect(x + width - 90, y + 60, 90, height - 130);
      group.add([art, land]);
      return land;
    }

    group.add([this.add.rectangle(P.left, P.top, P.right - P.left, P.bottom - P.top, Palette.cream).setOrigin(0), land]);
    // The land beyond the open part: the soft backdrop of the painted world where it goes on, pale, for "more land, not yet".
    if (this.textures.exists(WORLD_BACKDROP.texture)) {
      const a = paintingToMap({ x: PAINTED_BOUNDS.x, y: PAINTED_BOUNDS.y }, this.stops[0]);
      const b = paintingToMap({ x: PAINTED_BOUNDS.x + PAINTED_BOUNDS.width, y: PAINTED_BOUNDS.y + PAINTED_BOUNDS.height }, this.stops[0]);
      land.add(this.add.image(a.x, a.y, WORLD_BACKDROP.texture).setOrigin(0).setDisplaySize(b.x - a.x, b.y - a.y).setAlpha(LAND_BEYOND));
    }
    const T = SLIDE.tile;
    const at = (b: TileBlock): { x: number; y: number; w: number; h: number } => ({
      x: W.x + (b.cols[0] - block.cols[0]) * T.x,
      y: W.y + (b.rows[0] - block.rows[0]) * T.y,
      w: (b.cols[1] - b.cols[0] + 1) * T.x,
      h: (b.rows[1] - b.rows[0] + 1) * T.y,
    });
    const all = at(block);
    // Under the sheets while they load.
    land.add(this.add.rectangle(all.x, all.y, all.w, all.h, 0xdbe6d5).setOrigin(0));

    const place = (sheet: MapSheet, fadeIn: boolean): void => {
      if (!this.textures.exists(sheet.texture) || !land.scene) return;
      const r = at(sheet);
      const img = this.add.image(r.x, r.y, sheet.texture).setOrigin(0).setDisplaySize(r.w + 0.6, r.h + 0.6);
      land.add(img);
      if (fadeIn) {
        img.setAlpha(0);
        this.tweens.add({ targets: img, alpha: 1, duration: 180, ease: 'Sine.easeOut' });
      }
    };
    // What the child sees is asked for now, the land beside it once the sheet stands still.
    const seen = (s: MapSheet): boolean => s.cols[0] <= start.cols[1] && s.cols[1] >= start.cols[0] && s.rows[0] <= start.rows[1] && s.rows[1] >= start.rows[0];
    const coming = new Map<string, () => void>();
    const ask = (sheet: MapSheet): void => {
      coming.set(sheet.texture, () => place(sheet, true));
      this.load.image(sheet.texture, LANTERN_ASSET_ROOT + sheet.file);
    };
    const missing: MapSheet[] = [];
    for (const sheet of mapSheets(block)) {
      if (this.textures.exists(sheet.texture)) place(sheet, false);
      else if (seen(sheet)) ask(sheet);
      else missing.push(sheet);
    }
    if (this.stops.length > 1 && !this.textures.exists(MAP_ARROW_ART.key)) {
      coming.set(MAP_ARROW_ART.key, () => {
        if (this.pinBadge?.active) this.pinLantern ??= hangLantern(this, this.pinBadge, MAP_LANTERN.pin.height);
        this.slider?.redraw();
      });
      this.load.spritesheet(MAP_ARROW_ART.key, LANTERN_ASSET_ROOT + MAP_ARROW_ART.file, MAP_ARROW_ART.frame);
    }
    if (coming.size || missing.length) {
      const onFile = (key: string): void => {
        const show = coming.get(key);
        coming.delete(key);
        // Never in the middle of a slide: it waits for the land to stand still.
        if (show && this.slider?.moving) this.atRest.push(show);
        else show?.();
      };
      this.events.once(SHEET_OPEN, () => {
        missing.forEach(ask);
        this.load.start();
      });
      this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onFile);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onFile));
      this.load.start();
    }
    return land;
  }

  /** The pins of a stop, settled round its arrows and (on today's place) the lantern. */
  private pinsOn(stop: MapStop): Readonly<Record<string, Pt>> {
    if (this.stops === MAP_STOPS && this.stops.length === 1) return SIGN_PINS;
    this.settled ??= allPins(this.stops, { lantern: this.todays?.id });
    return this.settled[stop.id]!;
  }

  /** Something that stands on the land at `at(stop)`: made where it stands on the stop shown, or (`from`) on any. */
  private addMark(id: string, at: (stop: MapStop) => Pt | null, from: Pt, foot: number, objs: Mark['parts'][number]['obj'][]): void {
    const mark: Mark = {
      id,
      at,
      foot,
      pos: from,
      on: true,
      parts: objs.map((obj) => ({ obj, dx: obj.x - from.x, dy: obj.y - from.y })),
      put: (p, alpha) => {
        mark.pos = p;
        for (const { obj, dx, dy } of mark.parts) {
          obj.setPosition(p.x + dx, p.y + dy);
          if (obj instanceof Phaser.GameObjects.Container) obj.setAlpha(alpha);
        }
      },
      show: (on) => {
        mark.on = on;
        for (const { obj } of mark.parts) {
          obj.setVisible(on);
          if (obj.input) obj.input.enabled = on;
        }
      },
    };
    this.marks.push(mark);
  }

  /** The arrows and the drag that take the map from stop to stop. */
  private addSlider(start: MapStop, childAt: Pt, land: Phaser.GameObjects.Container, clip: Phaser.Display.Masks.GeometryMask): void {
    const over = this.add.container(0, 0).setName('map-over');
    this.sheet!.add(over);
    const close = MAP_SHEET.close[this.hand()];
    const r = MAP_SHEET.close.size / 2;
    this.slider = new MapSlider(this, {
      stops: this.stops,
      start,
      marks: this.marks,
      layer: this.markLayer!,
      land,
      over,
      clip,
      todaysSide: (stop) => (this.todays ? sideTowards(stop, this.todays.sign) : null),
      childSide: (stop) => (this.guideAt ? childSide(stop, childAt, this.stops, this.guideAt) : sideTowards(stop, childAt)),
      face: (r) => this.add.image(0, 3, Tex.Guide).setScale((0.3 * guideScale(this) * r * 2) / MAP_SHEET.here.size),
      still: () => this.still(),
      free: () => !this.card && !this.closing,
      sheetY: () => this.sheet?.y ?? 0,
      closeBox: () => ({ left: close.x - r, right: close.x + r, top: close.y - r, bottom: close.y + r }),
      dropPresses: () => this.dropPresses(true),
      onTap: (target, act, look) => this.onTap(target, act, { look }),
      glide: (...a) => this.glide(...a),
      sound: () => services(this).sound.play(Tones.tap),
      hold: (on) => void (on ? this.bob?.pause() : this.bob?.resume()),
      pinLantern: () => this.pinLantern,
      rested: () => {
        for (const run of this.atRest.splice(0)) run();
        this.showMarksAbove(Number.POSITIVE_INFINITY);
        this.tellPins();
      },
      open: (id, at) => {
        if (this.closing || this.card) return;
        if (this.pinsOn(this.slider!.stop)[id]) this.choose(id);
        else this.slider!.answer(at);
      },
    });
    this.tellPins();
  }

  /** Where each pin is, for the tests and the tools that go somewhere from the map. */
  private tellPins(): void {
    const pins = this.marks.filter((m) => m.on && this.pins.some((p) => p.id === m.id));
    markState('mapPins', pins.map((m) => `${m.id}:${m.pos.x},${m.pos.y}`).join(' '));
  }

  /** A pin's signpost picture (or, for a place's id in the classic look, the place's own) fitted into a disc of radius `inner` at (x, y). */
  private signPicture(id: string, x: number, y: number, inner: number): Phaser.GameObjects.GameObject[] {
    const spot = findSpot(id);
    const key = spot ? signKey(spot.id) : '';
    if (key && this.textures.exists(key)) {
      const img = this.add.image(x, y, key);
      img.setScale(Math.min((inner * 1.62) / img.width, (inner * 1.78) / img.height));
      markState('mapPictures', 'signs');
      return [img];
    }
    const place = findPlace(id);
    if (place) {
      markState('mapPictures', 'stickers');
      return addPlacePicture(this, place, { x, y }, inner);
    }
    return [];
  }

  /** How many stars have been earned behind a pin: in its sign's rooms, by an open-air sign in the games that stand beside it, or in the whole place (the Dress-Up House: its own world's). Each star is counted at one pin (ow-14). */
  private earned(pin: MapPin): number {
    const { progress } = services(this);
    if (pin.spot && !pin.spot.room) return signStars(pin.spot, progress, services(this).visitor());
    const place = findPlace(pin.worldId);
    return Math.min(progress.starsIn(pin.worldId), place ? starTotal(place) : Number.POSITIVE_INFINITY);
  }

  /**
   * One pin: a white disc with the signpost, a thin ring of the
   * place's colour, its name on a cream plate under it and its stars chip on
   * its shoulder. Returns `id=stars` for data-map-chips ('' with no chip).
   */
  private addPin(place: MapPin, here: boolean): string {
    const { sound } = services(this);
    const { id } = place;
    const stand = (stop: MapStop): Pt | null => (place.spot ? (this.pinsOn(stop)[id] ?? null) : MAP_PINS[id as MapPinId]);
    const at = this.stops.map(stand).find((p) => p !== null)!;
    const def = findPlace(place.worldId);
    const r = MAP_SHEET.pin;
    const open = def ? isOpen(def) : true;
    const color = def?.color ?? Palette.wood;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const back = this.add.graphics();
    back.fillStyle(Palette.ink, 0.25).fillEllipse(0, r + 4, r * 1.5, 16);
    back.fillStyle(Palette.white, open ? 1 : 0.7).fillCircle(0, 0, r);
    back.lineStyle(5, color, open ? 1 : 0.5).strokeCircle(0, 0, r - 3);
    parts.push(back);
    if (open) parts.push(...this.signPicture(id, 0, 0, r - MAP_SHEET.pictureInset));
    else parts.push(this.add.image(0, 6, Tex.DoorClosed).setScale(0.32).setAlpha(0.8));

    // The name plate: for grown-ups, and for a child who can't hear the name said.
    const C = MAP_SHEET.caption;
    const name = this.add
      .text(0, 0, place.caption, { fontFamily: FONT, fontSize: `${C.font}px`, fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5);
    const plateW = name.width + C.pad * 2;
    const plateY = r + C.gap + C.height / 2;
    name.setY(plateY);
    const plate = this.add.graphics();
    plate.fillStyle(Palette.woodDark, 0.3).fillRoundedRect(-plateW / 2, plateY - C.height / 2 + 3, plateW, C.height, C.height / 2);
    plate.fillStyle(Palette.cream, 1).fillRoundedRect(-plateW / 2, plateY - C.height / 2, plateW, C.height, C.height / 2);
    plate.lineStyle(2, Palette.wood, 1).strokeRoundedRect(-plateW / 2, plateY - C.height / 2, plateW, C.height, C.height / 2);
    parts.push(plate, name.setName(`map-caption-${id}`));

    // Stars given here: a star and a number (never a fraction), once there is one.
    const stars = open ? this.earned(place) : 0;
    if (stars > 0) parts.push(this.starChip(stars, MAP_SHEET.chip.dx, MAP_SHEET.chip.dy).setName(`map-stars-${id}`));

    const todays = !!this.todays && this.todays.id === id;
    if (todays) {
      const badge = todaysLantern(this, { x: MAP_LANTERN.pin.dx, y: MAP_LANTERN.pin.dy }, MAP_LANTERN.pin.r, MAP_LANTERN.pin.height);
      this.pinLantern = badge.lantern;
      this.pinBadge = badge.all;
      parts.push(badge.all);
    }

    const pin = this.add
      .container(at.x, at.y, parts)
      .setSize(r * 2, r * 2)
      .setName(`map-${id}`)
      .setInteractive({ useHandCursor: true });
    this.markLayer!.add(pin);
    // The plate is part of the pin: a tap on the name opens the place too.
    const plateHit = this.add.zone(at.x, at.y + plateY, Math.max(plateW, 64), C.height + 12).setInteractive({ useHandCursor: true });
    this.markLayer!.add(plateHit);
    const act = (tap: Pt) => {
      if (this.card) return;
      if (this.slider?.guarded(tap)) return this.slider.answer(tap);
      sound.play(Tones.tap);
      this.choose(id);
    };
    // Pressed while the land moved: the pin has gone from under the finger, and it is still the pin the child chose.
    const slid = (tap: Pt): void => {
      sound.play(Tones.tap);
      this.slider!.keep(id, tap);
    };
    const look = (on: boolean): void => {
      if (!pin.active) return;
      this.tweens.killTweensOf(pin);
      if (this.still()) pin.setAlpha(on ? 0.85 : 1);
      else this.tweens.add({ targets: pin, scale: on ? 0.95 : 1, duration: 70, ease: 'Sine.easeOut' });
    };
    this.onTap(pin, act, { look, slid });
    this.onTap(plateHit, act, { look, slid });
    // Where the map slides: today's place first, then as the land lies, from left to right.
    const order = this.stops.length > 1 && place.spot && !todays ? FOCUS.sheet + 1 + (place.spot.sign.x + 20_000) / 100_000 : FOCUS.sheet;
    mirror(this, pin, { label: todays ? `${place.caption}, today's place` : place.caption, order, when: () => !this.slider?.moving });

    const objs: Mark['parts'][number]['obj'][] = [pin, plateHit];
    if (here) {
      const medal = this.hereMedallion(at.x - r + 6, at.y - r + 6 + (todays ? 54 : 0), 0.8);
      medal.setName('map-guide-here');
      objs.push(medal);
    }
    this.addMark(id, stand, at, mapPinBottom(at) - at.y, objs);
    return stars > 0 ? `${id}=${stars}` : '';
  }

  /** A place a child has chosen on the map: its card, or for one that is not open yet the walk to it. */
  private choose(id: string): void {
    const pin = this.pins.find((p) => p.id === id);
    const def = pin && findPlace(pin.worldId);
    if (!def || isOpen(def)) this.openCard(id);
    else this.go(id);
  }

  /** A cream pill with a star and a count, its middle at (x, y). */
  private starChip(n: number, x: number, y: number): Phaser.GameObjects.Container {
    const C = MAP_SHEET.chip;
    const count = this.add.text(0, 1, String(n), { fontFamily: FONT, fontSize: `${C.font}px`, fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0, 0.5);
    const w = 8 + C.star + 4 + count.width + 10;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.28).fillRoundedRect(-w / 2, -C.height / 2 + 3, w, C.height, C.height / 2);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(-w / 2, -C.height / 2, w, C.height, C.height / 2);
    g.lineStyle(2, Palette.goldDark, 1).strokeRoundedRect(-w / 2, -C.height / 2, w, C.height, C.height / 2);
    const star = this.add.image(-w / 2 + 8 + C.star / 2, 0, HudTex.Star);
    star.setScale(C.star / Math.max(star.width, star.height));
    count.setX(-w / 2 + 8 + C.star + 4);
    return this.add.container(x, y, [g, star, count]);
  }

  /** The guide's round medallion (a gold ring on cream), bobbing gently; still under reduced motion. */
  private hereMedallion(x: number, y: number, scale = 1): Phaser.GameObjects.Container {
    const size = MAP_SHEET.here.size * scale;
    const r = size / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.gold, 0.35).fillCircle(0, 0, r + 8);
    g.fillStyle(Palette.cream, 1).fillCircle(0, 0, r);
    g.lineStyle(5, Palette.gold, 1).strokeCircle(0, 0, r - 2);
    const guide = this.add.image(0, 4, Tex.Guide).setScale(0.3 * scale * guideScale(this));
    // It bobs in a holder of its own, which the land carries along.
    const bob = this.add.container(0, 0, [g, guide]);
    const medal = this.add.container(x, y, [bob]);
    this.markLayer!.add(medal);
    if (!this.still()) this.bob = this.tweens.add({ targets: bob, y: -7, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return medal;
  }

  /** "You are here" on the home map: the guide's medallion where the child stands, or just beside the pin of the sign it stands at. */
  private addGuideMarker(pt: Pt): void {
    // Beside a pin rather than on its picture: the picture is how a child knows the place.
    const spots = (this.guideAt = guideSpots(pt, this.stops, (stop) => this.pinsOn(stop)));
    const { x: mx, y: my } = [...spots.values()][0]!;
    const medal = this.hereMedallion(mx, my).setName('map-guide-here');
    // Under the pins: where the signs stand close together a name lies over its edge, never it over a name.
    const first = this.pins[0] && (this.markLayer!.getByName(`map-${this.pins[0].id}`) as Phaser.GameObjects.GameObject | null);
    if (first) this.markLayer!.moveBelow(medal, first);
    this.addMark('guide', (stop) => spots.get(stop.id) ?? null, { x: mx, y: my }, MAP_SHEET.here.size / 2 + 8, [medal]);
    markState('mapHere', `${Math.round(mx)},${Math.round(my)}`);
  }

  private addGlobe(): void {
    const { x: gx, y: gy, r: gr } = GEO.open;
    const halo = this.add.graphics();
    halo.fillStyle(Palette.cream, 0.92).fillCircle(gx, gy, gr + 6);
    const globe = this.add.circle(gx, gy, gr, Palette.skyHigh).setStrokeStyle(4, Palette.ink).setName('map-world').setInteractive({ useHandCursor: true });
    const land = this.add.graphics().setName('map-world-land');
    land.fillStyle(Palette.grass, 1);
    land.fillEllipse(gx - 11, gy - 8, 18, 22);
    land.fillEllipse(gx + 11, gy - 6, 20, 16);
    land.fillEllipse(gx + 6, gy + 12, 16, 14);
    land.fillEllipse(gx - 8, gy + 12, 12, 10);
    land.lineStyle(2, Palette.ink, 0.45);
    land.lineBetween(gx - gr + 4, gy, gx + gr - 4, gy);
    land.strokeEllipse(gx, gy, gr * 0.95, gr * 1.9);
    this.sheet!.add([halo, globe, land]);
    this.onTap(globe, () => {
      if (this.scene.isActive(SceneKey.Geo) || this.card) return;
      this.scene.launch(SceneKey.Geo);
      this.scene.bringToTop(SceneKey.Ui);
    });
    mirror(this, globe, { label: 'The world', order: FOCUS.sheetTray, when: () => !this.card });
  }

  /** The cream "put it away" chevron on the lower corner of the child's hand side: it puts the place card away, then the map. */
  private addClose(): void {
    const at = MAP_SHEET.close[this.hand()];
    const r = MAP_SHEET.close.size / 2;
    const disc = this.add.graphics();
    disc.fillStyle(Palette.woodDark, 0.3).fillCircle(0, 5, r);
    disc.fillStyle(Palette.cream, 1).fillCircle(0, 0, r);
    disc.lineStyle(6, Palette.wood, 1).strokeCircle(0, 0, r - 3);
    disc.lineStyle(9, Palette.woodDark, 1).beginPath();
    disc.moveTo(-17, -6).lineTo(0, 11).lineTo(17, -6).strokePath();
    const btn = this.add.container(at.x, at.y, [disc]).setSize(MAP_SHEET.close.size, MAP_SHEET.close.size).setName('map-close').setDepth(300).setInteractive({ useHandCursor: true });
    this.sheet!.add(btn);
    this.onTap(btn, () => {
      if (this.card) {
        services(this).sound.play(Tones.tap);
        this.closeCard();
      } else this.close();
    }, { wayOut: true });
    mirror(this, btn, { label: 'Back to play', order: FOCUS.back });
  }

  /**
   * The place card: rises from the bottom of the map. The room's picture with
   * the place's sign, name and skill on the left and one green "go there"
   * button under it; the rooms as picture tabs across the top right; the open
   * room's games as tiles in two columns. A tap on the map still showing
   * above it puts it away.
   */
  private openCard(pinId: string, zoneId?: string): void {
    const { lines } = services(this);
    const pin = this.pins.find((p) => p.id === pinId);
    if (!pin) return;
    const { zones, doors } = pin;
    const world: WorldDef | undefined = findWorld(pin.worldId);
    const zone = zones.find((z) => z.id === (zoneId ?? pin.room)) ?? zones[0];
    if (!doors && (!world || !zone)) return;
    const isHouse = pin.worldId === 'house';
    const room = zone?.id ?? pin.room;
    const fresh = !this.card;
    this.slider?.settle();
    this.closeCard(true);

    // Only what a child finds in the room: a game that lives at a door on the map is on that sign's card, and on no other (ow-14).
    const who = services(this).visitor();
    const games: readonly MapGame[] = doors ?? (isHouse || !world || !zone ? [] : roomGames(world.id, zone, who).map((game) => ({ world, game })));
    // The room's studios, from the one list of them: only where their signs stand (the painted look's places).
    const studios = (this.scene.get(SceneKey.World) as MapWorld | undefined)?.opensStudios ? studiosOf(pin.worldId, room).slice(0, PLACE_CARD.studio.max) : [];
    const L = placeCardLayout(this.hand(), isHouse ? 1 : Math.max(1, zones.length), isHouse ? 1 : games.length, studios.length);
    const card = (this.card = this.add.container(0, 0).setName('map-card').setDepth(100));
    this.showMarksAbove(L.card.top);
    this.sheet!.addAt(card, this.sheet!.list.length - 1); // under the chevron
    const accent = findPlace(pin.worldId)?.color ?? Palette.wood;
    const radius = MAP_SHEET.sheet.radius - MAP_SHEET.sheet.rim;

    // The map above the card: a tap there puts the card away.
    const P = MAP_SHEET.paper;
    const strip = this.add.zone((P.left + P.right) / 2, (P.top + L.card.top) / 2, P.right - P.left, L.card.top - P.top).setInteractive().setName('map-card-away');
    this.onTap(strip, () => {
      services(this).sound.play(Tones.tap);
      this.closeCard();
    });
    card.add(strip);

    // The card: a wooden lip and cream paper, rounded at the top.
    const bg = this.add.graphics();
    bg.fillStyle(Palette.woodDark, 0.25).fillRoundedRect(L.card.left, L.card.top - 10, L.card.right - L.card.left, L.card.bottom - L.card.top + 10, { tl: 28, tr: 28, bl: radius, br: radius });
    bg.fillStyle(Palette.wood, 1).fillRoundedRect(L.card.left, L.card.top - 6, L.card.right - L.card.left, L.card.bottom - L.card.top + 6, { tl: 28, tr: 28, bl: radius, br: radius });
    bg.fillStyle(Palette.cream, 1).fillRoundedRect(L.card.left, L.card.top, L.card.right - L.card.left, L.card.bottom - L.card.top, { tl: 24, tr: 24, bl: radius, br: radius });
    card.add(bg);
    card.add(this.add.zone(boxMiddle(L.card).x, boxMiddle(L.card).y, L.card.right - L.card.left, L.card.bottom - L.card.top).setInteractive());

    this.addCardPanel(card, pin, room, accent, L);
    studios.forEach((studio, i) => this.addStudioTile(card, studio, L.studios[i]!));
    if (!isHouse && world && zones.length > 1) zones.forEach((z, i) => this.addRoomTab(card, pin, world, z.id, roomGames(world.id, z, who), z.id === room, L.rooms[i]!, accent));
    if (isHouse) this.addHouseTile(card, L.tiles[0]!.tile);
    else games.forEach((g, i) => this.addTile(card, g, L.tiles[i]!, doors !== undefined));

    // Rise from the bottom (the first time), or just show under reduced motion or when switching rooms.
    if (fresh && !this.still()) {
      const from = P.bottom - L.card.top;
      const move = (y: number) => {
        card.setY(y);
        for (const m of this.cardMasks) m.setY(y);
      };
      markState('mapCardSheet', 'opening');
      this.glide(
        from,
        320,
        1.05,
        (y) => {
          if (this.card === card) move(y);
        },
        () => {
          if (this.card === card) markState('mapCardSheet', 'open');
        },
      );
    } else markState('mapCardSheet', 'open');
    if (fresh) {
      const said = this.cardLine(pin);
      if (lines.has(said)) lines.say(said);
    }
    markState('mapRooms', `${pin.id}:${room}`);
    markState('mapCard', pin.id);
    markState('mapRoomCount', isHouse ? 1 : Math.max(1, zones.length));
    markState('mapTiles', isHouse ? 'house' : games.map((g) => g.game.id).join(' '));
    // Where each studio's tile is (its middle), for the tests: a press there goes to the studio.
    markState('mapStudios', studios.map((s, i) => `${s.id}@${Math.round(boxMiddle(L.studios[i]!).x)},${Math.round(boxMiddle(L.studios[i]!).y)}`).join(' ') || 'none');
  }

  /** What the guide says with a pin's card: "go in?" for a place, and for an open-air sign what there is to play there. */
  private cardLine(pin: MapPin): string {
    return pin.doors ? `lantern.here.${pin.id}` : `lantern.ask.${pin.id}`;
  }

  /** The card's left panel: the room's picture, the place's sign, name and skill, and the green go button. */
  private addCardPanel(card: Phaser.GameObjects.Container, pin: MapPin, zoneId: string, accent: number, L: ReturnType<typeof placeCardLayout>): void {
    const { nav, sound, lines } = services(this);
    const B = L.panel;
    const w = B.right - B.left;
    const h = B.bottom - B.top;
    const art = this.add.container(0, 0).setName(`map-card-picture-${pin.worldId}-${zoneId}`);
    art.setMask(this.mask((g) => g.fillRoundedRect(B.left, B.top, w, h, 22), true));
    const fallback = this.add.graphics();
    art.add(fallback);
    card.add(art);

    // The room's own painting (one picture, loaded when first asked for; the map's world tile for an outdoor place or sign).
    const painted = paintedPlace(pin.worldId, zoneId);
    const doors = pin.spot?.doors && signDoors(pin.spot);
    const outdoors = pin.spot && doors ? tileAt(pin.spot.sign) : undefined;
    const cell = outdoors ? ([outdoors.col, outdoors.row] as const) : OUTDOOR_PREVIEW_TILE[pin.worldId];
    let key: string | null = null;
    let file: string | null = null;
    if (painted) {
      key = painted.texture;
      file = painted.file;
    } else if (cell) {
      const tile = findTile(cell[0], cell[1]);
      if (tile) {
        key = tile.texture;
        file = tile.file;
      }
    }
    // Until the picture is there: a room for a room, and plain warm ground for a place outdoors.
    if (cell && !painted) fallback.fillStyle(0xe6cf9f, 1).fillRect(B.left, B.top, w, h);
    else this.drawCozyFallbackInterior(fallback, B.left, B.top, w, h, accent);
    const show = (k: string, fadeIn: boolean): void => {
      if (!art.scene || !this.textures.exists(k)) return;
      const img = this.add.image(B.left + w / 2, B.top + h / 2, k);
      img.setScale(Math.max(w / Math.max(1, img.width), h / Math.max(1, img.height)));
      // An open-air sign shows the part of its tile where its games stand.
      if (doors && outdoors) {
        const mid = doors.reduce((sum, d) => sum + d.door.thing.x, 0) / doors.length / HOME_MAP.image.width - outdoors.col;
        const spare = Math.max(0, (img.displayWidth - w) / 2);
        img.x += Phaser.Math.Clamp((0.5 - mid) * img.displayWidth, -spare, spare);
      }
      art.add(img);
      if (fadeIn && !this.still()) {
        img.setAlpha(0);
        this.tweens.add({ targets: img, alpha: 1, duration: 200, ease: 'Sine.easeOut' });
      }
    };
    if (key && file) {
      const peek = this.textures.exists(key) ? key : `map-peek:${key}`;
      if (this.textures.exists(peek)) show(peek, false);
      else {
        const onLoaded = (loaded: string): void => {
          if (loaded !== peek) return;
          this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onLoaded);
          show(peek, true);
        };
        this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onLoaded);
        this.cardCleanups.push(() => this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onLoaded));
        if (!this.load.list.entries.some((f) => f.key === peek)) {
          this.load.image(peek, LANTERN_ASSET_ROOT + file);
          this.load.start();
        }
      }
    }

    // A wooden rim round the picture.
    const rim = this.add.graphics();
    rim.lineStyle(5, Palette.wood, 1).strokeRoundedRect(B.left, B.top, w, h, 22);
    card.add(rim);

    // The sign, its name and what it teaches on a cream band across the picture's top.
    const bandH = PLACE_CARD.band.height;
    const inset = PLACE_CARD.band.inset;
    const band = this.add.graphics();
    band.fillStyle(Palette.cream, 0.94).fillRoundedRect(B.left + inset, B.top + inset, w - inset * 2, bandH, 18);
    card.add(band);
    const S = 84;
    const signAt = { x: B.left + 10 + S / 2, y: B.top + inset + bandH / 2 };
    const sign = this.signPicture(pin.id, signAt.x, signAt.y, S / 2);
    card.add(sign);
    // The sign answers a tap with the place's name, as its pin did (it looked tappable and did nothing, t-017).
    const signHit = this.add.zone(signAt.x, signAt.y, S + 16, bandH).setName(`map-card-sign-${pin.id}`).setInteractive({ useHandCursor: true });
    this.onTap(signHit, () => {
      const pic = sign.find((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image);
      tapNudge(this, pic ?? signHit, signHit.name);
      const said = this.cardLine(pin);
      if (lines.has(said)) lines.say(said);
    });
    card.add(signHit);
    const textX = B.left + 18 + S;
    const textW = B.right - 14 - textX;
    const name = this.add
      .text(textX, B.top + inset + bandH / 2 - 2, pin.caption, { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: PaletteHex.ink, wordWrap: { width: textW, useAdvancedWrap: true }, lineSpacing: -4 })
      .setOrigin(0, 1)
      .setName('map-card-name');
    const skill = this.add
      .text(textX, B.top + inset + bandH / 2 + 2, pin.skill, { fontFamily: FONT, fontSize: '18px', color: '#5f5247', wordWrap: { width: textW, useAdvancedWrap: true }, lineSpacing: -4 })
      .setOrigin(0, 0)
      .setName('map-card-skill');
    card.add([name, skill]);

    // One green "go there" button, the same round play button a sign's card has: walk to the place on the
    // home map, or go straight into the open room.
    const G = L.go;
    const size = G.right - G.left;
    const m = boxMiddle(G);
    const btn = this.add.graphics().setName(`map-card-go-picture-${pin.id}`);
    drawGoButton(btn, m.x, m.y, size / 2);
    card.add(btn);
    const inHub = nav.place.scene === SceneKey.Hub;
    const hit = this.add.zone(m.x, m.y, size, size).setName(`map-card-go-${pin.id}`).setInteractive({ useHandCursor: true });
    this.onTap(hit, () => {
      sound.play(Tones.tap);
      if (pin.doors || (inHub && zoneId === pin.room && pin.worldId !== 'house')) this.go(pin.id);
      else this.goZone(pin.worldId, zoneId);
    });
    card.add(hit);
    mirror(this, hit, { label: `Go to ${pin.caption}`, order: FOCUS.sheet + 5 });
    const spot = `${Math.round(m.x)},${Math.round(m.y)}`;
    markState('mapPeekVisit', spot);
    markState('mapPeekGo', spot);
  }

  /**
   * A studio of the room (src/core/lantern/studioList.ts), on the room's picture: a white tile with the
   * very sign the studio has in the room and a game tile's green play mark, no words. A tap closes the
   * map, goes to the room and opens the studio (triage t-110: its sign in the room was the only way in,
   * and nothing on the map said it was there).
   */
  private addStudioTile(card: Phaser.GameObjects.Container, studio: StudioDef, b: Box): void {
    const look = STUDIO_SIGNS[studio.id];
    if (!look) return;
    const { sound } = services(this);
    const m = boxMiddle(b);
    const size = b.right - b.left;
    const pad = 4;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.25).fillRoundedRect(b.left + pad, b.top + pad + 4, size - pad * 2, size - pad * 2, 22);
    g.fillStyle(Palette.white, 1).fillRoundedRect(b.left + pad, b.top + pad, size - pad * 2, size - pad * 2, 22);
    g.lineStyle(4, Palette.potato, 1).strokeRoundedRect(b.left + pad, b.top + pad, size - pad * 2, size - pad * 2, 22);
    card.add(g);
    const img = this.add.image(m.x, m.y, studioSignTexture(this, look)).setName(`map-studio-picture-${studio.id}`);
    const room = size - pad * 2 - 16;
    img.setScale(Math.min(room / img.width, room / img.height));
    card.add(img);
    // The play mark on the lower right, as on a game's tile: the whole tile plays.
    const mark = this.add.graphics();
    const mx = b.right - pad - 20;
    const my = b.bottom - pad - 22;
    mark.fillStyle(Palette.leafDark, 1).fillCircle(mx, my + 2, 17);
    mark.fillStyle(Palette.leaf, 1).fillCircle(mx, my, 17);
    mark.fillStyle(Palette.white, 1).fillTriangle(mx - 5, my - 8, mx - 5, my + 8, mx + 8, my);
    card.add(mark);
    const hit = this.add.zone(m.x, m.y, size, size).setName(`map-studio-${studio.id}`).setInteractive({ useHandCursor: true });
    this.onTap(hit, () => {
      sound.play(Tones.tap);
      this.goStudio(studio);
    });
    card.add(hit);
    mirror(this, hit, { label: studio.name, order: FOCUS.sheetBody });
  }

  /** A room's tab: the picture of its first game and the room's name; the open one is raised and ringed in gold. */
  private addRoomTab(card: Phaser.GameObjects.Container, pin: MapPin, world: WorldDef, zoneId: string, acts: readonly ActivitySpot[], open: boolean, b: Box, accent: number): void {
    const { sound } = services(this);
    const C = PLACE_CARD.room;
    const w = b.right - b.left;
    const h = b.bottom - b.top;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.2).fillRoundedRect(b.left, b.top + 4, w, h, 16);
    g.fillStyle(open ? Palette.white : Palette.potato, open ? 1 : 0.55).fillRoundedRect(b.left, b.top - (open ? 3 : 0), w, h, 16);
    g.lineStyle(open ? 5 : 2, open ? Palette.gold : accent, open ? 1 : 0.6).strokeRoundedRect(b.left, b.top - (open ? 3 : 0), w, h, 16);
    card.add(g);
    const first = acts[0];
    const art = first?.kind ? gameCard(first.kind, world.id).picture : first?.sticker;
    const tex = art ? STICKER_TEX[art] : undefined;
    const cx = (b.left + b.right) / 2;
    // A long name ("Gingerbread Lane") wraps to two lines at the same 18 px and the picture gets smaller, never the words.
    const label = this.add
      .text(cx, b.bottom - 4 - (open ? 3 : 0), roomTitle(world.id, zoneId), { fontFamily: FONT, fontSize: `${C.font}px`, fontStyle: 'bold', color: PaletteHex.ink, align: 'center', wordWrap: { width: w - 8, useAdvancedWrap: true }, lineSpacing: -4 })
      .setOrigin(0.5, 1);
    const pic = label.height > C.font * 1.7 ? C.pictureSmall : C.picture;
    let img: Phaser.GameObjects.Image | null = null;
    if (tex && this.textures.exists(tex)) {
      img = this.add.image(cx, b.top + 6 + pic / 2 - (open ? 3 : 0), tex);
      img.setScale(Math.min(pic / img.width, pic / img.height));
      card.add(img);
    }
    card.add(label);
    const hit = this.add.zone(cx, (b.top + b.bottom) / 2, w, Math.max(h, 64)).setName(`map-room-${world.id}-${zoneId}`).setInteractive({ useHandCursor: true });
    this.onTap(hit, () => {
      // The room already showing: its tab still answers (t-017).
      if (open) return tapNudge(this, img ?? label, hit.name);
      sound.play(Tones.tap);
      this.openCard(pin.id, zoneId);
    });
    card.add(hit);
    mirror(this, hit, { label: roomTitle(world.id, zoneId), order: FOCUS.sheet + 10, pressed: () => open });
  }

  /**
   * A game's tile: its own picture big on a cream disc (gold-ringed with a
   * star seal once earned, never a rating), a small green play mark, and its
   * name. The tile plays the game. Its hear-the-name button (a speech bubble
   * with sound waves, never the speaker) is a separate target beside it.
   * `door`: the game is played on the home map, by the sign this card is of, not in the room of its place.
   */
  private addTile(card: Phaser.GameObjects.Container, { world, game: spot }: MapGame, L: ReturnType<typeof placeCardLayout>['tiles'][number], door: boolean): void {
    const { progress, sound } = services(this);
    const T = PLACE_CARD.tile;
    const { tile, play, hear } = L;
    const earned = progress.isDone(world.id, spot.id);
    const info = spot.kind ? gameCard(spot.kind, world.id) : null;
    const label = info?.name ?? zoneLabel(spot.id);
    const art = info?.picture ?? spot.sticker;
    const w = tile.right - tile.left;
    const h = tile.bottom - tile.top;

    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.16).fillRoundedRect(tile.left, tile.top + 4, w, h, 20);
    g.fillStyle(Palette.white, 1).fillRoundedRect(tile.left, tile.top, w, h, 20);
    g.lineStyle(3, earned ? Palette.gold : Palette.potato, 1).strokeRoundedRect(tile.left, tile.top, w, h, 20);
    const px = tile.left + T.pad + T.picture / 2;
    const py = tile.top + h / 2;
    g.fillStyle(Palette.cream, 1).fillCircle(px, py, T.picture / 2);
    g.lineStyle(earned ? 5 : 3, earned ? Palette.gold : Palette.potato, 1).strokeCircle(px, py, T.picture / 2 - 2);
    card.add(g);
    const tex = STICKER_TEX[art];
    if (tex && this.textures.exists(tex)) {
      const img = this.add.image(px, py, tex);
      img.setScale(Math.min((T.picture - 18) / img.width, (T.picture - 18) / img.height));
      card.add(img);
    }
    // The play mark on the picture's lower right: the whole tile plays.
    const mark = this.add.graphics();
    const mx = px + T.picture / 2 - 10;
    const my = py + T.picture / 2 - 12;
    mark.fillStyle(Palette.leafDark, 1).fillCircle(mx, my + 2, 17);
    mark.fillStyle(Palette.leaf, 1).fillCircle(mx, my, 17);
    mark.fillStyle(Palette.white, 1).fillTriangle(mx - 5, my - 8, mx - 5, my + 8, mx + 8, my);
    card.add(mark);
    if (earned) {
      const seal = this.add.image(px + T.picture / 2 - 12, py - T.picture / 2 + 12, HudTex.Star).setName(`map-tile-done-${spot.id}`);
      seal.setScale(30 / Math.max(seal.width, seal.height));
      card.add(seal);
    }
    const textX = px + T.picture / 2 + 12;
    const name = this.add
      .text(textX, py, label, { fontFamily: FONT, fontSize: `${T.font}px`, fontStyle: 'bold', color: PaletteHex.ink, wordWrap: { width: play.right - textX - 6, useAdvancedWrap: true }, lineSpacing: -4 })
      .setOrigin(0, 0.5)
      .setName(`map-tile-name-${spot.id}`);
    card.add(name);

    const hit = this.add
      .zone((play.left + play.right) / 2, (play.top + play.bottom) / 2, play.right - play.left, play.bottom - play.top)
      .setName(`map-activity-${world.id}-${spot.id}`)
      .setInteractive({ useHandCursor: true });
    this.onTap(hit, () => {
      sound.play(Tones.tap);
      this.goActivity(world.id, spot.id, door || playedAtHome(world.id));
    });
    card.add(hit);
    mirror(this, hit, { label: earned ? `${label}, won` : label, order: FOCUS.sheetBody });

    if (info) this.addHear(card, hear, info.nameLine, label, `${world.id}/${spot.id}`);
  }

  /** The Dress-Up House has no games list: one big tile that goes in. */
  private addHouseTile(card: Phaser.GameObjects.Container, tile: Box): void {
    const { sound } = services(this);
    const w = tile.right - tile.left;
    const h = tile.bottom - tile.top;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.16).fillRoundedRect(tile.left, tile.top + 4, w, h, 20);
    g.fillStyle(Palette.white, 1).fillRoundedRect(tile.left, tile.top, w, h, 20);
    g.lineStyle(3, Palette.potato, 1).strokeRoundedRect(tile.left, tile.top, w, h, 20);
    card.add(g);
    card.add(this.signPicture('house', tile.left + 12 + 48, tile.top + h / 2, 44));
    card.add(this.add.text(tile.left + 120, tile.top + h / 2, 'Dress up', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0, 0.5));
    const hit = this.add.zone(tile.left + w / 2, tile.top + h / 2, w, h).setName('map-enter-house-wardrobe').setInteractive({ useHandCursor: true });
    this.onTap(hit, () => {
      sound.play(Tones.tap);
      this.goZone('house', 'main');
    });
    card.add(hit);
    mirror(this, hit, { label: 'Dress up', order: FOCUS.sheetBody });
  }

  /**
   * The hear-the-name button: a sky-blue disc with a speech bubble and sound
   * waves. A tap says the game's name and shows it as a caption over the
   * button while it speaks (and for a moment even when the sound is off, so a
   * child who can't hear still sees the words; slice 5 adds captions everywhere).
   */
  private addHear(card: Phaser.GameObjects.Container, b: Box, nameLine: string, name: string, key: string): void {
    const { lines } = services(this);
    const m = boxMiddle(b);
    const r = PLACE_CARD.hear.size / 2 - 4;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.2).fillCircle(0, 4, r);
    g.fillStyle(Palette.skyHigh, 1).fillCircle(0, 0, r);
    g.lineStyle(4, Palette.white, 1).strokeCircle(0, 0, r - 2);
    // A speech bubble with a tail...
    g.fillStyle(Palette.white, 1).fillRoundedRect(-19, -15, 38, 26, 10);
    g.fillTriangle(-10, 9, -2, 9, -14, 19);
    // ...and sound waves in it.
    g.fillStyle(Palette.ink, 1);
    for (const [dx, hh] of [[-10, 6], [-4, 12], [2, 16], [8, 10], [14, 4]] as const) g.fillRoundedRect(dx - 1.5, -2 - hh / 2, 3, hh, 1.5);
    const btn = this.add.container(m.x, m.y, [g]).setSize(PLACE_CARD.hear.size, PLACE_CARD.hear.size).setName(`map-hear-${key}`).setInteractive({ useHandCursor: true });
    card.add(btn);
    this.onTap(btn, () => {
      const spoke = lines.has(nameLine) ? lines.say(nameLine) : false;
      this.showCaption(card, m, name, btn, nameLine, spoke);
      markState('mapHeard', key);
    });
    mirror(this, btn, { label: 'Hear the name', order: FOCUS.sheetBody });
  }

  /** The words of a spoken name in a bubble over its hear button, until the line ends (at least a moment). */
  private showCaption(card: Phaser.GameObjects.Container, at: Pt, words: string, btn: Phaser.GameObjects.Container, lineId: string, spoke: boolean): void {
    this.hideCaption();
    const text = this.add.text(0, 0, words, { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: PaletteHex.ink, align: 'center', wordWrap: { width: 260 } }).setOrigin(0.5);
    const w = text.width + 32;
    const h = text.height + 18;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.25).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 16);
    g.fillStyle(Palette.white, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    g.lineStyle(3, Palette.skyHigh, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    g.fillStyle(Palette.white, 1).fillTriangle(w / 2 - 44, h / 2 - 1, w / 2 - 24, h / 2 - 1, w / 2 - 30, h / 2 + 14);
    const x = Phaser.Math.Clamp(at.x - w / 2 + 40, MAP_SHEET.paper.left + w / 2 + 8, MAP_SHEET.paper.right - w / 2 - 8);
    const bubble = this.add.container(x, at.y - PLACE_CARD.hear.size / 2 - h / 2 - 10, [g, text]).setName('map-caption').setDepth(250);
    card.add(bubble);
    this.caption = bubble;
    markState('mapCaption', words);
    // The button breathes while it speaks, so a child who can't hear still sees it is talking.
    if (!this.still()) thereAndBack(this, btn, { scale: 1.12 }, { duration: 260, repeat: -1, ease: 'Sine.easeInOut' });
    const shownAt = this.time.now;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      this.offSpeak?.();
      this.offSpeak = undefined;
      // Keep the words up at least 1.6 s, so they can be read.
      this.time.delayedCall(Math.max(0, 1600 - (this.time.now - shownAt)), () => {
        this.tweens.killTweensOf(btn);
        btn.setScale(1);
        if (this.caption === bubble) this.hideCaption();
      });
    };
    if (spoke) {
      this.offSpeak = services(this).lines.onSpeak((l, speaking) => {
        if (!speaking && l.id === lineId) end();
        else if (speaking && l.id !== lineId) end();
      });
      // A voice that never says it ended still lets the caption go.
      this.time.delayedCall(6000, end);
    } else end();
  }

  private hideCaption(): void {
    this.caption?.destroy();
    this.caption = undefined;
    markState('mapCaption', 'none');
  }

  /** Warm cozy cabin interior drawn beneath a loading room picture (or for rooms awaiting painted art). */
  private drawCozyFallbackInterior(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, accent: number): void {
    g.fillStyle(0xf3dfc1, 1).fillRect(x, y, w, h);
    g.fillStyle(0xd9b382, 1).fillRect(x, y + h * 0.62, w, h * 0.38);
    g.lineStyle(2, 0xb88b58, 0.45);
    for (let row = 1; row <= 4; row++) g.lineBetween(x, y + row * 24, x + w, y + row * 24);
    const wx = x + w * 0.5;
    const wy = y + h * 0.34;
    g.fillStyle(0x9bd0f5, 1).fillRoundedRect(wx - 58, wy - 44, 116, 78, { tl: 44, tr: 44, bl: 8, br: 8 });
    g.fillStyle(0xffffff, 0.9).fillEllipse(wx, wy + 24, 108, 22);
    g.lineStyle(4, Palette.wood, 0.9).strokeRoundedRect(wx - 58, wy - 44, 116, 78, { tl: 44, tr: 44, bl: 8, br: 8 });
    g.fillStyle(accent, 0.4).fillEllipse(wx, y + h * 0.74, Math.min(240, w - 20), 44);
  }

  /** Put the card away (back to the whole map). `quiet`: no state marks, for redraws and shutdown. */
  private closeCard(quiet = false): void {
    this.dropPresses(); // a palm that lay on the map before the card came or went taps nothing after
    this.hideCaption();
    this.offSpeak?.();
    this.offSpeak = undefined;
    for (const cleanup of this.cardCleanups) cleanup();
    this.cardCleanups = [];
    this.cardMasks = [];
    if (this.card) {
      this.card.destroy(true);
      this.card = undefined;
    }
    markState('mapCardSheet', 'closed');
    this.showMarksAbove(Number.POSITIVE_INFINITY);
    if (quiet) return;
    markState('mapRooms', '0');
    markState('mapCard', 'none');
    markState('mapStudios', 'none');
    markState('mapPeekGo', 'none');
    markState('mapPeekVisit', 'none');
  }

  /**
   * A tap is a press and a release of one finger on the same thing (`look`: how the thing shows it is pressed). Acting on the press alone
   * closed the map while the finger was still down, and the release then landed
   * on whatever was under it in the place behind. `act` is told where it ended and began, in design px.
   * Every finger has its own press, and a tap spends the others: what lies under a resting palm is not the child's choice.
   * `slid`: what a press that began while the land was moving does when it lifts (the thing is not under it any more).
   * `wayOut`: works while another finger holds the land too.
   * Of two fingers the one that came down last chose, whichever lifts first: an earlier press gives way to it. But
   * `under` (the ground, the shade round the sheet) is where a hand rests, so a press on a thing does not give way to that.
   * A later finger that only rests has chosen nothing either: then the tap that gave way counts after all (`giveWay`).
   */
  private onTap(target: Phaser.GameObjects.GameObject, act: (at: Pt, from: Pt) => void, { look, slid, wayOut, under }: Pick<Press, 'look' | 'slid' | 'wayOut' | 'under'> = {}): void {
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.slider?.dragged && !wayOut) return; // a finger has the land
      this.presses.set(pointer.id, { target, at: screenAt(pointer), look, slid: this.slider?.moving ? slid : undefined, wayOut, under, nth: ++this.pressCount, since: this.time.now });
      look?.(true);
    });
    if (look) target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => look(false));
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      const press = this.presses.get(pointer.id);
      if (press?.target !== target || press.slid) return; // the scene's own lift, right after this, ends it
      this.presses.delete(pointer.id);
      press.look?.(false);
      if (this.closing || pointer.wasCanceled) return;
      const at = screenAt(pointer);
      const tap = (): void => {
        this.dropPresses();
        act(at, press.at);
      };
      if (this.chosenAfter(press)) this.giveWay(press, at, tap);
      else tap();
    });
  }

  /** Whether a finger that came down after this press is on a thing, and so has the say. */
  private chosenAfter(press: Press): boolean {
    return [...this.presses.values()].some((p) => p.nth > press.nth && (press.under || !p.under));
  }

  /**
   * A tap while a later finger is down: that finger has the say. When it taps, slides off or drags the land, this tap
   * is spent (`dropPresses`; "Back to play" outlives a drag). When it is only a thumb lying there, the tap counts after
   * `RESTS_MS`. Only a short press on a thing counts so: one that lay there as long was the hand, and the later finger
   * is the child's. A short press on the ground, or a long one on a thing, gets a ring.
   */
  private giveWay(press: Press, at: Pt, tap: () => void): void {
    const rested = this.time.now - press.since >= RESTS_MS;
    if (press.under || rested) {
      if (!(press.under && rested)) this.slider?.answer(at);
      return;
    }
    if (this.yielded && this.yielded.press.nth > press.nth) return;
    this.yielded?.timer.remove();
    this.waitForLater(press, tap);
  }

  private waitForLater(press: Press, tap: () => void): void {
    const count = this.pressCount;
    const timer = this.time.delayedCall(RESTS_MS, () => {
      this.yielded = null;
      if (this.closing) return;
      // Another finger has come down since: it gets its time too.
      if (this.pressCount > count && this.chosenAfter(press)) this.waitForLater(press, tap);
      else tap();
    });
    this.yielded = { press, timer };
  }

  /** No finger that is down may still tap, but for one on "Back to play" when the land begins to move (`butWayOut`). */
  private dropPresses(butWayOut = false): void {
    if (this.yielded && !(butWayOut && this.yielded.press.wayOut && !this.yielded.press.under)) {
      this.yielded.timer.remove();
      this.yielded = null;
    }
    for (const [id, p] of this.presses) {
      if (butWayOut && p.wayOut && !p.under) continue;
      p.look?.(false);
      this.presses.delete(id);
    }
  }

  /** Close the map, then fast-hop to the place (hub) or jump there (anywhere else). */
  private go(id: string): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    if (inHub) {
      const overHub = this.paused.includes(SceneKey.Activity);
      this.close(!overHub, true);
      if (overHub) {
        this.scene.stop(SceneKey.Activity);
        this.scene.resume(SceneKey.Hub);
      }
      (this.scene.get(SceneKey.Hub) as MapHub).goToPlace(id);
      return;
    }
    const moved = nav.jumpTo(id);
    this.close(!moved, true);
  }

  /** Close the map and fast-hop to any tapped open point on the home map. */
  private hopToPoint(mapPt: Pt): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    const overHub = inHub && this.paused.includes(SceneKey.Activity);
    this.close(!overHub, true);
    if (overHub) {
      this.scene.stop(SceneKey.Activity);
      this.scene.resume(SceneKey.Hub);
    }
    if (inHub) (this.scene.get(SceneKey.Hub) as MapHub).hopToMapPoint?.(mapPt);
  }

  /** Close the map and go straight into a world's room (e.g. Reading Cabin, Block Bridge, Picture Pond). */
  private goZone(worldId: string, zoneId: string): void {
    const { nav } = services(this);
    if (worldId === 'house') {
      const moved = nav.enterWorld('house');
      this.close(!moved, true);
      return;
    }
    if (playedAtHome(worldId)) {
      this.go(worldId);
      return;
    }
    if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
    const moved = nav.enterZone(worldId, zoneId);
    this.close(!moved, true);
  }

  /** Close the map and open one game inside its room, or (`onMap`) over the home map where it stands. */
  private goActivity(worldId: string, activityId: string, onMap: boolean): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    if (onMap) {
      if (inHub) {
        const hub = this.scene.get(SceneKey.Hub) as MapHub | undefined;
        if (hub?.openHomeActivity) {
          const overHub = this.paused.includes(SceneKey.Activity);
          this.close(!overHub, true);
          if (overHub) {
            this.scene.stop(SceneKey.Activity);
            this.scene.resume(SceneKey.Hub);
          }
          if (hub.openHomeActivity(worldId, activityId)) return;
        }
        this.go(worldId);
        return;
      }
      if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
      const moved = nav.openHomeActivity(worldId, activityId);
      this.close(!moved, true);
      return;
    }
    if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
    const moved = nav.openActivity(worldId, activityId, true);
    this.close(!moved, true);
  }

  /** Close the map, go straight into the studio's room, and the room opens the studio as its sign would. */
  private goStudio(studio: StudioDef): void {
    const { nav } = services(this);
    const room = studioRoom(studio);
    if (!room) return;
    if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
    const moved = nav.openStudio(room.worldId, room.zoneId, studio.id);
    this.close(!moved, true);
  }

  /**
   * Show only the map's pins (with their plates and chips) and medallions that
   * end above `top`: an open card hides the ones it would cover or cut in half,
   * so only whole pins show over it. Infinity shows them all again.
   */
  private showMarksAbove(top: number): void {
    const shown: string[] = [];
    this.slider?.arrowsShown(top === Number.POSITIVE_INFINITY);
    for (const m of this.marks) {
      const whole = m.on && m.pos.y + m.foot <= top;
      for (const { obj } of m.parts) {
        if (!obj.active) continue;
        obj.setVisible(whole);
        if (obj.input) obj.input.enabled = whole;
      }
      if (whole) shown.push(m.id);
    }
    markState('mapPinsShown', shown.length ? shown.join(' ') : 'none');
  }

  /**
   * Put the map away. The paused scenes go on (unless a move took over), and
   * the sheet fades out (at once under reduced motion, or when going somewhere).
   */
  private close(resumePaused = true, now = false): void {
    if (this.closing && !now) return;
    this.closing = true;
    this.closeCard(true);
    if (this.scene.isActive(SceneKey.Geo) || this.scene.isPaused(SceneKey.Geo)) this.scene.stop(SceneKey.Geo);
    if (resumePaused) {
      for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    }
    this.paused = [];
    markState('map', '0');
    markState('mapRooms', '0');
    markState('mapCard', 'none');
    markState('mapStudios', 'none');
    if (now || this.still()) {
      this.scene.stop();
      return;
    }
    this.input.enabled = false;
    const cam = this.cameras.main;
    this.glide(1, 160, 0, (v) => cam.setAlpha(v), () => this.scene.stop(), 'Sine.easeIn');
  }

  /**
   * Run `move` from `from` down to 0 over `ms` (with a little overshoot for
   * slides), then call `done` once. The tween draws the motion; the scene clock
   * makes sure it lands. Returns what stops it where it is. Phaser's tweens time themselves with Date.now, so a
   * stalled or frozen page clock (a slow tablet waking up, a test's fixed
   * clock) could leave a sheet half-open forever without the backstop.
   */
  private glide(from: number, ms: number, overshoot: number, move: (v: number) => void, done: () => void, ease = 'Back.easeOut'): () => void {
    let finished = false;
    move(from);
    const tween = this.tweens.addCounter({
      from,
      to: 0,
      duration: ms,
      ease,
      easeParams: overshoot ? [overshoot] : undefined,
      onUpdate: (tw) => {
        if (!finished) move(tw.getValue() ?? 0);
      },
      onComplete: () => finish(),
    });
    const finish = (): void => {
      if (finished) return;
      finished = true;
      tween.stop();
      move(0);
      done();
    };
    const late = this.time.delayedCall(ms + 80, finish);
    return () => {
      finished = true;
      tween.stop();
      late.remove();
    };
  }
}
