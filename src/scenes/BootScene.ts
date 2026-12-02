import Phaser from 'phaser';
import { SceneKey } from '../core/worlds';
import { services } from '../services';
import { loadArt } from './textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  preload(): void {
    loadArt(this);
  }

  create(): void {
    this.scene.launch(SceneKey.Ui);
    this.scene.start(SceneKey.Hub);
    // More than one child on this tablet: "who is playing?" first (drawn over the hub and the top bar).
    if (services(this).progress.children.length > 1) this.scene.launch(SceneKey.Who);
  }
}
