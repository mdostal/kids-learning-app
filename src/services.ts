import type Phaser from 'phaser';
import type { Navigator } from './core/navigation';
import type { SoundGate } from './core/sound';

export interface Services {
  nav: Navigator;
  sound: SoundGate;
}

const KEY = 'services';

export function setServices(game: Phaser.Game, services: Services): void {
  game.registry.set(KEY, services);
}

export function services(scene: Phaser.Scene): Services {
  return scene.registry.get(KEY) as Services;
}

/** Marks the visible scene on the page (used by the smoke test and handy when debugging). */
export function markScene(name: string): void {
  const el = document.getElementById('game');
  if (el) el.dataset.scene = name;
}
