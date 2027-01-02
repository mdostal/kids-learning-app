import { DOM_COVER, isCovered, setCover } from './core/domCover';
import { countedHold, holdInput, pageLifts } from './core/inputHold';
import { watchFingers } from './core/lostFingers';
import Phaser from 'phaser';
import './ui/motion.css';
import './style.css';
import { GAME_HEIGHT, GAME_WIDTH } from './core/layout';
import { Navigator } from './core/navigation';
import { createBrowserSoundGate, deviceStore, type KeyValueStore } from './core/sound';
import { StayLock, type PinState, type ScreenPinner } from './core/stayLock';
import { StayCover } from './ui/stayCover';
import { HUD_ART, HUD_ART_ROOT, HudTex } from './scenes/hudArt';
import { Progress, PROGRESS_KEY, readProgress } from './core/progress';
import { PinStore } from './core/pin';
import { AreaLockStore, type AreaLock } from './core/areaLock';
import { cardImage } from './parent/cardExport';
import { LadderStore } from './core/activities/letters/phonemeLadder';
import { ParentArea } from './parent/parentArea';
import { appPlatform } from './parent/privacy';
import { devicePictures } from './core/pictures';
import { SeasonSetting } from './core/season';
import { allActivities, findWorld, SceneKey, WORLDS, zonesOf } from './core/worlds';
import { installSource, keepInstallOffer, registerServiceWorker, updateUnderWay } from './pwa';
import { Packs, packStart } from './core/packs';
import { isNativeApp, nativeBackupStore, nativePinner, nativePlatform, nativeSpeaker } from './native';
import { BackupMirror, launchAfterRestore, watched } from './core/backupMirror';
import { copyAccept, copySaver } from './parent/copyFile';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { drawsLargeTiles, LanternHomeScene } from './scenes/lantern/HomeScene';
import { LanternWorldScene } from './scenes/lantern/WorldScene';
import { livesAtDoor, playedAtHome, type Visitor } from './core/lantern/homeMap';
import { movedOut } from './core/lantern/signRooms';
import { findStudio, studioRoom, studioStands } from './core/lantern/studioList';
import { resolveLook, TEST_GAME_GLOBAL, TEST_LOOK_GLOBAL } from './core/look';
import { DiwaliScene } from './scenes/DiwaliScene';
import { FinlandScene } from './scenes/FinlandScene';
import { GeographyScene } from './scenes/GeographyScene';
import { ChinaScene } from './scenes/ChinaScene';
import { JapanScene } from './scenes/JapanScene';
import { KoreaScene } from './scenes/KoreaScene';
import { GreeceScene } from './scenes/GreeceScene';
import { ItalyScene } from './scenes/ItalyScene';
import { NorwayScene } from './scenes/NorwayScene';
import { MapScene } from './scenes/MapScene';
import { StickerBookScene } from './scenes/StickerBookScene';
import { UiScene } from './scenes/UiScene';
import { WhoScene } from './scenes/WhoScene';
import { WorldScene } from './scenes/WorldScene';
import { artUrl, badgeTex, Tex } from './scenes/textures';
import { STICKER_TEX } from './scenes/stickers';
import { ACTIVITY_CLOSED, ActivityScene } from './scenes/activities/ActivityScene';
import { ShopScene } from './scenes/ShopScene';
import { FIRST_TAP, markState, services, setServices, watchState } from './services';
import { gamePicture } from './core/gameList';
import { LearningSessionStore, type ActivityClosed } from './core/learningSession';
import { LearningTrailOverlay } from './ui/learningTrailOverlay';
import { MusicPlayer } from './core/music';
import { createBrowserVoice, LinePlayer, type LineCatalog } from './core/lines';
import { bindCastVoices, createCastVoices, OWLET_ID, OWLET_VOICE } from './core/lantern/voices';
import { canPlayClips, forcedVoiceSet, HEAR_TAKES_KEY, layersFor, mergeLayers, resolveVoice, TEST_VOICES_GLOBAL, voiceChoices, voiceLayers, withoutClips, withVoicePacks, type VoicePack } from './core/voicePack';
import { fetchLaterClips, savedVoices, saveVoiceOffline, voiceDownloadOn } from './core/voiceDownload';
import { LINES, VOICE_LAYERS } from './content';
import { PaletteHex } from './core/palette';
import { toolsOn, viewSetting } from './core/viewTools';
import { mountViewTools } from './ui/viewToolsPanel';
import { deviceFeedbackStore, ErrorLog, feedbackOn, setFeedbackEnabled } from './core/feedback';
import { captureMiniScreenshot, installErrorLog, readGameContext } from './ui/feedbackCapture';
import { mountFeedbackUi } from './ui/feedbackPanel';
import { isPlaytestToolsEnabled } from './core/playtestGate';
import { DPR, installHiDpi } from './scenes/hiDpi';
import { installOwnLifts } from './scenes/ownLifts';
import { followPage, installTurnedInput } from './scenes/turnedInput';
import { neverTurn, startStayWide } from './ui/stayWide';
import { boot } from './ui/bootScreen';
import { isDevMapAllowed } from './core/lantern/devMapEditor';
import { mirrors } from './ui/a11yMirrors';
import { CaptionBar } from './ui/captionBar';
import { motionProbe } from './ui/motionProbe';
import { watchMotion } from './ui/motionWatch';
import { openStudioOver } from './scenes/lantern/studioSign';
import { STUDIO_SIGNS } from './scenes/lantern/studioSigns';
import { pauseNow } from './scenes/pauseNow';

