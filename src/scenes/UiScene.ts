import Phaser from 'phaser';
import { HUD, HUD_SIZE, type HudButton } from '../core/layout';
import { PaletteHex } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { HudTex } from './textures';

/**
 * Draw a top bar button at its `HUD_SIZE` and, if it is tappable, give it a
 * square hit area of `HUD_SIZE[key].hit` around its middle (#177). The hit area
 * doesn't depend on the art's shape or transparent edges, so a swap of the art
 * can't shrink it below the kid (112 px) or grown-up (64 px) target.
 */
function hudImage(scene: Phaser.Scene, key: HudButton, tex: string, name: string): Phaser.GameObjects.Image {
  const { art, hit } = HUD_SIZE[key];
  const img = scene.add.image(HUD[key].x, HUD[key].y, tex).setName(name);
  const scale = art / Math.max(img.width, img.height);
  img.setScale(scale);
  if (hit > 0) {
    const side = hit / scale; // the hit area is in the texture's own pixels
    img.setInteractive({
      hitArea: new Phaser.Geom.Rectangle((img.width - side) / 2, (img.height - side) / 2, side, side),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
  }
  return img;
}

/** A tapped button's quick bounce, from whatever size it is drawn at. */
function bounce(scene: Phaser.Scene, img: Phaser.GameObjects.Image): void {
  if (scene.tweens.isTweening(img)) return;
  scene.tweens.add({ targets: img, scale: img.scale * 1.12, duration: 90, yoyo: true });
}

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

    const mute = hudImage(this, 'mute', sound.muted ? HudTex.SpeakerOff : HudTex.Speaker, 'mute');
    mute.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      bounce(this, mute);
      sound.toggleMute();
      sound.play(Tones.tap);
    });
    const offMute = sound.onMuteChange((muted) => {
      mute.setTexture(muted ? HudTex.SpeakerOff : HudTex.Speaker);
      markState('muted', muted ? '1' : '0');
    });
    markState('muted', sound.muted ? '1' : '0');

    // Sticker book: opens over whatever scene is showing.
    const book = hudImage(this, 'book', HudTex.Book, 'book');
    book.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      if (this.scene.isActive(SceneKey.Book) || this.scene.isActive(SceneKey.Map) || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      bounce(this, book);
      this.scene.launch(SceneKey.Book);
      this.scene.bringToTop(); // the mute button stays on top of the book too
    });

    // Map: a picture map of every place; tap one to go there.
    const map = hudImage(this, 'map', HudTex.Map, 'map');
    map.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      if (this.scene.isActive(SceneKey.Map) || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.scene.isActive(SceneKey.Book) || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      bounce(this, map);
      this.scene.launch(SceneKey.Map);
      this.scene.bringToTop();
    });

    // Star counter: a star and the number of stars earned.
    const star = hudImage(this, 'stars', HudTex.Star, 'stars');
    const count = this.add
      .text(HUD.stars.x + HUD_SIZE.stars.art / 2 + 4, HUD.stars.y, '0', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '44px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
        stroke: PaletteHex.white,
        strokeThickness: 8,
      })
      .setOrigin(0, 0.5);
    let shown = progress.totalStars;
    const showStars = (n: number) => {
      count.setText(String(n));
      markState('stars', n);
    };
    showStars(shown);
    const offProgress = progress.onChange((p) => {
      const n = p.totalStars;
      if (n > shown) {
        // Count up once the flying star lands.
        this.time.delayedCall(700, () => {
          showStars(n);
          this.tweens.add({ targets: [star, count], scale: '*=1.3', duration: 140, yoyo: true });
        });
      } else showStars(n);
      shown = n;
    });

    // Grown-ups padlock: small and plain, so it doesn't invite play. It opens the gate only.
    const lock = hudImage(this, 'grownUp', HudTex.GrownUp, 'grownup');
    lock.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => parent.open());

    // Parental area lock (PANT-2430): hide Picture Map & Sticker Book overlays while locked;
    // keep sound, stars, and the grown-ups padlock always reachable.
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
    });
  }
}
