import Phaser from 'phaser';
import { JARS } from '../core/economy/earn';
import { GROWN_UP_CORNER, HUD, HUD_CHIP, HUD_SIZE, hudChipBox, MUTE_LOCK_BADGE, type HudButton } from '../core/layout';
import { reducedMotion } from '../core/motion';
import { Palette, PaletteHex } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { FOCUS } from '../core/mirrorLayout';
import { mirror } from '../ui/a11yMirrors';
import { HudTex } from './hudArt';
import { thereAndBack, wiggle } from './steady';
import { Tex } from './textures';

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

/**
 * A tapped button's press: it squashes a little and springs back (the mockup's
 * `:active` press), from whatever size it is drawn at. Still under reduced motion.
 */
function bounce(scene: Phaser.Scene, img: Phaser.GameObjects.Image): void {
  if (scene.tweens.isTweening(img) || reducedMotion(services(scene).progress.child.calm)) return;
  thereAndBack(scene, img, { scale: (rest) => rest * 0.9 }, { duration: 70, ease: 'Quad.easeOut' });
}

/**
 * A jar chip (ui-redo slice 1): a cream pill hanging from a button's
 * lower-right corner, with the jar's picture and its count. It only shows; a
 * tap on it reaches the button under it. `set` redraws it for a count, growing
 * to the left as the count gets more digits (HUD_CHIP, hudChipBox).
 */
interface JarChip {
  readonly container: Phaser.GameObjects.Container;
  readonly icon: Phaser.GameObjects.Image;
  set(n: number): void;
}

function jarChip(scene: Phaser.Scene, jar: 'stars' | 'hearts', tex: string): JarChip {
  const c = HUD_CHIP;
  const back = scene.add.graphics();
  const icon = scene.add.image(0, 0, tex);
  icon.setScale(HUD_SIZE[jar].art / Math.max(icon.width, icon.height));
  const count = scene.add
    .text(0, 0, '0', {
      fontFamily: '"Baloo 2", "Nunito", ui-rounded, system-ui, sans-serif',
      fontSize: `${c.font}px`,
      fontStyle: 'bold',
      color: PaletteHex.ink,
    })
    .setOrigin(1, 0.5);
  // The chip's own origin is its right edge's middle, so it grows to the left.
  const on = HUD[c.on[jar]];
  const container = scene.add.container(on.x + c.right, on.y + c.dy, [back, icon, count]).setName(`${jar}-chip`);
  const set = (n: number) => {
    const text = String(n);
    const box = hudChipBox(jar, text.length);
    const width = box.right - box.left;
    const h = c.height;
    back.clear();
    back.fillStyle(Palette.woodDark, 0.28).fillRoundedRect(-width, -h / 2 + 5, width, h, h / 2);
    back.fillStyle(Palette.cream, 1).fillRoundedRect(-width, -h / 2, width, h, h / 2);
    icon.setPosition(-width + c.padLeft + HUD_SIZE[jar].art / 2, 0);
    count.setText(text).setPosition(-c.padRight, 1);
  };
  set(0);
  return { container, icon, set };
}

/**
 * Always-on-top overlay, in every scene: the sticker book with the star jar,
 * the map with the heart jar, and the grown-ups' corner (the padlock, which only
 * opens the gate, and the mute button).
 */