// The game's script is here: the first step of the boot screen's bar (src/core/boot.ts).
boot.step('script', 1);

// The browser's install offer can come at any moment after load: kept for the grown-ups' Install button.
keepInstallOffer();

const devTools = isDevMapAllowed();
const studio = devTools ? new URLSearchParams(window.location.search) : null;

// Tablet apps only: the progress is also kept where the tablet's own backup carries it, and comes
// back from there on a new or wiped tablet before the game reads it (src/core/backupMirror.ts).
// In a browser there is no mirror and the game starts at once, as before.
const backupStore = nativeBackupStore();
const savedHere = deviceStore();
const mirror = backupStore && savedHere ? new BackupMirror(savedHere, backupStore) : null;
/** The device's store for the progress and the records joined to it: in the apps, each save is also mirrored. */
function keptStore(): KeyValueStore | null {
  const store = deviceStore();
  return store && mirror ? watched(store, () => mirror.touch(), () => mirror.frozen) : store;
}

/** The device holds no progress the game can read (false when the store can't be asked). */
function deviceHasNoProgress(): boolean {
  try {
    return savedHere !== null && readProgress(savedHere.getItem(PROGRESS_KEY)) === null;
  } catch {
    return false;
  }
}

// The game stays wide however the tablet is held (src/ui/stayWide.ts); the two text pages for developers do not turn.
if (studio?.get('soundAudit') === '1' || studio?.get('voiceStudio') === '1') neverTurn();
else startStayWide();

if (mirror) {
  launchAfterRestore(mirror, start, () => window.location.reload());
  // The app going to the background (the tablet's home button) writes the copy at once.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void mirror.flush();
  });
  window.addEventListener('pagehide', () => void mirror.flush());
} else {
  start();
}

function start(): void {
if (studio?.get('soundAudit') === '1') {
  // Dev/preview-only Sound Audit & Phoneme Recording Studio: lazy-loaded so it adds 0 KB to child startup.
  void import('./ui/soundAuditStudio').then((m) => m.mountSoundAuditStudio());
} else if (studio?.get('voiceStudio') === '1') {
  // Dev/preview-only Voice Studio (the founder records the lines): lazy-loaded the same way.
  void import('./ui/voiceStudio/voiceStudioPage').then((m) => m.mountVoiceStudio());
} else if (devTools && hearTakes()) {
  // "Hear my takes in the game" is on (dev/preview only): his takes are loaded before the first line is spoken.
  void import('./ui/voiceStudio/voiceStudioGame').then((m) => m.loadTakesOverlay()).then(bootGame, () => bootGame());
} else {
  bootGame();
}
}

function hearTakes(): boolean {
  try {
    return localStorage.getItem(HEAR_TAKES_KEY) === '1';
  } catch {
    return false;
  }
}

function bootGame(takes?: (voiced: LineCatalog) => LineCatalog): void {
  // The painted Lantern look opens on every device; `?look=classic` shows the flat screens for one launch only (src/core/look.ts).
  let lookStore: Storage | null = null;
  try {
    lookStore = window.localStorage;
  } catch {
    // Private windows: the address bar alone decides.
  }
  const look = resolveLook(window.location.search, lookStore, (window as unknown as Record<string, unknown>)[TEST_LOOK_GLOBAL]);
  // Home base is the hub scene in either look: same key, so the rest of the app does not care which.
  const Home = look === 'lantern' ? LanternHomeScene : HubScene;
  // Worlds too: in the lantern look a zone with a painted place shows as that place (src/core/lantern/places.ts).
  const World = look === 'lantern' ? LanternWorldScene : WorldScene;

  // The canvas has the screen's pixels, up to 2 per design px; every camera zooms to match, so scenes stay in design px (scenes/hiDpi.ts).
  installHiDpi();
  // A finger's lift acts only in the scene that heard it land: not on the map that wakes under a game's close button (scenes/ownLifts.ts).
  installOwnLifts();
  // On a turned page Phaser's fingers and sizes are read in the page's own px (scenes/turnedInput.ts).
  installTurnedInput();
  const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: PaletteHex.sky,
  width: GAME_WIDTH * DPR,
  height: GAME_HEIGHT * DPR,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  // We drive sound ourselves (only after the first tap), so Phaser's audio stays off.
  audio: { noAudio: true },
  render: { antialias: true },
  // Phaser caps each frame's step at 1/60 s for the first `panicMax` frames after boot and after
  // every return to the tab. On a slow tablet (10 fps) that made the first 12 s run at a sixth of
  // real speed: Nubbin crawled to a door. Steps are still capped at 1/5 s (fps.min), so a long
  // pause never makes anything jump.
  fps: { panicMax: 0 },
  // The activity panel draws over the world; the UI scene draws on top of play, and only the
  // launch badge picker ("who is playing?") draws over the UI.
  scene: [BootScene, Home, World, ActivityScene, StickerBookScene, MapScene, GeographyScene, DiwaliScene, GreeceScene, ItalyScene, NorwayScene, FinlandScene, ChinaScene, JapanScene, KoreaScene, ShopScene, UiScene, WhoScene],
});

