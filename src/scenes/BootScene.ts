import Phaser from 'phaser';
import { SceneKey } from '../core/worlds';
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
  }
}
