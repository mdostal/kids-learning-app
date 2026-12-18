import Phaser from 'phaser';
import { SceneKey } from '../core/worlds';
import { services } from '../services';
import { loadHudArt } from './hudArt';
import { loadArt } from './textures';
import { boot } from '../ui/bootScreen';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => boot.step('art', v));
    loadArt(this);
    loadHudArt(this);
  }

  create(): void {
    const svc = services(this);
    this.scene.launch(SceneKey.Ui);
    if (svc.areaLock.sectionFocus) {
      this.scene.start(SceneKey.Hub);
      svc.gameHub?.open(svc.areaLock.sectionFocus.sectionId);
      return;
    }
    if (svc.areaLock.lock) {
      svc.nav.enterLocked(svc.areaLock.lock);
      return;
    }
    this.scene.start(SceneKey.Hub);
    // More than one child on this tablet: "who is playing?" first (drawn over the hub and the top bar).
    if (svc.progress.children.length > 1) {
      this.scene.launch(SceneKey.Who);
      return;
    }
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hub') === '1') {
      svc.gameHub?.open();
    }
  }
}