followPage(game);

// The tap sweep (tools/taps/sweep.mjs) reads the game's tappable objects; only its test browser sets the global.
// The motion sweep (tools/motion/sweep.mjs) opens every game in turn the same way: it lists them and starts one
// over the home map, which waits under it as it does when a sign opens a game.
if ((window as unknown as Record<string, unknown>)[TEST_GAME_GLOBAL]) {
  const w = window as unknown as Record<string, unknown>;
  w.__klaGame = game;
  w.__klaGames = () => WORLDS.flatMap((world) => allActivities(world).filter((spot) => spot.kind).map((spot) => ({ worldId: world.id, activityId: spot.id, kind: spot.kind })));
  w.__klaOpenGame = (worldId: string, activityId: string): boolean => {
    const world = findWorld(worldId);
    const spot = world && allActivities(world).find((s) => s.id === activityId);
    if (!spot?.kind) return false;
    game.scene.stop(SceneKey.Activity);
    const hub = game.scene.getScene(SceneKey.Hub);
    hub.scene.launch(SceneKey.Activity, { worldId, activityId, kind: spot.kind, from: SceneKey.Hub, noCloud: true });
    pauseNow(hub);
    game.scene.bringToTop(SceneKey.Ui);
    return true;
  };
}

// A finger the game counts as down that is no longer on the glass is let go, the way the game lets go of a
// touch the browser took away (src/core/lostFingers.ts). `data-lost-fingers` counts them: none, unless a
// dialog lost a finger's lift (docs/dev.md "Dialogs and the game's fingers").
let lostCount = 0;
watchFingers(window, {
  fingers: () => game.input.pointers.slice(1),
  letGo: (lost) => {
    const taken = lost.map((i) => game.input.pointers[i + 1]!);
    for (const pointer of taken) {
      // Where it last was: the touch it followed, in the last event the game heard of it.
      const heard = pointer.event as Partial<TouchEvent> | undefined;
      const touch = Array.from(heard?.changedTouches ?? []).find((t) => t.identifier === pointer.identifier);
      (pointer as unknown as { touchcancel(touch: object, event: object): void }).touchcancel(
        touch ?? { target: game.canvas, pageX: 0, pageY: 0 },
        { type: 'touchcancel', timeStamp: performance.now() },
      );
    }
    game.input.updateInputPlugins(Phaser.Input.TOUCH_CANCEL, taken);
    markState('lostFingers', (lostCount += taken.length));
  },
  later: (fn) => window.setTimeout(fn, 0),
});

