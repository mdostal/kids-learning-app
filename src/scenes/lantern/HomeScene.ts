import { fitPattern } from './tailorArt';
import { miniature } from '../glasshouse/art';
import { DOM_COVER, isCovered } from '../../core/domCover';
import { reducedMotion } from '../../core/motion';
import { dayOf } from '../../core/progress';
import Phaser from 'phaser';
import { gameFamily } from '../../core/gameList';
import { gameName, line, lineGroup } from '../../content';
import { critterKey, gameSignKey, LANTERN_ASSET_ROOT, LANTERN_ASSETS, loadPaintedFile, signKey, SLED_BARE_KEY, treasureKey } from '../../core/lantern/assets';
import { besideFriends, buddyTarget, FRIEND_GREET_TONES, friendsAtHome, nearFriend, type FriendId } from '../../core/lantern/friends';
import { critterSpots, HUB_ID, Peekaboo, PEEKABOO_ID, type CritterSpot } from '../../core/activities/finds/everywhere';
import { clearOfSigns, critterStop, doorNode, exitDoor, findDoor, findSpot, gameNode, guideStill, HOME_DOORS, HOME_GAME_SIGN, HOME_GUIDE_SCALE, HOME_HOUSES, HOME_MAP, HOME_MAP_HEIGHT, HOME_PLAYS, HOME_SPOTS, HOME_START, livesAtDoor, nearestNode, nearestTrailPoint, placeCard, playedAtHome, restNode, SIGN_BUILDINGS, SPOT_CRITTERS, spotCritterNode, spotFor, spotNode, toScreen, TRAIL_NODES, trailNode, walkTo, walkToSpot, type HomeDoor, type HomeGame, type HomePlay, type HomeSpot, type OpenEdges, type Pt, type TrailNode } from '../../core/lantern/homeMap';
import { placeGames, signDoors, signSkill, signStars } from '../../core/lantern/signRooms';
import { EASEL_TILE } from '../../core/lantern/easel';
import { EaselPicture } from './easelPicture';
import { exitFromQuery, planExitMoment, shouldAutoArrive } from '../../core/lantern/exitMoments';
import { HUD_BOXES, paintedPlace } from '../../core/lantern/places';
import { ExitMomentView } from './exitMoment';
import { playEntranceMoment, type EntranceMomentHandle } from './entranceMoment';
import { snowfallAt } from '../../core/lantern/worldSnow';
import { FOOTPRINT_TIERS, onIce, placePrint, PRINT_STYLE, printShapeFor, printTextureKey, surfaceAt } from '../../core/lantern/footprints';
import { ensureFootprintTextures } from './footprintTextures';
import { inPlacedArea, MILL_WHEEL, pickPlaced, REGROW_MS, SLED, SLED_RIDE, TAP_MS, WORLD_THINGS, type ThingPart, type WorldThing } from '../../core/lantern/worldThings';
import { StoryStage } from "./storyStage";
import { mittenReplayDue, sewingOpen, heldProp, beatDone, MITTEN_STORY, nextBeat, propPlace, type BeatTrigger } from '../../core/lantern/stories';
import { TREASURE_SIZE, TREASURE_TOUCH, WORLD_TREASURES, type WorldTreasure } from '../../core/lantern/worldTreasures';
import { AMBIENT_CREATURES } from '../../core/lantern/ambientCreatures';
import { mendPatch, type PickMend } from '../../core/lantern/mendPatch';
import { storyPropArt } from '../storyArt';
import { watchFirstLoad } from '../firstLoad';
import { DPR, pointerTravel } from '../hiDpi';
import { findTile, HOME_TILE_ID, largeTile, MAP_OPENS, MAP_SHEET_TILES, PAINTED_BOUNDS, sharpLimit, tileAt, tilePlan, tileRect, tilesTouching, wantLargeTiles, WORLD_BACKDROP, WORLD_TILES, worldScreenBounds, type WorldTile } from '../../core/lantern/worldMap';
import { MAP_SHEET_PX, mapSheets, type MapSheet } from '../../core/lantern/mapStops';
import { CORE_BLOCK, inBlock, OPEN_BLOCK } from '../../core/lantern/tileBlocks';
import { BUILD } from '../../core/update';
import { GAME_HEIGHT, GAME_WIDTH, HUD } from '../../core/layout';
import type { Line } from '../../core/lines';
import { findPlace, isOpen } from '../../core/places';
import { Tones } from '../../core/sound';
import { allActivities, findWorld, gameArt, gameNameLine, SceneKey, WORLDS, type ActivityKind, type ActivitySpot, type WorldDef } from '../../core/worlds';
import { roundCreature } from '../../lantern/rig';
import { paintGuide } from './guidePortrait';
import { PuppetView, type WalkBounds } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from '../activities/ActivityScene';
import { CARD_BADGE, showAskCard } from '../askCard';
import { createCanvasTexture } from '../canvasTexture';
import { badgeTexture, emptyStar } from '../spotSign';
import { addSkillLabel, labelList, labelOverlaps, moveSkillLabel, nudgeSkillLabel, SKILL_LABEL_DEPTH, skillLabelBox, spreadLabels, type SkillLabelSpot } from '../skillLabel';
import { kindSkillLabel } from '../../core/skills';
import { STICKER_TEX } from '../stickers';
import { Tex } from '../textures';
import { paceWords } from './shared';
import { boot, BOOT_GROW_MS, bootCovers, holdBoot, releaseBoot } from '../../ui/bootScreen';
import { opening } from '../opening';
import { FIRST_TAP, markScene, markState, services, type Services } from '../../services';
import { viewSetting, type View } from '../../core/viewTools';
import { currentQualityTier, detectDeviceFacts, qualityProfile, saveQualityPreference, type QualityTier } from '../../core/lantern/quality';
import {
  DEFAULT_VILLAGE_TREES,
  effectiveTrees,
  isDevMapAllowed,
  loadDevMapPatch,
  roundPt,
  shouldAutoOpenDevMap,
  treeTextureKey,
  type DevMapPatch,
  type DevTreeEdit,
  type DevTreeKind,
} from '../../core/lantern/devMapEditor';
import { CANOPY_ALPHA, hidesBehind, RUSTLE_COOLDOWN_S, stepCanopyAlpha } from '../../core/lantern/canopy';
import { insideOutline, PAINTED_BLOCKERS, shareInside } from '../../core/lantern/paintedGround';
import { seatNudgeFor, seatPoint, sledBoardWalk, SLED_ART, SLED_CONTACT_Y, SLED_HOP_OFF, SLED_REST_SCALE, SLED_RIDE_SCALE, SLED_RUN_MS, sledRun, sledRunEase, sledRunPose, type SledSeat } from '../../core/lantern/sledRig';
import { SledProp, sledTextures } from './sledProp';
import { MillWheel } from './millWheel';
import { flapCloth, openPostBox, stretchSpool, sweepBeam, type Piece } from './coastMoves';
import { bobDuck, measure, ringBell, type ThingMoved } from './southThings';
import { attachDevMapOverlay, type DevEditableObject, type DevMapOverlayHandle } from './devMapOverlay';
import { BAKED_PROPS, devMapBaseline } from '../../core/lantern/devMapBaseline';
import { poseOf, rebaseDevMapPatch, type DevPose } from '../../core/lantern/devMapOps';
import { addPreviewBar, type PreviewBarHandle } from './previewBar';
import { startVillageFlyIn, type FlyInHandle } from './villageFlyIn';
import { ARRIVAL, clampCentre, landingCapture } from '../../core/lantern/arrival';
import { addWalkerSwitcher } from './walkerSwitch';
import { addPathLantern } from './pathLantern';
import { CocoaDelivery } from './cocoaDelivery';
import { WalkOwner } from '../../core/lantern/cocoa';
import { dressWorn } from './wool';
import { heartBurst } from './heartBurst';
import { HomeErrands } from './homeErrands';
import { openPicnic } from '../../ui/picnic';
import { HomeSecrets } from './homeSecrets';
import { openTrailEdges } from '../../core/lantern/errands';
import { openBakery } from '../../ui/bakery';
import { pastry } from '../../ui/bakeryArt';
import { BAKERY_SIGN, freshCake } from '../../core/lantern/bakery';
import { HomeToyland } from './homeToyland';
import { HomeToys } from './homeToys';
import { settle, thereAndBack } from '../steady';
import { tapNudge } from '../tapNudge';
import { pauseNow } from '../pauseNow';

/** No part is busy: a tap is asked only whether it reaches a part at all. */
const NO_PARTS: ReadonlySet<string> = new Set();
const WORLD_SCREEN = worldScreenBounds();
/** The backdrop is a picture of every painted tile, so it covers the painted block even when only the open block is shown. */
const BACKDROP_SCREEN = worldScreenBounds(PAINTED_BOUNDS);
const TILE_BY_ID = new Map(WORLD_TILES.map((t) => [t.id, t]));
const TILE_BY_TEXTURE = new Map(WORLD_TILES.map((t) => [t.texture, t]));
/** The picture map's own pictures: they weigh on memory too. */
const MAP_SHEETS = mapSheets(OPEN_BLOCK);
/** Each tile's large picture (twice the size), where it has one. */
const LARGE_OF = new Map(WORLD_TILES.flatMap((t) => { const large = largeTile(t); return large ? [[t.id, large] as const] : []; }));
const TILE_BY_LARGE_TEXTURE = new Map(WORLD_TILES.flatMap((t) => { const large = LARGE_OF.get(t.id); return large ? [[large.texture, t] as const] : []; }));
/** A large picture is let go when its tile is this many painting pixels outside the view (the view itself never touches more than four tiles). */
const LARGE_FAR = 120;
/** A large picture that failed to load is asked for again after this long. */
const LARGE_RETRY_MS = 30_000;
/** The map's own copy of a picture map sheet, held only while tiles are cut from it. */
const groundKey = (sheet: MapSheet): string => `lantern.world.ground.${sheet.id}`;
const GROUND_KEYS = new Set(MAP_SHEETS.map(groundKey));
/** Tiles whose picture was cut from a sheet (the pictures outlive a restart of the scene, so this does too). */
const cutTiles = new Set<string>();
/** The end of a cut piece's name when the paint under it came from a sheet: once the real tile is there, the piece is cut anew. */
const softly = (tiles: readonly WorldTile[]): string => (tiles.some((t) => cutTiles.has(t.id)) ? '~' : '');
/** With motion still the guide holds its pose on the ice this long (ms), while the sparkles come and go. */
const SPIN_POSE_MS = 1300;
/** Things on the map sort by their y, which is negative north of the village: the ground goes under all of it. */
const TILE_DEPTH = -1_000_000;
/** Sled rides above signs and skill labels so the rider never dives behind the wooden signposts, still under HUD and cards. */
const FX_SNOW_PATCH = 'lantern.fx.snow-patch';
const BACKDROP_DEPTH = TILE_DEPTH - 10;
/** What falls out of an olive tree: how many, how many show when nothing may move, and their colours, green to ripe. */
const OLIVES = { fall: 9, still: 5, colours: [0x8a9a3b, 0x5b3b57, 0xa9b04a, 0x6d7a2c] } as const;
/** The child's drawing on the painted easel: on the ground, under footprints and all that stands on the map. */
const EASEL_DEPTH = TILE_DEPTH + 0.5;
const EASEL_TILE_ID = findTile(EASEL_TILE.col, EASEL_TILE.row)?.id ?? '';
/** Fade a world tile in over this long (ms) when it finishes loading at run time. */
const TILE_FADE = 250;

/**
 * Where the walker and friends may be on the map, and how big they are. The size is the same
 * everywhere: the paintings are drawn without perspective, and a size that grew down the map
 * would make the guide tiny in the north of a tall world and huge in the south.
 */
const WALK_BOUNDS: WalkBounds = {
  minX: WORLD_SCREEN.x + 60,
  maxX: WORLD_SCREEN.x + WORLD_SCREEN.width - 60,
  minY: WORLD_SCREEN.y + HOME_MAP_HEIGHT * 0.22,
  maxY: WORLD_SCREEN.y + WORLD_SCREEN.height - 20,
  scaleRange: [HOME_GUIDE_SCALE, HOME_GUIDE_SCALE],
};
/** `?guide=still`: the guide holds one pose so the check can compare it with the test bed. */
const GUIDE_STILL = guideStill(typeof location === 'undefined' ? '' : location.search);
/** `?arrival=landing`: only the map, held on the arrival's landing frame (tools/arrival/README.md step 1). */
const LANDING_CAPTURE = landingCapture(typeof location === 'undefined' ? '' : location.search);
const SIGN_HEIGHT = 166;
/** Where a signpost's skill label goes: over the board, or on the ground under its foot (`HomeSpot.labelUnder`). */
const signLabelSpot = (spot: HomeSpot, foot: Pt): SkillLabelSpot => (spot.labelUnder ? { x: foot.x, y: foot.y + 12, side: 'under' } : { x: foot.x, y: foot.y - SIGN_HEIGHT - 20, side: 'over' });
/** From the foot of a game's round sign to the label under it. */
const GAME_LABEL_GAP = 6;
/** Each sign hops this often (ms), one after another. */
const SIGN_HOP_EVERY = 6500;
/** How quickly the camera catches up with the guide (0 to 1 a frame). */
const CAM_LERP = 0.08;
const CARD_DEPTH = 50_000;
/** Soft-edged light and shade, painted once and reused under every sign. */
const FX_GLOW = 'lantern.fx.glow';
const FX_SHADE = 'lantern.fx.shade';
/** A soft patch of garden soil, laid over a picked vegetable until it grows back. */
const FX_SOIL = 'lantern.fx.soil';
/** A soft puff of snow shaken off a fir, and a soft puff of chimney smoke (greyer, so it shows over snowy roofs). */
const FX_PUFF = 'lantern.fx.puff';
/** The touch areas of `SIGN_BUILDINGS`: below every sign, toy, critter and find on the map, whose depth is its foot's y. */
const BUILDING_DEPTH = -10_000;
const FX_SMOKE = 'lantern.fx.smoke';
/** The smoke over pale sand (the clay ovens), where the white one is not seen. */
const FX_SMOKE_DARK = 'lantern.fx.smoke-dark';
/** The light behind a sign breathes between these (it rests at the bright one with fewer animations). */
const GLOW_BRIGHT = 0.5;
const GLOW_DIM = 0.24;
/** Height of the top bar's strip (design px): beside its buttons it takes the taps. */
const TOP_BAND = 118;
const TOP_BAND_DEPTH = 45_000;
/** A tap this close to a button of the top bar was meant for it (design px). */
const HUD_MISS = 24;
/** Skill labels show within this distance of the guide (design pixels) and fade out past it (PANT-2485, ui-redo slice 1). */
const LABEL_NEAR = 460;
/** A showing skill label keeps this far inside the screen's edges and below the top band. */
const LABEL_EDGE = 10;
/** Nearer than this to a game's standing spot (screen px), the guide walks straight over, not back to the trail first. */
const STRAIGHT_WALK = 320;
/** How much of something painted a straight walk may brush past (painting px) before the guide takes the trail round it. */
const BRUSH_PAST = 12;
/** How long the guide waits by the sled for its rider to walk over before riding alone (ms). */
const SLED_RIDER_WAIT_MS = 12_000;

/** The guide has come to rest after standing still this long (s); where it rests is where the child starts next time. */
const REST = 0.6;

interface Flake {
  x: number;
  y: number;
  r: number;
  v: number;
  sway: number;
}

/**
 * Home base in the lantern look. It takes the hub's place (same scene key),
 * so the top bar, the map button, the sticker book and "who is playing?"
 * work with it unchanged.
 *
 * Tap a sign: the guide walks the trail there and a card asks before going
 * in. A small place has no card: its games stand on the map as round picture
 * signs and open over it (`HOME_PLAYS`). Tap the snow, or hold and drag: the guide follows along the trails and
 * the map scrolls with it. Tap the guide for a cheer, or pick it up and let
 * it dangle.
 */
/** Names the card that asks before a game (the other card asks before a place). */
const GAME_CARD = 'game-card';
/** True once the initial session arrival fly-in has played (never replays on building exit). */
let sessionArrivalPlayed = false;
/** The opening flight fades in this fast over "Who is playing?". */
const FLIGHT_FADE_MS = 220;
/** `?exitFrom=` is used by the first home map only. */
let exitFromOnce = false;

/** Whether this device draws the large map tiles: its screen, memory and renderer, and the quality tier unless `?tiles=` decides. */
export function drawsLargeTiles(game: Phaser.Game, tier: QualityTier = currentQualityTier()): boolean {
  const { renderer } = game;
  const want = wantLargeTiles({
    pxPerPaintingPx: HOME_MAP.scale * DPR,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    maxTexture: 'getMaxTextureSize' in renderer ? renderer.getMaxTextureSize() : undefined,
    search: location.search,
  });
  return want && (new URLSearchParams(location.search).has('tiles') || qualityProfile(tier).largeTiles);
}

export class LanternHomeScene extends Phaser.Scene {
  private svc!: Services;
  private hero!: PuppetView;
  private friends = new Map<FriendId, PuppetView>();
  private buddyResting = false;
  private buddyView: PuppetView | null = null;
  private buddyId: FriendId | 'tailored' | null = null;
  /**
   * The walk to the sled before a ride (t-045): the walk's token (a tap elsewhere, a drag or a card
   * changes it and calls the ride off), the rider walking over, where a rider that is not the buddy
   * goes back to, and what to do when it is over or called off.
   */
  private sledWalk: { token: number; rider: PuppetView | null; riderHome: Pt | null; done: () => void } | null = null;
  /** The guide on its way to the ice, or spinning on it: a walk elsewhere stops it. */
  private spinning: { token: number; stop: () => void } | null = null;
  /** The sled on Sled Hill (null if its picture did not load), and whether a ride has it away from the crest. */
  private hillSled: SledProp | null = null;
  private sledRiding = false;
  /** The buddy stays where the ride put it (walking to its seat, riding) instead of following the guide. */
  private holdBuddy = false;
  /** The signposts as drawn (each picture and its own scale, before any hop), so the guide can stand clear of them. */
  private signPosts: { img: Phaser.GameObjects.Image; scale: number }[] = [];
  private at: string | undefined;
  /** The zone of `at` the child walked out of, which picks the exit moment at its door. */
  private from: string | undefined;
  private exitMoment: ExitMomentView | null = null;
  private entranceMoment: EntranceMomentHandle | null = null;
  private walkToken = 0;
  private topBand: Phaser.GameObjects.Zone | null = null;
  private leaving = false;
  private card: Phaser.GameObjects.Container | null = null;
  private flakes: Flake[] = [];
  private snow: Phaser.GameObjects.Graphics | null = null;
  /** The last `arrivalLanding` mark (`?arrival=landing`). */
  private markedLanding = '';
  private markedSnow = '';
  private markedAt = '';
  private markedYaw = '';
  private dragging = false;
  /** The first finger down on open snow walks the guide until it lifts; a sibling's second finger only taps toys and friends. */
  private readonly walkOwner = new WalkOwner();
  /** The tandem sled cocoa delivery (PANT-2641): the kettle, the sled on its rope and the sled toys. */
  private cocoa: CocoaDelivery | null = null;
  private markedWalk = '';
  /** The guide was carried and let go; it walks back to a trail when it lands. */
  private setDown = false;
  private dragNode: keyof typeof TRAIL_NODES | null = null;
  private markedCamX = Number.NaN;
  private markedCamY = Number.NaN;
  private fpsSampleAt = 0;
  private markedFps = '';
  private markedParts = '';
  /** World tiles whose picture is currently on screen, keyed by tile id. */
  private readonly tileImages = new Map<string, Phaser.GameObjects.Image>();
  /** World tiles currently queued in the scene loader, keyed by tile id. */
  private readonly loadingTiles = new Set<string>();
  /** Tiles to be cut from a sheet that is on its way. */
  private readonly cutsWaiting = new Map<string, MapSheet>();
  /** The tiles in view, the one that shows most first, when `syncLarge` last looked. */
  private largeNear: string[] = [];
  /** Whether this screen gets the large tiles; which are shown, loading, or failed (not asked for again). */
  private largeOn = false;
  private readonly largeShown = new Set<string>();
  private readonly largeLoading = new Set<string>();
  private readonly largeFailed = new Map<string, number>();
  /** Tiles in view that stay small until they come into view again: their large picture was not on the device (src/core/packs.ts). */
  private readonly largeLater = new Set<string>();
  private largeCheckedAt = -Infinity;
  private markedLarge = '';
  private tileCol = Number.NaN;
  /** The opening flight is coming or on its way: it lands on the village, so that tile stays however far off the guide stands. */
  private villageHeld = false;
  private tileRow = Number.NaN;
  /** Where the guide stood when the tiles were last planned (painting px). */
  private plannedAt: Pt = { x: 0, y: 0 };
  private markedWorldTiles = '';
  private markedWorldTile = '';
  /** A game is open over the map (this scene is paused under it). */
  private playing = false;
  /** Seconds the guide has stood still, the junction it last rested at (at the start: where it was put), and whose map this is. */
  private still = 0;
  private restedAt: TrailNode = HOME_START;
  /** View tools (?tools=1): a second camera for the on-screen parts, so only the world zooms. Made the first time the view leaves normal. */
  private uiCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private childId = '';
  /** Games on the map whose star is earned, for the tests. */
  private earned: string[] = [];
  private critters: string[] = [];
  /** Treasures still lying on the map (`id:x,y`), for the tests. */
  private treasures: string[] = [];
  /** Story 1 (PANT-2382): friend's picture bubble, mitten prop (on snow or in paw), and delayed hint ring. */
  private storyBubble: Phaser.GameObjects.Container | null = null;
  private storyProp: Phaser.GameObjects.Container | null = null;
  private storyHintRing: Phaser.GameObjects.Arc | null = null;
  private storyHintTimer: Phaser.Time.TimerEvent | null = null;
  private stage!: StoryStage;
  private readonly showEarned = new Map<string, () => void>();
  /** Parts of world things picked and still growing back (`thing/part`). */
  private readonly picked = new Set<string>();
  /** Parts of world things still shaking, swinging, puffing or peeking (`thing/part`). */
  private readonly moving = new Set<string>();
  /** The mill wheel, while it turns. */
  private wheel: MillWheel | null = null;
  /** Every part of a world thing tapped since the map opened (`thing/part`), for the tests. */
  private readonly tapped = new Set<string>();
  /** Adaptive quality tier (`rich` | `lite`), tracked rich overlays, preview bar, and active 3D fly-in. */
  private qualityTier: QualityTier = 'rich';
  private richTreeObjs: Phaser.GameObjects.Image[] = [];
  private villageTrees: {
    img: Phaser.GameObjects.Image;
    id: string;
    kind: DevTreeKind;
    footX: number;
    footY: number;
    w: number;
    h: number;
    faded: boolean;
    lastRustleAt: number;
  }[] = [];
  private richGlowObjs: Phaser.GameObjects.Image[] = [];
  private footprintPool: Phaser.GameObjects.Image[] = [];
  /** Time (ms) of the last footstep sound, so the hero never crunches more than once every 150 ms. */
  private lastFoleyAt = -Infinity;
  private footprintCursor = 0;
  private snowActiveCount = 70;
  /** The musical props and the bedtime dusk (PANT-2651). */
  private toys!: HomeToys;
  private toyland: HomeToyland | null = null;
  /** The child's last free drawing on the painted easel (ow-11). */
  private easel: EaselPicture | null = null;
  /** The Firefly Lantern Walk and later errands (PANT-2651). */
  private errands!: HomeErrands;
  /** The secret woodland trail discoveries: the tea picnic and the lantern-post shortcut (PANT-2652). */
  private secrets!: HomeSecrets;
  private previewBar: PreviewBarHandle | null = null;
  private flyIn: FlyInHandle | null = null;
  /** Pictures of the first load are missing: the map must not open (firstLoad.ts). */
  private stuck: () => boolean = () => false;
  private made = false;
  /** Dev/preview-only Interactive Map Editor state (strictly disabled on production domains). */
  private devAllowed = false;
  private devEditing = false;
  private devPatch: DevMapPatch | null = null;
  private devObjects: DevEditableObject[] = [];
  private devOverlay: DevMapOverlayHandle | null = null;
  private thingZones = new Map<string, Phaser.GameObjects.Zone>();
  /** Things placed off where they were drawn (baked layout or Dev Mode): drawn point → map, and back. */
  private thingPlaces = new Map<string, { place: (p: Pt) => Pt; unplace: (p: Pt) => Pt; pose: DevPose }>();
  /** Props of every kind (music toys, posts, kettle, treasures...): the baked layout is put through these on every host. */
  private propHandles: DevEditableObject[] = [];
  private pendingOpenActivity: { worldId: string; activityId: string } | null = null;

  constructor() {
    super(SceneKey.Hub);
  }

  init(data: { at?: string; from?: string; openActivity?: { worldId: string; activityId: string } } = {}): void {
    // "Out of this place" is used once. Phaser hands the same data object back on a restart with
    // no data (the grown-up area restarts the scene for a child switch, a reset or a changed
    // setting), and the guide must then stand where that child left it, not by the last place.
    const asked = exitFromOnce ? undefined : exitFromQuery(typeof location === 'undefined' ? '' : location.search);
    exitFromOnce = true;
    this.at = data.at ?? asked?.at;
    this.from = data.from ?? asked?.from;
    this.pendingOpenActivity = data.openActivity ?? null;
    delete data.at;
    delete data.from;
    delete data.openActivity;
  }

