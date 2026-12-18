import Phaser from 'phaser';
import './style.css';
import { GAME_HEIGHT, GAME_WIDTH } from './core/layout';
import { Navigator } from './core/navigation';
import { createBrowserSoundGate, deviceStore } from './core/sound';
import { Progress } from './core/progress';
import { PinStore } from './core/pin';
import { AreaLockStore, type AreaLock } from './core/areaLock';
import { isGameSectionId } from './core/gameSections';
import { cardImage } from './parent/cardExport';
import { LadderStore } from './core/activities/letters/phonemeLadder';
import { ParentArea } from './parent/parentArea';
import { devicePictures } from './core/pictures';
import { SeasonSetting } from './core/season';
import { findWorld, SceneKey, zonesOf, type StickerArt } from './core/worlds';
import { registerServiceWorker } from './pwa';
import { isNativeApp, nativeSpeaker } from './native';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { LanternHomeScene } from './scenes/lantern/HomeScene';
import { LanternWorldScene } from './scenes/lantern/WorldScene';
import { playedAtHome } from './core/lantern/homeMap';
import { resolveLook, TEST_LOOK_GLOBAL } from './core/look';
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
import { STICKER_TEX } from './scenes/stickers';
import { artUrl, badgeTex, Tex } from './scenes/textures';
import { ActivityScene } from './scenes/activities/ActivityScene';
import { ShopScene } from './scenes/ShopScene';
import { GameHubOverlay } from './ui/gameHubOverlay';
import { FIRST_TAP, markState, setServices, watchState } from './services';
import { MusicPlayer } from './core/music';
import { createBrowserVoice, LinePlayer } from './core/lines';
import { bindCastVoices, createCastVoices, OWLET_ID, OWLET_VOICE } from './core/lantern/voices';
import { canPlayClips, resolveVoice, withoutClips, withVoicePack } from './core/voicePack';
import LEDA from '../content/voice/leda.json';
import { LINES } from './content';
import { PaletteHex } from './core/palette';
import { toolsOn, viewSetting } from './core/viewTools';
import { mountViewTools } from './ui/viewToolsPanel';
import { deviceFeedbackStore, ErrorLog, feedbackOn, setFeedbackEnabled } from './core/feedback';
import { captureMiniScreenshot, installErrorLog, readGameContext } from './ui/feedbackCapture';
import { mountFeedbackUi } from './ui/feedbackPanel';
import { isPlaytestToolsEnabled } from './core/playtestGate';
import { DPR, installHiDpi } from './scenes/hiDpi';
import { boot } from './ui/bootScreen';

// The game's script is here: the first step of the boot screen's bar (src/core/boot.ts).
boot.step('script', 1);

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