// Which renderer drew the game: the tablets use WebGL, the fast browser tests use Canvas (playwright.config.ts).
game.events.once(Phaser.Core.Events.READY, () => {
  markState('renderer', game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas');
  markState('dpr', DPR);
});

const sound = createBrowserSoundGate();
/** Who is looking for a game, now (ow-14): every reader of a place's games asks with this (`livesAtDoor` in homeMap.ts). */
const visitor = (): Visitor => ({ painted: look === 'lantern', locked: areaLock.locked });
const nav = new Navigator((place) => {
  game.scene.stop(SceneKey.Activity);
  game.scene.stop(SceneKey.Hub);
  game.scene.stop(SceneKey.World);
  if (place.scene === SceneKey.World) game.scene.start(SceneKey.World, { worldId: place.worldId, zone: place.zone, open: place.open, studio: place.studio });
  else game.scene.start(SceneKey.Hub, { at: place.at, from: place.from, ...(place.openActivity ? { openActivity: place.openActivity } : {}) });
}, look === 'lantern' ? playedAtHome : undefined, (worldId, activityId) => livesAtDoor(worldId, activityId, visitor()) !== undefined);
// The recorded voice speaks every line it has; `?voice=device` uses the device's own speech (src/core/voicePack.ts).
const useClips = resolveVoice(window.location.search, lookStore) === 'leda' && canPlayClips(typeof Audio === 'undefined' ? null : new Audio());
// The recorded voice sets layer per line: the child's chosen set (a grown-up's pick, if confirmed), then the
// default voice (confirmed default sets over Leda), then the device; the studio's takes go over them
// (src/core/voicePack.ts layersFor, src/core/voiceStudio.ts). Browser tests may add made-up sets.
const testVoices = navigator.webdriver ? ((window as unknown as Record<string, unknown>)[TEST_VOICES_GLOBAL] as Record<string, VoicePack> | undefined) : undefined;
const allVoices = testVoices ? mergeLayers(VOICE_LAYERS, voiceLayers(testVoices)) : VOICE_LAYERS;
// Dev/preview only: `?voice=<set>` hears any set in the game (confirmed or not), to audition it.
const forcedVoice = devTools ? forcedVoiceSet(window.location.search, allVoices) : null;
const voiceLayersFor = (choice: string | undefined) => layersFor(forcedVoice ?? choice, allVoices, { force: forcedVoice !== null });
const catalogs = new Map<string, LineCatalog>();
function catalogFor(choice: string | undefined): LineCatalog {
  const layers = voiceLayersFor(choice);
  const key = useClips ? layers.map((l) => l.voice).join('>') : 'device';
  let catalog = catalogs.get(key);
  if (!catalog) {
    const packed = useClips ? withVoicePacks(LINES, layers) : withoutClips(LINES);
    catalog = takes ? takes(packed) : packed;
    catalogs.set(key, catalog);
  }
  return catalog;
}
const native = nativeSpeaker();
const lines = new LinePlayer(catalogFor(undefined), createBrowserVoice(native), sound);
bindCastVoices(lines, createCastVoices((profile) => createBrowserVoice(native, profile)));
lines.registerVoice(OWLET_ID, createBrowserVoice(native, OWLET_VOICE));
// Stars, stickers and mode: saved on this device only (localStorage), never sent anywhere.
const progress = new Progress(keptStore());
// The child's Voice setting picks the clips; another child, another voice (nothing is fetched to switch).
const hearChildVoice = (): void => {
  lines.setCatalog(catalogFor(progress.child.voice));
  markState('voiceSet', useClips ? (voiceLayersFor(progress.child.voice)[0]?.voice ?? 'device') : 'device');
};
hearChildVoice();
progress.onChange(hearChildVoice);
// Saved decorating pictures: IndexedDB on this device only, never sent anywhere.
const pictures = devicePictures();
// The hub tree's season: the device date unless a grown-up picked one (one value on this device).
const season = new SeasonSetting(deviceStore());
// Optional parental area / game lock (PANT-2430): saved on this device only.
const areaLock = new AreaLockStore(deviceStore());
// Reading Cabin phonics ladder + Adaptive Learning Trail session store (both device-only).
const phonicsLadder = new LadderStore(keptStore());
const learning = new LearningSessionStore(keptStore());

// The map tiles outside the first download, fetched in the background once the game is saved (src/core/packs.ts); after the voice's later clips.
let laterClipsOver = (): void => undefined;
const packs = new Packs(packStart({
  web: import.meta.env.PROD && !isNativeApp(),
  worker: navigator.serviceWorker as ServiceWorkerContainer | undefined,
  store: lookStore,
  draws: () => look === 'lantern' && drawsLargeTiles(game),
  saveData: (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData,
  estimate: (navigator.storage as StorageManager | undefined)?.estimate?.bind(navigator.storage),
  voice: new Promise<void>((over) => (laterClipsOver = over)),
  updating: updateUnderWay,
}));
let onMap = false;
const mapState = { scene: '', activity: 'none' };
watchState((key, value) => {
  if (key !== 'scene' && key !== 'activity') return;
  mapState[key] = value;
  const now = mapState.scene === 'home' && mapState.activity === 'none';
  if (now === onMap) return;
  onMap = now;
  if (now) packs.mapShown();
  else packs.mapHidden();
});

const gameHost = document.getElementById('game')!;
let trailBooted = false;
const trail = new LearningTrailOverlay(gameHost, {
  progress,
  learning,
  areaLock,
  visitor,
  sound,
  readLadder: (childId) => phonicsLadder.load(childId),
  launchGame: (candidate) => {
    for (const key of [SceneKey.Geo, SceneKey.Diwali, SceneKey.Greece, SceneKey.Italy, SceneKey.Norway, SceneKey.Finland, SceneKey.China, SceneKey.Japan, SceneKey.Korea, SceneKey.Map, SceneKey.Book, SceneKey.Who, SceneKey.Shop, SceneKey.Activity]) {
      game.scene.stop(key);
    }
    const art = gamePicture(candidate.node.kind, candidate.node.worldId);
    game.scene.start(SceneKey.Activity, {
      worldId: candidate.node.worldId,
      activityId: candidate.node.activityId,
      kind: candidate.node.kind,
      picture: STICKER_TEX[art],
      fromTrail: true,
      noCloud: true,
    });
    game.scene.bringToTop(SceneKey.Ui);
  },
  openParent: () => parent.open(),
  say: (id) => lines.say(id),
  onVisibilityChange: (open) => cover('trail', open),
});

/** Tell the scenes whether a DOM sheet (today's path, the grown-ups' area) covers the game (src/core/domCover.ts). */
function cover(name: string, on: boolean): void {
  game.events.emit(DOM_COVER, setCover(name, on));
  // The sheet went: a keyboard's focus comes back to the mirror that opened it (ui-redo slice 5).
  if (!on) mirrors.refocus();
}

// Unified activity-closed telemetry: every game feeds the offline BKT + Ebbinghaus model,
// and games launched from the Learning Trail award stars/hearts directly and return to the Trail card.
game.events.on(ACTIVITY_CLOSED, (payload: ActivityClosed) => {
  const inTrail = Boolean(payload.fromTrail || areaLock.lock?.kind === 'learning');
  const child = progress.child;
  const outcome = learning.recordClosed(child, payload, phonicsLadder.load(child.id), inTrail);
  if (!inTrail) return;
  let earnedBonusHearts = 0;
  if (payload.earned) {
    if (!progress.complete(payload.worldId, payload.activityId)) {
      progress.replayed(payload.worldId, payload.activityId);
    }
    if (outcome.chapterCompleted) {
      earnedBonusHearts = progress.earn('trail-keepsake').hearts;
    }
  }
  trail.open({
    justWon: payload.earned,
    chapterCompleted: outcome.chapterCompleted,
    earnedBonusHearts,
  });
});

/**
 * True from the moment the grown-ups' area closes with a change (another child, a setting, a reset)
 * until the place it asked to be redrawn has been: the redraw is queued for the next step.
 */
let redrawQueued = false;

/** Put away overlays so a grown-up jump lands on the place, not on a map or an open game. */
function parentJump(go: () => void): void {
  trail.forceClose();
  for (const key of [SceneKey.Geo, SceneKey.Diwali, SceneKey.Greece, SceneKey.Italy, SceneKey.Norway, SceneKey.Finland, SceneKey.China, SceneKey.Japan, SceneKey.Korea, SceneKey.Map, SceneKey.Book, SceneKey.Who]) game.scene.stop(key);
  if (nav.place.scene === SceneKey.Hub && (game.scene.isActive(SceneKey.Activity) || game.scene.isPaused(SceneKey.Activity))) {
    game.scene.stop(SceneKey.Activity);
  }
  // What waited under a sheet that is gone now wakes up: the map or the book may have lain over it, and a jump
  // that stays where the child is (a door on the home map, this very place) would find it standing still (ow-14 review).
  // A game open in a room is what wakes; the room goes on waiting under it.
  if (game.scene.isPaused(SceneKey.Activity)) game.scene.resume(SceneKey.Activity);
  else if (!game.scene.isActive(SceneKey.Activity)) {
    for (const key of [SceneKey.Hub, SceneKey.World]) if (game.scene.isPaused(key)) game.scene.resume(key);
  }
  // A jump made after a change: the queued redraw would start the place again without what the jump
  // asked it to open (a game, a studio), so the jump goes once the redraw has happened (t-110 review).
  if (redrawQueued) game.events.once(Phaser.Core.Events.POST_STEP, go);
  else go();
}

/** From home the map walks to the door; jumpTo only works once a world is already open. */
function hubGo(placeId: string): void {
  const hub = game.scene.getScene(SceneKey.Hub) as { goToPlace?(id: string): void };
  hub.goToPlace?.(placeId);
}

// Playtest debug & feedback capture (#139) and view tools (?tools=1) are gated off
// in release builds so children cannot reach them via URL params, localStorage, or
// the Grown-ups' area (src/core/playtestGate.ts).
const playtestEnabled = isPlaytestToolsEnabled();
const feedbackDeps = (() => {
  if (!playtestEnabled) {
    markState('feedback', 'off');
    return undefined;
  }
  const feedbackErrors = new ErrorLog();
  installErrorLog(feedbackErrors);
  const feedbackStore = deviceFeedbackStore();
  const feedbackPrefStore = deviceStore();
  const feedbackUi = mountFeedbackUi(document.body, {
    store: feedbackStore,
    initialHudVisible: feedbackOn(window.location.search, feedbackPrefStore),
    capture: async () => ({
      screenshot: await captureMiniScreenshot(game),
      context: readGameContext(feedbackErrors, document.getElementById('game')),
    }),
  });
  markState('feedback', feedbackUi.isHudVisible() ? 'on' : 'off');
  return {
    enabled: () => feedbackUi.isHudVisible(),
    setEnabled: (on: boolean) => {
      setFeedbackEnabled(on, feedbackPrefStore);
      feedbackUi.setHudVisible(on);
      markState('feedback', on ? 'on' : 'off');
    },
    openTray: () => {
      void feedbackUi.openTray();
    },
    counts: () => feedbackStore.counts(),
  };
})();

/**
 * The sheets that lie over the whole game (the grown-ups' area, the wait until the tablet is pinned)
 * each hold the game's presses (src/core/inputHold.ts); it takes them again when the last one goes.
 */
const gameLifts = pageLifts(window);
const holdGameInput = countedHold(() => holdInput(game.input, game.events, Phaser.Core.Events.POST_STEP, gameLifts));

// Keep the tablet on the game (t-107): the Android app can ask the tablet to pin it to the screen.
const stay = new StayLock(deviceStore(), nativePinner() ?? testPinner());
const parent = new ParentArea(gameHost, {
  progress,
  appPlatform: appPlatform(nativePlatform()),
  pictures,
  season,
  sound,
  areaLock,
  stay,
  currentLocation: (): AreaLock | null => {
    const act = game.scene.getScene(SceneKey.Activity) as { launch?: { worldId: string; activityId: string } } | null;
    if (act && (game.scene.isActive(SceneKey.Activity) || game.scene.isPaused(SceneKey.Activity)) && act.launch) {
      return { kind: 'activity', worldId: act.launch.worldId, activityId: act.launch.activityId };
    }
    if (nav.place.scene === SceneKey.World) {
      const world = findWorld(nav.place.worldId);
      const zone = world ? zonesOf(world)[nav.place.zone] : undefined;
      return zone ? { kind: 'world', worldId: nav.place.worldId, zoneId: zone.id } : { kind: 'world', worldId: nav.place.worldId };
    }
    return null;
  },
  onAreaLockChange: (lock) => {
    parentJump(() => {
      nav.arrived();
      if (lock?.kind === 'learning') {
        trail.open({ presetId: lock.presetId });
      } else if (lock) {
        nav.enterLocked(lock);
      } else {
        // Unlocked: refresh active activity or world so close button / home door / zone signs return immediately.
        const act = game.scene.getScene(SceneKey.Activity);
        const playing = (): boolean => !!act && (act.scene.isActive() || act.scene.isPaused());
        const gameOpen = playing();
        // A room whose games stand on the map for a child who can walk there (ow-18) would be empty now: out to its sign,
        // with the game that was open.
        const here = nav.place;
        const room = here.scene === SceneKey.World ? zonesOf(findWorld(here.worldId)!)[here.zone] : undefined;
        const outside = here.scene === SceneKey.World && room ? movedOut(here.worldId, room, visitor()) : undefined;
        if (outside) {
          const open = gameOpen ? (act as { launch?: { worldId: string; activityId: string } }).launch : undefined;
          if (gameOpen) game.scene.stop(SceneKey.Activity);
          const opens = !!open && (playedAtHome(open.worldId) ? nav.openHomeActivity(open.worldId, open.activityId) : nav.openActivity(open.worldId, open.activityId, true));
          if (!opens) nav.jumpTo(outside.id);
          return;
        }
        if (gameOpen) act.scene.restart();
        const worldScene = game.scene.getScene(SceneKey.World);
        if (worldScene && (worldScene.scene.isActive() || worldScene.scene.isPaused())) {
          worldScene.scene.restart();
          // The room starts afresh under the open game: it waits there again, or taps beside the game's things would reach it.
          if (gameOpen) worldScene.events.once(Phaser.Scenes.Events.CREATE, () => playing() && pauseNow(worldScene));
        }
      }
    });
  },
  pinStore: new PinStore(deviceStore()),
  // Per child: the usual voice or a confirmed voice set (src/core/voicePack.ts voiceChoices); a set outside the
  // install is saved for offline by a grown-up's tap only while that switch is on (src/core/voiceDownload.ts).
  voices: {
    choices: () => (useClips ? voiceChoices(allVoices, { saved: savedVoices(lookStore), download: voiceDownloadOn(window.location.search, devTools) }) : []),
    save: (voice, onProgress) => saveVoiceOffline(typeof navigator.serviceWorker === 'undefined' ? null : navigator.serviceWorker, voice, onProgress, lookStore),
  },
  frame: (cb) => requestAnimationFrame(cb),
  onOpen: () => {
    lines.stop();
    trail.pauseTimer();
    cover('parent', true);
    // The sheet lies over the whole game: presses on it must not reach the map or the place under it.
    holdGameInput('parent', true);
  },
  badgeUrl: (badge) => artUrl(badgeTex(badge)),
  bigKidUrl: () => artUrl(Tex.BigKid),
  // Grown-ups can print or save a greeting card; it is drawn here on the device.
  cardImage,
  phonics: phonicsLadder,
  learning: {
    store: learning,
    readLadder: (childId) => phonicsLadder.load(childId),
    launchTrail: ({ presetId }) => {
      for (const key of [SceneKey.Geo, SceneKey.Map, SceneKey.Book, SceneKey.Who, SceneKey.Activity]) game.scene.stop(key);
      trail.open({ presetId });
    },
  },
  feedback: feedbackDeps,
  // "Keep the progress": a copy as a file, out through the device's own download or share sheet and back in
  // through its file picker (src/core/progressCopy.ts). Nothing is sent. Without storage there is nothing to copy.
  copy: lookStore
    ? {
        store: lookStore,
        saver: copySaver(isNativeApp()),
        nativeApp: isNativeApp(),
        accept: copyAccept(nativePlatform()),
        replaced: () => {
          progress.reload();
          learning.reload();
          // An Undo back to "no progress yet" takes the backup copy out too; anything else is mirrored.
          if (mirror && deviceHasNoProgress()) void mirror.forget();
          else mirror?.touch();
        },
      }
    : undefined,
  // "On this tablet": installed or not, saved for offline or not, and how to install (src/core/installHelp.ts).
  install: installSource({ nativeApp: isNativeApp(), offlineEnabled: import.meta.env.PROD && !isNativeApp() }),
  packs,
  jump: {
    place: (placeId) => parentJump(() => {
      if (nav.place.scene === SceneKey.Hub) hubGo(placeId);
      else nav.jumpTo(placeId);
    }),
    activity: (worldId, activityId) => parentJump(() => {
      if (nav.openActivity(worldId, activityId)) return;
      if (nav.place.scene !== SceneKey.Hub) return;
      // On the map already: a game that lives at a door there opens at its door (ow-14); for any other the guide walks to its place.
      const hub = game.scene.getScene(SceneKey.Hub) as { openHomeActivity?(placeId: string, activityId: string): boolean };
      if (livesAtDoor(worldId, activityId, visitor()) && hub.openHomeActivity?.(worldId, activityId)) return;
      hubGo(worldId);
    }),
    // Studios stand only in the painted look's places (src/core/lantern/studioList.ts).
    ...(look === 'lantern'
      ? {
          studio: (studioId: string) => parentJump(() => {
            const studio = findStudio(studioId);
            const room = studio && studioStands(studio.id) ? studioRoom(studio) : undefined;
            if (room) nav.openStudio(room.worldId, room.zoneId, studioId);
          }),
        }
      : {}),
  },
  onClose: ({ reset, changed }) => {
    holdGameInput('parent', false);
    cover('parent', false);
    if (trail.isOpen && !reset && !changed) {
      trail.resumeTimer();
      return;
    }
    if (!reset && !changed) return;
    // Progress was erased, or another child is playing, or a child's settings changed: redraw the
    // place so its stars, stickers, levels and calm setting are that child's. An open game closes.
    game.scene.stop(SceneKey.Geo);
    game.scene.stop(SceneKey.Map);
    game.scene.stop(SceneKey.Book);
    game.scene.stop(SceneKey.Activity);
    if (areaLock.lock?.kind === 'learning') {
      trail.open({ presetId: areaLock.lock.presetId });
      return;
    }
    if (areaLock.lock) {
      trail.forceClose();
      nav.arrived();
      nav.enterLocked(areaLock.lock);
      return;
    }
    trail.forceClose();
    for (const key of [SceneKey.Hub, SceneKey.World]) {
      const scene = game.scene.getScene(key);
      if (scene && (scene.scene.isActive() || scene.scene.isPaused())) {
        scene.scene.restart();
        redrawQueued = true;
      }
    }
    if (redrawQueued) game.events.once(Phaser.Core.Events.POST_STEP, () => (redrawQueued = false));
  },
});
setServices(game, {
  nav,
  sound,
  lines,
  progress,
  parent,
  pictures,
  season,
  areaLock,
  visitor,
  packs,
  learning,
  todaysNext: () => (areaLock.locked ? null : learning.todaysPath(progress.child, phonicsLadder.load(progress.child.id)).next),
  openTrail: (opts) => trail.open(opts),
});

// The wait in front of the game while the switch is on and the tablet is not pinned. It lies under the
// grown-ups' sheet, which its small padlock opens, and the Lock tab follows what the tablet says.
new StayCover(gameHost, {
  stay,
  padlockUrl: HUD_ART_ROOT + HUD_ART[HudTex.GrownUp]!.file,
  openGrownUps: () => parent.open(),
  ready: () => (gameHost.dataset.scene ?? 'loading') !== 'loading',
  onShowing: (showing) => {
    holdGameInput('stay', showing);
    cover('stay', showing);
    if (showing) lines.stop();
  },
});
stay.onChange(() => parent.refreshLock());

// If the device was locked to the Learning Trail before reload, open it as soon as boot finishes.
watchState((key, value) => {
  if (key === 'scene' && value !== 'loading' && !trailBooted) {
    trailBooted = true;
    if (areaLock.lock?.kind === 'learning' && !trail.isOpen && !parent.isOpen) {
      trail.open({ presetId: areaLock.lock.presetId });
    }
  }
});

// Quiet background music, one piece per area (src/core/music.ts). It follows the screens, starts only after
// the first tap, and obeys the mute button. The files are in the app; a device that cannot play them has none.
const canMusic = canPlayClips(typeof Audio === 'undefined' ? null : new Audio());
const music = new MusicPlayer({
  make: (file) => (canMusic ? new Audio(file) : null),
  unlocked: () => sound.unlocked,
  muted: () => sound.muted,
  every: (ms, fn) => {
    const id = window.setInterval(fn, ms);
    return () => window.clearInterval(id);
  },
});
const markMusic = (): void => markState('music', `${music.track ?? 'none'}${sound.unlocked && !sound.muted ? '' : ':silent'}`);
watchState((key, value) => {
  if (key === 'scene') music.scene(value);
  else if (key === 'worldTile') music.tile(value);
  else if (key === 'activity') music.game(value !== 'none');
  else if (key === 'duskMusic') music.dusk(value === 'dusk' || value === 'hush' ? value : 'day');
  else return;
  markMusic();
});
sound.onMuteChange(() => {
  music.refresh();
  markMusic();
});
// The page going to the background (the tablet's home button) stops the music at once; coming back fades it in again.
document.addEventListener('visibilitychange', () => music.away(document.hidden));

// View tools (zoom and tilt, for trying how the world is framed): only in dev/playtest builds with ?tools=1.
// In release builds `playtestEnabled` is false so a device handed to a child always shows the normal view.
const tools = playtestEnabled && toolsOn(window.location.search, deviceStore());
const view = viewSetting(tools ? deviceStore() : null);
if (tools) mountViewTools(document.body, view, (v) => markState('view', `${v.zoom},${v.tilt}`));

// No sound until the child taps; the first tap anywhere unlocks audio.
function firstTap(): void {
  if (sound.unlocked) return;
  sound.unlock();
  music.refresh();
  markMusic();
  game.events.emit(FIRST_TAP);
}
window.addEventListener('pointerdown', firstTap, { capture: true });

// Accessible mirrors of the canvas controls (ui-redo slice 5): a real button over each one, for a keyboard, a
// switch or a screen reader. Using one counts as the first tap. They hide while a DOM sheet covers the game.
mirrors.install(game, document.body, { covered: isCovered, onUse: firstTap });

// Captions: the words of every line in the top bar's middle, when a grown-up switched them on or the sound is off.
const activityUp = (): boolean => {
  const act = game.scene.getScene(SceneKey.Activity);
  // From its start, not only once running: a game says its first line from create(), before it runs.
  const status = act?.sys.settings.status ?? Phaser.Scenes.PENDING;
  return status >= Phaser.Scenes.START && status <= Phaser.Scenes.PAUSED;
};
const captions = new CaptionBar(document.body, {
  onCaption: (fn) => lines.onCaption(fn),
  onSpeak: (fn) => lines.onSpeak(fn),
  captions: () => progress.child.captions === true,
  muted: () => sound.muted,
  plate: activityUp,
  mark: markState,
});
mirrors.addStage(captions.stage);
watchState((key) => {
  if (key === 'activity' || key === 'scene') captions.place();
});

// Calm stills the page's own motion too (today's path), the way prefers-reduced-motion does (src/style.css).
// `data-motion="reduce"` is the same switch for src/ui/motion.css; without it that follows the device.
const markCalm = (): void => {
  const root = document.documentElement;
  root.dataset.calm = progress.child.calm ? '1' : '0';
  if (progress.child.calm) root.dataset.motion = 'reduce';
  else delete root.dataset.motion;
};
markCalm();
progress.onChange(markCalm);

// Browser tests only (navigator.webdriver): which tweens still run, so the reduced-motion check can see the interface settle.
if (navigator.webdriver) (window as unknown as Record<string, unknown>).__klaTweens = () => motionProbe(game);
// The motion watch (src/ui/motionWatch.ts): the tools and the browser tests ask it what did not come back to rest.
if (navigator.webdriver) (window as unknown as Record<string, unknown>).__klaMotion = watchMotion(game);
// Browser tests only: say a line by its id through the game's own player, so a test can hear which voice speaks it.
if (navigator.webdriver) (window as unknown as Record<string, unknown>).__klaSay = (id: string) => lines.say(id);
// Browser tests and tools only (tools/table, docs/dev.md "The table check"): open a studio by its id over the
// place showing, by the very steps its sign takes (studioSign.ts). False when it cannot (no place, or a dialog is open).
if (navigator.webdriver) {
  (window as unknown as Record<string, unknown>).__klaOpenStudio = (id: string): boolean => {
    const sign = STUDIO_SIGNS[id];
    const under = [SceneKey.World, SceneKey.Hub].map((key) => game.scene.getScene(key)).find((s) => s?.scene.isActive());
    if (!sign || !under || document.querySelector('dialog[open]')) return false;
    openStudioOver(under, services(under), id, sign);
    return true;
  };
}

// In the tablet apps the files are already on the device, so no service worker there.
if (import.meta.env.PROD && !isNativeApp()) {
  registerServiceWorker();
  // The recorded voice's later clips are not in the first download: the saved app fetches them now, in the
  // background, from this same site (src/core/voiceDownload.ts). Not on a device that uses its own speech.
  if (useClips && 'serviceWorker' in navigator && !new URLSearchParams(window.location.search).has('refresh')) void fetchLaterClips(navigator.serviceWorker, undefined, laterClipsOver);
  else laterClipsOver();
}
}

/**
 * Browser tests stand in for a tablet that can pin (tests/e2e/stay-lock.spec.ts): a page global only
 * the specs set, gone with the page. `answer` is what is tapped on the tablet's own question.
 */
function testPinner(): ScreenPinner | null {
  const t = navigator.webdriver ? (window as { __klaTestPinner?: { mode: PinState; answer: 'yes' | 'no' } }).__klaTestPinner : undefined;
  if (!t) return null;
  return {
    state: async () => t.mode,
    // As on a tablet: the question is on screen when this returns, and the answer comes a moment later.
    start: async () => {
      if (t.answer === 'yes') window.setTimeout(() => (t.mode = 'pinned'), 300);
    },
    stop: async () => {
      t.mode = 'none';
    },
  };
}
