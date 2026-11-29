import Phaser from 'phaser';
import { SceneKey } from '../core/worlds';
import { makeTextures } from './textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  create(): void {
    makeTextures(this);
    this.scene.launch(SceneKey.Ui);
    this.scene.start(SceneKey.Hub);
  }
}