// Which renderer drew the game: the tablets use WebGL, the fast browser tests use Canvas (playwright.config.ts).
game.events.once(Phaser.Core.Events.READY, () => {
  markState('renderer', game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas');
  markState('dpr', DPR);
});

const sound = createBrowserSoundGate();
const nav = new Navigator((place) => {
  game.scene.stop(SceneKey.Activity);
  game.scene.stop(SceneKey.Hub);
  game.scene.stop(SceneKey.World);
  if (place.scene === SceneKey.World) game.scene.start(SceneKey.World, { worldId: place.worldId, zone: place.zone, open: place.open });
  else game.scene.start(SceneKey.Hub, { at: place.at, from: place.from });
}, look === 'lantern' ? playedAtHome : undefined);
// The recorded voice speaks every line it has; `?voice=device` uses the device's own speech (src/core/voicePack.ts).
const useClips = resolveVoice(window.location.search, lookStore) === 'leda' && canPlayClips(typeof Audio === 'undefined' ? null : new Audio());
const voiced = useClips ? withVoicePack(LINES, LEDA, 'audio/voice/leda/') : withoutClips(LINES);
const native = nativeSpeaker();
const lines = new LinePlayer(voiced, createBrowserVoice(native), sound);
bindCastVoices(lines, createCastVoices((profile) => createBrowserVoice(native, profile)));
lines.registerVoice(OWLET_ID, createBrowserVoice(native, OWLET_VOICE));
// Stars, stickers and mode: saved on this device only (localStorage), never sent anywhere.
const progress = new Progress(deviceStore());
// Saved decorating pictures: IndexedDB on this device only, never sent anywhere.
const pictures = devicePictures();
// The hub tree's season: the device date unless a grown-up picked one (one value on this device).
const season = new SeasonSetting(deviceStore());
// Optional parental area / game lock (PANT-2430) & Subject Focus Lock: saved on this device only.
const areaLock = new AreaLockStore(deviceStore());
{
  const params = new URLSearchParams(window.location.search);
  const focusParam = params.get('focus');
  if (isGameSectionId(focusParam)) {
    const goalParam = Number(params.get('goal') ?? '');
    const goalGames = Number.isInteger(goalParam) && goalParam >= 1 && goalParam <= 20 ? goalParam : undefined;
    areaLock.set(goalGames ? { kind: 'section', sectionId: focusParam, goalGames } : { kind: 'section', sectionId: focusParam });
  }
}
/** Put away overlays so a grown-up jump lands on the place, not on a map or an open game. */
function parentJump(go: () => void): void {
  for (const key of [SceneKey.Geo, SceneKey.Diwali, SceneKey.Greece, SceneKey.Italy, SceneKey.Norway, SceneKey.Finland, SceneKey.China, SceneKey.Japan, SceneKey.Korea, SceneKey.Map, SceneKey.Book, SceneKey.Who]) game.scene.stop(key);
  if (nav.place.scene === SceneKey.Hub && (game.scene.isActive(SceneKey.Activity) || game.scene.isPaused(SceneKey.Activity))) {
    game.scene.stop(SceneKey.Activity);
    if (game.scene.isPaused(SceneKey.Hub)) game.scene.resume(SceneKey.Hub);
  }
  go();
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

const gameHub = new GameHubOverlay(document.getElementById('game')!, {
  progress,
  areaLock,
  sound,
  artUrl: (key) => artUrl(STICKER_TEX[key as StickerArt] ?? Tex.Star),
  launchGame: (worldId, activityId) =>
    parentJump(() => {
      nav.arrived();
      if (nav.place.scene === SceneKey.Hub && playedAtHome(worldId)) {
        const hub = game.scene.getScene(SceneKey.Hub) as { openHomeActivity?(placeId: string, actId: string): boolean };
        if (hub.openHomeActivity?.(worldId, activityId)) return;
      }
      nav.openActivity(worldId, activityId, true);
    }),
  openParentLock: () => parent.open('lock'),
  isActivityOpen: () => game.scene.isActive(SceneKey.Activity) || game.scene.isPaused(SceneKey.Activity),
});

const parent = new ParentArea(document.getElementById('game')!, {
  progress,
  pictures,
  season,
  sound,
  areaLock,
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
      if (lock?.kind === 'section') {
        game.scene.stop(SceneKey.Activity);
        gameHub.open(lock.sectionId);
        return;
      }
      gameHub.close(true);
      if (lock) {
        nav.enterLocked(lock);
      } else {
        // Unlocked: refresh active activity or world so close button / home door / zone signs return immediately.
        const act = game.scene.getScene(SceneKey.Activity);
        if (act && (act.scene.isActive() || act.scene.isPaused())) act.scene.restart();
        const worldScene = game.scene.getScene(SceneKey.World);
        if (worldScene && (worldScene.scene.isActive() || worldScene.scene.isPaused())) worldScene.scene.restart();
      }
      gameHub.syncLauncher();
    });
  },
  pinStore: new PinStore(deviceStore()),
  frame: (cb) => requestAnimationFrame(cb),
  onOpen: () => lines.stop(),
  badgeUrl: (badge) => artUrl(badgeTex(badge)),
  bigKidUrl: () => artUrl(Tex.BigKid),
  // Grown-ups can print or save a greeting card; it is drawn here on the device.
  cardImage,
  phonics: new LadderStore(deviceStore()),
  feedback: feedbackDeps,
  jump: {
    place: (placeId) => parentJump(() => {
      if (nav.place.scene === SceneKey.Hub) hubGo(placeId);
      else nav.jumpTo(placeId);
    }),
    activity: (worldId, activityId) => parentJump(() => {
      if (nav.openActivity(worldId, activityId, true)) return;
      if (nav.place.scene === SceneKey.Hub) hubGo(worldId);
    }),
  },
  onClose: ({ reset, changed }) => {
    if (!reset && !changed) return;
    // Progress was erased, or another child is playing, or a child's settings changed: redraw the
    // place so its stars, stickers, levels and calm setting are that child's. An open game closes.
    game.scene.stop(SceneKey.Geo);
    game.scene.stop(SceneKey.Map);
    game.scene.stop(SceneKey.Book);
    game.scene.stop(SceneKey.Activity);
    if (areaLock.sectionFocus) {
      gameHub.open(areaLock.sectionFocus.sectionId);
      return;
    }
    if (areaLock.lock) {
      nav.arrived();
      nav.enterLocked(areaLock.lock);
      return;
    }
    for (const key of [SceneKey.Hub, SceneKey.World]) {
      const scene = game.scene.getScene(key);
      if (scene && (scene.scene.isActive() || scene.scene.isPaused())) scene.scene.restart();
    }
    gameHub.syncLauncher();
  },
});

setServices(game, { nav, sound, lines, progress, parent, pictures, season, areaLock, gameHub });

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
  if (key === 'activity' || key === 'scene') gameHub?.syncLauncher();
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
window.addEventListener(
  'pointerdown',
  () => {
    if (sound.unlocked) return;
    sound.unlock();
    music.refresh();
    markMusic();
    game.events.emit(FIRST_TAP);
  },
  { capture: true },
);

// In the tablet apps the files are already on the device, so no service worker there.
if (import.meta.env.PROD && !isNativeApp()) registerServiceWorker();
