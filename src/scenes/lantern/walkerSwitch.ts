import Phaser from 'phaser';
import { FIRST_FRIEND_ID, GUIDE_ID } from '../../core/lantern/cast';
import { walkChoices } from '../../core/lantern/walker';
import { GAME_HEIGHT, MIN_TOUCH_TARGET } from '../../core/layout';
import { Tones } from '../../core/sound';
import type { CastSkin } from '../../lantern/rig';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { markState, services } from '../../services';

const DEPTH = 46_000;
const SIZE = 88;
const GAP = 12;

/**
 * Wordless switcher: a picture of who is walking, and a row of pictures to
 * pick from. Stays on the kid screen. Pictures only — no words.
 */
export function addWalkerSwitcher(scene: Phaser.Scene, hero: PuppetView): void {
  const { progress, sound } = services(scene);
  const made: Phaser.GameObjects.GameObject[] = [];
  let open = false;
  let row: Phaser.GameObjects.GameObject[] = [];

  const met = (): string[] => {
    const extra = (progress.child as { metFriends?: readonly string[] }).metFriends ?? [];
    return [FIRST_FRIEND_ID, ...extra];
  };

  const apply = (id: CastSkin): void => {
    if (hero.puppet.skin !== id) hero.setSkin(id);
    markState('walker', id);
    button.setTexture(`${id}.head`);
    fit(button);
  };

  const button = scene.add
    .image(SIZE, GAME_HEIGHT - SIZE, `${GUIDE_ID}.head`)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setName('walker-switch')
    .setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-SIZE / 2, -SIZE / 2, SIZE, SIZE), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
  fit(button);
  made.push(button);

  const close = (): void => {
    open = false;
    for (const obj of row) obj.destroy();
    row = [];
  };

  const show = (): void => {
    close();
    open = true;
    const choices = walkChoices(met());
    choices.forEach((id, i) => {
      const x = SIZE + (SIZE + GAP) * (i + 1);
      const y = GAME_HEIGHT - SIZE;
      const pic = scene.add
        .image(x, y, `${id}.head`)
        .setScrollFactor(0)
        .setDepth(DEPTH)
        .setName(`walker-choice-${id}`)
        .setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-SIZE / 2, -SIZE / 2, SIZE, SIZE), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      fit(pic);
      if (id === progress.walker) pic.setAlpha(1);
      else pic.setAlpha(0.72);
      pic.on(Phaser.Input.Events.POINTER_DOWN, () => {
        sound.play(Tones.tap);
        if (progress.setWalker(id, met())) apply(id);
        close();
      });
      row.push(pic);
    });
  };

  button.on(Phaser.Input.Events.POINTER_DOWN, () => {
    sound.play(Tones.tap);
    if (open) close();
    else show();
  });

  apply(progress.walker);
  const off = progress.onChange(() => apply(progress.walker));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    off();
    close();
    for (const obj of made) obj.destroy();
  });
}

function fit(img: Phaser.GameObjects.Image): void {
  const frame = img.frame;
  const w = frame?.width || img.width || MIN_TOUCH_TARGET;
  const h = frame?.height || img.height || MIN_TOUCH_TARGET;
  img.setScale(Math.min(SIZE / w, SIZE / h));
}
