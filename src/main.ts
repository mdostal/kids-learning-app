import Phaser from 'phaser';
import './style.css';
import { GAME_HEIGHT, GAME_WIDTH } from './core/layout';
import { Navigator } from './core/navigation';
import { createBrowserSoundGate } from './core/sound';
import { SceneKey } from './core/worlds';
import { registerServiceWorker } from './pwa';
import { BootScene } from './scenes/BootScene';
import { HubScene } from './scenes/HubScene';
import { UiScene } from './scenes/UiScene';
import { WorldScene } from './scenes/WorldScene';
import { FIRST_TAP, setServices } from './services';
import { createBrowserVoice, LinePlayer } from './core/lines';
import { LINES } from './content';
import { PaletteHex } from './core/palette';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: PaletteHex.sky,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  // We drive sound ourselves (only after the first tap), so Phaser's audio stays off.
  audio: { noAudio: true },
  render: { antialias: true },
  // UI scene is last so it always draws on top.
  scene: [BootScene, HubScene, WorldScene, UiScene],
});

const sound = createBrowserSoundGate();
const nav = new Navigator((place) => {
  game.scene.stop(SceneKey.Hub);
  game.scene.stop(SceneKey.World);
  if (place.scene === SceneKey.World) game.scene.start(SceneKey.World, { worldId: place.worldId });
  else game.scene.start(SceneKey.Hub);
});
const lines = new LinePlayer(LINES, createBrowserVoice(), sound);
setServices(game, { nav, sound, lines });

// No sound until the child taps; the first tap anywhere unlocks audio.
window.addEventListener(
  'pointerdown',
  () => {
    if (sound.unlocked) return;
    sound.unlock();
    game.events.emit(FIRST_TAP);
  },
  { capture: true },
);

if (import.meta.env.PROD) registerServiceWorker();
