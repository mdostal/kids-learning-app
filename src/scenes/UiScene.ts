import Phaser from 'phaser';
import { JARS } from '../core/economy/earn';
import { HUD } from '../core/layout';
import { PaletteHex } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

/**
 * Always-on-top overlay, in every scene: the mute button, the sticker book
 * and star counter, the map, and the grown-ups padlock (which only opens the gate).
 */
export class UiScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Ui);
  }

  create(): void {
    const { sound, progress, parent, areaLock } = services(this);

    const mute = this.add
      .image(HUD.mute.x, HUD.mute.y, sound.muted ? Tex.SpeakerOff : Tex.Speaker)
      .setName('mute')
      .setInteractive({ useHandCursor: true }); // 88x88 texture, above the 64 px minimum
    mute.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      sound.toggleMute();
      sound.play(Tones.tap);
    });
    const offMute = sound.onMuteChange((muted) => {
      mute.setTexture(muted ? Tex.SpeakerOff : Tex.Speaker);
      markState('muted', muted ? '1' : '0');
    });
    markState('muted', sound.muted ? '1' : '0');

    // Sticker book: opens over whatever scene is showing.
    const book = this.add.image(HUD.book.x, HUD.book.y, Tex.Book).setName('book').setInteractive({ useHandCursor: true }); // 96x88
    book.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      if (this.scene.isActive(SceneKey.Book) || this.scene.isActive(SceneKey.Map) || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      this.tweens.add({ targets: book, scale: 1.12, duration: 90, yoyo: true });
      this.scene.launch(SceneKey.Book);
      this.scene.bringToTop(); // the mute button stays on top of the book too
    });

    // Map: a picture map of every place; tap one to go there.
    const map = this.add.image(HUD.map.x, HUD.map.y, Tex.Map).setName('map').setInteractive({ useHandCursor: true }); // 96x88
    map.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      if (this.scene.isActive(SceneKey.Map) || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.scene.isActive(SceneKey.Book) || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      this.tweens.add({ targets: map, scale: 1.12, duration: 90, yoyo: true });
      this.scene.launch(SceneKey.Map);
      this.scene.bringToTop();
    });

    // Star and heart counters (PANT-2640): what the child can spend. Stars show the jar, not the lifetime count.
    const label = (x: number, y: number) =>
      this.add
        .text(x + 38, y, '0', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '44px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
          stroke: PaletteHex.white,
          strokeThickness: 8,
        })
        .setOrigin(0, 0.5);
    const one = JARS === 'one';
    const star = this.add.image(HUD.stars.x, HUD.stars.y, Tex.Star).setScale(0.5).setName('stars');
    const count = label(HUD.stars.x, HUD.stars.y);
    const heart = this.add.image(HUD.hearts.x, HUD.hearts.y, Tex.Heart).setScale(0.5).setName('hearts').setVisible(!one);
    const heartCount = label(HUD.hearts.x, HUD.hearts.y).setVisible(!one);
    // With one jar, the star counter holds hearts and stars together.
    const jar = (p: typeof progress) => (one ? p.hearts + p.starJar : p.starJar);
    let shown = jar(progress);
    let shownHearts = progress.hearts;
    const showStars = (n: number) => {
      count.setText(String(n));
      markState('stars', progress.totalStars);
      markState('starJar', progress.starJar);
    };
    const showHearts = (n: number) => {
      heartCount.setText(String(n));
      markState('hearts', n);
    };
    showStars(shown);
    showHearts(shownHearts);
    // An activity's name plate sits where the heart counter is, so the hearts step aside while a game is open.
    const syncHearts = () => {
      const on = !one && !this.scene.isActive(SceneKey.Activity);
      if (heart.visible === on) return;
      heart.setVisible(on);
      heartCount.setVisible(on);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, syncHearts);
    const offProgress = progress.onChange((p) => {
      const n = jar(p);
      const h = p.hearts;
      // Earning counts up once the flying token lands; spending counts down at once, as the tokens leave the jar.
      if (n > shown) {
        this.time.delayedCall(700, () => {
          showStars(jar(p));
          this.tweens.add({ targets: [star, count], scale: '*=1.3', duration: 140, yoyo: true });
        });
      } else showStars(n);
      if (h > shownHearts) {
        this.time.delayedCall(700, () => {
          showHearts(p.hearts);
          this.tweens.add({ targets: [heart, heartCount], scale: '*=1.3', duration: 140, yoyo: true });
        });
      } else showHearts(h);
      shown = n;
      shownHearts = h;
    });

    // Grown-ups padlock: small and plain, so it doesn't invite play. It opens the gate only.
    const lock = this.add.image(HUD.grownUp.x, HUD.grownUp.y, Tex.GrownUp).setName('grownup').setInteractive({ useHandCursor: true }); // 72x72
    lock.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => parent.open());

    // Parental area lock (PANT-2430): hide Picture Map & Sticker Book overlays while locked;
    // keep sound, the star and heart counters, and the grown-ups padlock always reachable.
    const syncAreaLock = () => {
      const allowed = areaLock.allowsHudOverlay();
      for (const btn of [book, map]) {
        btn.setVisible(allowed);
        if (allowed) btn.setInteractive({ useHandCursor: true });
        else btn.disableInteractive();
      }
      markState('areaLock', areaLock.tag());
    };
    syncAreaLock();
    const offAreaLock = areaLock.onChange(syncAreaLock);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offMute();
      offProgress();
      offAreaLock();
      this.events.off(Phaser.Scenes.Events.UPDATE, syncHearts);
    });
  }
}
