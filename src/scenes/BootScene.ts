import Phaser from 'phaser';
import { SceneKey } from '../core/worlds';
import { services } from '../services';
import { watchFirstLoad } from './firstLoad';
import { HUD_ART, loadHudArt } from './hudArt';
import { loadArt } from './textures';
import { boot } from '../ui/bootScreen';

export class BootScene extends Phaser.Scene {
  private stuck: () => boolean = () => false;

  constructor() {
    super(SceneKey.Boot);
  }

  preload(): void {
    this.stuck = watchFirstLoad(this, (key) => key in HUD_ART);
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => boot.step('art', v));
    loadArt(this);
    loadHudArt(this);
  }

  create(): void {
    if (this.stuck()) return;
    const svc = services(this);
    this.scene.launch(SceneKey.Ui);
    if (svc.areaLock.lock) {
      svc.nav.enterLocked(svc.areaLock.lock);
      return;
    }
    // More than one child on this tablet: "who is playing?" first (drawn over the hub and the top bar). Only once
    // the home map is made: making it swaps the guide's picture (paintGuide), and a picker already showing the
    // old one stopped the game on its next frame. The boot screen still covers both.
    if (svc.progress.children.length > 1) {
      const hub = this.scene.get(SceneKey.Hub);
      hub.events.once(Phaser.Scenes.Events.CREATE, () => hub.scene.launch(SceneKey.Who));
    }
    this.scene.start(SceneKey.Hub);
  }
}
