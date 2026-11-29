import Phaser from 'phaser';
import { GAME_WIDTH } from '../core/layout';
import { SceneKey } from '../core/worlds';
import { services } from '../services';
import { Tex } from './textures';

/** Always-on-top overlay: the mute button is on screen in every scene. */
export class UiScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Ui);
  }

  create(): void {
    const { sound } = services(this);
    const btn = this.add
      .image(GAME_WIDTH - 64, 64, sound.muted ? Tex.SpeakerOff : Tex.Speaker)
      .setName('mute')
      .setInteractive({ useHandCursor: true }); // 88x88 texture, above the 64 px minimum
    btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      sound.toggleMute();
      sound.play([{ freq: 660, ms: 70 }]);
    });
    const off = sound.onMuteChange((muted) => {
      btn.setTexture(muted ? Tex.SpeakerOff : Tex.Speaker);
      document.getElementById('game')!.dataset.muted = muted ? '1' : '0';
    });
    document.getElementById('game')!.dataset.muted = sound.muted ? '1' : '0';
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }
}