export class UiScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Ui);
  }

  /** The map is up and staying: a map that is fading away after a close counts as gone, so a quick tap on the book still opens it. */
  private mapShowing(): boolean {
    return this.scene.isActive(SceneKey.Map) && !(this.scene.get(SceneKey.Map) as { isClosing?: boolean }).isClosing;
  }

  /** The book is up and staying: a book sliding away after a close counts as gone (ui-redo slice 5), as the map does. */
  private bookShowing(): boolean {
    return this.scene.isActive(SceneKey.Book) && !(this.scene.get(SceneKey.Book) as { isClosing?: boolean }).isClosing;
  }

  /** A sheet still sliding or fading away after its close ends now, so the next one opens at once. */
  private endClosing(key: string): void {
    if (this.scene.isActive(key)) this.scene.stop(key);
  }

  create(): void {
    const { sound, progress, parent, areaLock } = services(this);

    // The grown-ups' corner: one soft cream pill behind the padlock and the sound button (the mockup's cluster).
    const g = GROWN_UP_CORNER;
    this.add
      .graphics()
      .setName('grown-up-corner')
      .fillStyle(Palette.cream, g.alpha)
      .fillRoundedRect(g.left, g.top, g.right - g.left, g.bottom - g.top, g.radius);

    const mute = hudImage(this, 'mute', sound.muted ? HudTex.SpeakerOff : HudTex.Speaker, 'mute');
    // A grown-up's sound lock (src/core/sound.ts MUTE_LOCK_KEY): the grown-ups' own padlock, small, on the speaker's corner.
    const muteLock = this.add.image(HUD.mute.x + MUTE_LOCK_BADGE.dx, HUD.mute.y + MUTE_LOCK_BADGE.dy, HudTex.GrownUp).setName('mute-lock');
    muteLock.setScale(MUTE_LOCK_BADGE.size / Math.max(muteLock.width, muteLock.height));
    mute.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (sound.locked) {
        // Locked: the press changes nothing and makes no sound. The speaker shakes its head, and the
        // grown-ups' padlock beside it nods, which is where the lock is taken off.
        sound.toggleMute();
        markState('muteRefused', String(sound.refusals));
        if (!reducedMotion(services(this).progress.child.calm)) wiggle(this, [mute, muteLock], 6);
        bounce(this, lock);
        return;
      }
      bounce(this, mute);
      sound.toggleMute();
      sound.play(Tones.tap);
    });
    const showMuteLock = (locked: boolean) => {
      muteLock.setVisible(locked);
      markState('muteLock', locked ? '1' : '0');
    };
    const offMuteLock = sound.onLockChange(showMuteLock);
    showMuteLock(sound.locked);
    markState('muteRefused', String(sound.refusals));
    // data-mute-icon says which picture the button shows, so the tests can hold it to data-muted on every screen.
    const showMute = (muted: boolean) => {
      mute.setTexture(muted ? HudTex.SpeakerOff : HudTex.Speaker);
      markState('muted', muted ? '1' : '0');
      markState('muteIcon', muted ? 'off' : 'on');
    };
    const offMute = sound.onMuteChange(showMute);
    showMute(sound.muted);

    // Sticker book: opens over whatever scene is showing.
    const book = hudImage(this, 'book', HudTex.Book, 'book');
    book.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      // The book button again puts the open book away (ui-redo slice 2).
      if (this.bookShowing()) {
        bounce(this, book);
        this.scene.get(SceneKey.Book).events.emit('close-request');
        return;
      }
      // On the open map the book takes its place (the tap sweep found this tap did nothing, t-017).
      if (this.mapShowing() && !this.scene.isActive(SceneKey.Geo)) this.scene.get(SceneKey.Map).events.emit('close-request');
      else if (this.mapShowing() || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      bounce(this, book);
      // A book still sliding away from a close ends now, and a fresh one opens: a quick close-and-open is not lost.
      this.endClosing(SceneKey.Book);
      this.endClosing(SceneKey.Map);
      this.scene.launch(SceneKey.Book);
      this.scene.bringToTop(); // the mute button stays on top of the book too
    });

    // Map: a picture map of every place; tap one to go there.
    const map = hudImage(this, 'map', HudTex.Map, 'map');
    map.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!areaLock.allowsHudOverlay()) return;
      // The map button again puts the open map away (ui-redo slice 3), unless the real-world globe is open over it.
      if (this.mapShowing() && !this.scene.isActive(SceneKey.Geo)) {
        bounce(this, map);
        this.scene.get(SceneKey.Map).events.emit('close-request');
        return;
      }
      // On the open book the map takes its place (the tap sweep found this tap did nothing, t-017).
      if (this.bookShowing() && !this.scene.isActive(SceneKey.Geo)) this.scene.get(SceneKey.Book).events.emit('close-request');
      else if (this.mapShowing() || this.scene.isActive(SceneKey.Geo) || this.scene.isActive(SceneKey.Diwali) || this.scene.isActive(SceneKey.Greece) || this.scene.isActive(SceneKey.Italy) || this.scene.isActive(SceneKey.Norway) || this.scene.isActive(SceneKey.Finland) || this.scene.isActive(SceneKey.China) || this.scene.isActive(SceneKey.Japan) || this.scene.isActive(SceneKey.Korea) || this.bookShowing() || this.scene.isActive(SceneKey.Who)) return;
      sound.play(Tones.tap);
      bounce(this, map);
      // A map still fading from a close ends now, and a fresh one opens: a quick close-and-open is not lost.
      // So does a book still sliding away (ui-redo slice 5: a tap on the map while the book went did nothing).
      this.endClosing(SceneKey.Map);
      this.endClosing(SceneKey.Book);
      this.scene.launch(SceneKey.Map);
      this.scene.bringToTop();
    });

    // The jars (PANT-2640, ui-redo slice 1): what the child can spend, as chips on the book (stars) and the map (hearts).
    // Stars show the jar, not the lifetime count. The heart chip waits until the child has a heart, so a new child sees one
    // counter, not two zeros; the first heart that lands pops it in.
    const one = JARS === 'one';
    const stars = jarChip(this, 'stars', HudTex.Star);
    const hearts = jarChip(this, 'hearts', Tex.Heart);
    // With one jar, the star chip holds hearts and stars together.
    const jar = (p: typeof progress) => (one ? p.hearts + p.starJar : p.starJar);
    const heartsShow = (n: number) => !one && n > 0;
    let shown = jar(progress);
    let shownHearts = progress.hearts;
    const still = () => reducedMotion(progress.child.calm);
    const showStars = (n: number) => {
      stars.set(n);
      markState('stars', progress.totalStars);
      markState('starJar', progress.starJar);
    };
    const showHearts = (n: number) => {
      hearts.set(n);
      hearts.container.setVisible(heartsShow(n));
      markState('hearts', n);
      markState('heartsChip', heartsShow(n) ? 'shown' : 'hidden');
    };
    showStars(shown);
    showHearts(shownHearts);
    const pop = (chip: JarChip, first: boolean) => {
      if (still()) return;
      if (first) {
        chip.container.setScale(0.2);
        this.tweens.add({ targets: chip.container, scale: 1, duration: 320, ease: 'Back.easeOut' });
      } else thereAndBack(this, chip.container, { scale: 1.18 }, { duration: 140 });
    };
    const offProgress = progress.onChange((p) => {
      const n = jar(p);
      const h = p.hearts;
      // Earning counts up once the flying token lands; spending counts down at once, as the tokens leave the jar.
      if (n > shown) {
        this.time.delayedCall(700, () => {
          showStars(jar(p));
          pop(stars, false);
        });
      } else showStars(n);
      if (h > shownHearts) {
        const first = !heartsShow(shownHearts);
        this.time.delayedCall(700, () => {
          showHearts(p.hearts);
          pop(hearts, first);
        });
      } else showHearts(h);
      shown = n;
      shownHearts = h;
    });

    // Grown-ups padlock: small and plain, so it doesn't invite play. It opens the gate only.
    const lock = hudImage(this, 'grownUp', HudTex.GrownUp, 'grownup');
    lock.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => parent.open());

    // The page's accessible mirrors (ui-redo slice 5): the child's buttons first, the grown-ups' corner last.
    mirror(this, book, { label: 'Sticker book', order: FOCUS.hudKid });
    mirror(this, map, { label: 'Map', order: FOCUS.hudKid });
    mirror(this, lock, { label: 'Grown-ups', order: FOCUS.hudGrownUp });
    mirror(this, mute, { label: () => (sound.locked ? 'Sound, locked by a grown-up' : 'Sound'), order: FOCUS.hudGrownUp, pressed: () => !sound.muted });

    // Parental area lock (PANT-2430): hide Picture Map & Sticker Book overlays while locked;
    // keep sound, the star and heart jars, and the grown-ups padlock always reachable.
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
      offMuteLock();
      offProgress();
      offAreaLock();
    });
  }
}