  preload(): void {
    // The first time only: the boot screen's bar follows the world loading (ignored once it is gone).
    if (!boot.done) this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => boot.step('world', v));
    // The ground, and the sheets the map cuts its people and things from: without one of those there is no map.
    const small = new Set(LANTERN_ASSETS.filter((a) => !a.frame && !a.file.startsWith('worlds/')).map((a) => a.key));
    this.stuck = watchFirstLoad(this, (key) => !small.has(key));
    for (const asset of LANTERN_ASSETS) {
      if (!this.textures.exists(asset.key)) loadPaintedFile(this.load, asset);
    }
    // The tiles round where the guide will stand come with the scene, so the first frame is whole
    // wherever the guide was left.
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.landMissed, this);
    this.dropOldCuts();
    for (const tile of tilePlan(TRAIL_NODES[this.startNode()], new Set()).load) {
      if (!this.textures.exists(tile.texture)) this.loadTile(tile);
    }
  }

  /** Where a tile is asked for, or null: its land is not on this tablet yet, and it is cut from the picture map's sheet. */
  private tileAddress(tile: WorldTile): string | null {
    if (tile.id === HOME_TILE_ID || inBlock(CORE_BLOCK, tile.col, tile.row)) return tile.file;
    // Painted land that is not open is on the site only: tagged with the build id to get past any pre-fix 1-year
    // HTTP cache entries on returning devices.
    if (!inBlock(OPEN_BLOCK, tile.col, tile.row)) return `${tile.file}?v=${encodeURIComponent(BUILD)}`;
    return services(this).packs.ask(tile.file);
  }

  /** Puts a tile's picture in the loader: its own file, or the sheet it is cut from (`cutWaiting`). */
  private loadTile(tile: WorldTile): void {
    const address = this.tileAddress(tile);
    if (address !== null) this.load.image(tile.texture, LANTERN_ASSET_ROOT + address);
    else this.loadSheet(tile);
  }

  /** Land whose own file did not come (no connection on a first visit, or the browser let the saved one go) is cut from its sheet. */
  private landMissed(file: Phaser.Loader.File): boolean {
    const tile = TILE_BY_TEXTURE.get(file.key);
    if (!tile || !inBlock(OPEN_BLOCK, tile.col, tile.row) || inBlock(CORE_BLOCK, tile.col, tile.row)) return false;
    services(this).packs.lost(tile.file);
    this.loadSheet(tile);
    return true;
  }

  private loadSheet(tile: WorldTile): void {
    const sheet = MAP_SHEETS.find((s) => inBlock(s, tile.col, tile.row));
    if (!sheet) return;
    this.cutsWaiting.set(tile.id, sheet);
    // A key of its own, let go right after the cut: the picture map loads, keeps and weighs the other one.
    if (!this.textures.exists(groundKey(sheet))) this.load.image(groundKey(sheet), LANTERN_ASSET_ROOT + sheet.file);
  }

  /**
   * Tiles waiting for a sheet that is in are cut from it, each under its own tile's key, so all that reads the painting
   * (things, doors, picked fruit) finds it there, only softer.
   */
  private cutWaiting(): WorldTile[] {
    const cut: WorldTile[] = [];
    for (const [id, sheet] of [...this.cutsWaiting]) {
      const tile = TILE_BY_ID.get(id)!;
      if (!this.textures.exists(groundKey(sheet))) continue;
      this.cutsWaiting.delete(id);
      if (this.textures.exists(tile.texture)) continue;
      const src = this.textures.get(groundKey(sheet)).getSourceImage() as HTMLImageElement;
      const { width, height } = MAP_SHEET_PX;
      const tex = createCanvasTexture(this, tile.texture, width, height);
      if (!tex) continue;
      tex.getContext().drawImage(src, (tile.col - sheet.cols[0]) * width, (tile.row - sheet.rows[0]) * height, width, height, 0, 0, width, height);
      tex.refresh();
      cutTiles.add(id);
      cut.push(tile);
    }
    return cut;
  }

  /** The sheets no tile waits for any more are let go. */
  private letGoSheets(): void {
    const wanted = new Set([...this.cutsWaiting.values()].map(groundKey));
    for (const sheet of MAP_SHEETS) {
      const key = groundKey(sheet);
      if (!wanted.has(key) && this.textures.exists(key)) this.textures.remove(key);
    }
  }

  /** The map is left: no sheet stays in memory for it, also not one that is still on its way. */
  private forgetSheets(): void {
    const coming = new Set([...this.cutsWaiting.values()].map(groundKey));
    this.cutsWaiting.clear();
    this.letGoSheets();
    for (const key of coming) {
      // By then the map may be open again, and wait for it.
      this.textures.once(Phaser.Textures.Events.ADD_KEY + key, () => {
        if (this.cutsWaiting.size === 0) this.textures.remove(key);
      });
    }
  }

  /** Every tile whose sheet is in is cut from it and shown. */
  private showCuts(): void {
    for (const tile of this.cutWaiting()) this.tileIn(tile);
    this.letGoSheets();
  }

  /**
   * At the map's start nothing is on screen yet: a tile cut from a sheet whose own file is on the tablet by now is let go,
   * to be loaded anew. Never for the server's sake: the map does not wait for a slow line over land it can draw.
   */
  private dropOldCuts(): void {
    this.cutsWaiting.clear();
    for (const id of [...cutTiles]) {
      const tile = TILE_BY_ID.get(id)!;
      if (!services(this).packs.holds(tile.file)) continue;
      if (this.textures.exists(tile.texture)) this.textures.remove(tile.texture);
      cutTiles.delete(id);
    }
  }

  /** The sign of the room the child came out of (or of the place they were sent to), if they came from one. */
  private arrivedSpot(): HomeSpot | undefined {
    return this.at ? (spotFor(this.at, this.from) ?? findSpot(this.at)) : undefined;
  }

  /** Out of a place (or sent to one played on the map): its node. Otherwise where this child left the guide last time. */
  private startNode(): TrailNode {
    const spot = this.arrivedSpot();
    return (spot ? spotNode(spot) : undefined) ?? trailNode(services(this).progress.homeAt) ?? HOME_START;
  }

  create(): void {
    this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.landMissed, this);
    this.cutWaiting();
    this.made = !this.stuck(); // it looks for every picture that was asked for, the sheets too
    if (!this.made) return;
    this.letGoSheets();
    this.svc = services(this);
    paintGuide(this, true);
    this.leaving = false;
    this.markedAt = ''; // out of a room onto the junction the guide left from: said again, not only when it differs
    this.card = null;
    this.walkToken = 0;
    this.sledWalk = null;
    this.spinning = null;
    this.hillSled = null;
    this.sledRiding = false;
    this.holdBuddy = false;
    this.dragging = false;
    this.setDown = false;
    this.playing = false;
    this.earned = [];
    this.critters = [];
    this.treasures = [];
    this.storyBubble = null;
    this.storyProp = null;
    this.storyHintRing = null;
    this.storyHintTimer = null;
    this.stage = undefined!;
    this.placeLabels = [];
    this.signPosts = [];
    this.gameLabels = [];
    this.labelViews = [];
    this.signWords = this.svc.progress.child.signWords === true;
    this.showEarned.clear();
    this.picked.clear();
    this.moving.clear();
    this.tapped.clear();
    this.markedCamX = Number.NaN;
    this.markedCamY = Number.NaN;
    this.tileImages.clear();
    this.loadingTiles.clear();
    this.tileCol = Number.NaN;
    this.tileRow = Number.NaN;
    this.markedWorldTiles = '';
    this.markedWorldTile = '';
    this.richTreeObjs = [];
    this.villageTrees = [];
    this.richGlowObjs = [];
    this.footprintPool = [];
    this.footprintCursor = 0;
    this.lastFoleyAt = -Infinity;
    this.previewBar = null;
    this.flyIn = null;
    this.devAllowed = isDevMapAllowed();
    this.devEditing = false;
    // A patch saved before its moves were baked changes nothing now (devMapOps.rebaseDevMapPatch).
    this.devPatch = this.devAllowed ? rebaseDevMapPatch(loadDevMapPatch(), devMapBaseline()) : null;
    this.propHandles = [];
    this.devObjects = [];
    this.devOverlay = null;
    this.qualityTier = currentQualityTier();

    // Blurred world backdrop under the tiles so an unloaded cell never shows a hole or a load screen.
    this.add.image(BACKDROP_SCREEN.x, BACKDROP_SCREEN.y, WORLD_BACKDROP.texture).setOrigin(0).setDisplaySize(BACKDROP_SCREEN.width, BACKDROP_SCREEN.height).setDepth(BACKDROP_DEPTH);
    const homeTile = TILE_BY_ID.get(HOME_TILE_ID);
    if (homeTile) this.showTile(homeTile, false);
    this.makeSoftTextures();
    this.addVillageTrees();
    HOME_SPOTS.forEach((spot, i) => this.addSign(spot, i));
    markState('placeLabels', labelList(this.placeLabels));
    this.addHouses();
    this.addBakery();
    const { garden } = this.svc.progress.globe;
    if (garden.length) {
      const at = toScreen(TRAIL_NODES.calm);
      miniature(this, 'glasshouse-display', garden, at.x, at.y).setDepth(2);
    }
    this.addTopBand();
    this.addHero();
    this.addFriend();
    // The guide tray opens over the map's bottom left: the word labels hide while it is open (ui-redo slice 5).
    addWalkerSwitcher(
      this,
      this.hero,
      (open) => this.coverLabels('walker-tray', open),
      // The friend who now walks is not also standing at its spot or following (t-046), and Nubbin walks in his mittens once the story gave them back.
      () => {
        this.syncRider();
        this.syncStory();
      },
    );
    addPathLantern(this);
    this.addGames();
    this.thingZones.clear();
    this.thingPlaces.clear();
    this.addThings();
    this.addHillSled();
    this.addCocoa();
    if (this.cocoa) this.propHandles.push(...this.cocoa.getDevObjects(BAKED_PROPS));
    this.toys = new HomeToys({
      scene: this,
      play: (tones) => this.svc.sound.play(tones),
      calm: () => this.calm,
      tier: () => this.qualityTier,
      pools: () => this.richGlowObjs,
      mark: markState,
      onPlaceThing: (thingId, place, unplace, pose) => this.placeThing(thingId, place, unplace, pose),
    });
    this.toys.create();
    this.propHandles.push(...this.toys.getDevObjects(BAKED_PROPS));
    this.addTreasures();
    this.addAmbientCreatures();
    this.addEasel();
    // Toy Land: the painted wooden dogs, the peg top, the music box, the yellow block and the market awnings answer a tap.
    this.toyland = new HomeToyland({
      scene: this,
      play: (tones) => this.svc.sound.play(tones),
      still: () => this.motionStill,
      busy: () => Boolean(this.card) || this.leaving || this.playing || this.devEditing,
      mark: markState,
    });
    this.toyland.create();
    this.propHandles.push(...this.toyland.getDevObjects(BAKED_PROPS));
    this.errands = new HomeErrands({
      scene: this,
      progress: this.svc.progress,
      play: (tones) => this.svc.sound.play(tones),
      say: (id) => this.say(id),
      calm: () => this.calm,
      still: () => this.motionStill,
      dusk: () => ({ level: this.toys.level, target: this.toys.target }),
      busy: () => Boolean(this.card) || this.leaving || this.playing || this.devEditing,
      guide: () => this.hero,
      walkAlong: (to, done) => {
        this.walkAlong(to, done);
        const token = this.walkToken;
        return () => token === this.walkToken;
      },
      sleepers: () => {
        const chick = this.children.getByName('ambient-village-chick') as Phaser.GameObjects.Image | null;
        return [chick, this.buddyView].filter((s): s is NonNullable<typeof s> => s !== null);
      },
      mark: markState,
    });
    this.errands.create();
    this.propHandles.push(...this.errands.getDevObjects(BAKED_PROPS));
    this.secrets = new HomeSecrets({
      picnic: refresh => {
        // The HUD runs in its own scene. Its mute target sits under the help button.
        const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
        const enabled = hud?.enabled ?? false;
        if (hud) hud.enabled = false;
        this.playing = true;
        pauseNow(this);
        const dismiss = openPicnic(this.svc, () => {
          this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
          if (this.scene.isPaused()) {
            if (hud) hud.enabled = enabled;
            refresh();
            this.scene.resume();
          }
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      },
      scene: this,
      progress: this.svc.progress,
      play: (tones) => this.svc.sound.play(tones),
      say: (id) => this.say(id),
      calm: () => this.calm,
      still: () => this.motionStill,
      dusk: () => this.toys.level,
      busy: () => Boolean(this.card) || this.leaving || this.playing || this.devEditing,
      walkAlong: (to, done) => {
        this.walkAlong(to, done);
        const token = this.walkToken;
        return () => token === this.walkToken;
      },
      mark: markState,
    });
    this.secrets.create();
    this.propHandles.push(...this.secrets.getDevObjects(BAKED_PROPS));
    this.stage = new StoryStage(this, this.hero, this.friends.get('pipkin')!,
      () => !!this.card || this.leaving || this.playing || this.devEditing || !!this.flyIn,
      () => this.syncRider());
    this.propHandles.push(...this.stage.getDevObjects(BAKED_PROPS));
    this.applyDevProps();
    this.syncStory();
    // A tablet can stay on the map overnight.
    let storyDay = dayOf(new Date());
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      const today = dayOf(new Date());
      if (today === storyDay) return;
      storyDay = today;
      this.syncStory();
    } });
    const replay = (node: TrailNode) => {
      this.syncStory();
      this.walkAlong(node);
    };
    this.events.on('story-replay', replay);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off('story-replay', replay));
    this.addSnow();
    if (GUIDE_STILL || LANDING_CAPTURE) this.holdStill();

    const onTileLoaded = (key: string): void => {
      // A large picture may arrive while a game on the map has this scene paused: it is still put in place.
      const sharp = TILE_BY_LARGE_TEXTURE.get(key);
      if (sharp) return this.showLarge(sharp);
      if (!this.sys.isActive()) return;
      if (GROUND_KEYS.has(key)) {
        this.showCuts();
        return;
      }
      const tile = TILE_BY_TEXTURE.get(key);
      if (tile) this.tileIn(tile);
    };
    const onTileError = (file: Phaser.Loader.File): void => {
      const tile = TILE_BY_TEXTURE.get(file.key);
      if (this.landMissed(file)) this.load.start();
      else if (tile) this.loadingTiles.delete(tile.id); // the backdrop stays; the tile is asked for again the next time the plan wants it
      if (GROUND_KEYS.has(file.key)) {
        for (const [id, sheet] of [...this.cutsWaiting]) {
          if (groundKey(sheet) !== file.key) continue;
          this.cutsWaiting.delete(id);
          this.loadingTiles.delete(id);
        }
      }
      // A large picture that will not load: the small one stays, and it is not asked for again for a while.
      const sharp = TILE_BY_LARGE_TEXTURE.get(file.key);
      if (sharp) {
        this.largeLoading.delete(sharp.id);
        if (this.svc.packs.saved) this.largeLater.add(sharp.id);
        else this.largeFailed.set(sharp.id, this.time.now);
      }
    };
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onTileLoaded);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onTileError);
    this.largeShown.clear();
    this.largeLoading.clear();
    this.largeFailed.clear();
    this.largeLater.clear();
    this.largeNear = [];
    this.largeCheckedAt = -Infinity;
    for (const large of LARGE_OF.values()) if (this.textures.exists(large.texture)) this.textures.remove(large.texture);
    const params = new URLSearchParams(location.search);
    this.largeOn = this.computeLargeOn();
    markState('tiles', this.largeOn ? 'large' : 'small');
    markState('tilesLarge', (this.markedLarge = ''));
    const autoDevEdit = shouldAutoOpenDevMap(location.search, this.devAllowed);
    // Startup-only arrival fly-in: runs ONCE on initial session load (never when exiting a building).
    const autoArrive =
      !LANDING_CAPTURE &&
      shouldAutoArrive({
        guideStill: GUIDE_STILL,
        autoDevEdit,
        arrivedFrom: this.arrivedSpot() !== undefined,
        sessionArrivalPlayed,
        asking: opening.asking,
        swoop: params.get('swoop'),
        webdriver: navigator.webdriver,
      });
    this.villageHeld = autoArrive;
    this.syncTiles();
    // Pictures an earlier run of this scene left decoded, and this one does not show, are let go.
    for (const tile of WORLD_TILES) {
      if (!this.tileImages.has(tile.id)) this.letGoTile(tile);
    }

    // The preview bar (replay the fly-in, Rich/Lite, Dev Mode) is a testing tool: never on a child's screen
    // in the released game or the store app, only where the dev map is allowed (dev server, localhost, previews).
    if (this.devAllowed && !GUIDE_STILL && !LANDING_CAPTURE) {
      this.previewBar = addPreviewBar(this, {
        tier: this.qualityTier,
        onSwoop: () => this.triggerFlyIn(),
        onToggleTier: () => this.toggleQualityTier(),
        onToggleDevMode: () => this.devOverlay?.toggle(),
      });
    }
    this.applyQualityTier(this.qualityTier, false);

    if (this.devAllowed && !GUIDE_STILL && !LANDING_CAPTURE) {
      this.devOverlay = attachDevMapOverlay(
        {
          scene: this,
          walkBounds: WALK_BOUNDS,
          setEditing: (editing) => this.setDevEditing(editing),
          getObjects: () => this.devObjects,
          addTree: (edit) => this.spawnVillageTree(edit),
          resetAllToDefaults: () => {
            this.devOverlay?.setActive(false);
            this.scene.restart();
          },
          focusOn: (pt) => {
            const at = toScreen(pt);
            this.cameras.main.centerOn(at.x, at.y);
          },
          syncTilesAt: (pt) => this.syncTiles(pt),
        },
        {
          initialPatch: this.devPatch ?? undefined,
          onActiveChange: (active) => {
            this.previewBar?.setDevMode(active);
            markState('devMapMode', active ? 'on' : 'off');
          },
        },
      );
      markState('devMapMode', 'off');
    }

    const cam = this.cameras.main;
    cam.setBounds(WORLD_SCREEN.x, WORLD_SCREEN.y, WORLD_SCREEN.width, WORLD_SCREEN.height);
    cam.startFollow(this.hero, true, CAM_LERP, CAM_LERP);
    if (!LANDING_CAPTURE) cam.fadeIn(250, 255, 255, 255);
    // View tools (zoom and tilt); normal unless someone changed them with ?tools=1.
    const view = viewSetting();
    this.applyView(LANDING_CAPTURE ? { ...view.get(), zoom: 1, tilt: 1 } : view.get());
    const offView = view.onChange((v) => this.applyView(v));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offView();
      this.uiCam = null;
    });

    // Tap open snow, or hold a finger down and drag: the guide follows along the trails, junction
    // by junction, and the camera follows the guide. That is how a child scrolls the world.
    const follow = (p: Phaser.Input.Pointer): void => {
      // The world point under the finger as the world camera sees it (the view tools' second camera, when there is one, would give screen points).
      const at = this.cameras.main.getWorldPoint(p.x, p.y);
      const node = nearestNode({ x: at.x / HOME_MAP.scale, y: at.y / HOME_MAP.scale }, this.openEdges());
      if (node === this.dragNode) return;
      this.dragNode = node;
      this.walkAlong(node);
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      // A tap never waits for an exit moment: it stops at once and the tap does what it always does.
      this.exitMoment?.cancel();
      // A tap during the arrival speeds it up (villageFlyIn.ts); it never starts a walk.
      if (this.card || this.leaving || this.playing || this.devEditing || this.flyIn) return;
      // Right beside a button of the top bar nobody walks, but the tap is heard.
      if (over[0] && over[0] === this.topBand) this.waveAtTap();
      if (over.length > 0) return;
      // Another finger already walks the guide: this one's tap on open snow is ignored.
      if (!this.walkOwner.down(p.id)) return;
      this.dragging = true;
      this.dragNode = null;
      follow(p);
      // He stands there already, so nobody walks: he waves instead, so that no tap is silent.
      const at = this.dragNode && toScreen(TRAIL_NODES[this.dragNode as TrailNode]);
      if (at && Phaser.Math.Distance.BetweenPoints(this.hero, at) < 4) {
        this.waveAtTap();
      }
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown && this.walkOwner.current === p.id && !this.card && !this.leaving && !this.playing && !this.devEditing) follow(p);
    });
    const lift = (p: Phaser.Input.Pointer): void => {
      if (this.walkOwner.current === p.id) this.dragging = false;
      this.walkOwner.up(p.id);
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, lift);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, lift);
    // A game or a sheet opened while a finger walked the guide: its lift is not heard here, so the walk ends now.
    const endWalk = (): void => {
      this.dragging = false;
      this.walkOwner.release();
    };
    this.events.on(Phaser.Scenes.Events.PAUSE, endWalk);
    // The picture map is about to load its own sheets, while this scene stands still: room is made first.
    const mapOpens = (): void => this.trimLarge(sharpLimit(this.smallHeld(true)));
    this.events.on(MAP_OPENS, mapOpens);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.PAUSE, endWalk);
      this.events.off(MAP_OPENS, mapOpens);
      endWalk();
    });

    const welcome = () => this.say(line('lantern.welcome'));
    const arrivedFrom = this.arrivedSpot();
    const queuedOpen = this.pendingOpenActivity;
    this.pendingOpenActivity = null;
    if (queuedOpen) {
      this.time.delayedCall(60, () => {
        if (this.sys.isActive()) this.openHomeActivity(queuedOpen.worldId, queuedOpen.activityId);
      });
    } else if (arrivedFrom) {
      // At a place played on the map, or an open-air sign, the guide greets; there is no door to come out of.
      const here = arrivedFrom.doors !== undefined || (arrivedFrom.placeId !== undefined && playedAtHome(arrivedFrom.placeId));
      if (!here && !GUIDE_STILL) this.playExitMoment(arrivedFrom);
      this.time.delayedCall(350, () => (here ? this.ask(arrivedFrom) : this.say(line('lantern.home.back'))));
    } else if (!this.svc.sound.unlocked) {
      this.game.events.once(FIRST_TAP, welcome);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(FIRST_TAP, welcome));
    }

    // The guide's mouth and arm move while any line is spoken.
    const off = this.svc.lines.onSpeak((spoken, speaking) => this.showTalking(spoken, speaking));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      for (const key of this.picked) this.dropMend(key);
      this.exitMoment?.cancel();
      this.exitMoment = null;
      this.entranceMoment?.cancel();
      this.entranceMoment = null;
      this.cocoa?.destroy();
      this.cocoa = null;
      this.easel?.destroy();
      this.easel = null;
      this.wheel?.stop();
      this.flyIn?.cancel();
      this.flyIn = null;
      this.devOverlay?.destroy();
      this.devOverlay = null;
      this.devEditing = false;
      this.devObjects = [];
      const uiScene = this.scene.manager.getScene(SceneKey.Ui);
      if (uiScene?.input) uiScene.input.enabled = true;
      this.previewBar = null;
      this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onTileLoaded);
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onTileError);
      this.forgetSheets();
      this.dropAllLarge();
      this.tileImages.clear();
      this.loadingTiles.clear();
      markState('card', 'none');
      markState('gameCard', 'none');
    });

    markScene('home');
    markState('look', 'lantern');
    markState('card', 'none');
    markState('gameCard', 'none');
    markState('signs', HOME_SPOTS.map((s) => `${s.id}:${Math.round(toScreen(s.sign).x)},${Math.round(toScreen(s.sign).y - SIGN_HEIGHT / 2)}`).join(' '));
    this.svc.nav.arrived();

    if (autoDevEdit && this.devOverlay) {
      this.time.delayedCall(80, () => this.devOverlay?.setActive(true));
    }

    if (autoArrive) {
      sessionArrivalPlayed = true;
      opening.flightComes();
      if (bootCovers()) {
        // Once the boot screen's window has grown to the clip's own first frame (tools/boot/boot.css).
        holdBoot();
        this.time.delayedCall(BOOT_GROW_MS, () => this.triggerFlyIn());
      } else {
        // After "Who is playing?", which stays on top until the clip is there and then fades into it.
        this.time.delayedCall(0, () => this.triggerFlyIn(FLIGHT_FADE_MS));
      }
    }
    if (LANDING_CAPTURE) this.holdLanding();
  }

  /** `?arrival=landing`: the camera where the arrival lands (as villageFlyIn.ts puts it), and no input. */
  private holdLanding(): void {
    const cam = this.cameras.main;
    cam.stopFollow();
    const landing = clampCentre({ x: ARRIVAL.landing.x * HOME_MAP.scale, y: ARRIVAL.landing.y * HOME_MAP.scale }, { width: cam.width, height: cam.height }, cam.getBounds());
    cam.centerOn(landing.x, landing.y);
    this.input.enabled = false;
    this.scene.setVisible(false, SceneKey.Ui);
    this.markedLanding = '';
  }

  /** Everything above the tiles is hidden; `arrivalLanding` turns `ready` once the landing tiles are all drawn. */
  private tickLanding(): void {
    for (const obj of this.children.list) {
      const o = obj as unknown as { depth: number; visible?: boolean; setVisible?: (v: boolean) => void };
      if (o.depth > TILE_DEPTH && o.visible) o.setVisible?.(false);
    }
    const fading = [...this.tileImages.values()].some((img) => img.alpha < 1);
    const busy = fading || this.loadingTiles.size > 0 || this.largeLoading.size > 0 || this.tileImages.size === 0;
    const state = busy ? 'loading' : 'ready';
    if (state !== this.markedLanding) markState('arrivalLanding', (this.markedLanding = state));
  }

  /** Zoom the world camera; the on-screen parts (fixed to the screen) move to a camera that never zooms. */
  private applyView(v: View): void {
    const cam = this.cameras.main;
    if (v.zoom === 1 && v.tilt === 1 && !this.uiCam) return;
    if (!this.uiCam) {
      this.uiCam = this.cameras.add(0, 0, this.scale.width, this.scale.height, false, 'view-tools-ui');
      this.routeToCameras();
    }
    cam.setZoom(v.zoom, v.zoom * v.tilt);
    markState('view', `${v.zoom},${v.tilt}`);
  }

  /** Each object is drawn by one camera: fixed-to-screen parts by the UI camera, the world by the main one. */
  private routeToCameras(): void {
    const ui = this.uiCam;
    if (!ui) return;
    const main = this.cameras.main;
    for (const obj of this.children.list) {
      const fixed = (obj as unknown as { scrollFactorX?: number }).scrollFactorX === 0;
      obj.cameraFilter = fixed ? main.id : ui.id;
    }
  }

  /** Decide whether 2x large tiles should be active given device facts, ?tiles override, and adaptive quality tier. */
  private computeLargeOn(): boolean {
    return drawsLargeTiles(this.game, this.qualityTier);
  }

  /** Apply `Rich` or `Lite` quality profile immediately in place (zero scene reload). */
  private applyQualityTier(tier: QualityTier, resyncTiles: boolean): void {
    this.qualityTier = tier;
    const profile = qualityProfile(tier);
    for (const obj of this.richTreeObjs) {
      const hiddenByDev = Boolean(obj.getData('devHidden'));
      obj.setVisible(profile.foregroundTrees && !hiddenByDev);
    }
    for (const obj of this.richGlowObjs) obj.setVisible(profile.warmLightPools);
    this.hero.warmGlowEnabled = profile.warmLightPools;
    for (const f of this.friends.values()) f.warmGlowEnabled = profile.warmLightPools;
    if (this.buddyView) this.buddyView.warmGlowEnabled = profile.warmLightPools;
    this.snowActiveCount = Math.max(12, Math.round(70 * profile.snowScale));
    this.toys.setTier(tier);
    this.previewBar?.setTier(tier);
    markState('quality', tier);
    if (resyncTiles) {
      this.largeOn = this.computeLargeOn();
      markState('tiles', this.largeOn ? 'large' : 'small');
      if (!this.largeOn) {
        for (const id of [...this.largeShown]) this.dropLarge(id);
        this.largeLoading.clear();
      } else {
        this.largeCheckedAt = -Infinity;
        this.syncLarge();
      }
    }
  }

  /** Toggle between `Rich 2.5D+` and `Lite 2.5D` quality tiers and remember the choice. */
  private toggleQualityTier(): void {
    if (this.card || this.leaving || this.playing) return;
    this.svc.sound.play(Tones.tap);
    const next: QualityTier = this.qualityTier === 'rich' ? 'lite' : 'rich';
    saveQualityPreference(next);
    this.applyQualityTier(next, true);
  }

  /** Enter or exit Dev Map Editor mode cleanly (pauses kid walking & frees camera). */
  private setDevEditing(active: boolean): void {
    this.devEditing = active;
    this.input.enabled = !active;
    const uiScene = this.scene.manager.getScene(SceneKey.Ui);
    if (uiScene?.input) uiScene.input.enabled = !active;
    this.previewBar?.setVisible(!active);
    this.secrets?.setDevMode(active);
    this.errands?.setDevMode(active);
    this.stage?.setDevMode(active);
    const cam = this.cameras.main;
    if (active) {
      this.walkToken++;
      this.dragging = false;
      this.hero.stopWalk();
      cam.stopFollow();
      if (this.card) this.closeCard('stay');
    } else {
      cam.setZoom(1);
      cam.startFollow(this.hero, true, CAM_LERP, CAM_LERP);
      this.tileCol = Number.NaN;
      this.syncTiles();
    }
  }

  private cameraCenterMapPt(): Pt {
    const v = this.cameras.main.worldView;
    return {
      x: (v.x + v.width / 2) / HOME_MAP.scale,
      y: (v.y + v.height / 2) / HOME_MAP.scale,
    };
  }

  /** Run the startup (or preview-bar replay) arrival: the clip, the Lite layers or a fade, then a pan to the guide. */
  private triggerFlyIn(fadeInMs = 0): void {
    if (this.flyIn) return;
    if (this.card || this.leaving || this.playing || this.devEditing) return this.holdVillage(false);
    this.holdVillage(true);
    this.svc.sound.play(Tones.sparkle);
    this.flyIn = startVillageFlyIn(this, {
      tier: this.qualityTier,
      heroMapPt: this.guideMapPt(),
      mapScale: HOME_MAP.scale,
      onLand: () => {
        if (!this.sys.isActive()) return;
        this.hero.puppet.play('cheer');
        for (const f of this.friends.values()) {
          if (f.visible) f.puppet.play('wave');
        }
      },
      fadeInMs,
      reducedMotion: this.motionStill,
      onShown: () => {
        releaseBoot();
        opening.flightShown();
      },
      onDone: () => {
        this.flyIn = null;
        this.holdVillage(false);
        markState('flyIn', 'done');
        if (this.sys.isActive() && !this.devEditing) this.cameras.main.startFollow(this.hero, true, CAM_LERP, CAM_LERP);
      },
    });
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.made) return;
    // Leaving happens in the middle of a frame (the fade ends, the navigator stops this scene and
    // everything in it is destroyed), and Phaser still calls update once more for that frame.
    if (!this.sys.isActive()) return;
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    if (this.uiCam) this.routeToCameras();
    this.hero.tick(dt);
    this.updateSkillLabelVisibility(dt);
    for (const f of this.friends.values()) {
      if (f.visible) f.tick(dt);
    }
    if (this.sledWalk && this.sledWalk.token !== this.walkToken) this.callOffSledWalk();
    if (this.spinning && this.spinning.token !== this.walkToken) this.spinning.stop();
    if (this.hero.walkingTo || this.hero.airborne) this.buddyResting = false;
    if (this.buddyView) {
      this.buddyView.tick(dt);
      if (!this.hero.airborne && !this.holdBuddy && !this.buddyResting) {
        const target = buddyTarget(
          { x: this.hero.x, y: this.hero.y },
          this.hero.facing,
          { x: this.buddyView.x, y: this.buddyView.y },
          WALK_BOUNDS,
        );
        if (target) this.buddyView.walkTo(target.x, target.y);
      }
    }
    this.cocoa?.tick(dt * 1000);
    const target = this.hero.walkingTo;
    const walk = target ? `${Math.round(target.x)},${Math.round(target.y)}` : 'none';
    if (walk !== this.markedWalk) markState('walkTarget', (this.markedWalk = walk));
    this.tickTreeOcclusion(dt);
    this.toys.update(this.time.now, this.hero.airborne ? null : this.hero);
    this.errands.update();
    this.secrets.update();
    this.easel?.update(dt);
    if (this.setDown && !this.hero.airborne && !this.card && !this.leaving) {
      this.setDown = false;
      this.cameras.main.setLerp(CAM_LERP, CAM_LERP);
      this.walkAlong(nearestNode({ x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale }, this.openEdges()));
    }
    const at = `${Math.round(this.hero.x)},${Math.round(this.hero.y)}`;
    if (at !== this.markedAt) {
      markState('guideAt', (this.markedAt = at));
      this.still = 0;
    } else if (this.hero.airborne) {
      this.still = 0; // held in the air is not a rest; the count starts when it lands
    } else if (this.still < REST && (this.still += dt) >= REST) {
      this.rested();
      this.makeRoomForFriends();
    }
    // Which way the guide's body is turned, to one decimal: -1 left, 0 to the child, 1 right.
    const yaw = this.hero.puppet.yaw.toFixed(1);
    if (yaw !== this.markedYaw) markState('guideYaw', (this.markedYaw = yaw));
    const camX = Math.round(this.cameras.main.scrollX);
    const camY = Math.round(this.cameras.main.scrollY);
    if (camX !== this.markedCamX) markState('camX', (this.markedCamX = camX));
    if (camY !== this.markedCamY) markState('camY', (this.markedCamY = camY));
    this.syncTiles(LANDING_CAPTURE ? ARRIVAL.landing : undefined);
    this.syncLarge();
    this.tickStory();
    this.tickSnow(dt);
    if (this.time.now - this.fpsSampleAt >= 1000) {
      this.fpsSampleAt = this.time.now;
      const fps = String(Math.round(this.game.loop.actualFps));
      if (fps !== this.markedFps) markState('fps', (this.markedFps = fps));
    }
    if (GUIDE_STILL) this.markParts();
    if (LANDING_CAPTURE) this.tickLanding();
  }

  /** `?guide=still`: the guide alone and still, facing the child. */
  private holdStill(): void {
    this.hero.freeze(0);
    for (const f of this.friends.values()) {
      f.setVisible(false);
      f.zone.disableInteractive();
    }
    if (this.buddyView) {
      this.buddyView.setVisible(false);
      this.buddyView.zone.disableInteractive();
    }
    this.snow?.destroy();
    this.snow = null;
    this.markedParts = '';
  }

  /** Where the still guide and its eyes are on the screen (design px), for scripts/guide-check.mjs. */
  private markParts(): void {
    const cam = this.cameras.main;
    const box = (r: Phaser.Geom.Rectangle | null): string => (r ? [r.x - cam.scrollX, r.y - cam.scrollY, r.width, r.height].map((v) => v.toFixed(1)).join(',') : '');
    const parts = `${box(this.hero.partBounds())};${box(this.hero.partBounds(['eyeL', 'eyeR']))}`;
    if (parts === this.markedParts) return;
    const [guide, eyes] = parts.split(';');
    markState('guideBox', guide!);
    markState('guideEyes', eyes!);
    this.markedParts = parts;
  }

  /**
   * The guide has come to rest (or is about to leave from where it stands): remember the nearest
   * junction, so the child starts here next time. Not if another child has been picked in the
   * grown-up area since this map was drawn: the spot would go into the wrong child's record.
   */
  private rested(): void {
    if (this.svc.progress.childId !== this.childId || this.hero.airborne) return;
    const node = restNode({ x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale }, this.openEdges());
    if (node === this.restedAt) return;
    this.restedAt = node;
    this.stage?.arrive(node);
    this.svc.progress.setHomeAt(node);
  }

  private guideMapPt(): Pt {
    return { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
  }

  /** Tile display size with a 1px overlap so fractional HOME_MAP.scale never opens a WebGL hairline seam between tiles. */
  private tileDisplaySize(tile: WorldTile): { width: number; height: number } {
    const rect = tileRect(tile);
    return { width: rect.width * HOME_MAP.scale + 1, height: rect.height * HOME_MAP.scale + 1 };
  }

  /** A tile's picture is in: it is shown, or let go when the guide has gone far off meanwhile. */
  private tileIn(tile: WorldTile): void {
    this.loadingTiles.delete(tile.id);
    if (this.tileImages.has(tile.id)) return;
    const anchorPt = this.devEditing ? this.cameraCenterMapPt() : this.guideMapPt();
    const plan = tilePlan(anchorPt, new Set([...this.tileImages.keys(), tile.id]));
    if (plan.drop.includes(tile.id) && !this.holds(tile.id)) this.letGoTile(tile);
    else this.showTile(tile, !this.calm);
  }

  /** Draw a loaded tile at its world position and fade it in over the blurred backdrop. */
  private showTile(tile: WorldTile, fade: boolean): void {
    if (this.tileImages.has(tile.id) || !this.textures.exists(tile.texture)) return;
    const rect = tileRect(tile);
    const size = this.tileDisplaySize(tile);
    const img = this.add.image(rect.x * HOME_MAP.scale, rect.y * HOME_MAP.scale, tile.texture).setOrigin(0).setDisplaySize(size.width, size.height).setDepth(TILE_DEPTH);
    this.tileImages.set(tile.id, img);
    if (fade) {
      img.setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, duration: TILE_FADE });
    }
    this.markWorldTiles();
  }

  /** A large picture has arrived: it takes the place of the small one on its tile, drawn at the same size. */
  private showLarge(tile: WorldTile): void {
    const large = LARGE_OF.get(tile.id);
    const img = this.tileImages.get(tile.id);
    this.largeLoading.delete(tile.id);
    if (!large || !this.textures.exists(large.texture)) return;
    // One that was on its way when the picture map opened may be one too many now.
    const room = this.largeShown.size + this.largeLoading.size < sharpLimit(this.smallHeld());
    if (!img || !this.largeOn || !this.sys.settings.active || !room) {
      this.textures.remove(large.texture);
      return;
    }
    const size = this.tileDisplaySize(tile);
    img.setTexture(large.texture).setDisplaySize(size.width, size.height);
    this.largeShown.add(tile.id);
    this.markLarge();
  }

  /** Back to the small picture, and the large one is let go. */
  private dropLarge(id: string): void {
    const large = LARGE_OF.get(id);
    const tile = TILE_BY_ID.get(id);
    const img = this.tileImages.get(id);
    // img.scene is gone once the picture is destroyed (the scene is closing): then there is nothing to put back
    if (img?.scene && tile && this.largeShown.has(id) && this.textures.exists(tile.texture)) {
      const size = this.tileDisplaySize(tile);
      img.setTexture(tile.texture).setDisplaySize(size.width, size.height);
    }
    this.largeShown.delete(id);
    if (large && this.textures.exists(large.texture)) this.textures.remove(large.texture);
    this.markLarge();
  }

  /**
   * Large pictures for the tiles in view, a few times a second: asked for when a tile is near the
   * view, let go when it leaves it. Never more than `sharpLimit` are held, so memory stays small: with many
   * small tiles held, one tile of four in view keeps its small picture, the one that shows least.
   * On the website only those already on the device are asked for; one that arrives while its tile is
   * in view is used the next time the tile comes into view, so nothing changes under a child's eyes.
   */
  private syncLarge(): void {
    if (!this.largeOn || this.time.now - this.largeCheckedAt < 250) return;
    const v = this.cameras.main.worldView;
    if (v.width === 0) return; // before the first frame is drawn the camera has no view yet
    this.largeCheckedAt = this.time.now;
    const s = HOME_MAP.scale;
    const view = { x: v.x / s, y: v.y / s, width: v.width / s, height: v.height / s };
    // The view is smaller than a tile each way, so it touches at most two columns and two rows. The tile that shows most is first.
    const shows = (t: WorldTile): number => {
      const r = tileRect(t);
      const across = Math.min(view.x + view.width, r.x + r.width) - Math.max(view.x, r.x);
      return across * (Math.min(view.y + view.height, r.y + r.height) - Math.max(view.y, r.y));
    };
    const near = new Set(tilesTouching(view, 0).sort((a, b) => shows(b) - shows(a)).map((t) => t.id));
    const keep = new Set(tilesTouching(view, LARGE_FAR).map((t) => t.id));
    for (const id of [...this.largeShown]) if (!keep.has(id)) this.dropLarge(id);
    for (const id of this.largeLater) if (!near.has(id)) this.largeLater.delete(id);
    const { packs } = this.svc;
    let queued = false;
    // Tiles on their way count: they are in memory before they are drawn.
    const limit = sharpLimit(this.smallHeld());
    this.largeNear = [...near];
    const free = (): boolean => this.largeShown.size + this.largeLoading.size < limit;
    const letGoOutOfView = (): void => {
      const id = [...this.largeShown].find((shown) => !near.has(shown));
      if (id) this.dropLarge(id);
    };
    for (const id of near) {
      const large = LARGE_OF.get(id);
      const failedAt = this.largeFailed.get(id);
      if (!large || !this.tileImages.has(id) || this.largeShown.has(id) || this.largeLoading.has(id) || this.largeLater.has(id)) continue;
      if (failedAt !== undefined && this.time.now - failedAt < LARGE_RETRY_MS) continue;
      if (!free()) letGoOutOfView();
      if (!free()) break;
      const file = packs.ask(large.file);
      if (file === null) {
        // Until the service worker has said what is there, "not here" is not an answer yet.
        if (packs.known) this.largeLater.add(id);
        continue;
      }
      this.largeFailed.delete(id);
      this.largeLoading.add(id);
      this.load.image(large.texture, LANTERN_ASSET_ROOT + file);
      queued = true;
    }
    this.trimLarge(limit);
    if (queued) this.load.start();
  }

  /** How many small tiles are in memory or on their way, and the picture map's sheets for what they weigh (`mapComes`: all of them, it is opening). */
  private smallHeld(mapComes = false): number {
    const sheets = MAP_SHEETS.filter((s) => mapComes || this.textures.exists(s.texture)).length;
    return WORLD_TILES.filter((t) => this.loadingTiles.has(t.id) || this.textures.exists(t.texture)).length + sheets * MAP_SHEET_TILES;
  }

  /** More small tiles are held than when the large ones were asked for: the ones out of view go first, then the one that shows least. */
  private trimLarge(limit: number): void {
    for (const id of [...[...this.largeShown].filter((shown) => !this.largeNear.includes(shown)), ...[...this.largeNear].reverse()]) {
      if (this.largeShown.size + this.largeLoading.size <= limit) break;
      if (this.largeShown.has(id)) this.dropLarge(id);
    }
  }

  /** Every large picture is let go (the scene is closing). */
  private dropAllLarge(): void {
    // The pictures on the tiles are already destroyed with the scene: only the textures are left to free.
    this.largeShown.clear();
    this.largeLoading.clear();
    for (const large of LARGE_OF.values()) if (this.textures.exists(large.texture)) this.textures.remove(large.texture);
  }

  private markLarge(): void {
    const shown = [...this.largeShown].sort().join(' ');
    if (shown !== this.markedLarge) markState('tilesLarge', (this.markedLarge = shown));
  }

  /**
   * Recompute which world tiles should be loaded or dropped when the guide
   * enters a different cell. Cheap to call every frame: returns immediately
   * when the cell has not changed.
   */
  private syncTiles(atPt?: Pt): void {
    const p = atPt ?? (this.devEditing ? this.cameraCenterMapPt() : this.guideMapPt());
    const cell = tileAt(p);
    // A new plan on a new cell, and every half tile walked inside one (so far tiles are let go on the way).
    const walked = Math.max(Math.abs(p.x - this.plannedAt.x) / HOME_MAP.image.width, Math.abs(p.y - this.plannedAt.y) / HOME_MAP.image.height);
    if (cell.col === this.tileCol && cell.row === this.tileRow && walked < 0.5) return;
    this.tileCol = cell.col;
    this.tileRow = cell.row;
    this.plannedAt = p;

    const current = findTile(cell.col, cell.row)?.id ?? 'none';
    if (current !== this.markedWorldTile) markState('worldTile', (this.markedWorldTile = current));

    const plan = tilePlan(p, new Set(this.tileImages.keys()));
    const village = TILE_BY_ID.get(HOME_TILE_ID);
    const load = this.villageHeld && village && !this.tileImages.has(HOME_TILE_ID) && !plan.load.includes(village) ? [...plan.load, village] : plan.load;
    let queued = false;
    for (const tile of load) {
      if (this.textures.exists(tile.texture)) {
        this.loadingTiles.delete(tile.id);
        this.showTile(tile, false);
      } else if (!this.loadingTiles.has(tile.id)) {
        this.loadingTiles.add(tile.id);
        this.loadTile(tile);
        queued = true;
      }
    }
    let dropped = false;
    for (const id of plan.drop) {
      if (this.holds(id)) continue;
      if (this.largeShown.has(id)) this.dropLarge(id);
      if (this.wheel?.liesOn(id)) this.wheel.stop();
      const img = this.tileImages.get(id);
      if (img) {
        this.tweens.killTweensOf(img);
        img.destroy();
        this.tileImages.delete(id);
        dropped = true;
      }
      const tile = TILE_BY_ID.get(id);
      if (tile) this.letGoTile(tile);
    }
    if (dropped) this.markWorldTiles();
    // A sheet that came while the picture map lay over the land.
    this.showCuts();
    if (queued) this.load.start();
  }

  private letGoTile(tile: WorldTile): void {
    cutTiles.delete(tile.id);
    if (this.textures.exists(tile.texture)) this.textures.remove(tile.texture);
  }

  private holds(id: string): boolean {
    return this.villageHeld && id === HOME_TILE_ID;
  }

  /** Hold the village's tile for the flight, or let it go again when it is far off. */
  private holdVillage(on: boolean): void {
    if (this.villageHeld === on) return;
    this.villageHeld = on;
    this.tileCol = Number.NaN;
    if (this.sys.isActive()) this.syncTiles();
  }

  private markWorldTiles(): void {
    const shown = [...this.tileImages.keys()].sort().join(' ');
    if (shown === this.markedWorldTiles) return;
    markState('worldTiles', (this.markedWorldTiles = shown));
    markState('tilesCut', [...this.tileImages.keys()].filter((id) => cutTiles.has(id)).sort().join(' '));
  }

  /** Current guide position in painting pixels, for the "you are here" pin on the world map. */
  currentMapPt(): Pt {
    return this.guideMapPt();
  }

  /** The map button, while at home: fast-hop straight to a sign (its id, or a place's) and ask or greet there. */
  goToPlace(id: string): void {
    // A game's name card left open under the map: the child picked somewhere else instead.
    if (this.card?.name === GAME_CARD) this.closeGameCard();
    const spot = findSpot(id) ?? spotFor(id);
    if (spot) this.hopToSpot(spot);
  }

  /** Fast-hop to any open point tapped on the world map, landing on the nearest walkable trail node. */
  hopToMapPoint(mapPt: Pt): void {
    if (this.card?.name === GAME_CARD) this.closeGameCard();
    const node = nearestNode(mapPt, this.openEdges());
    this.hopToNode(node);
  }

  /** Jump straight from a card of the picture map into a game on the home map (Maker Barn, Shell Shore, or a second door). */
  openHomeActivity(placeId: string, activityId: string): boolean {
    const door = findDoor(placeId, activityId);
    const node = HOME_PLAYS.find((p) => p.placeId === placeId)?.node ?? (door && doorNode(door));
    const world = findWorld(placeId);
    const spot = world ? allActivities(world).find((a) => a.id === activityId && a.kind) : undefined;
    if (!node || !spot) return false;
    if (this.card?.name === GAME_CARD) this.closeGameCard();
    this.hopToNode(node, () => this.whenAwake(() => this.open(placeId, spot)));
    return true;
  }

  /** Run `go` now, or, while the picture map or a game over the map still has this scene paused, right after it wakes: a game opened before that would be taken for the one that just closed. */
  private whenAwake(go: () => void): void {
    if (!this.sys.isPaused()) return go();
    const { RESUME, SHUTDOWN } = Phaser.Scenes.Events;
    const token = this.walkToken;
    const wake = (): void => {
      this.events.off(SHUTDOWN, drop);
      this.time.delayedCall(0, () => {
        if (token === this.walkToken) go();
      });
    };
    const drop = (): void => void this.events.off(RESUME, wake);
    this.events.once(RESUME, wake);
    this.events.once(SHUTDOWN, drop);
  }

  private hopToSpot(spot: HomeSpot): void {
    this.hopToNode(spotNode(spot), () => this.ask(spot, 'map'));
  }

  private hopToNode(node: TrailNode, after?: () => void): void {
    this.walkToken++;
    if (this.card) {
      this.card.destroy(true);
      this.card = null;
      this.cameras.main.setFollowOffset(0, 0);
      markState('card', 'none');
    }
    const dest = toScreen(TRAIL_NODES[node]);
    this.hero.stopWalk();
    this.hero.setPosition(dest.x, dest.y);
    this.hero.setDepth(dest.y);
    this.hero.puppet.play('land');
    if (this.buddyView) {
      this.buddyView.stopWalk();
      this.buddyView.setPosition(dest.x - 90, dest.y + 12);
      this.buddyView.setDepth(dest.y + 12);
    }
    this.restedAt = node;

    this.still = 0;
    this.svc.progress.setHomeAt(node);
    this.cameras.main.centerOn(dest.x, dest.y);
    this.syncTiles();
    this.syncLarge();
    const at = `${Math.round(this.hero.x)},${Math.round(this.hero.y)}`;
    markState('guideAt', (this.markedAt = at));
    markState('camX', (this.markedCamX = Math.round(this.cameras.main.scrollX)));
    markState('camY', (this.markedCamY = Math.round(this.cameras.main.scrollY)));
    // Playful golden sparkle burst on landing.
    if (!this.calm) {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        const star = this.add.circle(dest.x, dest.y - 36, 7, 0xffe066, 0.95).setDepth(dest.y + 40);
        this.tweens.add({
          targets: star,
          x: dest.x + Math.cos(a) * 48,
          y: dest.y - 36 + Math.sin(a) * 32 - 14,
          alpha: 0,
          scale: 0.2,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => star.destroy(),
        });
      }
    }
    after?.();
  }

  /**
   * The light little moment at the door of the building the child just walked out of
   * (PANT-2666): starts now, alongside the welcome-back line, and never holds anything up.
   */
  private playExitMoment(spot: HomeSpot): void {
    const placeId = (this.at && this.from ? paintedPlace(this.at, this.from)?.id : undefined) ?? spot.placeId ?? spot.id;
    const reduced = this.calm || detectDeviceFacts().reducedMotion;
    const params = new URLSearchParams(location.search);
    const hold = Number(params.get('exitHold'));
    this.exitMoment = new ExitMomentView(this, {
      door: toScreen(exitDoor(spot)),
      guide: this.hero,
      holdAt: params.has('exitHold') && Number.isFinite(hold) ? hold : undefined,
    });
    this.exitMoment.play(planExitMoment(placeId, reduced ? 'reduced' : this.qualityTier));
  }

  private get calm(): boolean {
    return this.svc.progress.child.calm;
  }

  /**
   * Interface motion is still: Calm, or the device asks for reduced motion
   * (ui-redo slice 5, AC3). The signs' glows, bobs and sways, the game signs'
   * hops and the "go in?" card's pulse loop for ever, so they ask this, not
   * only Calm (which also quiets sounds and puffs).
   */
  private get motionStill(): boolean {
    return reducedMotion(this.svc.progress.child.calm);
  }

  /** What else covers the map's word labels now (the guide tray), besides a game, a paused map or a DOM sheet. */
  private readonly labelCovers = new Set<string>();

  /** Something drawn over the map comes or goes: the word labels hide under it, so none peeks out round it. */
  private coverLabels(name: string, on: boolean): void {
    if (on) this.labelCovers.add(name);
    else this.labelCovers.delete(name);
    this.refreshLabels();
  }

  /** Show the word labels only when nothing covers the map (and the grown-ups' "Words on signs" is on). */
  private refreshLabels(): void {
    this.showLabels(!this.playing && !this.sys.isPaused() && !isCovered() && this.labelCovers.size === 0);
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

  /**
   * Where the guide stands at `p` (screen px) in full view: beside a signpost that would hide it, else
   * `p` (verify 12-20: out of the Writing cabin it stood behind the Writing sign). The side with the
   * less painted ground (a stall's crates, a shelf) under its feet wins.
   */
  private standClear(p: Pt): Pt {
    const signs = this.signPosts.map(({ img, scale }) => ({ x: img.x, y: img.y, half: (img.width * scale) / 2, height: SIGN_HEIGHT }));
    return clearOfSigns(p, signs, (q) => this.crowdedFeet(q));
  }

  private crowdedFeet(p: Pt): number {
    const s = HOME_MAP.scale;
    const feet = [-40, 0, 40].flatMap((dx) => [0, -25].map((dy) => ({ dx, dy })));
    return feet.filter(({ dx, dy }) => PAINTED_BLOCKERS.some((b) => insideOutline({ x: p.x / s + dx, y: p.y / s + dy }, b.outline))).length;
  }

  /** Only adjust a stop, never an intermediate junction, a seat or a walk with a pending action. */
  private makeRoomForFriends(): void {
    if (this.hero.walkingTo || this.hero.riding || this.sledWalk || this.flyIn || this.devEditing || this.playing) return;
    const waiting = [...this.friends.values()].filter((v) => v.visible);
    const crowd = (p: Pt): number => {
      const clear = this.standClear(p);
      if (clear.x !== p.x || p.x < WALK_BOUNDS.minX || p.x > WALK_BOUNDS.maxX) return 10;
      return this.crowdedFeet(p);
    };
    const stop = besideFriends(this.hero, waiting, crowd);
    if (stop !== this.hero) {
      this.hero.walkTo(stop.x, stop.y);
      return;
    }
    const buddy = this.buddyView;
    if (!buddy?.visible || this.holdBuddy) return;
    const target = buddy.walkingTo ?? buddy;
    if (!waiting.some((v) => nearFriend(target, v) || nearFriend(this.hero, v, 24))) return;
    // Stand on the free side of the guide. Keep this spot until the next walk,
    // otherwise the normal follow offset pulls the buddy straight back again.
    const beside = besideFriends(this.hero, [this.hero, ...waiting], crowd);
    if (beside === this.hero) return;
    this.buddyResting = true;
    buddy.walkTo(beside.x, beside.y);
  }

  private addHero(): void {
    const spot = this.arrivedSpot();
    const node = this.startNode();
    // The saved junction can be behind the same board as a freshly visited doorway.
    const start = this.standClear(toScreen(TRAIL_NODES[node]));
    this.childId = this.svc.progress.childId;
    if (spot) this.svc.progress.setHomeAt(node);
    this.restedAt = node;

    this.still = 0;
    const rig = parseRig(roundCreature);
    this.hero = new PuppetView(this, start.x, start.y, new Puppet(rig, this.svc.progress.walker, { seed: 11 }), { bounds: WALK_BOUNDS, flyOnDrag: true });
    const patch = this.svc.progress.child.clinicPatch;
    if (patch) this.hero.add(this.add.text(28, -74, patch === 'star' ? '⭐' : '💗', { fontSize: '48px' }).setOrigin(0.5));
    this.hero.setDepth(this.hero.y);
    this.hero.setName('guide');
    this.hero.onStep = (x, y, foot, dx, dy) => this.stampFootprint(this.hero, x, y, foot, dx, dy, true);
    dressWorn(this, this.hero.puppet, this.svc.progress.outfitOf(this.hero.puppet.skin));
    const hello = lineGroup('lantern.hello.');
    this.hero.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.card && !this.svc.lines.speaking) this.say(Phaser.Utils.Array.GetRandom(hello));
    });
    // Dragged, the guide lifts off and flies across the map (the camera follows the flight).
    this.hero.zone.on(Phaser.Input.Events.GAMEOBJECT_DRAG_START, () => {
      this.walkToken++;
      this.setDown = true;
    });
    // Released, it glides down and gently lands on the nearest walkable trail.
    this.hero.zone.on(Phaser.Input.Events.GAMEOBJECT_DRAG_END, () => {
      const land = nearestTrailPoint({ x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale }, this.openEdges());
      const at = toScreen(land);
      this.hero.flyTo(at.x, at.y);
    });
  }

  /** Friends waiting on the home map (Nubbin by the plaza, Bramble by the woods trail), plus any saved travel buddy. */
  private addFriend(): void {
    this.friends.clear();
    this.buddyView = null;
    this.buddyId = null;
    const rig = parseRig(roundCreature);
    for (const spot of friendsAtHome()) {
      const mapPt = this.devPatch?.friends[spot.id] ?? spot.at;
      const at = toScreen(mapPt);
      const view = new PuppetView(this, at.x, at.y, new Puppet(rig, spot.id, { seed: 5 + spot.id.length }), { interactive: false, bounds: WALK_BOUNDS });
      view.facing = spot.facing;
      view.setDepth(view.y);
      view.setName(`friend-${spot.id}`);
      dressWorn(this, view.puppet, this.svc.progress.outfitOf(view.puppet.skin));
      view.zone.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.card || this.devEditing) return;
        this.meetAndFollow(spot.id);
      });
      this.friends.set(spot.id, view);
      if (this.devAllowed) {
        this.devObjects.push({
          id: spot.id,
          kind: 'friend',
          label: spot.id,
          pt: { x: mapPt.x, y: mapPt.y },
          home: { x: spot.at.x, y: spot.at.y, rotation: 0, scale: 1 },
          radius: 56,
          moveTo: (nextPt) => {
            const s = toScreen(nextPt);
            view.setPosition(s.x, s.y);
            view.setDepth(s.y);
          },
        });
      }
    }
    this.syncBuddy();
  }

  private meetAndFollow(id: FriendId): void {
    this.svc.sound.play(FRIEND_GREET_TONES[id]);
    this.friends.get(id)?.puppet.play('wave');
    this.svc.progress.meetFriend(id);
    // While the guide pulls the cocoa sled, a friend tap delivers or waves: it never swaps the buddy or the rider (t-036).
    if (this.cocoa?.tapFriend(id)) {
      markState('metFriends', this.svc.progress.metFriends.join(','));
      return;
    }
    this.svc.progress.setBuddy(id);
    if (id === 'bramble') this.say(line('lantern.friend.bramble'));
    this.syncBuddy();
    if (id === MITTEN_STORY.friend) this.handleStoryEvent({ trigger: 'tapFriend' });
  }

  private syncBuddy(): void {
    const tailor = this.svc.progress.child.tailor;
    const id = tailor?.following ? 'tailored' : this.svc.progress.buddy ?? null;
    markState('metFriends', this.svc.progress.metFriends.join(','));
    markState('buddy', id ?? '');
    this.syncRider();
    if (id === this.buddyId && id !== 'tailored') return;
    this.buddyView?.destroy();
    this.buddyView = null;
    this.buddyId = id;
    if (!id) return;
    const start = buddyTarget(
      { x: this.hero.x, y: this.hero.y },
      this.hero.facing,
      { x: -10_000, y: -10_000 },
      WALK_BOUNDS,
    ) ?? { x: this.hero.x, y: this.hero.y };
    const rig = parseRig(roundCreature);
    const buddy = new PuppetView(this, start.x, start.y, new Puppet(rig, id === 'tailored' ? 'sprout' : id, { seed: 19 + id.length }), { interactive: false, bounds: WALK_BOUNDS });
    buddy.warmGlowEnabled = qualityProfile(this.qualityTier).warmLightPools;
    buddy.facing = this.hero.facing;
    buddy.setDepth(buddy.y);
    buddy.setName('buddy');
    buddy.onStep = (x, y, foot, dx, dy) => this.stampFootprint(buddy, x, y, foot, dx, dy, false);
    if (id === 'tailored' && tailor) fitPattern(buddy, tailor.pattern);
    else dressWorn(this, buddy.puppet, this.svc.progress.outfitOf(buddy.puppet.skin));
    buddy.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card) return;
      this.svc.sound.play(FRIEND_GREET_TONES[id === 'tailored' ? 'sprout' : id]);
      buddy.puppet.play('cheer');
      if (id === MITTEN_STORY.friend) this.handleStoryEvent({ trigger: 'tapFriend' });
    });
    this.buddyView = buddy;
    this.syncRider();
  }

  /**
   * A friend is shown once: walking as the walker, following the guide, riding in the cocoa sled, or
   * waiting at home. The walker wins over the rest (t-046: picking Nubbin by the plaza left the
   * standing Nubbin there too).
   */
  private syncRider(): void {
    this.still = 0;
    this.buddyResting = false;
    const id = this.svc.progress.buddy ?? null;
    const walker: string = this.hero.puppet.skin;
    const sewing = sewingOpen(this.svc.progress.child.stories ?? {}, dayOf(new Date()));
    const riding = this.cocoa?.riderId ?? null;
    for (const [fid, view] of this.friends) {
      const away = fid === walker || (sewing && fid === 'nubbin') || ((fid === id || fid === riding) && !(fid === 'pipkin' && this.stage?.waiting));
      view.setVisible(!away);
      if (view.zone.input) view.zone.input.enabled = !away;
    }
    markState('friendsShown', [...this.friends].filter(([, v]) => v.visible).map(([fid]) => fid).join(',') || 'none');
    if (this.buddyView) {
      const away = this.buddyId === walker || (sewing && this.buddyId === 'nubbin') || this.buddyId === riding || (this.buddyId === 'pipkin' && this.stage?.waiting);
      this.buddyView.setVisible(!away);
      if (this.buddyView.zone.input) this.buddyView.zone.input.enabled = !away;
    }
  }

  /** The cocoa kettle by Sled Hill, the sled toys, and a delivery that carries on from before. */
  private addCocoa(): void {
    this.cocoa = new CocoaDelivery({
      scene: this,
      svc: this.svc,
      hero: this.hero,
      walkBounds: WALK_BOUNDS,
      fx: { puff: FX_PUFF, glow: FX_GLOW },
      payoffDepth: SKILL_LABEL_DEPTH + 10,
      calm: () => this.calm,
      still: () => this.motionStill,
      busy: () => this.card !== null || this.leaving || this.playing || this.devEditing,
      say: (id) => this.say(id),
      friendView: (id) => (id === this.buddyId ? this.buddyView : (this.friends.get(id) ?? null)),
      sledArt: () => sledTextures(this),
      walkToNode: (node, done) => {
        this.walkAlong(node, done);
        const token = this.walkToken;
        return () => token === this.walkToken;
      },
      openEdges: () => this.openEdges(),
      riderChanged: () => this.syncRider(),
    });
    if (!GUIDE_STILL) this.cocoa.create();
  }

  /**
   * Zero-allocation pooled living footprints stamped beneath walking plushies (plan §3): soft snow
   * dimples where the snow lies, sand prints on Shell Shore, nothing on meadow, cobbles, decks or
   * ice. Each print points the way the plushie walked and is squashed onto the 2.5D ground plane.
   * The pool is sized so a print has finished fading before its slot is reused.
   */
  private stampFootprint(actor: PuppetView, x: number, y: number, foot: -1 | 1, dirX: number, dirY: number, playFoley: boolean): void {
    if (GUIDE_STILL) return;
    const mapPt = { x: x / HOME_MAP.scale, y: y / HOME_MAP.scale };
    const surface = surfaceAt(mapPt);
    const foley = playFoley && !this.calm && this.svc.sound.unlocked && this.time.now - this.lastFoleyAt >= 150;
    if (surface === 'none') {
      // Ice gets a soft tick instead of a crunch (Rich only); meadow, cobbles and decks stay quiet.
      if (foley && this.qualityTier === 'rich' && onIce(mapPt)) {
        this.lastFoleyAt = this.time.now;
        this.svc.sound.play([{ freq: 1240 + foot * 60, to: 980, ms: 18, wave: 'sine', vol: 0.05 }]);
      }
      return;
    }
    const tier = FOOTPRINT_TIERS[this.qualityTier];
    const style = PRINT_STYLE[surface];
    const key = printTextureKey(surface, printShapeFor(actor.puppet.skin, actor.activePlushVariant));
    const at = placePrint(x, y, foot, dirX, dirY, actor.scaleY || 1);
    const idx = this.footprintCursor % tier.pool;
    this.footprintCursor = (this.footprintCursor + 1) % tier.pool;
    let print = this.footprintPool[idx];
    if (!print || !print.scene) {
      ensureFootprintTextures(this);
      print = this.add.image(0, 0, key).setDepth(TILE_DEPTH + 1);
      this.footprintPool[idx] = print;
    } else {
      this.tweens.killTweensOf(print);
      if (print.texture.key !== key) print.setTexture(key);
    }
    print
      .setPosition(at.x, at.y)
      .setRotation(at.rotation)
      .setScale(at.scaleX, at.scaleY)
      .setAlpha(style.alpha)
      .setVisible(true);
    this.tweens.add({
      targets: print,
      alpha: 0,
      scaleX: at.scaleX * 0.85,
      scaleY: at.scaleY * 0.85,
      duration: tier.fadeMs[surface],
      ease: 'Sine.easeIn',
    });
    if (foley) {
      this.lastFoleyAt = this.time.now;
      const snowy = surface === 'snow';
      const baseHz = snowy ? 185 + (foot > 0 ? 18 : -14) : 145 + (foot > 0 ? 12 : -10);
      this.svc.sound.play([{ freq: baseHz, to: baseHz * 0.72, ms: 34, wave: 'triangle', vol: snowy ? 0.14 : 0.1 }]);
    }
  }

  /**
   * Canopy peek-a-boo fade (PANT-2632, plan §4): when the hero or buddy is behind a pine (feet above
   * its foot) and their body overlaps the canopy zone, the canopy eases to 35% so toddlers never lose
   * their plushie. A 12 px hysteresis stops edge flicker; the rustle fires once per entry, at most
   * once per tree every 1.2 s, and never in calm mode. No allocations per frame.
   */
  private tickTreeOcclusion(dt: number): void {
    if (!this.villageTrees.length) return;
    const hero = this.hero;
    const buddy = this.buddyView;
    const now = this.time.now;
    let changed = false;
    let settled = false;
    for (const tree of this.villageTrees) {
      if (!tree.img.visible) continue;
      const heroBehind = !hero.airborne && hidesBehind(tree, hero.x, hero.y, hero.scaleY || 1, tree.faded);
      const behind = heroBehind || (!!buddy && !buddy.airborne && hidesBehind(tree, buddy.x, buddy.y, buddy.scaleY || 1, tree.faded));
      if (behind && !tree.faded) this.rustleTree(tree, heroBehind, now);
      if (behind !== tree.faded) {
        tree.faded = behind;
        changed = true;
      }
      const was = tree.img.alpha;
      tree.img.alpha = stepCanopyAlpha(was, behind, dt);
      if (tree.img.alpha !== was && (tree.img.alpha === CANOPY_ALPHA || tree.img.alpha === 1)) settled = true;
    }
    // Only on a change, so the per-frame loop stays allocation-free.
    if (changed) markState('canopyFaded', this.villageTrees.filter((t) => t.faded).map((t) => t.id).join(' ') || 'none');
    // The alpha each faded canopy came to rest at, for the WebGL verify (PANT-2633, plan §6.3): only when a fade settles.
    if (settled) markState('canopyAlpha', this.villageTrees.filter((t) => t.img.alpha < 1).map((t) => `${t.id}:${t.img.alpha.toFixed(2)}`).join(' ') || 'none');
  }

  private rustleTree(tree: (typeof this.villageTrees)[number], byHero: boolean, now: number): void {
    if (this.calm || now - tree.lastRustleAt < RUSTLE_COOLDOWN_S * 1000) return;
    tree.lastRustleAt = now;
    // On a device that asks for less motion the boughs stay still and only the brush of the needles is heard.
    const still = this.motionStill;
    // Data for the tests: how far the boughs really swayed.
    const swayed = (degrees: number): void => markState('treeSwayed', `${tree.id}:${degrees.toFixed(1)}deg`);
    if (still) swayed(0);
    else {
      const { most, note } = measure(tree.img, 0);
      this.tweens.add({ targets: tree.img, angle: { from: -2.2, to: 0 }, duration: 320, ease: 'Sine.easeOut', onUpdate: note, onComplete: () => swayed(most.angle) });
    }
    if (!still && this.qualityTier === 'rich') {
      // One small snow puff shaken from the top third of the boughs.
      const size = tree.w * 0.18;
      const puff = this.add
        .image(tree.footX + (Math.random() - 0.5) * tree.w * 0.3, tree.footY - tree.h * 0.78, FX_PUFF)
        .setDisplaySize(size, size)
        .setAlpha(0.8)
        .setDepth(tree.footY + 1);
      this.tweens.add({ targets: puff, y: puff.y + tree.h * 0.12, alpha: 0, duration: 600, ease: 'Quad.easeIn', onComplete: () => puff.destroy() });
    }
    // A soft needle-brush rustle, for the hero only so a following buddy stays quiet.
    if (byHero && this.svc.sound.unlocked) {
      this.svc.sound.play([{ freq: 520, to: 340, ms: 70, wave: 'triangle', vol: 0.035 }]);
    }
  }

  // Story 1: Nubbin's Missing Mitten (PANT-2382) ------------------------------

  /** The friend puppet currently visible on the map (either waiting at home or following as a buddy). */
  private storyFriendView(id: FriendId): PuppetView | null {
    if (this.buddyId === id && this.buddyView) return this.buddyView;
    return this.friends.get(id) ?? null;
  }

  /** Sync the Story 1 picture bubble, mitten prop layer, and real wearable plushie model swap on Nubbin. */
  private syncStory(): void {
    this.stage.sync();
    this.storyBubble?.destroy();
    this.storyBubble = null;
    this.storyProp?.destroy();
    this.storyProp = null;
    this.storyHintRing?.destroy();
    this.storyHintRing = null;
    this.storyHintTimer?.remove(false);
    this.storyHintTimer = null;

    const sp = this.svc.progress.storyProgress(MITTEN_STORY.id);
    const beat = nextBeat(MITTEN_STORY, sp);
    const completed = !beat && (sp?.beat ?? 0) >= MITTEN_STORY.beats.length;
    markState('storyMitten', sp ? `${sp.beat}/${MITTEN_STORY.beats.length}${sp.keepsake ? ':kept' : ''}` : `0/${MITTEN_STORY.beats.length}`);

    // Real full-body wearable model swap: whenever Nubbin has his mittens back, swap to nubbin-mittens.webp!
    const friend = this.storyFriendView(MITTEN_STORY.friend);
    const nubbinVariant = completed || sp?.keepsake ? 'mittens' : null;
    if (friend && friend.puppet.skin === MITTEN_STORY.friend) {
      friend.setPlushVariant(nubbinVariant);
    }
    // The walker's model: Nubbin's mittens, or none once someone else walks (a walker switch keeps the one view).
    this.hero.setPlushVariant(this.hero.puppet.skin === MITTEN_STORY.friend ? nubbinVariant : null);
    if (GUIDE_STILL) return;

    // No bubble over a Nubbin who is hidden (he is the walker now, or away sewing).
    if (friend?.visible && (beat?.bubble === 'prop' || mittenReplayDue(this.svc.progress.child.stories ?? {}, dayOf(new Date())))) {
      const back = this.add.circle(0, 0, 32, 0xfffaf0, 0.95).setStrokeStyle(4, 0xd8b47c);
      const art = storyPropArt(this, MITTEN_STORY.prop, 42);
      const bubble = this.add.container(friend.x, friend.y - 210, [back, art]).setDepth(friend.y + 40).setName('story-bubble-mitten');
      if ((sp?.beat ?? 0) === 3 && !this.motionStill) {
        this.tweens.add({ targets: bubble, scale: 1.12, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.storyBubble = bubble;
    }

    const place = propPlace(MITTEN_STORY, sp?.beat ?? 0);
    if (place && typeof place === 'object' && 'lie' in place) {
      const at = toScreen(place.lie);
      const glow = this.add.image(0, 0, FX_GLOW).setDisplaySize(76, 76).setAlpha(0.75);
      const art = storyPropArt(this, MITTEN_STORY.prop, 44);
      const prop = this.add
        .container(at.x, at.y, [glow, art])
        .setSize(80, 80)
        .setDepth(at.y + 2)
        .setName('story-prop-mitten')
        .setInteractive({ useHandCursor: true });
      prop.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.card || this.leaving) return;
        this.svc.sound.play(Tones.sparkle);
        this.handleStoryEvent({ trigger: 'tapProp' });
      });
      this.storyProp = prop;
    } else if (place === 'hold') {
      const art = storyPropArt(this, MITTEN_STORY.prop, 36);
      this.storyProp = this.add.container(this.hero.x + this.hero.facing * 26, this.hero.y - 46, [art]).setDepth(this.hero.y + 6).setName('story-prop-held');
    }

    if (beat?.trigger === 'tapThing' && beat.thing) {
      const target = WORLD_THINGS.find((t) => t.id === beat.thing);
      if (target) {
        this.storyHintTimer = this.time.delayedCall(8000, () => {
          const at = toScreen(target.area);
          const ring = this.add.circle(at.x, at.y, Math.max(44, (target.area.width * HOME_MAP.scale) / 2), 0xffcc70, 0).setStrokeStyle(6, 0xffcc70, 0.85).setDepth(at.y + 10);
          if (!this.motionStill) this.tweens.add({ targets: ring, scale: 1.15, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          this.storyHintRing = ring;
        });
      }
    }
  }

  /** Keep the friend's picture bubble and held mitten riding with their characters. */
  private tickStory(): void {
    this.stage.tick();
    const friend = this.storyFriendView(MITTEN_STORY.friend);
    if (this.storyBubble && friend) {
      this.storyBubble.setVisible(friend.visible && !this.cocoa?.isWaiting(MITTEN_STORY.friend));
      this.storyBubble.setPosition(friend.x, friend.y - 210).setDepth(friend.y + 40);
    }
    if (this.storyProp && this.storyProp.name === 'story-prop-held') {
      this.storyProp.setPosition(this.hero.x + this.hero.facing * 26, this.hero.y - 46).setDepth(this.hero.y + 6);
    }
  }

  /** Advance Story 1 when the waiting beat's trigger happens. */
  private handleStoryEvent(event: { trigger: BeatTrigger; thing?: string }): boolean {
    const { progress } = this.svc;
    if (event.trigger === 'tapFriend' && mittenReplayDue(progress.child.stories ?? {}, dayOf(new Date()))) {
      // As in Soup and Shell, the greeting also plays the first beat.
      progress.replayStory(MITTEN_STORY.id);
    }
    const sp = progress.storyProgress(MITTEN_STORY.id);
    const beat = nextBeat(MITTEN_STORY, sp);
    if (!beat) return false;
    const tapCount = (sp?.step ?? 0) + 1;
    if (!beatDone(beat, { ...event, tapCount })) {
      if (beat.trigger === 'tapThing' && event.trigger === 'tapThing' && event.thing === beat.thing)
        this.svc.progress.stepStory(MITTEN_STORY.id);
      return false;
    }
    if (beat.trigger === 'tapProp' && heldProp(this.svc.progress.child.stories ?? {})) {
      this.say(line('lantern.story.paws-full'));
      return false;
    }
    const friend = this.storyFriendView(MITTEN_STORY.friend);
    if (beat.moment === 'shiver' && friend) {
      friend.puppet.play('shiver');
      this.driftStorySnow(friend);
    } else if (beat.moment === 'cheer' && friend) {
      this.celebrateMittenHandoff(friend);
    }
    const storyLines = lineGroup('lantern.story.');
    this.say(storyLines.includes(beat.line) ? beat.line : line('lantern.story.mitten.1'));
    const earned = this.svc.progress.advanceStory(MITTEN_STORY.id);
    if (earned) this.svc.sound.play(Tones.sparkle);
    this.syncStory();
    return true;
  }

  /**
   * Heartfelt 3-beat Beat 4 payoff for Nubbin's Missing Mitten:
   * 1) Mitten arcs visibly from the guide's paw onto Nubbin -> sparkle bloom swaps
   *    Nubbin's real plushie model into `nubbin-mittens.webp` wearing full mittens!
   * 2) Both plushies lean into a cozy warm hug + happy cheer bounce,
   * 3) Soft painted hearts float skyward with ascending bell harmonics.
   */
  private celebrateMittenHandoff(friend: PuppetView): void {
    const fromX = this.hero.x + this.hero.facing * 24;
    const fromY = this.hero.y - 46;
    const toX = friend.x;
    const toY = friend.y - 54;

    // 1. Arc the knit mitten to Nubbin, then bloom a warm golden sparkle as his full-mitten plush model swaps in
    const flyingMitten = this.add
      .container(fromX, fromY, [storyPropArt(this, MITTEN_STORY.prop, 40)])
      .setDepth(Math.max(this.hero.y, friend.y) + 60);
    this.tweens.add({
      targets: flyingMitten,
      x: toX,
      y: toY - 22,
      scale: 1.22,
      angle: 14,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => {
        const bloom = this.add.image(toX, toY, FX_GLOW).setDisplaySize(54, 54).setDepth(friend.y + 55);
        this.tweens.add({
          targets: bloom,
          displayWidth: 148,
          displayHeight: 148,
          alpha: 0,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => bloom.destroy(),
        });
        if (friend.puppet.skin === MITTEN_STORY.friend) friend.setPlushVariant('mittens');
        this.tweens.add({
          targets: flyingMitten,
          y: toY,
          scale: 0.4,
          angle: 0,
          alpha: 0,
          duration: 180,
          ease: 'Back.easeIn',
          onComplete: () => flyingMitten.destroy(),
        });
      },
    });

    // 2. Warm lean-in hug + happy cheer bounce
    const dirToFriend = friend.x >= this.hero.x ? 1 : -1;
    this.hero.facing = dirToFriend;
    friend.facing = dirToFriend === 1 ? -1 : 1;
    this.hero.puppet.play('cheer');
    friend.puppet.play('cheer');
    this.svc.sound.play(FRIEND_GREET_TONES[MITTEN_STORY.friend]);

    const lean = this.calm ? 4 : 9;
    thereAndBack(this, this.hero, { angle: dirToFriend * lean }, { duration: 260, hold: 280, ease: 'Sine.easeInOut' });
    thereAndBack(this, friend, { angle: -dirToFriend * lean }, { duration: 260, hold: 280, ease: 'Sine.easeInOut' });

    // 3. Burst of rising warm floating hearts between both plushies
    const mid = { x: (this.hero.x + friend.x) / 2, y: Math.min(this.hero.y, friend.y) - 95 };
    heartBurst(this, mid, this.calm ? 3 : 6, Math.max(this.hero.y, friend.y) + 80);
  }

  /** A small gust of snow drifting from Nubbin toward the west firs after Beat 1. */
  private driftStorySnow(from: PuppetView): void {
    const firs = WORLD_THINGS.find((t) => t.id === 'firs-west');
    if (!firs) return;
    const to = toScreen(firs.area);
    const count = this.calm ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const puff = this.add.image(from.x, from.y - 40, FX_PUFF).setDisplaySize(18, 18).setAlpha(0.85).setDepth(from.y + 20);
      this.tweens.add({
        targets: puff,
        x: Phaser.Math.Linear(from.x, to.x, 0.55) + (Math.random() - 0.5) * 40,
        y: Phaser.Math.Linear(from.y - 40, to.y, 0.55) + (Math.random() - 0.5) * 30,
        alpha: 0,
        delay: i * 90,
        duration: 800,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  /** A feathered warm light and a feathered cool shade: round gradients that fade to nothing at the rim. */
  private makeSoftTextures(): void {
    const soft = (key: string, rgb: string, stops: [number, number][]): void => {
      if (this.textures.exists(key)) return;
      const size = 128;
      const tex = createCanvasTexture(this, key, size, size);
      if (!tex) return;
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(${rgb}, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      tex.refresh();
    };
    // Lantern amber, strongest in a ring just past the board so it shows on white snow.
    soft(FX_GLOW, '255, 204, 112', [
      [0, 0.75],
      [0.55, 0.6],
      [0.8, 0.22],
      [1, 0],
    ]);
    soft(FX_SHADE, '52, 78, 120', [
      [0, 0.8],
      [0.55, 0.36],
      [1, 0],
    ]);
    // The garden beds' dark soil, solid in the middle so the vegetable under it is gone.
    soft(FX_SOIL, '62, 42, 32', [
      [0, 1],
      [0.6, 0.95],
      [1, 0],
    ]);
    soft(FX_PUFF, '251, 253, 254', [
      [0, 1],
      [0.5, 0.85],
      [1, 0],
    ]);
    soft(FX_SMOKE, '200, 204, 218', [
      [0, 0.9],
      [0.5, 0.7],
      [1, 0],
    ]);
    soft(FX_SMOKE_DARK, '128, 108, 97', [
      [0, 0.95],
      [0.7, 0.85],
      [1, 0],
    ]);
  }

  /** The skill labels over the signposts and under the game signs (tests read them as data-place-labels / data-game-labels). */
  private placeLabels: { id: string; text: string }[] = [];
  private gameLabels: { id: string; text: string }[] = [];
  /** The drawn labels: a place's can move to make room, a game's stays under its sign. */
  private labelViews: { view: Phaser.GameObjects.Container; fixed: boolean }[] = [];
  /** The grown-ups' "Words on signs" switch for this child (off by default, triage t-008): off, the labels never show. */
  private signWords = false;

  /**
   * Show the word labels, or hide them (under the book, the map, a game, today's path or the gate).
   * With "Words on signs" off they stay hidden whatever `show` says; tests read data-labels-shown.
   */
  private showLabels(show: boolean): void {
    const on = show && this.signWords;
    for (const l of this.labelViews) l.view.setVisible(on);
    markState('labelsShown', on ? '1' : '0');
  }

  /** No two skill labels may touch: the place labels move up or down until they are clear (tests read data-label-overlaps). */
  private spreadSkillLabels(): void {
    const boxes = this.labelViews.map((l) => ({ ...skillLabelBox(l.view), fixed: l.fixed }));
    spreadLabels(boxes).forEach((dy, i) => {
      this.labelViews[i]!.view.y += dy;
    });
    markState('labelOverlaps', String(labelOverlaps(this.labelViews.map((l) => skillLabelBox(l.view)))));
    // Nor may a place's label lie over the round picture of a game (ow-18): each stands right above its own label.
    const S = HOME_GAME_SIGN.size;
    const discs = this.labelViews.filter((l) => l.fixed).map((l) => ({ x: l.view.x, y: skillLabelBox(l.view).y - GAME_LABEL_GAP - S / 2 }));
    const covering = this.labelViews.filter((l) => {
      const b = skillLabelBox(l.view);
      return !l.fixed && discs.some((d) => Math.hypot(d.x - Phaser.Math.Clamp(d.x, b.x, b.x + b.width), d.y - Phaser.Math.Clamp(d.y, b.y, b.y + b.height)) < S / 2);
    });
    markState('labelsOnSigns', covering.map((l) => l.view.name.replace('skill-label-', '')).join(' ') || 'none');
    this.updateSkillLabelVisibility();
  }

  /**
   * Tame always-on skill-pill soup (PANT-2485): the sign labels near the guide
   * show, the distant ones fade out, and all of them hide while a "go in?" card
   * is open so nothing bleeds around the modal. A label is either solid or
   * gone, never see-through (ui-redo slice 1: half-faded tags washed out on
   * snow), and a showing label is kept inside the screen, below the top bar
   * and off the side edges, by shifting its tag (nudgeSkillLabel), never the
   * label's own spot.
   */
  private updateSkillLabelVisibility(dt = 1 / 60): void {
    if (!this.hero || !this.labelViews.length) return;
    if (this.card) {
      for (const l of this.labelViews) l.view.setAlpha(0);
      return;
    }
    const hx = this.hero.x;
    const hy = this.hero.y;
    const view = this.cameras.main.worldView;
    const zoom = this.cameras.main.zoom || 1;
    const safe = {
      left: view.x + LABEL_EDGE / zoom,
      right: view.right - LABEL_EDGE / zoom,
      top: view.y + (TOP_BAND + LABEL_EDGE) / zoom,
      bottom: view.bottom - LABEL_EDGE / zoom,
    };
    // About a fifth of a second from shown to gone.
    const step = Math.min(1, dt * 5);
    for (const l of this.labelViews) {
      const near = Math.hypot(l.view.x - hx, l.view.y - hy) <= LABEL_NEAR;
      const to = near ? 1 : 0;
      const a = l.view.alpha;
      l.view.setAlpha(Math.abs(to - a) <= step ? to : a + Math.sign(to - a) * step);
      if (l.view.alpha > 0) nudgeSkillLabel(l.view, safe);
    }
  }

  /**
   * A signpost: the symbol, with what is learned behind it in big words over it
   * (playtest check C7). The place's name shows on the card after a tap. Every
   * sign sways a little and takes a small hop now and then, so a child can see
   * it is something to tap.
   */
  private addSign(spot: HomeSpot, index: number): void {
    const mapPt = this.devPatch?.signs[spot.id] ?? spot.sign;
    const foot = toScreen(mapPt);
    const sign = this.add.image(foot.x, foot.y, signKey(spot.id)).setOrigin(0.5, 1).setDepth(foot.y).setName(`sign-${spot.id}`);
    const scale = SIGN_HEIGHT / sign.height;
    sign.setScale(scale);
    this.signPosts.push({ img: sign, scale });
    const place = spot.placeId ? findPlace(spot.placeId) : undefined;
    let labelView: Phaser.GameObjects.Container | null = null;
    if (place || spot.doors) {
      // Clear of the sign's hop, so the words stay still while the board moves.
      labelView = addSkillLabel(this, { id: spot.id, ...signLabelSpot(spot, foot), text: signSkill(spot), size: 'place', depth: SKILL_LABEL_DEPTH });
      this.labelViews.push({ view: labelView, fixed: false });
      this.placeLabels.push({ id: spot.id, text: signSkill(spot) });
    }
    // Crisp warm lantern halo behind the board plus two-layer grounded winter shadow
    // (angled directional cast shadow matching upper-left sun + tight base contact shade).
    const glow = this.add
      .image(foot.x, foot.y - SIGN_HEIGHT * 0.62, FX_GLOW)
      .setDisplaySize(sign.displayWidth + 118, SIGN_HEIGHT * 1.28)
      .setAlpha(GLOW_BRIGHT)
      .setDepth(foot.y - 3);
    const castShade = this.add
      .image(foot.x + 28, foot.y + 4, FX_SHADE)
      .setDisplaySize(sign.displayWidth + 78, 52)
      .setRotation(0.14)
      .setAlpha(0.46)
      .setDepth(foot.y - 2);
    const baseShade = this.add
      .image(foot.x + 4, foot.y - 2, FX_SHADE)
      .setDisplaySize(sign.displayWidth * 0.72 + 24, 28)
      .setAlpha(0.56)
      .setDepth(foot.y - 1);
    if (!this.motionStill) this.tweens.add({ targets: glow, alpha: { from: GLOW_BRIGHT, to: GLOW_DIM }, duration: 1500 + index * 110, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The guide's draggable zone is added later at depth 0. Keep the board tappable
    // even when a walker stands behind it, including at negative world coordinates.
    const hit = this.add.zone(foot.x, foot.y - SIGN_HEIGHT / 2, Math.max(170, sign.displayWidth + 34), SIGN_HEIGHT + 30)
      .setDepth(1).setInteractive({ useHandCursor: true });
    this.onOwnTap(hit, () => {
      if (this.card || this.leaving || this.devEditing) return;
      this.svc.sound.play(Tones.tap);
      thereAndBack(this, sign, { scaleX: scale * 1.12, scaleY: scale * 0.9 }, { duration: 90 });
      this.visit(spot);
    });
    if (this.devAllowed) {
      this.devObjects.push({
        id: spot.id,
        kind: 'sign',
        label: `sign:${spot.id}`,
        pt: { x: mapPt.x, y: mapPt.y },
        home: { x: spot.sign.x, y: spot.sign.y, rotation: 0, scale: 1 },
        radius: 64,
        moveTo: (nextPt) => {
          const nf = toScreen(nextPt);
          foot.x = nf.x;
          foot.y = nf.y;
          sign.setPosition(nf.x, nf.y).setDepth(nf.y);
          glow.setPosition(nf.x, nf.y - SIGN_HEIGHT * 0.62).setDepth(nf.y - 3);
          castShade.setPosition(nf.x + 28, nf.y + 4).setDepth(nf.y - 2);
          baseShade.setPosition(nf.x + 4, nf.y - 2).setDepth(nf.y - 1);
          hit.setPosition(nf.x, nf.y - SIGN_HEIGHT / 2);
          if (labelView) moveSkillLabel(labelView, signLabelSpot(spot, nf));
        },
      });
    }
    if (this.motionStill) return;
    this.tweens.add({ targets: sign, angle: { from: -2, to: 2 }, duration: 1700 + index * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // One sign after another takes a hop, like a wave going round the map.
    this.time.addEvent({
      delay: SIGN_HOP_EVERY,
      startAt: SIGN_HOP_EVERY - 900 - index * 450,
      loop: true,
      callback: () => {
        if (this.card || this.leaving || this.devEditing) return;
        thereAndBack(this, sign, { y: foot.y - 14, scaleX: scale * 0.95, scaleY: scale * 1.07 }, { duration: 170, ease: 'Quad.easeOut' });
      },
    });
  }

  /**
   * Foreground y-sorted 3D snowy diorama pine trees framing Lantern Hollow plaza
   * with directional winter-blue cast shadows so characters walk naturally in front
   * of and behind snow-laden boughs. Non-interactive so trails and signs stay clean.
   */
  private addVillageTrees(): void {
    const trees: readonly DevTreeEdit[] = this.devPatch
      ? effectiveTrees(this.devPatch, DEFAULT_VILLAGE_TREES)
      : DEFAULT_VILLAGE_TREES.map((t) => ({ id: t.id, x: t.x, y: t.y, kind: t.kind, h: t.h, flip: t.flip }));
    for (const t of trees) {
      this.spawnVillageTree(t);
    }
  }

  private spawnVillageTree(edit: DevTreeEdit): DevEditableObject | null {
    const homeTree = DEFAULT_VILLAGE_TREES.find((t) => t.id === edit.id);
    const key = treeTextureKey(edit.kind);
    if (!this.textures.exists(key)) return null;
    const foot = toScreen({ x: edit.x, y: edit.y });
    const img = this.add.image(foot.x, foot.y, key).setOrigin(0.5, 0.96).setDepth(foot.y);
    const scale = edit.h / img.height;
    img.setScale(edit.flip ? -scale : scale, scale);
    const dispW = Math.abs(img.displayWidth);

    const occEntry = {
      img,
      id: edit.id,
      kind: edit.kind,
      footX: foot.x,
      footY: foot.y,
      w: dispW,
      h: edit.h,
      faded: false,
      lastRustleAt: -Infinity,
    };
    this.villageTrees.push(occEntry);

    // Angled winter-blue cast shadow falling lower-right on the snow
    const castShade = this.add
      .image(foot.x + edit.h * 0.16, foot.y + 4, FX_SHADE)
      .setDisplaySize(dispW * 1.18, edit.h * 0.28)
      .setRotation(0.14)
      .setAlpha(0.52)
      .setDepth(foot.y - 2);
    // Tight base contact shade right under the trunk so it sits firmly in the snowdrift
    const baseShade = this.add
      .image(foot.x, foot.y + 2, FX_SHADE)
      .setDisplaySize(dispW * 0.65, edit.h * 0.15)
      .setAlpha(0.58)
      .setDepth(foot.y - 1);
    // Subtle warm fairy-light pool beneath the fairy-lit spruce trees
    const fairyGlow = edit.kind === 'spruce'
      ? this.add
          .image(foot.x, foot.y - edit.h * 0.14, FX_GLOW)
          .setDisplaySize(dispW * 1.15, edit.h * 0.42)
          .setAlpha(0.26)
          .setDepth(foot.y - 1)
      : null;

    const parts: Phaser.GameObjects.Image[] = fairyGlow ? [img, castShade, baseShade, fairyGlow] : [img, castShade, baseShade];
    for (const p of parts) this.richTreeObjs.push(p);

    const applyTreeTransform = (t: DevTreeEdit): void => {
      const nf = toScreen({ x: t.x, y: t.y });
      const sc = t.h / img.height;
      img.setPosition(nf.x, nf.y).setDepth(nf.y).setScale(t.flip ? -sc : sc, sc);
      const dw = Math.abs(img.displayWidth);
      occEntry.footX = nf.x;
      occEntry.footY = nf.y;
      occEntry.kind = t.kind;
      occEntry.w = dw;
      occEntry.h = t.h;
      castShade.setPosition(nf.x + t.h * 0.16, nf.y + 4).setDisplaySize(dw * 1.18, t.h * 0.28).setDepth(nf.y - 2);
      baseShade.setPosition(nf.x, nf.y + 2).setDisplaySize(dw * 0.65, t.h * 0.15).setDepth(nf.y - 1);
      fairyGlow?.setPosition(nf.x, nf.y - t.h * 0.14).setDisplaySize(dw * 1.15, t.h * 0.42).setDepth(nf.y - 1);
    };

    const setHidden = (hidden: boolean): void => {
      const showRich = qualityProfile(this.qualityTier).foregroundTrees;
      for (const p of parts) {
        p.setData('devHidden', hidden);
        p.setVisible(showRich && !hidden);
      }
    };

    if (edit.hidden) setHidden(true);

    const meta = { kind: edit.kind, h: edit.h, flip: edit.flip, added: edit.added };
    const handle: DevEditableObject = {
      id: edit.id,
      kind: 'tree',
      label: edit.id,
      pt: { x: edit.x, y: edit.y },
      home: homeTree ? { x: homeTree.x, y: homeTree.y, rotation: 0, scale: 1 } : undefined,
      radius: Math.max(58, edit.h * 0.42),
      hidden: Boolean(edit.hidden),
      treeMeta: meta,
      moveTo: (nextPt) => {
        applyTreeTransform({ id: edit.id, x: nextPt.x, y: nextPt.y, kind: meta.kind, h: meta.h, flip: meta.flip, added: meta.added });
      },
      setHidden,
      updateTree: (nextEdit) => {
        meta.h = nextEdit.h;
        meta.flip = nextEdit.flip;
        applyTreeTransform(nextEdit);
      },
    };
    if (this.devAllowed) this.devObjects.push(handle);
    return handle;
  }

  private addBakery(): void {
    const at = toScreen(BAKERY_SIGN);
    const key = 'village-bakery';
    const tex = this.textures.exists(key) ? this.textures.get(key) as Phaser.Textures.CanvasTexture
      : createCanvasTexture(this, key, 200, 200);
    if (!tex) return;
    const paint = () => {
      const p = tex.context;
      p.setTransform(2, 0, 0, 2, 0, 0);
      p.clearRect(0, 0, 100, 100);
      p.fillStyle = '#fff3cf';
      p.beginPath();
      p.arc(50, 50, 47, 0, Math.PI * 2);
      p.fill();
      p.strokeStyle = '#7a3634';
      p.lineWidth = 5;
      p.stroke();
      pastry(p, this.svc.progress.child.bakeryCake ?? { ...freshCake(), left: 'rose', right: 'rose' });
      tex.refresh();
    };
    paint();
    const sign = this.add.image(at.x, at.y, key).setDisplaySize(112, 112).setDepth(at.y + 80);
    sign.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      if (pointerTravel(pointer) >= 12) return;
      if (this.card || this.leaving || this.playing || this.devEditing || this.flyIn || isCovered()) return;
      const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
      const enabled = hud?.enabled ?? false;
      if (hud) hud.enabled = false;
      this.playing = true;
      pauseNow(this);
      const dismiss = openBakery(this.svc, () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
        if (this.scene.isPaused()) {
          if (hud) hud.enabled = enabled;
          paint();
          this.scene.resume();
        }
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    });
  }

  /**
   * The painted houses are the biggest, warmest things on the map, so a small child taps
   * them first. A tap on a house does the same as a tap on its sign.
   */
  private addHouses(): void {
    HOME_HOUSES.forEach((house, idx) => {
      const spot = HOME_SPOTS.find((s) => s.id === house.id);
      if (!spot) return;
      const at = toScreen(house);
      const w = house.width * HOME_MAP.scale;
      const h = house.height * HOME_MAP.scale;
      if (house.doorstep !== false) this.lightDoorstep(spot, at, w, h, idx);
      const zone = this.add.zone(at.x, at.y, w, h).setInteractive({ useHandCursor: true }).setName(`house-${house.id}`);
      this.onOwnTap(zone, () => {
        if (this.card || this.leaving || this.devEditing) return;
        this.svc.sound.play(Tones.tap);
        this.visit(spot);
      });
    });
    for (const building of SIGN_BUILDINGS) {
      const spot = findSpot(building.id);
      if (!spot) continue;
      const outline = building.outline.map(([x, y]) => toScreen({ x, y }));
      const left = Math.min(...outline.map((p) => p.x));
      const top = Math.min(...outline.map((p) => p.y));
      const width = Math.max(...outline.map((p) => p.x)) - left;
      const height = Math.max(...outline.map((p) => p.y)) - top;
      const zone = this.add
        .zone(left + width / 2, top + height / 2, width, height)
        .setDepth(BUILDING_DEPTH)
        .setInteractive({
          hitArea: new Phaser.Geom.Polygon(outline.map((p) => ({ x: p.x - left, y: p.y - top }))),
          hitAreaCallback: Phaser.Geom.Polygon.Contains,
          useHandCursor: true,
        })
        .setName(`building-${building.name}`);
      this.onOwnTap(zone, () => {
        if (this.card || this.leaving || this.devEditing) return;
        this.svc.sound.play(Tones.tap);
        this.visit(spot);
      });
    }
  }

  /**
   * A tap on `zone`: a press that began on it and the lift of that same press. A finger that walked the guide and
   * comes up over it, or that the map scrolled under, does nothing (docs/decisions.md, 2026-12-27), nor does one
   * finger that slides over it while another rests there.
   */
  private onOwnTap(zone: Phaser.GameObjects.Zone, tapped: (p: Phaser.Input.Pointer) => void): void {
    /** Per pointer, when its press on this zone began: a press that ended unheard (a pause) is never taken for a later one. */
    const pressed = new Map<number, number>();
    zone.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => pressed.set(p.id, p.downTime));
    zone.on(Phaser.Input.Events.POINTER_OUT, (p: Phaser.Input.Pointer) => pressed.delete(p.id));
    zone.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      const own = pressed.get(p.id) === p.downTime;
      pressed.delete(p.id);
      if (own) tapped(p);
    });
  }

  /** The lamplight in front of a house whose door faces us (`at`, `w`, `h`: its box on screen). */
  private lightDoorstep(spot: HomeSpot, at: Pt, w: number, h: number, idx: number): void {
    const doorAt = toScreen(exitDoor(spot));
    // Warm lamplit snow pool spilling out onto the doorstep
    this.richGlowObjs.push(
      this.add
        .image(at.x, at.y + h * 0.44, FX_GLOW)
        .setDisplaySize(w * 0.85, h * 0.42)
        .setAlpha(0.32)
        .setDepth(at.y + h * 0.35),
    );
    // Main Village Center doorway threshold lantern glow (PANT-2818): gentle hearth pulse on Rich, calm rest in Calm/Lite.
    const doorGlow = this.add
      .image(doorAt.x, doorAt.y - 10, FX_GLOW)
      .setDisplaySize(96, 72)
      .setAlpha(0.28)
      .setDepth(doorAt.y - 2);
    this.richGlowObjs.push(doorGlow);
    if (!this.calm && !detectDeviceFacts().reducedMotion) {
      this.tweens.add({
        targets: doorGlow,
        alpha: { from: 0.22, to: 0.42 },
        duration: 2400 + idx * 380,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** The answer to a tap that sends nobody anywhere: the soft sound, and the guide waves, unless he is on his way, in the air, spinning or away with the sled. */
  private waveAtTap(): void {
    tapNudge(this, this.hero, 'guide', { bounce: false });
    if (!this.hero.walkingTo && !this.hero.airborne && !this.spinning && !this.sledRiding) this.hero.puppet.play('wave');
  }

  /**
   * An invisible strip behind the top bar's buttons and just round them that takes the taps, so a finger that
   * misses a button does not walk to what lies under it. Between the two groups the land is land like any other: a path that
   * leads up the screen shows there, and a child taps it (walk of the west, F4). Nothing is painted here: a white band behind
   * the bar washed out the top of the map and showed a line along its edge on WebGL (founder playtest 2026-12-05).
   */
  private addTopBand(): void {
    // No handler of its own: the tap and layout sweeps know it by that. The scene's own touch handler answers.
    const band = this.topBand = this.add.zone(GAME_WIDTH / 2, TOP_BAND / 2, GAME_WIDTH, TOP_BAND).setScrollFactor(0).setDepth(TOP_BAND_DEPTH).setInteractive();
    // A signpost that shows between the buttons still answers there. The buttons are in the HUD's own scene and come first.
    if (band.input) band.input.hitAreaCallback = (box: Phaser.Geom.Rectangle, x: number, y: number): boolean => {
      if (!box.contains(x, y) || !HUD_BOXES.some((b) => x >= b.left - HUD_MISS && x <= b.right + HUD_MISS && y <= b.bottom + HUD_MISS)) return false;
      const w = this.cameras.main.getWorldPoint(x, y);
      return !this.signPosts.some(({ img }) => Math.abs(w.x - img.x) <= img.displayWidth / 2 && w.y <= img.y && w.y >= img.y - SIGN_HEIGHT);
    };
  }

  /** Walk the trail to a sign (or to its games, for a place played on the map), then ask or greet there, in full view beside its signpost. */
  private visit(spot: HomeSpot): void {
    this.walkAlong(spotNode(spot), () => {
      const at = { x: this.hero.x, y: this.hero.y };
      const clear = this.standClear(at);
      if (clear.x === at.x && clear.y === at.y) return this.ask(spot);
      const token = this.walkToken;
      this.hero.walkTo(clear.x, clear.y, () => token === this.walkToken && this.ask(spot));
    });
  }

  /** The trail stretches walkable now: the open trails plus any secret path the child has found (PANT-2652). */
  private openEdges(): OpenEdges {
    return openTrailEdges(this.svc.progress.errands);
  }

  private walkAlong(to: keyof typeof TRAIL_NODES, done?: () => void): void {
    const token = ++this.walkToken;
    const from = { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
    const points = walkTo(from, to, this.openEdges()).map(toScreen);
    this.hero.walkPath(points, () => {
      if (token === this.walkToken) done?.();
    });
  }

  /**
   * The "go in?" card: the sign's picture, its word, any stars this child has
   * earned in the rooms behind it, and two buttons. It waits as long as the child likes; nothing is on a
   * timer, and tapping outside it means stay.
   */
  private ask(spot: HomeSpot, source: 'trail' | 'map' = 'trail'): void {
    if (this.card || this.leaving) return;
    // The HUD map lets the child leave and resume a delivery. Trail signs still remind them.
    if (source === 'trail' && this.cocoa?.carrying) {
      this.cocoa.cocoaFirst();
      return;
    }
    if (spot.room) {
      this.askRoom(spot);
      return;
    }
    // An open-air sign has no room to go into: the guide greets the child where its games stand.
    if (spot.doors) {
      this.greet(spot);
      return;
    }
    const place = spot.placeId ? findPlace(spot.placeId) : undefined;
    const open = place !== undefined && isOpen(place);
    if (!open) {
      this.hero.puppet.play('wave');
      this.say(line('lantern.soon'));
      return;
    }

    // A place played on the map has no card: the guide greets the child where its games stand.
    if (playedAtHome(place.id)) {
      this.greet(spot);
      return;
    }

    const asks = lineGroup('lantern.ask.');
    const askId = `lantern.ask.${spot.id}`;
    this.say(asks.includes(askId) ? askId : line('lantern.ask.any'));

    // The card sits on the side away from the guide, and the camera slides the guide into the
    // middle of the open side, so the child still sees who is talking.
    const minScroll = WORLD_SCREEN.x;
    const maxScroll = Math.max(minScroll, WORLD_SCREEN.x + WORLD_SCREEN.width - GAME_WIDTH);
    const placed = placeCard(this.hero.x, this.cameras.main.scrollX, GAME_WIDTH, minScroll, maxScroll);
    this.cameras.main.setFollowOffset(placed.guideX - GAME_WIDTH / 2, 0);
    const shown = showAskCard(this, {
      cardX: placed.cardX,
      picture: signKey(spot.id),
      word: spot.word,
      stars: signStars(spot, this.svc.progress, this.svc.visitor()),
      depth: CARD_DEPTH,
      calm: this.motionStill,
      onTap: () => this.svc.sound.play(Tones.tap),
      onGo: () => this.closeCard('go', place.id, spot.zoneId),
      onStay: () => this.closeCard('stay'),
    });
    this.card = shown.container;
    markState('cardGo', `${shown.goAt.x},${shown.goAt.y}`);
    markState('cardStay', `${shown.stayAt.x},${shown.stayAt.y}`);
    markState('cardSide', placed.side);
    markState('card', spot.id);
  }

  /** The guide waves and says what there is to play here, on the map itself. */
  private greet(spot: HomeSpot): void {
    this.hero.puppet.play('wave');
    const hereId = `lantern.here.${spot.id}`;
    const here = lineGroup('lantern.here.').includes(hereId) ? hereId : line('lantern.here.any');
    // The picture map's card of an open-air sign says the same line: one still being said is not begun again.
    if (this.svc.lines.speaking?.id !== here) this.say(here);
  }

  /** The same "go in?" card as a holiday cottage, for a painted room that is not a learning place. */
  private askRoom(spot: HomeSpot): void {
    const asks = lineGroup('lantern.ask.');
    const askId = `lantern.ask.${spot.id}`;
    this.say(asks.includes(askId) ? askId : line('lantern.ask.any'));
    const minScroll = WORLD_SCREEN.x;
    const maxScroll = Math.max(minScroll, WORLD_SCREEN.x + WORLD_SCREEN.width - GAME_WIDTH);
    const placed = placeCard(this.hero.x, this.cameras.main.scrollX, GAME_WIDTH, minScroll, maxScroll);
    this.cameras.main.setFollowOffset(placed.guideX - GAME_WIDTH / 2, 0);
    const shown = showAskCard(this, {
      cardX: placed.cardX,
      picture: signKey(spot.id),
      word: spot.word,
      stars: 0,
      depth: CARD_DEPTH,
      calm: this.motionStill,
      onTap: () => this.svc.sound.play(Tones.tap),
      onGo: () => this.closeCard('go', spot.id),
      onStay: () => this.closeCard('stay'),
    });
    this.card = shown.container;
    markState('cardGo', `${shown.goAt.x},${shown.goAt.y}`);
    markState('cardStay', `${shown.stayAt.x},${shown.stayAt.y}`);
    markState('cardSide', placed.side);
    markState('card', spot.id);
  }

  private closeCard(answer: 'go' | 'stay', placeId?: string, zoneId?: string): void {
    const card = this.card;
    if (!card) return;
    this.card = null;
    card.destroy(true);
    this.cameras.main.setFollowOffset(0, 0);
    markState('card', 'none');
    if (answer === 'stay' || !placeId) {
      this.say(line('lantern.stay'));
      return;
    }
    this.rested();
    this.leaving = true;
    this.svc.sound.play(Tones.door);
    this.say(line('lantern.go'));
    this.hero.puppet.play('cheer');
    const reduced = this.calm || detectDeviceFacts().reducedMotion;
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const holdRaw = params?.has('enterHold') ? Number(params.get('enterHold')) : NaN;
    this.entranceMoment?.cancel();
    this.entranceMoment = playEntranceMoment(this, {
      placeId,
      variant: reduced ? 'reduced' : this.qualityTier,
      holdAt: Number.isFinite(holdRaw) ? holdRaw : undefined,
      onEnter: () => {
        this.entranceMoment = null;
        const { nav } = this.svc;
        if (!(zoneId ? nav.enterZone(placeId, zoneId) : nav.enterWorld(placeId))) this.leaving = false;
      },
    });
  }

  // Games played on the map itself ------------------------------------------------

  /**
   * A played-on-the-map place's games stand at its `HomePlay.node` (`HOME_PLAYS`)
   * and open over the map: no "go in?" card and no flat screen in between. So do the games of other
   * places that have a second door by an open-air sign (`HOME_DOORS`).
   * Stars, stickers and levels are saved under the same place and game as before.
   */
  private addGames(): void {
    markState('homeGame', 'none');
    const at: string[] = [];
    // One parade for the whole map: the last critter found, at whichever place, earns its star.
    const critters = critterSpots(WORLDS);
    const parade = new Peekaboo(this.svc.progress.mode, critters, (id) => this.svc.progress.hasFind(id));
    for (const play of HOME_PLAYS) {
      const world = findWorld(play.placeId);
      if (!world) continue;
      play.games.forEach((g, i) => {
        const spot = allActivities(world).find((a) => a.id === g.activityId);
        if (!spot?.kind) return;
        this.addGame(play.placeId, g, gameNode(play, g), spot, i);
        at.push(`${play.placeId}/${spot.id}:${Math.round(toScreen(g.at).x)},${Math.round(toScreen(g.at).y)}`);
      });
      this.addCritters(play, parade, critters);
    }
    for (const { door, world, game } of HOME_SPOTS.flatMap(signDoors)) {
      if (!game.kind) continue;
      const press = this.addGame(world.id, door, doorNode(door), game, HOME_DOORS.indexOf(door));
      this.addDoorThing(door, press);
      at.push(`${world.id}/${game.id}:${Math.round(toScreen(door.at).x)},${Math.round(toScreen(door.at).y)}`);
    }
    this.addSpotCritters(parade, critters);
    markState('homeCritter', this.critters.join(' ') || 'none');
    markState('homeGames', at.join(' '));
    markState('gameLabels', labelList(this.gameLabels));
    this.spreadSkillLabels();
    markState('homeEarned', this.earned.join(' '));

    // A finished game reports back; the reward happens here on the map.
    const onDone = (d: ActivityDone): void => {
      const world = findWorld(d.worldId);
      const spot = world && (playedAtHome(world.id) || findDoor(d.worldId, d.activityId)) ? allActivities(world).find((a) => a.id === d.activityId) : undefined;
      if (world && spot) this.reward(world, spot);
    };
    const onResume = (): void => {
      this.playing = false;
      markState('homeGame', 'none');
      this.refreshLabels(); // today's path, the grown-ups' gate or the guide tray may still be over the map
      this.tileCol = Number.NaN;
      this.syncTiles();
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    // The book and the map pause the map under them: its word labels hide, so none peeks out round the sheet (ui-redo slice 3).
    const onPause = (): void => this.showLabels(false);
    // Today's path and the grown-ups' gate are DOM sheets that don't pause the map: they say when they cover it.
    const onCover = (): void => this.refreshLabels();
    this.game.events.on(DOM_COVER, onCover);
    markState('signWords', this.signWords ? 'on' : 'off');
    onCover();
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.on(Phaser.Scenes.Events.PAUSE, onPause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(DOM_COVER, onCover);
      this.game.events.off(ACTIVITY_DONE, onDone);
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.events.off(Phaser.Scenes.Events.PAUSE, onPause);
    });
  }

  /**
   * One game's round picture sign, with its star pinned to the corner (pale until earned). `node` is the junction
   * it is walked to by. Returns what a tap on it does, for a second thing that opens the same game.
   */
  private addGame(placeId: string, g: HomeGame, node: TrailNode, spot: ActivitySpot, index: number): () => void {
    const S = HOME_GAME_SIGN;
    const key = `${placeId}/${spot.id}`;
    const mapPt = this.devPatch?.games[key] ?? g.at;
    const at = toScreen(mapPt);
    // Where the guide stands to play it: moves with the sign (Dev Mode drags them together).
    let stand: Pt = { x: g.stand.x + mapPt.x - g.at.x, y: g.stand.y + mapPt.y - g.at.y };
    const foot = at.y + S.size / 2;
    const shade = this.add
      .image(at.x + 8, foot, FX_SHADE)
      .setDisplaySize(S.size + 34, 36)
      .setAlpha(0.5)
      .setDepth(foot - 1);
    // The painted medallion (wood, with a cap of snow), sized so its round face is the sign's size; the kind's
    // badge (C7) sits on its lower left, as it does on the flat signs.
    const sign = this.add.image(at.x, at.y, gameSignKey(spot.id)).setOrigin(0.5, 0.54).setDepth(foot).setName(`game-${key}`);
    const scale = (S.size + 10) / sign.width;
    sign.setScale(scale);
    const badge = this.add
      .image(at.x - S.pin.dx, at.y + S.size / 2 - 14, badgeTexture(this, gameFamily(spot.kind!), 15))
      .setDepth(foot + 1);
    const pin = this.add
      .image(at.x + S.pin.dx, at.y + S.pin.dy, emptyStar(this))
      .setScale(S.pin.scale)
      .setDepth(foot + 1)
      .setName(`game-star-${key}`);
    let bob = this.motionStill ? null : this.tweens.add({ targets: [sign, pin, badge], y: '-=8', duration: 1000 + index * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The game's skill under its sign: the guide stands over the sign to play, and the signs are too close for words over each.
    const skill = kindSkillLabel(spot.kind!);
    const labelView = addSkillLabel(this, { id: key, x: at.x, y: foot + GAME_LABEL_GAP, text: skill, size: 'homeGame', side: 'under', depth: SKILL_LABEL_DEPTH });
    this.labelViews.push({ view: labelView, fixed: true });
    this.gameLabels.push({ id: key, text: skill });
    this.showEarned.set(key, () => {
      bob?.stop();
      sign.setY(at.y);
      badge.setY(at.y + S.size / 2 - 14);
      pin.setY(at.y + S.pin.dy).setTexture(Tex.Star);
      this.earned.push(key);
      markState('homeEarned', this.earned.join(' '));
    });
    if (this.svc.progress.isDone(placeId, spot.id)) this.showEarned.get(key)!();

    const kind = spot.kind!;
    const hit = this.add.zone(at.x, at.y, S.touch, S.touch).setInteractive({ useHandCursor: true }).setName(`game-hit-${key}`);
    const press = (): void => {
      if (this.card || this.leaving || this.playing || this.devEditing) return;
      this.svc.sound.play(Tones.tap);
      thereAndBack(this, sign, { scaleX: scale * 1.12, scaleY: scale * 0.9 }, { duration: 90 });
      // The guide walks over, then the name card asks: the big picture, the game's name said and written.
      this.walkBeside(node, stand, () => this.askGame(placeId, spot, kind));
    };
    hit.on(Phaser.Input.Events.POINTER_UP, press);
    if (this.devAllowed) {
      this.devObjects.push({
        id: key,
        kind: 'game',
        label: spot.id,
        pt: { x: mapPt.x, y: mapPt.y },
        home: { x: g.at.x, y: g.at.y, rotation: 0, scale: 1 },
        radius: 54,
        moveTo: (nextPt) => {
          bob?.stop();
          bob = null;
          stand = { x: g.stand.x + nextPt.x - g.at.x, y: g.stand.y + nextPt.y - g.at.y };
          const na = toScreen(nextPt);
          const nf = na.y + S.size / 2;
          at.x = na.x;
          at.y = na.y;
          shade.setPosition(na.x + 8, nf).setDepth(nf - 1);
          sign.setPosition(na.x, na.y).setDepth(nf);
          badge.setPosition(na.x - S.pin.dx, na.y + S.size / 2 - 14).setDepth(nf + 1);
          pin.setPosition(na.x + S.pin.dx, na.y + S.pin.dy).setDepth(nf + 1);
          hit.setPosition(na.x, na.y);
          labelView.setPosition(na.x, nf + 6);
        },
      });
    }
    return press;
  }

  /** The painted thing of a second door (the easel, a table) answers a tap as its round sign does; the sign's bounce shows they are one game. */
  private addDoorThing(door: HomeDoor, press: () => void): void {
    const { outline } = door.thing;
    const at = toScreen(door.thing);
    const s = HOME_MAP.scale;
    const zone = this.add
      .zone(at.x, at.y, door.thing.width * s, door.thing.height * s)
      .setInteractive({ useHandCursor: true })
      .setName(`door-${door.placeId}/${door.activityId}`);
    // The huts of Word Beach stand one behind the other: a box round one takes its neighbour's roof too.
    const corner = { x: door.thing.x - door.thing.width / 2, y: door.thing.y - door.thing.height / 2 };
    if (outline && zone.input) zone.input.hitAreaCallback = (_box: Phaser.Geom.Rectangle, x: number, y: number): boolean => insideOutline({ x: corner.x + x / s, y: corner.y + y / s }, outline);
    this.onOwnTap(zone, press);
  }

  /** The child's last free drawing hangs on the easel; the guide says so once for each, never over himself or a card. */
  private addEasel(): void {
    const { pictures, lines, sound } = this.svc;
    this.easel = new EaselPicture({
      scene: this,
      pictures,
      lines,
      child: this.childId,
      depth: EASEL_DEPTH,
      painted: () => this.tileImages.get(EASEL_TILE_ID)?.alpha === 1,
      free: () =>
        !this.card && !this.leaving && !this.playing && !this.devEditing && !this.flyIn && !this.dragging && !isCovered() &&
        !this.sledWalk && !this.sledRiding && !this.spinning && !this.exitMoment?.playing &&
        !this.hero.walkingTo && !this.hero.airborne && !this.hero.riding,
      unlocked: () => sound.unlocked,
      onTell: () => this.hero.puppet.play('wave'),
    });
  }

  /**
   * The name card before a game (W21c): the same card as before a place,
   * with the game's big picture and its name, said as the card opens. Play
   * opens the game; Not now (or a tap outside) stays on the map.
   */
  private askGame(placeId: string, spot: ActivitySpot, kind: ActivityKind): void {
    if (this.card || this.leaving || this.playing) return;
    if (this.cocoa?.carrying) {
      this.cocoa.cocoaFirst();
      return;
    }
    const name = gameNameLine(kind);
    if (this.svc.lines.speaking?.id !== name) this.say(name);
    const minScroll = WORLD_SCREEN.x;
    const maxScroll = Math.max(minScroll, WORLD_SCREEN.x + WORLD_SCREEN.width - GAME_WIDTH);
    const placed = placeCard(this.hero.x, this.cameras.main.scrollX, GAME_WIDTH, minScroll, maxScroll);
    this.cameras.main.setFollowOffset(placed.guideX - GAME_WIDTH / 2, 0);
    const key = `${placeId}/${spot.id}`;
    const shown = showAskCard(this, {
      cardX: placed.cardX,
      picture: STICKER_TEX[gameArt(placeId, spot.id) ?? spot.sticker],
      badge: badgeTexture(this, gameFamily(kind), CARD_BADGE),
      word: gameName(kind),
      depth: CARD_DEPTH,
      calm: this.motionStill,
      onTap: () => this.svc.sound.play(Tones.tap),
      onGo: () => {
        this.closeGameCard();
        this.open(placeId, spot);
      },
      onStay: () => {
        this.closeGameCard();
        this.say(line('lantern.stay'));
      },
    });
    this.card = shown.container.setName(GAME_CARD);
    markState('gameCardGo', `${shown.goAt.x},${shown.goAt.y}`);
    markState('gameCardStay', `${shown.stayAt.x},${shown.stayAt.y}`);
    markState('gameCardName', gameName(kind));
    markState('gameCardKind', gameFamily(kind).kind);
    markState('gameCard', key);
  }

  private closeGameCard(): void {
    this.card?.destroy(true);
    this.card = null;
    this.cameras.main.setFollowOffset(0, 0);
    markState('gameCard', 'none');
  }

  /** Walk to a spot among a place's games: straight there from close by with nothing in the way, otherwise along the trail to the place first. */
  private walkBeside(node: TrailNode, spot: Pt, done: () => void): void {
    const to = toScreen(spot);
    const last = (): void => {
      const token = this.walkToken;
      this.hero.walkTo(to.x, to.y, () => token === this.walkToken && done());
    };
    const from = { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
    const throughSomething = PAINTED_BLOCKERS.some((b) => shareInside(from, spot, b.outline) * Phaser.Math.Distance.BetweenPoints(from, spot) > BRUSH_PAST);
    if (!throughSomething && Phaser.Math.Distance.Between(this.hero.x, this.hero.y, to.x, to.y) < STRAIGHT_WALK) {
      this.walkToken++;
      last();
    } else this.walkAlong(node, last);
  }

  /** The game's panel opens over the map, which waits under it until the panel closes. */
  private open(placeId: string, spot: ActivitySpot): void {
    if (!spot.kind || this.playing) return;
    this.rested(); // the map stops under the game before the guide has stood still long enough
    this.playing = true;
    this.dragging = false;
    // The map's word labels sit above everything on the map, so they would show through round the game's name card.
    this.showLabels(false);
    markState('homeGame', `${placeId}/${spot.id}`);
    const launch: ActivityLaunch = { worldId: placeId, activityId: spot.id, kind: spot.kind, from: SceneKey.Hub, noCloud: true };
    this.scene.launch(SceneKey.Activity, launch);
    pauseNow(this);
  }

  /** A game on the map is finished: a new star (with its sticker), or the place's "again" line if it was already earned. */
  private reward(world: WorldDef, spot: ActivitySpot): void {
    const { progress } = this.svc;
    if (!progress.complete(world.id, spot.id)) {
      progress.replayed(world.id, spot.id); // a heart for playing again (PANT-2640)
      this.say(world.againLine);
      return;
    }
    this.svc.sound.play(Tones.sparkle);
    this.showEarned.get(`${world.id}/${spot.id}`)?.();
    const pin = this.children.getByName(`game-star-${world.id}/${spot.id}`) as Phaser.GameObjects.Image | null;
    if (pin) {
      // A copy of the star lifts off the sign and flies up to the star counter (which stays put while the map scrolls).
      const cam = this.cameras.main;
      const flyer = this.add
        .image(pin.x - cam.scrollX, pin.y - cam.scrollY, Tex.Star)
        .setScale(pin.scale)
        .setScrollFactor(0)
        .setDepth(CARD_DEPTH);
      this.tweens.add({ targets: flyer, x: HUD.stars.x, y: HUD.stars.y, scale: 0.4, duration: 700, ease: 'Cubic.easeIn', onComplete: () => flyer.destroy() });
    }
    this.hero.puppet.play('cheer');
    // "Every star in <place>!" is for the games a child finds in the place. A game that lives at a door on the map
    // (the orchard's three) is not one of them, and its open-air sign has no such line: the star's own line is said (ow-14).
    const who = this.svc.visitor();
    const allDone = !livesAtDoor(world.id, spot.id, who) && placeGames(world, who).every((a) => progress.isDone(world.id, a.id));
    this.say(allDone ? world.allDoneLine : world.starLine);
  }

  /**
   * The place's shy critters (peek-a-boo) peek out on the map too, one for each
   * of its flat screens, since those are not visited in this look. Tapping one
   * puts it in the parade.
   */
  private addCritters(play: HomePlay, parade: Peekaboo, all: readonly CritterSpot[]): void {
    all.filter((s) => s.worldId === play.placeId).forEach((c, i) => {
      const spot = play.critters[i];
      if (spot && !parade.isFound(c.id)) this.addCritter(play.node, parade, c, spot, critterStop(play, i));
    });
  }

  /**
   * A critter for every other place, peeking out beside its signpost (`SPOT_CRITTERS`): the guide walks to the
   * place's junction to see it. The same find as in the place's own zone, so it is gone once found in either.
   */
  private addSpotCritters(parade: Peekaboo, all: readonly CritterSpot[]): void {
    for (const sc of SPOT_CRITTERS) {
      const c = all.find((s) => s.id === sc.id);
      if (!c || parade.isFound(c.id)) continue;
      const node = spotCritterNode(sc);
      this.addCritter(node, parade, c, sc.at, TRAIL_NODES[node]);
    }
  }

  private addCritter(node: TrailNode, parade: Peekaboo, c: CritterSpot, spot: Pt, stop: Pt): void {
    const { progress } = this.svc;
    const mapPt = this.devPatch?.critters[c.id] ?? spot;
    const at = toScreen(mapPt);
    const img = this.add.image(at.x, at.y, critterKey(c.art)).setDepth(at.y).setName(c.id);
    img.setScale(Math.min(HOME_GAME_SIGN.critter / img.width, HOME_GAME_SIGN.critter / img.height));
    let hop = this.motionStill ? null : this.tweens.add({ targets: img, y: at.y - 12, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    const mark = `${c.id}:${Math.round(at.x)},${Math.round(at.y)}`;
    this.critters.push(mark);
    const hit = this.add.zone(at.x, at.y, HOME_GAME_SIGN.critterTouch, HOME_GAME_SIGN.critterTouch).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving || this.playing || this.devEditing || !hit.input?.enabled) return;
      this.svc.sound.play(Tones.tap);
      // The guide comes over to where the critter can be seen, and then it is found.
      this.walkBeside(node, stop, () => {
        if (parade.find(c.id).verdict !== 'right') return;
        hit.disableInteractive();
        progress.addFind(c.id);
        this.critters = this.critters.filter((m) => m !== mark);
        markState('homeCritter', this.critters.join(' ') || 'none');
        this.svc.sound.play(Tones.sparkle);
        this.tweens.killTweensOf(img);
        // Into the sticker book (which stays put while the map scrolls).
        const cam = this.cameras.main;
        img.setPosition(img.x - cam.scrollX, img.y - cam.scrollY).setScrollFactor(0).setDepth(CARD_DEPTH);
        this.tweens.chain({
          targets: img,
          tweens: [
            { y: img.y - 60, duration: 220, ease: 'Quad.easeOut' },
            { x: HUD.book.x, y: HUD.book.y, scale: img.scale * 0.3, duration: 650, ease: 'Cubic.easeIn' },
          ],
          onComplete: () => img.destroy(),
        });
        const star = parade.done && progress.complete(HUB_ID, PEEKABOO_ID);
        if (star) this.hero.puppet.play('cheer');
        this.say(star ? line('finds.peekaboo.star') : line('finds.peekaboo.found'));
      });
    });
    if (this.devAllowed) {
      this.devObjects.push({
        id: c.id,
        kind: 'critter',
        label: c.id,
        pt: { x: mapPt.x, y: mapPt.y },
        home: { x: spot.x, y: spot.y, rotation: 0, scale: 1 },
        radius: 46,
        moveTo: (nextPt) => {
          hop?.stop();
          hop = null;
          const na = toScreen(nextPt);
          img.setPosition(na.x, na.y).setDepth(na.y);
          hit.setPosition(na.x, na.y);
        },
      });
    }
  }

  /**
   * Treasures lying on the ground across the world (W12, PANT-1781): coins, rings
   * and stars. A tap walks the guide over and keeps the treasure for good; it flies
   * into the sticker book, where the Treasures page shows what has been found.
   */
  private addTreasures(): void {
    for (const t of WORLD_TREASURES) {
      if (!this.svc.progress.hasTreasure(t.id)) this.addTreasure(t);
    }
    markState('homeTreasure', this.treasures.join(' ') || 'none');
    markState('treasures', this.svc.progress.treasureCount);
  }

  private addTreasure(t: WorldTreasure): void {
    const devId = `treasure-${t.id}`;
    const saved = BAKED_PROPS[devId];
    let livePt: Pt = saved ? { x: saved.x, y: saved.y } : { x: t.at.x, y: t.at.y };
    const at = toScreen(livePt);
    const art = this.add.image(at.x, at.y, treasureKey(t.kind)).setDepth(at.y).setName(t.id);
    art.setScale(Math.min(TREASURE_SIZE / art.width, TREASURE_SIZE / art.height));
    const startBob = (y: number) => {
      if (!this.motionStill) this.tweens.add({ targets: art, y: y - 8, duration: 600, hold: 700, repeatDelay: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    };
    startBob(at.y);
    const mark = `${t.id}:${Math.round(at.x)},${Math.round(at.y)}`;
    this.treasures.push(mark);
    const hit = this.add.zone(at.x, at.y, TREASURE_TOUCH, TREASURE_TOUCH).setInteractive({ useHandCursor: true });
    if (this.devAllowed) {
      const handle: DevEditableObject = {
        id: devId,
        kind: 'prop',
        label: `Treasure (${t.kind}: ${t.id})`,
        pt: { x: livePt.x, y: livePt.y },
        radius: 30,
        moveTo: (pt) => {
          livePt = { x: pt.x, y: pt.y };
          handle.pt = { x: pt.x, y: pt.y };
          const pos = toScreen(pt);
          this.tweens.killTweensOf(art);
          art.setPosition(pos.x, pos.y).setDepth(pos.y);
          hit.setPosition(pos.x, pos.y);
          startBob(pos.y);
        },
      };
      this.propHandles.push(handle);
    }
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving || this.playing || !hit.input?.enabled) return;
      this.svc.sound.play(Tones.tap);
      this.walkToTreasure(livePt, () => {
        hit.disableInteractive();
        this.svc.progress.addTreasure(t.id);
        this.treasures = this.treasures.filter((m) => m !== mark);
        markState('homeTreasure', this.treasures.join(' ') || 'none');
        markState('treasures', this.svc.progress.treasureCount);
        this.svc.sound.play(Tones.sparkle);
        this.tweens.killTweensOf(art);
        // Into the sticker book (which stays put while the map scrolls).
        const cam = this.cameras.main;
        art.setPosition(art.x - cam.scrollX, art.y - cam.scrollY).setScrollFactor(0).setDepth(CARD_DEPTH);
        this.tweens.chain({
          targets: art,
          tweens: [
            { y: art.y - 60, duration: 220, ease: 'Quad.easeOut' },
            { x: HUD.book.x, y: HUD.book.y, scale: art.scale * 0.3, duration: 650, ease: 'Cubic.easeIn' },
          ],
          onComplete: () => art.destroy(),
        });
        const all = this.svc.progress.treasureCount === WORLD_TREASURES.length;
        if (all) this.hero.puppet.play('cheer');
        const id = all ? 'lantern.treasure.all' : `lantern.treasure.${t.kind}`;
        this.say(lineGroup('lantern.treasure.').includes(id) ? id : line('lantern.treasure.coin'));
      });
    });
  }

  /**
   * Lively, interactive ambient wildlife perched across all 9 tiles of the 3x3 launch world.
   * Each creature has a subtle biome idle motion and responds to a tap with a playful hop,
   * sparkle, and musical chirp without blocking walking or other interactions.
   */
  private addAmbientCreatures(): void {
    const marks: string[] = [];
    AMBIENT_CREATURES.forEach((c, idx) => {
      const devId = `ambient-${c.id}`;
      const saved = BAKED_PROPS[devId];
      let livePt: Pt = saved ? { x: saved.x, y: saved.y } : { x: c.at.x, y: c.at.y };
      let at = toScreen(livePt);
      const shadow = this.add.ellipse(at.x, at.y + c.size * 0.34, c.size * 0.72, c.size * 0.24, 0x1a2639, 0.22).setDepth(at.y - 2);
      const img = this.add.image(at.x, at.y, critterKey(c.art)).setDepth(at.y).setName(`ambient-${c.id}`);
      const baseScale = Math.min(c.size / img.width, c.size / img.height);
      img.setScale(baseScale).setFlipX(Boolean(c.flipX));
      marks.push(`${c.id}:${Math.round(at.x)},${Math.round(at.y)}`);

      const startIdle = () => {
        if (this.motionStill || GUIDE_STILL) return;
        const delay = (idx * 230) % 1400;
        if (c.idle === 'flutter') {
          this.tweens.add({ targets: img, y: at.y - 16, angle: c.flipX ? -7 : 7, duration: 950, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          // Through steady.ts: a tap on the bird starts the idle again, and the shadow's old loop is not stopped by that tap.
          thereAndBack(this, shadow, { scaleX: 0.72, alpha: 0.14 }, { duration: 950, delay, repeat: -1, ease: 'Sine.easeInOut' });
        } else if (c.idle === 'hop') {
          this.tweens.add({ targets: img, y: at.y - 14, duration: 320, delay, hold: 120, repeatDelay: 1900, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
        } else if (c.idle === 'wiggle') {
          this.tweens.add({ targets: img, angle: 6, scaleX: baseScale * 1.05, duration: 750, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        } else {
          this.tweens.add({ targets: img, y: at.y - 6, duration: 1350, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      };
      startIdle();

      let reacting = false;
      const hit = this.add.zone(at.x, at.y, Math.max(76, c.size + 14), Math.max(76, c.size + 14)).setDepth(at.y + 1).setInteractive({ useHandCursor: true });
      if (this.devAllowed) {
        const handle: DevEditableObject = {
          id: devId,
          kind: 'prop',
          label: `Wildlife (${c.id})`,
          pt: { x: livePt.x, y: livePt.y },
          radius: 32,
          moveTo: (pt) => {
            livePt = { x: pt.x, y: pt.y };
            handle.pt = { x: pt.x, y: pt.y };
            at = toScreen(pt);
            this.tweens.killTweensOf(img);
            this.tweens.killTweensOf(shadow);
            settle(shadow);
            img.setPosition(at.x, at.y).setDepth(at.y).setAngle(0).setScale(baseScale);
            shadow.setPosition(at.x, at.y + c.size * 0.34).setDepth(at.y - 2).setScale(1).setAlpha(0.22);
            hit.setPosition(at.x, at.y).setDepth(at.y + 1);
            if (!reacting) startIdle();
          },
        };
        this.propHandles.push(handle);
      }
      hit.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.card || this.leaving || this.playing || reacting) return;
        reacting = true;
        this.svc.sound.play([
          { freq: c.chirpHz, ms: 90, to: c.chirpHz * 1.24, wave: 'triangle', vol: 0.7 },
          { freq: c.chirpHz * 1.32, ms: 110, to: c.chirpHz * 1.5, wave: 'sine', vol: 0.65 },
        ]);
        this.tweens.killTweensOf(img);
        img.setPosition(at.x, at.y).setAngle(0).setScale(baseScale);
        const { most, note } = measure(img, 0);
        const over = (): void => {
          this.markMoved(`${devId}/${c.art}`, most);
          reacting = false;
          startIdle();
        };
        // With motion still it stays where it is and lights up.
        if (this.motionStill) return this.shine(at, c.size, at.y + 20, over);
        this.tweens.chain({
          targets: img,
          tweens: [
            { y: at.y - 26, scaleX: baseScale * 1.14, scaleY: baseScale * 1.14, angle: c.flipX ? -12 : 12, duration: 180, ease: 'Back.easeOut', onUpdate: note },
            { y: at.y, scaleX: baseScale, scaleY: baseScale, angle: 0, duration: 240, ease: 'Bounce.easeOut', onUpdate: note },
          ],
          onComplete: over,
        });
        for (let i = 0; i < 4; i++) {
          const a = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / 3;
          const spark = this.add.circle(at.x, at.y - 18, 5, 0xffe066, 0.95).setDepth(at.y + 20);
          this.tweens.add({
            targets: spark,
            x: at.x + Math.cos(a) * 34,
            y: at.y - 18 + Math.sin(a) * 28,
            alpha: 0,
            scale: 0.2,
            duration: 380,
            ease: 'Quad.easeOut',
            onComplete: () => spark.destroy(),
          });
        }
      });
    });
    markState('ambientCreatures', marks.join(' ') || 'none');
  }

  /** A light over a part that hardly moves with motion still, so a child sees which one answered. */
  private glowOver(part: ThingPart): void {
    const at = toScreen(part.cut ?? part.at);
    this.shine(at, Math.max(part.cut?.width ?? 0, part.cut?.height ?? 0, part.r * 2) * HOME_MAP.scale * 1.2, at.y + 200);
  }

  /** The answer of something that may not move (`motionStill`): a warm light over it, `size` screen px wide, and sparkles that come and go in place. */
  private shine(at: Pt, size: number, depth: number, done?: () => void): void {
    const light = (x: number, y: number, wide: number, alpha: number, delay: number, over?: () => void): void => {
      const img = this.add.image(x, y, FX_GLOW).setDisplaySize(wide, wide).setDepth(depth).setAlpha(0);
      const onComplete = (): void => {
        img.destroy();
        over?.();
      };
      this.tweens.chain({ targets: img, tweens: [{ alpha, duration: 160, delay }, { alpha: 0, duration: 440, ease: 'Sine.easeIn' }], onComplete });
    };
    light(at.x, at.y, size, 0.7, 0, done);
    for (let i = 0; i < 5; i++) {
      const a = ((i * 2) / 5 - 0.5) * Math.PI;
      light(at.x + Math.cos(a) * size * 0.36, at.y + Math.sin(a) * size * 0.36, size * 0.26, 1, i * 70);
    }
  }

  /** Data for the tests: how far a tapped thing really moved, when it is over. */
  private markMoved(key: string, most: ThingMoved): void {
    markState('thingMoved', `${key}:${most.angle.toFixed(1)}deg,${most.lift.toFixed(1)}px,${most.lines}lines`);
  }

  /** Shift a WorldThing's interactive tap zone and part offset when repositioned in Dev Map Editor. */
  private moveThing(thingId: string, dx: number, dy: number): void {
    const thing = WORLD_THINGS.find((t) => t.id === thingId);
    if (!thing) return;
    const pose: DevPose = { x: thing.area.x + dx, y: thing.area.y + dy, rotation: 0, scale: 1 };
    this.placeThing(thingId, (p) => ({ x: p.x + dx, y: p.y + dy }), (p) => ({ x: p.x - dx, y: p.y - dy }), pose);
  }

  /** A thing placed (moved, turned, sized): its tap area follows, and taps are read in the thing as drawn. */
  private placeThing(thingId: string, place: (p: Pt) => Pt, unplace: (p: Pt) => Pt, pose: DevPose): void {
    const thing = WORLD_THINGS.find((t) => t.id === thingId);
    if (!thing) return;
    this.thingPlaces.set(thingId, { place, unplace, pose });
    const zone = this.thingZones.get(thingId);
    if (zone && pose.ground) {
      // Turned on the ground: the zone is the box round the touch area's four corners, where they now lie. The
      // touch area itself is the turned shape inside that box (`onThing`): the box round the baked footbridge is
      // near twice its size and reached over the plaza ring and the cabin's door spot, where a tap must walk the guide.
      const { x, y, width, height } = thing.area;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => toScreen(place({ x: x + (u! * width) / 2, y: y + (v! * height) / 2 })));
      const left = Math.min(...corners.map((c) => c.x));
      const right = Math.max(...corners.map((c) => c.x));
      const top = Math.min(...corners.map((c) => c.y));
      const bottom = Math.max(...corners.map((c) => c.y));
      zone.setPosition((left + right) / 2, (top + bottom) / 2).setSize(right - left, bottom - top);
      if (zone.input?.hitArea instanceof Phaser.Geom.Rectangle) zone.input.hitArea.setSize(right - left, bottom - top);
    } else if (zone) {
      const next = toScreen(place(thing.area));
      // A quarter turn swaps the touch area's sides (it stays a box on the map).
      const turned = Math.abs(Math.abs(pose.rotation) - 90) < 45;
      const w = (turned ? thing.area.height : thing.area.width) * pose.scale * HOME_MAP.scale;
      const h = (turned ? thing.area.width : thing.area.height) * pose.scale * HOME_MAP.scale;
      zone.setPosition(next.x, next.y).setSize(w, h);
      if (zone.input?.hitArea instanceof Phaser.Geom.Rectangle) zone.input.hitArea.setSize(w, h);
    }
    if (thingId === SLED.id) this.restHillSled();
    this.markThings();
  }

  /**
   * Whether a point of a thing's tap zone (the zone's own px, from its top left corner) is on the thing. A zone
   * is a box on the screen, which is the touch area of a thing that is only moved, spun or sized; turned on the
   * ground the touch area is a slanted shape inside it, and a tap in the zone's corners is open snow. So is a
   * tap in the turned shape that reaches no part: the shape is the whole picture, wider than the deck, and
   * turned it lies over snow a child taps to walk on (the plaza ring beside the baked footbridge).
   */
  private onThing(thing: WorldThing, zone: Phaser.GameObjects.Zone, x: number, y: number): boolean {
    const placing = this.thingPlaces.get(thing.id);
    const s = HOME_MAP.scale;
    const at = { x: (zone.x - zone.displayOriginX + x) / s, y: (zone.y - zone.displayOriginY + y) / s };
    // The guide standing before something painted is what the child presses: he waves, or is picked up.
    if (thing.painted && this.hero?.zone.getBounds().contains(at.x * s, at.y * s)) return false;
    if (thing.outline) return insideOutline(at, thing.outline.map((p) => this.placed(thing.id, p)));
    if (!placing?.pose.ground) return true;
    return inPlacedArea(thing, at, placing) && pickPlaced(thing, at, NO_PARTS, placing) !== undefined;
  }

  /** A point of a thing as drawn, where it is on the map now. */
  private placed(thingId: string, p: Pt): Pt {
    return this.thingPlaces.get(thingId)?.place(p) ?? p;
  }

  /** Shift a part's live painting point to where its WorldThing stands now (baked layout or Dev Mode). */
  private shiftedPart(thingId: string, part: ThingPart): ThingPart {
    if (!this.thingPlaces.has(thingId)) return part;
    return { ...part, at: this.placed(thingId, part.at) };
  }

  /**
   * Every prop handle now stands where the baked layout put it: that is its `home`, what the editor's
   * change list measures from. Then this browser's Dev Mode patch goes on top (Dev Mode hosts only).
   */
  private applyDevProps(): void {
    for (const h of this.propHandles) {
      h.home = { x: h.pt.x, y: h.pt.y, rotation: h.pose?.rotation ?? 0, scale: h.pose?.scale ?? 1, ground: h.pose?.ground ?? 0 };
      const edit = this.devPatch?.props[h.id];
      if (!edit) continue;
      const pose = poseOf(edit);
      const ground = h.can?.ground ? (pose.ground ?? 0) : 0;
      h.moveTo(roundPt(pose));
      h.pt = { x: pose.x, y: pose.y };
      if (h.transform && (pose.rotation !== h.home.rotation || pose.scale !== h.home.scale || ground !== h.home.ground)) {
        h.transform({ rotation: pose.rotation, scale: pose.scale, ground });
      }
    }
    if (this.devAllowed) this.devObjects.push(...this.propHandles);
  }

  /** Follow the open trails to the nearest point, then take the short step to the treasure. */
  private walkToTreasure(at: Pt, done: () => void): void {
    const token = ++this.walkToken;
    const from = { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
    this.hero.walkPath(walkToSpot(from, at, this.openEdges()).map(toScreen), () => {
      if (token === this.walkToken) done();
    });
  }

  /**
   * Things painted on the map that answer a tap (`WORLD_THINGS`, playtest check C8). The
   * farm garden: a tap in the beds pops the nearest vegetable out of the soil, and a
   * little later it grows back where it was; so do the orchard's fallen apples and the fruit of its baskets. Snowy firs shake off their snow, lanterns
   * swing, the chimney puffs and the doors open for someone to peek out. A door or a
   * chimney is part of its house, so after its reaction the guide walks over as for the house.
   */
  private addThings(): void {
    for (const thing of WORLD_THINGS) {
      const at = toScreen(thing.area);
      const zone = this.add
        .zone(at.x, at.y, thing.area.width * HOME_MAP.scale, thing.area.height * HOME_MAP.scale)
        .setInteractive({ useHandCursor: true })
        .setName(`thing-${thing.id}`);
      // At the top edge of the land the map cannot scroll further, and a thing there always shows between the top bar's buttons: it lies over the strip that takes the taps. The buttons, in the HUD's own scene, still come first.
      // The mill wheel does too: from the bridge its upper half shows there.
      if (thing.tap === 'turn' || toScreen({ x: 0, y: thing.area.y - thing.area.height / 2 }).y - WORLD_SCREEN.y < TOP_BAND) zone.setDepth(TOP_BAND_DEPTH + 1);
      // The zone's box, and within it the thing's own touch area where that is not the whole box (`onThing`).
      if (zone.input) zone.input.hitAreaCallback = (box: Phaser.Geom.Rectangle, x: number, y: number): boolean => box.contains(x, y) && this.onThing(thing, zone, x, y);
      this.thingZones.set(thing.id, zone);
      this.onOwnTap(zone, (p) => {
        if (this.card || this.leaving) return;
        const house = thing.house ? HOME_SPOTS.find((s) => s.id === thing.house) : undefined;
        if (this.playing && !house) return;
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        const busy = new Set([...this.picked, ...this.moving].filter((k) => k.startsWith(`${thing.id}/`)).map((k) => k.slice(thing.id.length + 1)));
        const part = pickPlaced(thing, { x: w.x / HOME_MAP.scale, y: w.y / HOME_MAP.scale }, busy, this.thingPlaces.get(thing.id));
        if (!part && thing.tap === 'pick') {
          // Bare soil is not a failure. Show a ripe vegetable that can still be picked.
          const ready = thing.parts.find(item => !busy.has(item.id));
          if (ready) {
            const shifted = this.shiftedPart(thing.id, ready);
            const pos = toScreen(shifted.at);
            const ring = this.add.circle(pos.x, pos.y, ready.r * HOME_MAP.scale + 8).setStrokeStyle(4, 0xffef99).setDepth(pos.y + 1);
            // steady-ok: the ring is made just above for this one move and destroyed when it ends
            this.tweens.add({targets:ring,alpha:0,scale:this.motionStill ? 1 : 1.2,duration:700,yoyo:true,onComplete:()=>ring.destroy()});
          }
          this.svc.sound.play(Tones.tap);
        } else if (!part) {
          this.svc.sound.play(Tones.tap);
          if (thing.tap === 'turn') this.wheel?.tapAgain();
        }
        else if (thing.tap === 'pick') this.pick(thing, this.shiftedPart(thing.id, part));
        else if (thing.tap === 'note' || thing.tap === 'dusk') this.playToy(thing, part);
        else this.react(thing, this.shiftedPart(thing.id, part));
        if (house) this.visit(house);
      });

      // Non-toy WORLD_THINGS tap zones (sled, ice-pond, garden, firs, lanterns, doors, chimney): baked layout, and Dev Mode handles.
      // The orchard's apples and baskets, the mill wheel and the things of the coast have none: a handle would move where they are tapped away from where they are painted.
      if (thing.tap !== 'note' && thing.tap !== 'dusk' && thing.tap !== 'turn' && !thing.painted && !thing.parts.some((p) => p.mend)) {
        const devId = `thing-${thing.id}`;
        const saved = BAKED_PROPS[devId];
        const handle: DevEditableObject = {
          id: devId,
          kind: 'prop',
          label: `Interactive (${thing.id})`,
          pt: { x: thing.area.x, y: thing.area.y },
          radius: Math.max(30, Math.min(62, Math.round(Math.max(thing.area.width, thing.area.height) * 0.45))),
          moveTo: (pt) => {
            handle.pt = { x: pt.x, y: pt.y };
            this.moveThing(thing.id, pt.x - thing.area.x, pt.y - thing.area.y);
          },
        };
        if (saved) handle.moveTo(saved);
        this.propHandles.push(handle);
      }
    }
    this.markThings();
  }

  /** Parts ready to tap (`thing/part:x,y`, world screen px) and parts growing back, for the tests. */
  private markThings(): void {
    const ripe: string[] = [];
    for (const thing of WORLD_THINGS) {
      for (const part of thing.parts) {
        if (this.picked.has(`${thing.id}/${part.id}`)) continue;
        const at = toScreen(this.placed(thing.id, part.at));
        ripe.push(`${thing.id}/${part.id}:${Math.round(at.x)},${Math.round(at.y)}`);
      }
    }
    markState('worldThings', ripe.join(' '));
    markState('picked', [...this.picked].sort().join(' ') || 'none');
    markState('thingsMoving', [...this.moving].sort().join(' ') || 'none');
    markState('thingsTapped', [...this.tapped].sort().join(' ') || 'none');
  }

  /** A musical prop or the sun-and-moon bell: no wait between taps, the voice budget keeps fast taps in hand. */
  private playToy(thing: WorldThing, part: ThingPart): void {
    this.tapped.add(`${thing.id}/${part.id}`);
    this.markThings();
    this.toys.tap(thing, part);
    if (part.pane) this.lightRow(part, (most) => this.markMoved(`${thing.id}/${part.id}`, most));
    const spool = thing.painted ? this.cutPiece(thing, part) : null;
    if (spool) {
      stretchSpool(this, thing.id, part, spool, this.motionStill, (most) => this.markMoved(`${thing.id}/${part.id}`, most));
      if (this.motionStill) this.glowOver(part);
    }
    this.handleStoryEvent({ trigger: 'tapThing', thing: thing.id });
  }

  /** Shake, swing, puff, peek, spin or turn: the part plays its reaction once and can be tapped again when it is over. */
  private react(thing: WorldThing, part: ThingPart): void {
    if (thing.tap === 'pick' || thing.tap === 'note' || thing.tap === 'dusk') return;
    const key = `${thing.id}/${part.id}`;
    // The bell and the ducks move as pictures of their own (southThings.ts), not as a cut made here.
    const southThing = thing.tap === 'ring' || thing.tap === 'quack';
    this.moving.add(key);
    this.tapped.add(key);
    this.markThings();
    const cloth = thing.painted && thing.tap === 'swing';
    this.svc.sound.play(part.id === 'duckling' ? Tones.peep : cloth ? Tones.flap : Tones[thing.tap]);
    const moved = (most: ThingMoved): void => this.markMoved(key, most);
    const free = (): void => {
      this.moving.delete(key);
      this.markThings();
    };
    if (thing.tap === 'ring') ringBell(this, this.motionStill, moved);
    else if (thing.tap === 'quack') bobDuck(this, part, this.motionStill, moved);
    const piece = thing.painted ? this.cutPiece(thing, part) : null;
    const tex = part.cut && !southThing && !thing.painted && thing.tap !== 'turn' ? this.cutTexture(`lantern.thing.${thing.id}.${part.id}`, part.cut, part.outline) : null;
    if (thing.tap === 'beam') sweepBeam(this, part, FX_GLOW, this.motionStill, moved);
    else if (thing.painted && part.cut && !piece) this.shine(toScreen(part.at), part.r * HOME_MAP.scale * 3, toScreen(part.at).y + 1); // its tile is not there yet: a light where it was touched
    else if (piece && cloth) {
      flapCloth(this, part, piece, this.motionStill, moved);
      if (this.motionStill) this.glowOver(part);
    }
    else if (piece && thing.tap === 'peek') openPostBox(this, part, piece, this.motionStill, moved);
    else if (thing.tap === 'shake') this.shake(part, piece ?? (tex ? { key: tex, px: 1 } : null), moved, thing.drops);
    else if (thing.tap === 'splash') this.splash(part, moved);
    else if (thing.tap === 'knock') this.knock(part, moved);
    else if (thing.tap === 'swing') this.swing(part, tex, moved);
    else if (thing.tap === 'puff' && thing.painted) {
      // Free again when its last smoke is gone, which hangs longer than a chimney's.
      this.puff(part, (most) => {
        moved(most);
        free();
      }, FX_SMOKE_DARK);
    } else if (thing.tap === 'puff') this.puff(part, moved, FX_SMOKE);
    else if (thing.tap === 'ride') {
      const waiting = nextBeat(MITTEN_STORY, this.svc.progress.storyProgress(MITTEN_STORY.id));
      const storyRider = waiting?.moment === 'seat' && waiting.thing === thing.id ? this.storyFriendView(MITTEN_STORY.friend) : null;
      // A friend hidden for now (the walker wears that skin, or it is away) does not ride.
      const rider = [storyRider, this.buddyView].find((v) => v?.visible) ?? null;
      // The sled stays busy until it is back at the crest after the ride (or the walk to it is called off), not for a set time.
      this.walkToSled(rider, free);
    } else if (thing.tap === 'spin') {
      // The ice is free again when the pirouette is over (or the walk to it is called off), however long the walk is.
      this.spin(part, moved, free);
    }
    else if (thing.tap === 'peek') this.peek(part, tex);
    else if (thing.tap === 'turn') {
      // Free again when the wheel rests, however slowly the frames come.
      this.turnWheel((most) => {
        moved(most);
        free();
      });
    }
    this.handleStoryEvent({ trigger: 'tapThing', thing: thing.id });
    if (thing.tap === 'ride' || thing.tap === 'spin' || thing.tap === 'turn' || (thing.tap === 'puff' && thing.painted)) return;
    this.time.delayedCall(TAP_MS[thing.tap], free);
  }

  /**
   * Before a ride the guide walks to the sled along the trails, at walking pace, and the rider walks
   * to its back (t-045, verify 12-20: from far away both glided there in a blink). The buddy follows
   * the guide as on any walk and then steps to its spot; a friend waiting elsewhere (Story 1's
   * Nubbin) walks over along the trails too. A tap elsewhere on the way calls the ride off.
   */
  private walkToSled(rider: PuppetView | null, done: () => void): void {
    // Up in the air (carried, landing) or already on a sled: no walk, and the sled is free again.
    if (this.hero.airborne || this.hero.riding) return done();
    const token = ++this.walkToken;
    const open = this.openEdges();
    const crest = this.sledCrest();
    const mapPt = (v: PuppetView): Pt => ({ x: v.x / HOME_MAP.scale, y: v.y / HOME_MAP.scale });
    const heroHome = { x: this.hero.x, y: this.hero.y };
    const riderHome = rider && rider !== this.buddyView ? { x: rider.x, y: rider.y } : null;
    this.sledWalk = { token, rider, riderHome, done };
    markState('sledWalk', 'guide');
    this.hero.walkPath(sledBoardWalk(mapPt(this.hero), 'hero', open, crest).map(toScreen), () => {
      if (token !== this.walkToken) return;
      this.hero.facing = 1;
      const go = (who: PuppetView | null): void => {
        if (token !== this.walkToken || this.sledWalk?.token !== token) return;
        this.sledWalk = null;
        markState('sledWalk', 'none');
        this.ride(who, { heroHome, riderHome: who ? riderHome : null, done });
      };
      if (!rider) return go(null);
      // The buddy stops following and walks to the back of the sled.
      this.holdBuddy = true;
      markState('sledWalk', 'rider');
      let started = false;
      rider.walkPath(sledBoardWalk(mapPt(rider), 'rider', open, crest).map(toScreen), () => {
        if (started) return;
        started = true;
        go(rider);
      });
      // A rider that cannot walk over (picked up, say) is left out rather than flown onto the deck.
      this.time.delayedCall(SLED_RIDER_WAIT_MS, () => {
        if (started || token !== this.walkToken) return;
        started = true;
        rider.stopWalk();
        this.holdBuddy = false;
        if (riderHome) this.walkFriendBack(rider, riderHome);
        go(null);
      });
    });
  }

  /** The walk to the sled was called off (a tap elsewhere, a drag): the sled is free again and the rider goes back. */
  private callOffSledWalk(): void {
    const walk = this.sledWalk;
    if (!walk) return;
    this.sledWalk = null;
    this.holdBuddy = false;
    markState('sledWalk', 'none');
    if (walk.rider && walk.riderHome) this.walkFriendBack(walk.rider, walk.riderHome);
    walk.done();
  }

  /** A friend who left its spot for a ride walks back to it along the trails. */
  private walkFriendBack(view: PuppetView, home: Pt): void {
    const s = HOME_MAP.scale;
    view.walkPath(walkToSpot({ x: view.x / s, y: view.y / s }, { x: home.x / s, y: home.y / s }, this.openEdges()).map(toScreen));
  }

  /** A fir shivers from its foot, and puffs of snow tumble off its branches and melt into the drifts. With motion still it only stirs, and little snow falls. A haystack sheds `straw`. */
  private shake(part: ThingPart, piece: Piece | null, moved: (most: ThingMoved) => void, drops?: WorldThing['drops']): void {
    const s = HOME_MAP.scale;
    const straw = drops === 'straw';
    const box = part.cut ?? { ...part.at, width: part.r * 2, height: part.r * 3 };
    const foot = toScreen({ x: box.x, y: box.y + box.height / 2 });
    const puffs = this.motionStill ? 4 : 9;
    if (drops === 'olives') this.dropOlives(box);
    if (drops === 'olives' && this.motionStill) {
      this.glowOver(part);
      moved({ angle: 0, lift: 0, lines: OLIVES.still });
      return;
    }
    if (piece) {
      const tree = this.add.image(foot.x, foot.y, piece.key).setOrigin(0.5, 1).setScale(s / piece.px).setDepth(foot.y + 1);
      const a = this.motionStill ? 1.5 : drops ? 3 : 4;
      const { most, note } = measure(tree, puffs);
      this.tweens.chain({
        targets: tree,
        tweens: [
          { angle: a, duration: 90, ease: 'Sine.easeOut', onUpdate: note },
          { angle: -a * 0.8, duration: 150, ease: 'Sine.easeInOut', onUpdate: note },
          { angle: a * 0.5, duration: 150, ease: 'Sine.easeInOut', onUpdate: note },
          { angle: -a * 0.25, duration: 150, ease: 'Sine.easeInOut', onUpdate: note },
          { angle: 0, duration: 130, ease: 'Sine.easeIn', onUpdate: note },
        ],
        onComplete: () => {
          moved(most);
          tree.destroy();
        },
      });
    }
    if (drops === 'olives') return;
    for (let i = 0; i < puffs; i++) {
      const at = toScreen({ x: box.x + (Math.random() - 0.5) * box.width * 0.7, y: box.y - box.height / 2 + Math.random() * box.height * 0.6 });
      const size = (10 + Math.random() * 12) * s;
      const puff = straw
        ? this.add.rectangle(at.x, at.y, size * 1.5, 4, [0xf3cf5a, 0xd9a22e, 0xffe28a][i % 3]).setAngle(Math.random() * 180)
        : this.add.image(at.x, at.y, FX_PUFF).setDisplaySize(size, size);
      puff.setAlpha(0).setDepth(foot.y + 2);
      this.tweens.chain({
        targets: puff,
        tweens: [
          { alpha: 1, duration: 80, delay: i * 45 },
          { y: Math.min(foot.y, at.y + box.height * s * 0.45), x: at.x + (Math.random() - 0.5) * size, alpha: 0, ...(straw ? { angle: puff.angle + 120 } : { displayWidth: size * 1.8, displayHeight: size * 1.4 }), duration: 650 + Math.random() * 200, ease: 'Quad.easeIn' },
        ],
        onComplete: () => puff.destroy(),
      });
    }
  }

  /** Olives fall out of an olive tree's crown onto the grass, hop once and lie there a moment. With motion still a few only show in the leaves. */
  private dropOlives(crown: Pt & { width: number; height: number }): void {
    const still = this.motionStill;
    const many = still ? OLIVES.still : OLIVES.fall;
    const ground = crown.y + crown.height / 2 + 24;
    for (let i = 0; i < many; i++) {
      // Evenly across the crown, each a little off its place, so that they never fall in one heap.
      const across = ((i + 0.5) / many - 0.5) * 0.76 + (Math.random() - 0.5) * 0.06;
      const from = toScreen({ x: crown.x + across * crown.width, y: crown.y + (Math.random() - 0.35) * crown.height * 0.45 });
      const down = toScreen({ x: crown.x + across * crown.width * 1.1, y: ground + ((i * 7) % 15) });
      const olive = this.add
        .ellipse(from.x, from.y, 11, 15, OLIVES.colours[i % OLIVES.colours.length])
        .setStrokeStyle(1.5, 0x2f3a17, 0.55)
        .setName('fallen-olive')
        .setAngle(-30 + Math.random() * 60)
        .setAlpha(0)
        .setDepth(down.y + 2);
      const fade = { alpha: 0, duration: 260, ease: 'Sine.easeIn' };
      const show = { alpha: 1, duration: 90, delay: i * 40 };
      this.tweens.chain({
        targets: olive,
        tweens: still
          ? [show, { alpha: 1, duration: 500 }, fade]
          : [
              show,
              { x: down.x, y: down.y, angle: olive.angle + 90, duration: 330, ease: 'Quad.easeIn' },
              { y: down.y - 10, duration: 90, ease: 'Quad.easeOut' },
              { y: down.y, duration: 90, ease: 'Quad.easeIn' },
              { ...fade, delay: 120 },
            ],
        onComplete: () => olive.destroy(),
      });
    }
  }

  /** A row of the stage's seats lights up along its painted edge as its note sounds. Nothing moves, so it is the same in Calm. */
  private lightRow(part: ThingPart, moved: (most: ThingMoved) => void): void {
    const row = this.add.graphics().setDepth(toScreen(part.at).y + 1).setAlpha(0);
    row.fillStyle(0xffe08a, 1).fillPoints(part.pane!.map(toScreen), true);
    this.tweens.chain({
      targets: row,
      tweens: [{ alpha: 0.62, duration: 70 }, { alpha: 0, duration: 430, ease: 'Sine.easeIn' }],
      onComplete: () => {
        moved({ angle: 0, lift: 0, lines: 1 });
        row.destroy();
      },
    });
  }

  /** A lantern swings on its hook, slower each time, and its light flares warm and settles. With motion still it only stirs. */
  private swing(part: ThingPart, tex: string | null, moved: (most: ThingMoved) => void): void {
    const s = HOME_MAP.scale;
    const at = toScreen(part.at);
    // The light lies over the lantern: under it, the cut's own bit of background would show as a square in the glow.
    const glow = this.add.image(at.x, at.y, FX_GLOW).setDisplaySize(part.r * s * 6, part.r * s * 6).setAlpha(0.6).setDepth(at.y + 3);
    this.tweens.add({ targets: glow, alpha: 0, displayWidth: part.r * s * 3, displayHeight: part.r * s * 3, duration: 1600, ease: 'Sine.easeIn', onComplete: () => glow.destroy() });
    if (!tex || !part.cut) return;
    const hook = toScreen({ x: part.cut.x, y: part.cut.y - part.cut.height / 2 });
    const lantern = this.add.image(hook.x, hook.y, tex).setOrigin(0.5, 0).setScale(s).setDepth(at.y + 2);
    const a = this.motionStill ? 2 : 16;
    const { most, note } = measure(lantern, 0);
    this.tweens.chain({
      targets: lantern,
      tweens: [a, -a * 0.75, a * 0.5, -a * 0.3, a * 0.12, 0].map((angle) => ({ angle, duration: 290, ease: 'Sine.easeInOut', onUpdate: note })),
      onComplete: () => {
        moved(most);
        lantern.destroy();
      },
    });
  }

  /** The mill wheel turns once (millWheel.ts), its spokes cut from the large pictures when those are on show. */
  private turnWheel(done: (most: ThingMoved) => void): void {
    const oval = MILL_WHEEL.parts[0]!.cut!;
    const tiles = this.tilesUnder(oval.x - oval.width / 2, oval.y - oval.height / 2, oval.width, oval.height);
    this.wheel = new MillWheel(this, {
      paint: tiles?.every((t) => this.tileImages.has(t.id)) ? {
        tiles: tiles.map((t) => t.id),
        px: tiles.some((t) => this.largeShown.has(t.id)) ? 2 : 1,
        draw: (ctx) => this.drawTiles(ctx, tiles, oval.x, oval.y, 1, 1, true),
        // Whole px, as the camera's rounding stands them (`showTile`).
        drawShown: (ctx) => {
          for (const tile of tiles) {
            const img = this.tileImages.get(tile.id);
            if (img) ctx.drawImage(img.texture.getSourceImage() as CanvasImageSource, Math.floor(img.x), Math.floor(img.y), img.displayWidth, img.displayHeight);
          }
        },
      } : null,
      depth: TILE_DEPTH + 0.5,
      still: this.motionStill,
      done: (most) => {
        this.wheel = null;
        done(most);
      },
    });
  }

  /** The chimney puffs a few soft rings of smoke that drift up and away with the breeze; fewer with motion still (over the ovens they stay where they are and fade). `key`: the picture of the smoke. */
  private puff(part: ThingPart, moved: (most: ThingMoved) => void, key: string): void {
    const s = HOME_MAP.scale;
    const at = toScreen(part.at);
    const puffs = this.motionStill ? 2 : 4;
    const dark = key === FX_SMOKE_DARK;
    const still = dark && this.motionStill;
    for (let i = 0; i < puffs; i++) {
      const smoke = this.add.image(at.x, still ? at.y - part.r * s * (1 + i * 1.6) : at.y, key).setDisplaySize(part.r * s * (still ? 2 : 1.2), part.r * s * (still ? 2 : 1.2)).setAlpha(0).setDepth(at.y + 1);
      const { most, note } = measure(smoke, puffs);
      this.tweens.chain({
        targets: smoke,
        tweens: [
          { alpha: 0.95, duration: 120, delay: i * 220 },
          still ? { alpha: 0, duration: 1100, ease: 'Cubic.easeIn' } : { x: at.x + part.r * s * (1.2 + i * 0.4), y: at.y - part.r * s * (4.5 + i), displayWidth: part.r * s * 3.4, displayHeight: part.r * s * 3, alpha: { value: 0, ease: dark ? 'Cubic.easeIn' : 'Sine.easeOut' }, duration: dark ? 1500 : 1000, ease: dark ? 'Linear' : 'Sine.easeOut', onUpdate: note },
        ],
        onComplete: () => {
          smoke.destroy();
          if (i === puffs - 1) moved(most);
        },
      });
    }
  }

  /** Water splashes up out of the well's mouth and falls back, and a smaller splash follows. With motion still a ring of light on the water comes and goes. */
  private splash(part: ThingPart, moved: (most: ThingMoved) => void): void {
    const s = HOME_MAP.scale;
    const at = toScreen(part.at);
    const still = this.motionStill;
    const WATER = 0xcfeef6;
    const ring = this.add.ellipse(at.x, at.y, part.r * 1.5 * s, part.r * 0.55 * s, WATER, 0.35).setStrokeStyle(3, WATER, 0.9).setAlpha(0).setDepth(at.y + 200);
    const drops = still ? [] : Array.from({ length: 12 }, (_, i) => this.add.circle(at.x, at.y, (i % 3) + 4, WATER, 0.95).setAlpha(0).setDepth(at.y + 201));
    const most: ThingMoved = { angle: 0, lift: 0, lines: drops.length + 1 }; // the drops and the ring
    const way = { t: 0 };
    this.tweens.add({
      targets: way,
      t: 1,
      duration: 1300,
      onUpdate: () => {
        ring.setAlpha(Math.sin(Math.PI * way.t)).setScale(still ? 1 : 0.5 + 0.5 * way.t);
        drops.forEach((drop, i) => {
          // Eight drops go up at once, four lower ones a little after.
          const late = i >= 8;
          const t = Phaser.Math.Clamp((way.t - (late ? 0.45 : 0)) / 0.55, 0, 1);
          const up = (late ? 34 : 50 + (i % 4) * 14) * s * 4 * t * (1 - t);
          drop.setPosition(at.x + ((i % 8) - 3.5) * (late ? 7 : 10) * s * t, at.y - up).setAlpha(t <= 0 || t >= 1 ? 0 : Math.min(1, 4 * (1 - t)));
          most.lift = Math.max(most.lift, up);
        });
      },
      onComplete: () => {
        moved(most);
        ring.destroy();
        for (const drop of drops) drop.destroy();
      },
    });
  }

  /**
   * A knock on a house he cannot walk to (ow-18): the window lights up, stays lit for a moment and goes dark again,
   * and the guide turns to look from where he stands. He does not walk. The light does not move: the still version is the same.
   */
  private knock(part: ThingPart, moved: (most: ThingMoved) => void): void {
    const at = toScreen(part.at);
    const size = part.r * HOME_MAP.scale;
    if (!this.hero.walkingTo && !this.hero.airborne && !this.hero.riding && !this.spinning) this.hero.facing = at.x < this.hero.x ? -1 : 1;
    const pane = this.add.graphics().setDepth(at.y + 200).setAlpha(0);
    pane.fillStyle(0xffd76a, 0.85).fillPoints(part.pane!.map(toScreen), true);
    const glow = this.add.image(at.x, at.y, FX_GLOW).setDisplaySize(size * 7, size * 7).setDepth(at.y + 201).setAlpha(0);
    const way = { t: 0 };
    this.tweens.add({
      targets: way,
      t: 1,
      duration: TAP_MS.knock - 200,
      onUpdate: () => {
        const light = Math.min(1, way.t * 6, (1 - way.t) * 4);
        pane.setAlpha(light * 0.75);
        glow.setAlpha(light * 0.8);
      },
      onComplete: () => {
        moved({ angle: 0, lift: 0, lines: 2 }); // the pane and the light round it
        pane.destroy();
        glow.destroy();
      },
    });
  }

  /**
   * The door swings open on its left edge onto a warm lit room, a pair of eyes peeks out and
   * blinks, and the door shuts again. The room and the eyes cover the painted door while it is open.
   */
  private peek(part: ThingPart, tex: string | null): void {
    const s = HOME_MAP.scale;
    const box = part.cut ?? { ...part.at, width: part.r * 1.6, height: part.r * 2.6 };
    const at = toScreen(box);
    const w = box.width * s;
    const h = box.height * s;
    const depth = at.y + 1;
    const room = this.add.rectangle(at.x, at.y, w, h, 0x5a3a24).setDepth(depth).setAlpha(0);
    const light = this.add.image(at.x, at.y + h * 0.1, FX_GLOW).setDisplaySize(w * 1.3, h * 1.1).setDepth(depth + 0.1).setAlpha(0);
    const eyes = this.add.graphics({ x: at.x, y: at.y - h * 0.12 }).setDepth(depth + 0.2).setAlpha(0);
    const eye = Math.max(2.5, w * 0.12);
    for (const dx of [-eye * 1.3, eye * 1.3]) {
      eyes.fillStyle(0xfbfdfe, 1).fillEllipse(dx, 0, eye * 2, eye * 2.4);
      eyes.fillStyle(0x23232a, 1).fillCircle(dx + eye * 0.2, eye * 0.2, eye * 0.6);
      eyes.fillStyle(0xffffff, 1).fillCircle(dx - eye * 0.1, -eye * 0.25, eye * 0.22);
    }
    const leaf = tex ? this.add.image(at.x - w / 2, at.y, tex).setOrigin(0, 0.5).setScale(s).setDepth(depth + 0.3) : null;
    const open = 380;
    const hold = 1400;
    this.tweens.add({ targets: [room, light], alpha: 1, duration: 120 });
    if (leaf) this.tweens.add({ targets: leaf, scaleX: s * 0.18, duration: open, ease: this.motionStill ? 'Sine.easeOut' : 'Back.easeOut' });
    this.tweens.add({ targets: eyes, alpha: 1, duration: 200, delay: open });
    thereAndBack(this, eyes, { scaleY: 0.1 }, { duration: 90, delay: open + 600 });
    this.tweens.add({ targets: eyes, alpha: 0, duration: 150, delay: open + hold - 150 });
    if (leaf) this.tweens.add({ targets: leaf, scaleX: s, duration: open, delay: open + hold, ease: 'Sine.easeIn' });
    this.tweens.add({
      targets: [room, light],
      alpha: 0,
      duration: 120,
      delay: open * 2 + hold - 60,
      onComplete: () => {
        room.destroy();
        light.destroy();
        eyes.destroy();
        leaf?.destroy();
      },
    });
  }

  /** Where the sled rests (painting px): the crest of its run, or where Dev Mode has put it. */
  private sledCrest(): Pt {
    return this.placed(SLED.id, SLED_RIDE[0]!);
  }

  /**
   * The sled on Sled Hill, a prop of its own (founder 12-21: the ride's sled was "a placeholder" cut
   * from the map that "bumps up in size a bit too much"): it rests at the crest at nearly its ride
   * size, and the small sled painted on the map is painted out for good by a patch of bare snow
   * (tools/lantern/sled/build.py makes both pictures).
   */
  private addHillSled(): void {
    const s = HOME_MAP.scale;
    const bare = SLED_ART.bare;
    const at = toScreen(bare);
    // Just over the map and under the footprints, which are pressed into the snow.
    if (this.textures.exists(SLED_BARE_KEY)) this.add.image(at.x, at.y, SLED_BARE_KEY).setScale(s).setDepth(TILE_DEPTH + 0.5).setName('sled-hill-snow');
    else this.add.image(at.x, at.y, this.snowPatchTexture()).setDisplaySize(bare.width * s, bare.height * s).setDepth(TILE_DEPTH + 0.5).setName('sled-hill-snow');
    const tex = sledTextures(this);
    this.hillSled = tex ? new SledProp(this, tex, 'sled') : null;
    this.restHillSled();
    markState('sledRide', 'none');
  }

  /** Screen px per sled picture px at rest: the resting size, times the size Dev Mode has given the sled. */
  private sledRestScale(): number {
    return HOME_MAP.scale * SLED_REST_SCALE * (this.thingPlaces.get(SLED.id)?.pose.scale ?? 1);
  }

  /** The sled stands at the crest, level, at its resting size (unless a ride has it). */
  private restHillSled(): void {
    if (this.sledRiding) return;
    const at = toScreen(this.sledCrest());
    this.hillSled?.pose(at.x, at.y, 0, this.sledRestScale());
  }

  /**
   * The guide hops onto the wooden sled at the crest of Sled Hill, rides down the snowy slope
   * trailing puffs of snow and bounces happily at the bottom (PANT-2047). Then the riders hop off,
   * the sled goes in a puff of snow and is back at the crest (founder 12-21: nobody pulls it back up,
   * so nobody trudges up the slope after it), and the guide walks from the bottom, along the trails,
   * to where it was when the sled was tapped.
   *
   * One rig (PANT-2632 plan §5): the sled, its riders and the sled's near rail move and tilt together.
   * The sled gives a small pop (SLED_RIDE_GROW) while the riders hop on. The riders sit on the deck
   * seats (hero front, buddy back; alone, the hero in the middle) worked out from the sled picture
   * (SLED_DECK), with the sled's tilt; the near rail is drawn over their lower edge, and everything
   * sorts at the sled's ground-contact y, so a pine or sign in front of the sled still covers the
   * riders. The rig drives each puppet's position, which keeps PuppetView's own depth, perspective
   * scale and hit zone in world space (rather than reparenting the puppets into a Container).
   */
  private ride(rider: PuppetView | null, after: { heroHome: Pt; riderHome: Pt | null; done: () => void }): void {
    const { heroHome, riderHome, done } = after;
    const s = HOME_MAP.scale;
    const crest = toScreen(this.sledCrest());
    // The whole run on screen: from where the sled rests now (Dev Mode can move it) down every point of the path.
    const run = sledRun([crest, ...SLED_RIDE.slice(1).map(toScreen)]);
    const end = run.pts[run.pts.length - 1]!;
    const pose = { x: crest.x, y: crest.y, angle: 0 };
    const heroNudge = seatNudgeFor(this.hero.puppet.skin);
    const riderNudge = rider ? seatNudgeFor(rider.puppet.skin) : { dx: 0, dy: 0 };

    // Cancel any walk in progress so the puppet does not fight the sled, and face downhill.
    this.walkToken++;
    this.hero.stopWalk();
    this.hero.facing = 1;
    rider?.stopWalk();

    const sled = this.hillSled;
    this.sledRiding = true;
    const restScale = this.sledRestScale();
    const rideScale = (restScale * SLED_RIDE_SCALE) / SLED_REST_SCALE;
    const rig = { x: crest.x, y: crest.y, angle: 0, scale: restScale };
    const seat = { x: 0, y: 0 };
    const heroSeat: SledSeat = rider ? 'front' : 'solo';
    let seated = false;
    const contact = (): number => rig.y + SLED_CONTACT_Y * rig.scale;
    const applyRig = (): void => {
      const depth = contact();
      sled?.pose(rig.x, rig.y, rig.angle, rig.scale);
      if (!seated) return;
      if (rider) {
        seatPoint(rig.x, rig.y, rig.angle, 'back', riderNudge, rig.scale, seat);
        rider.rideTo(seat.x, seat.y, rig.angle, depth + 0.01);
      }
      seatPoint(rig.x, rig.y, rig.angle, heroSeat, heroNudge, rig.scale, seat);
      this.hero.rideTo(seat.x, seat.y, rig.angle, depth + 0.02);
    };
    applyRig();
    markState('sledRide', 'mount');

    const puffAt = (x: number, y: number, depth = contact() + 0.04) => {
      const size = (14 + Math.random() * 10) * s;
      const puff = this.add.image(x, y, FX_PUFF).setDisplaySize(size, size).setAlpha(0.95).setDepth(depth);
      this.tweens.add({
        targets: puff,
        x: x - 18 * s,
        y: y - 10 * s,
        alpha: 0,
        displayWidth: size * 1.9,
        displayHeight: size * 1.5,
        duration: 520,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    };

    // Hop the riders onto the deck (where it will be once the sled has popped and tipped), then hand them to the rig.
    // They climb on from the trail behind the sled, so in the air they are drawn over all of it (its rail too).
    const mountAngle = sledRunPose(run, 0, this.calm, pose).angle;
    const hopLift = (this.calm ? 8 : 22) * s;
    const hops: Phaser.Tweens.Tween[] = [];
    const hop = (who: PuppetView, which: SledSeat, nudge: { dx: number; dy: number }) => {
      const from = { x: who.x, y: who.y };
      const at = seatPoint(rig.x, rig.y, mountAngle, which, nudge, rideScale, { x: 0, y: 0 });
      who.mountRide(rig.y + SLED_CONTACT_Y * rideScale + (which === 'back' ? 1 : 1.01));
      hops.push(
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 260,
          ease: 'Sine.easeInOut',
          onUpdate: (tween) => {
            const t = tween.getValue() ?? 1;
            who.setPosition(from.x + (at.x - from.x) * t, from.y + (at.y - from.y) * t - Math.sin(Math.PI * t) * hopLift);
          },
        }),
      );
    };
    if (rider) hop(rider, 'back', riderNudge);
    hop(this.hero, heroSeat, heroNudge);

    // The empty sled goes from the bottom in a puff of snow and is back at the crest: then it can be tapped again.
    const sledHome = (): void => {
      const back = (): void => {
        this.sledRiding = false;
        this.restHillSled();
        markState('sledRide', 'back');
        done();
      };
      if (!sled) return back();
      const still = this.motionStill;
      if (!still) for (const dx of [-30, 0, 30]) puffAt(rig.x + dx * s, contact() - 6 * s);
      this.tweens.add({
        targets: sled,
        alpha: 0,
        duration: 280,
        onComplete: () => {
          if (!this.sys.isActive()) return;
          const home = toScreen(this.sledCrest());
          rig.x = home.x;
          rig.y = home.y;
          rig.angle = 0;
          // A small pop and a sparkle as it lands back on the hill; a plain fade when motion is still.
          rig.scale = still ? restScale : restScale * 0.8;
          applyRig();
          if (!still) {
            const glow = this.add.image(home.x, home.y, FX_GLOW).setDisplaySize(60 * s, 60 * s).setAlpha(0.9).setDepth(contact() + 0.04);
            this.tweens.add({ targets: glow, alpha: 0, displayWidth: 150 * s, displayHeight: 150 * s, duration: 460, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
            this.tweens.add({ targets: rig, scale: restScale, duration: 320, ease: 'Back.easeOut', onUpdate: applyRig });
          }
          this.tweens.add({ targets: sled, alpha: 1, duration: still ? 320 : 220, onComplete: back });
        },
      });
    };

    // At the bottom the riders hop off the near side of the sled; only then does the empty sled go home.
    const dismount = () => {
      seated = false;
      markState('sledRide', 'dismount');
      this.holdBuddy = false;
      const foot = (who: 'hero' | 'rider'): Pt => ({ x: rig.x + SLED_HOP_OFF[who].dx * s, y: rig.y + SLED_HOP_OFF[who].dy * s });
      const lift = (this.calm ? 6 : 16) * s;
      const hopOff = (who: PuppetView, to: Pt, landed: () => void) => {
        const from = { x: who.x, y: who.y };
        who.setAngle(0);
        who.puppet.stop('seat');
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 210,
          ease: 'Sine.easeInOut',
          onUpdate: (tween) => {
            const t = tween.getValue() ?? 1;
            who.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift);
          },
          onComplete: () => {
            who.dismount(to.x, to.y);
            who.puppet.play('land');
            landed();
          },
        });
      };
      if (rider) {
        // A friend that walked over from its own spot goes back there by the trails; the buddy follows the guide again.
        hopOff(rider, foot('rider'), () => {
          if (riderHome) this.walkFriendBack(rider, riderHome);
        });
      }
      hopOff(this.hero, foot('hero'), () => {
        sledHome();
        const token = this.walkToken;
        this.time.delayedCall(220, () => {
          // Straight from the bottom, along the trails, to where it was when the sled was tapped: never back up the slope first.
          if (token !== this.walkToken) return;
          const from = { x: this.hero.x / s, y: this.hero.y / s };
          this.hero.walkPath(walkToSpot(from, { x: heroHome.x / s, y: heroHome.y / s }, this.openEdges()).map(toScreen));
        });
      });
    };

    this.tweens.chain({
      targets: rig,
      tweens: [
        {
          angle: mountAngle,
          scale: rideScale,
          duration: 260,
          ease: this.motionStill ? 'Quad.easeOut' : 'Back.easeOut',
          onUpdate: applyRig,
          onComplete: () => {
            for (const h of hops) h.stop();
            seated = true;
            markState('sledRide', 'riding');
            applyRig();
          },
        },
      ],
      onComplete: () => slide(),
    });

    // The ride itself: the sled follows the whole path at one pace (it picks up speed, flies, then slows to a
    // stop by the trail), tipped with the slope it is on and level again at the bottom. Snow puffs fly up behind
    // it all the way down: one every stretch of slope (calm mode: only at the bends).
    const puffEvery = (this.calm ? 150 : 70) * s;
    let puffed = 0;
    const slide = (): void => {
      if (!this.calm) puffAt(crest.x, crest.y + 8 * s);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: SLED_RUN_MS,
        onUpdate: (tween) => {
          const u = sledRunEase(tween.getValue() ?? 1);
          sledRunPose(run, u, this.calm, pose);
          rig.x = pose.x;
          rig.y = pose.y;
          rig.angle = pose.angle;
          applyRig();
          if (u * run.length - puffed >= puffEvery && u < 0.97) {
            puffed = u * run.length;
            puffAt(rig.x - 24 * s, rig.y + 8 * s);
          }
        },
        onComplete: () => {
          rig.x = end.x;
          rig.y = end.y;
          rig.angle = 0;
          applyRig();
          this.svc.sound.play(Tones.sparkle);
          this.hero.puppet.play('cheer');
          puffAt(end.x, end.y + 8 * s);
          const glow = this.add.image(end.x, end.y, FX_GLOW).setDisplaySize(54 * s, 54 * s).setDepth(contact() + 0.04);
          this.tweens.add({ targets: glow, alpha: 0, displayWidth: 96 * s, displayHeight: 96 * s, duration: 420, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
          // A little bounce at the bottom, then everybody hops off.
          // steady-ok: the rig is a plain object made for this one ride (not a thing to tap); onUpdate draws it each step
          this.tweens.add({ targets: rig, y: end.y - (this.calm ? 8 : 18) * s, duration: 150, ease: 'Sine.easeOut', yoyo: true, onUpdate: applyRig, onComplete: dismount });
        },
      });
    };
  }

  /**
   * The guide does a spinning pirouette on the ice: it walks to the middle of the pond (or out on the lake),
   * spins round with sparkles flying off, and strikes a little pose at the end. With motion still (Calm, or the
   * device asks for less) it does not turn: it poses, and a few sparkles light up round it and fade where they are.
   * A tap elsewhere ends it at any moment, upright; `done` runs either way.
   */
  private spin(part: ThingPart, moved: (most: ThingMoved) => void, done: () => void): void {
    const at = toScreen(part.at);
    const still = this.motionStill;
    const count = still ? 5 : 12;
    const most: ThingMoved = { angle: 0, lift: 0, lines: count };
    let turn: Phaser.Tweens.Tween | null = null;
    // Up in the air (carried, landing) or on the sled: no walk, and the ice is free again.
    if (this.hero.airborne || this.hero.riding) return done();
    const token = ++this.walkToken;
    const over = (): void => {
      if (this.spinning?.token !== token) return;
      this.spinning = null;
      done();
    };
    this.spinning = {
      token,
      stop: () => {
        turn?.stop();
        this.hero.setAngle(0);
        over();
      },
    };
    this.hero.walkTo(at.x, at.y, () => {
      if (token !== this.walkToken) return;
      this.spinSparkles(at, count, still);
      if (still) {
        this.hero.puppet.play('wave'); // a cheer jumps
        this.time.delayedCall(SPIN_POSE_MS, () => {
          if (this.spinning?.token !== token) return;
          moved(most);
          over();
        });
        return;
      }
      // The pirouette: a full turn, then a little landing hop.
      const startY = this.hero.y;
      turn = this.tweens.add({
        targets: this.hero,
        angle: 360,
        duration: 900,
        ease: 'Cubic.easeInOut',
        // Phaser counts an angle from -180 to 180.
        onUpdate: () => (most.angle = Math.max(most.angle, Math.abs(this.hero.angle))),
        onComplete: () => {
          this.hero.setAngle(0);
          thereAndBack(this, this.hero, { y: startY - 20 }, { duration: 150, ease: 'Quad.easeOut' });
          moved(most);
          over();
        },
      });
    });
  }

  /** Sparkles round the guide on the ice: they fly off it, or (`still`) light up in a ring and fade in place. */
  private spinSparkles(at: Pt, count: number, still: boolean): void {
    const s = HOME_MAP.scale;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const dist = (still ? 78 : 30 + Math.random() * 40) * s;
      const to = { x: at.x + Math.cos(angle) * dist, y: at.y - 60 * s + Math.sin(angle) * dist * (still ? 0.8 : 0.6) };
      const size = (still ? 34 : 12) * s;
      const sparkle = this.add
        .image(still ? to.x : at.x, still ? to.y : at.y - 40 * s, FX_GLOW)
        .setDisplaySize(size, size)
        .setAlpha(0)
        .setDepth(at.y + 3);
      this.tweens.chain({
        targets: sparkle,
        tweens: still
          ? [
              { alpha: 1, duration: 250, delay: i * 90 },
              { alpha: 0, duration: 600, delay: 250 },
            ]
          : [
              { alpha: 1, duration: 100, delay: i * 60 },
              { ...to, alpha: 0, displayWidth: 4 * s, displayHeight: 4 * s, duration: 500 + Math.random() * 300, ease: 'Quad.easeOut' },
            ],
        onComplete: () => sparkle.destroy(),
      });
    }
  }

  /** A soft radial snow patch: laid over the small sled painted on the map if its own patch of bare snow did not load. */
  private snowPatchTexture(): string {
    if (this.textures.exists(FX_SNOW_PATCH)) return FX_SNOW_PATCH;
    const w = 128;
    const h = 96;
    const tex = createCanvasTexture(this, FX_SNOW_PATCH, w, h);
    if (tex) {
      const ctx = tex.getContext();
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, h / w);
      const grad = ctx.createRadialGradient(0, 0, w * 0.12, 0, 0, w * 0.48);
      grad.addColorStop(0, 'rgba(238, 243, 248, 0.98)');
      grad.addColorStop(0.58, 'rgba(238, 243, 248, 0.92)');
      grad.addColorStop(0.82, 'rgba(238, 243, 248, 0.45)');
      grad.addColorStop(1, 'rgba(238, 243, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      tex.refresh();
    }
    return FX_SNOW_PATCH;
  }

  /** The tiles under a box of the painting (its top left corner and size); null while any of them is not loaded. */
  private tilesUnder(left: number, top: number, width: number, height: number): WorldTile[] | null {
    const from = tileAt({ x: left, y: top });
    const to = tileAt({ x: left + width - 1, y: top + height - 1 });
    const tiles: WorldTile[] = [];
    for (let row = from.row; row <= to.row; row++) {
      for (let col = from.col; col <= to.col; col++) {
        const tile = findTile(col, row);
        if (!tile) continue;
        if (!this.textures.exists(tile.texture)) return null;
        tiles.push(tile);
      }
    }
    return tiles;
  }

  /** The painting from `left`, `top` on, `kx` by `ky` px for each of its own; with `sharp`, from the large pictures that are on show. */
  private drawTiles(ctx: CanvasRenderingContext2D, tiles: readonly WorldTile[], left: number, top: number, kx = 1, ky = kx, sharp = false): void {
    for (const tile of tiles) {
      const rect = tileRect(tile);
      const texture = sharp && this.largeShown.has(tile.id) ? LARGE_OF.get(tile.id)!.texture : tile.texture;
      ctx.drawImage(this.textures.get(texture).getSourceImage() as CanvasImageSource, (rect.x - left) * kx, (rect.y - top) * ky, rect.width * kx, rect.height * ky);
    }
  }

  /**
   * A piece of the painted world (centre and size in painting px) as a picture of its own,
   * its edges feathered so it blends into the painting as it moves. It may span tiles.
   * Made once; null while any tile under it is not loaded.
   */
  private cutTexture(key: string, cut: Pt & { width: number; height: number }, outline?: readonly Pt[], px = 1): string | null {
    const left = cut.x - cut.width / 2;
    const top = cut.y - cut.height / 2;
    const tiles = this.tilesUnder(left, top, cut.width, cut.height);
    if (tiles) key += softly(tiles);
    if (this.textures.exists(key)) return key;
    if (!tiles) return null;
    const w = Math.ceil(cut.width * px);
    const h = Math.ceil(cut.height * px);
    const tex = createCanvasTexture(this, key, w, h);
    if (!tex) return null;
    const ctx = tex.getContext();
    this.drawTiles(ctx, tiles, left, top, px, px, px > 1);
    ctx.globalCompositeOperation = 'destination-in';
    if (outline) {
      ctx.beginPath();
      for (const p of outline) ctx.lineTo((p.x - left) * px, (p.y - top) * px);
      ctx.closePath();
      ctx.fillStyle = '#000';
      ctx.fill();
    } else for (const [x1, y1] of [
      [w, 0],
      [0, h],
    ] as const) {
      const grad = ctx.createLinearGradient(0, 0, x1, y1);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.12, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.88, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
    return key;
  }

  /** A part of the painting that moves, cut from the tiles on show: from the large ones when they are (ow-19). Null while a tile under it is not loaded. */
  private cutPiece(thing: WorldThing, part: ThingPart): Piece | null {
    const cut = part.cut;
    if (!cut) return null;
    const tiles = this.tilesUnder(cut.x - cut.width / 2, cut.y - cut.height / 2, cut.width, cut.height);
    const px = tiles?.length && tiles.every((t) => this.largeShown.has(t.id)) ? 2 : 1;
    const key = this.cutTexture(`lantern.thing.${thing.id}.${part.id}@${px}`, cut, part.outline, px);
    return key ? { key, px } : null;
  }

  /**
   * Pop a part out of where it lies: it jumps up with a spin and fades, what it leaves shows where it lay (`leaves`:
   * soil in the garden, grass under an apple, an empty basket), and after `REGROW_MS` it grows back. The picture is cut
   * from the painting itself, so it is the one the child tapped. With motion still it fades out and in where it is.
   */
  private pick(thing: WorldThing, part: ThingPart): void {
    const key = `${thing.id}/${part.id}`;
    this.picked.add(key);
    this.markThings();
    this.svc.sound.play(Tones.tap);
    const at = toScreen(part.at);
    const r = part.r * HOME_MAP.scale;
    const depth = at.y;
    const still = this.motionStill;
    const mended = part.mend ? this.mendTextures(thing, part, part.mend) : null;
    // An apple's grass and a basket's inside are part of the ground: whoever walks by is drawn over them.
    const left = mended
      ? this.add.image(at.x, at.y, mended.bare).setOrigin(mended.origin.x, mended.origin.y).setScale(mended.scale).setDepth(TILE_DEPTH + 0.5)
      : part.mend ? null : this.add.image(at.x, at.y + r * 0.1, FX_SOIL).setDisplaySize(r * 2.6, r * 2).setDepth(depth - 1);
    const tex = part.mend ? mended?.fruit : this.partTexture(thing, part);
    const rest = mended?.scale ?? HOME_MAP.scale;
    const origin = mended?.origin ?? { x: 0.5, y: 0.5 };
    if (still) this.shine(at, r * 4.5, depth + 3);
    else {
      const flash = this.add.image(at.x, at.y, FX_GLOW).setDisplaySize(r * 3, r * 3).setDepth(depth + 1);
      this.tweens.add({ targets: flash, alpha: 0, displayWidth: r * 7, displayHeight: r * 7, duration: 420, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
    }
    if (tex) {
      const veg = this.add.image(at.x, at.y, tex).setOrigin(origin.x, origin.y).setScale(rest).setDepth(depth + 2);
      const { most, note } = measure(veg, 0);
      const gone = (): void => {
        this.markMoved(key, most);
        veg.destroy();
      };
      if (still) this.tweens.add({ targets: veg, alpha: 0, duration: 450, onUpdate: note, onComplete: gone });
      else {
        // Up out of the ground, squashed then stretched, with a spin; a sparkle at the top, then it fades away.
        const big = rest * 1.5;
        this.tweens.chain({
          targets: veg,
          tweens: [
            { scaleX: rest * 1.25, scaleY: rest * 0.75, duration: 70, ease: 'Quad.easeOut' },
            { y: at.y - r * 5, scaleX: big, scaleY: big, angle: Phaser.Math.RND.pick([-1, 1]) * 360, duration: 380, ease: 'Quad.easeOut', onUpdate: note },
            { y: at.y - r * 6, alpha: 0, scaleX: big * 0.6, scaleY: big * 0.6, duration: 320, ease: 'Quad.easeIn', onUpdate: note },
          ],
          onComplete: gone,
        });
      }
    }
    this.time.delayedCall(REGROW_MS, () => {
      // Grows back up to the painting's own, then what was left and the copy go and the painting shows again.
      const back = tex && !still ? this.add.image(at.x, at.y, tex).setOrigin(origin.x, origin.y).setScale(0).setDepth(depth) : null;
      const done = (): void => {
        back?.destroy();
        left?.destroy();
        if (part.mend) this.dropMend(key);
        this.picked.delete(key);
        this.markThings();
      };
      if (left && !mended) this.tweens.add({ targets: left, alpha: 0, duration: 500, delay: 150 });
      // The mended patch waits until the fruit is full size: under it, the painted one would show as a second fruit.
      const uncover = (): void => {
        this.tweens.add({ targets: left, alpha: 0, duration: back ? 200 : 500, onComplete: done });
      };
      if (back) this.tweens.add({ targets: back, scale: rest, duration: 650, ease: 'Back.easeOut', onComplete: mended ? uncover : done });
      else if (mended) uncover();
      else this.time.delayedCall(650, done);
    });
  }

  /**
   * A fruit cut out of the painting, and the painting mended where it lay (mendPatch.ts). Both pictures have the
   * part's middle at `origin`; cut from the large pictures when those are on show, so nothing turns soft at a tap.
   * Made for one pick and let go when the fruit is back (`dropMend`). Null while a tile is not loaded.
   */
  private mendTextures(thing: WorldThing, part: ThingPart, mend: PickMend): { bare: string; fruit: string; origin: Pt; scale: number } | null {
    const key = `${thing.id}/${part.id}`;
    const xs = mend.outline.map((p) => p.x);
    const ys = mend.outline.map((p) => p.y);
    const pad = 3;
    const [x0, y0, x1, y1] = [Math.floor(Math.min(...xs)) - pad, Math.floor(Math.min(...ys)) - pad, Math.ceil(Math.max(...xs)) + pad, Math.ceil(Math.max(...ys)) + pad];
    const [width, height] = [x1 - x0, y1 - y0];
    // How much of the clean paint one px of the patch takes: less than one where a small piece is stretched over it.
    const [kx, ky] = [(mend.clean.width ?? width) / width, (mend.clean.height ?? height) / height];
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const here = { x: part.at.x + x0, y: part.at.y + y0 };
    const from = { x: part.at.x + mend.clean.x + (x0 - mid.x) * kx, y: part.at.y + mend.clean.y + (y0 - mid.y) * ky };
    const tiles = this.tilesUnder(here.x, here.y, width, height);
    const cleanTiles = this.tilesUnder(from.x, from.y, width * kx, height * ky);
    if (!tiles || !cleanTiles) return null;
    const px = tiles.some((t) => this.largeShown.has(t.id)) ? 2 : 1;
    const [w, h] = [width * px, height * px];
    this.dropMend(key);
    const fruit = createCanvasTexture(this, `lantern.pick.${key}`, w, h);
    const bare = createCanvasTexture(this, `lantern.bare.${key}`, w, h);
    if (!fruit || !bare) return null;
    this.drawTiles(fruit.getContext(), tiles, here.x, here.y, px, px, true);
    this.drawTiles(bare.getContext(), cleanTiles, from.x, from.y, px / kx, px / ky, true);
    const painted = fruit.getContext().getImageData(0, 0, w, h);
    const clean = bare.getContext().getImageData(0, 0, w, h);
    const on = (p: Pt): Pt => ({ x: (p.x - x0) * px, y: (p.y - y0) * px });
    mendPatch(painted.data, clean.data, w, px, mend.outline.map(on), mend.fruit.map((f) => f.map(on)), thing.leaves === 'grass');
    fruit.getContext().putImageData(painted, 0, 0);
    bare.getContext().putImageData(clean, 0, 0);
    fruit.refresh();
    bare.refresh();
    return { bare: bare.key, fruit: fruit.key, origin: { x: -x0 / width, y: -y0 / height }, scale: HOME_MAP.scale / px };
  }

  /** The two pictures of a picked fruit are let go. */
  private dropMend(key: string): void {
    for (const tex of [`lantern.pick.${key}`, `lantern.bare.${key}`]) if (this.textures.exists(tex)) this.textures.remove(tex);
  }

  /**
   * A picture of one vegetable cut out of the painted tile, fading to nothing at the rim so it
   * carries a little soil with it. Made once; null while the tile is not loaded.
   */
  private partTexture(thing: WorldThing, part: ThingPart): string | null {
    const size = Math.ceil(part.r * 2.6);
    const [left, top] = [part.at.x - size / 2, part.at.y - size / 2];
    const tiles = this.tilesUnder(left, top, size, size);
    const key = `lantern.thing.${thing.id}.${part.id}${softly(tiles ?? [])}`;
    if (this.textures.exists(key)) return key;
    if (!tiles) return null;
    const tex = createCanvasTexture(this, key, size, size);
    if (!tex) return null;
    const ctx = tex.getContext();
    this.drawTiles(ctx, tiles, left, top);
    ctx.globalCompositeOperation = 'destination-in';
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.62, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
    return key;
  }

  private addSnow(): void {
    this.flakes = [];
    this.snow = null;
    this.markedSnow = '';
    markState('snowfall', 'none');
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
    // Snow falls over the snow only: each flake shows as strongly as the ground under it is snowy,
    // so walking onto the sand or the meadow the snowfall thins out and stops.
    const cam = this.cameras.main;
    const count = Math.min(this.flakes.length, Math.round(this.snowActiveCount * this.toys.snowScale));
    for (let i = 0; i < count; i++) {
      const f = this.flakes[i]!;
      f.y += f.v * dt;
      f.sway += dt;
      if (f.y > GAME_HEIGHT + 10) this.flakes[i] = this.newFlake();
      const x = f.x + Math.sin(f.sway) * 12;
      const fall = snowfallAt({ x: (cam.scrollX + x) / HOME_MAP.scale, y: (cam.scrollY + f.y) / HOME_MAP.scale });
      if (fall < 0.05) continue;
      this.snow.fillStyle(0xffffff, 0.85 * fall);
      this.snow.fillCircle(x, f.y, f.r);
    }
    // For the tests: how strongly it snows in the middle of the screen, in tenths.
    const mid = snowfallAt({ x: (cam.scrollX + GAME_WIDTH / 2) / HOME_MAP.scale, y: (cam.scrollY + GAME_HEIGHT / 2) / HOME_MAP.scale });
    const tenths = String(Math.round(mid * 10));
    if (tenths !== this.markedSnow) markState('snowfall', (this.markedSnow = tenths));
  }
}
