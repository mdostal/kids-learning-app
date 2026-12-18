import Phaser from 'phaser';
import { FIRST_FRIEND_ID, GUIDE_ID } from '../../core/lantern/cast';
import { walkChoices } from '../../core/lantern/walker';
import { GAME_HEIGHT, MIN_TOUCH_TARGET } from '../../core/layout';
import { Palette } from '../../core/palette';
import { Tones } from '../../core/sound';
import type { CastSkin } from '../../lantern/rig';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { markState, services } from '../../services';
import { paintGuide, paintWalkerBadge } from './guidePortrait';

const DEPTH = 46_000;
const SIZE = Math.max(72, MIN_TOUCH_TARGET);
const RADIUS = SIZE / 2;
const MARGIN = 60;
const GAP = 12;

interface Medallion {
  container: Phaser.GameObjects.Container;
  portrait: Phaser.GameObjects.Image;
}

function makeMedallion(
  scene: Phaser.Scene,
  x: number,
  y: number,
  id: CastSkin,
  active: boolean,
  name: string,
): Medallion {
  const shadow = scene.add.circle(0, 3, RADIUS, 0x000000, 0.22);
  const disc = scene.add.circle(0, 0, RADIUS, Palette.cream, active ? 0.98 : 0.88);
  const portrait = scene.add.image(0, 1, paintWalkerBadge(scene, id)).setDisplaySize(SIZE - 12, SIZE - 12);
  const rim = scene.add.graphics();
  rim.lineStyle(active ? 4 : 3, active ? Palette.ink : 0x6b5642, active ? 1 : 0.85).strokeCircle(0, 0, RADIUS);
  const container = scene.add
    .container(x, y, [shadow, disc, portrait, rim])
    .setSize(SIZE, SIZE)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setName(name)
    .setInteractive({ useHandCursor: true });
  return { container, portrait };
}

/**
 * Wordless switcher: a circular portrait medallion of who is walking, and a
 * row of portraits to pick from. Stays on the kid screen. Pictures only — no words.
 */
export function addWalkerSwitcher(scene: Phaser.Scene, hero: PuppetView): void {
  const { progress, sound } = services(scene);
  let open = false;
  let row: Phaser.GameObjects.Container[] = [];

  const met = (): string[] => {
    const extra = (progress.child as { metFriends?: readonly string[] }).metFriends ?? [];
    return [FIRST_FRIEND_ID, 'wick', 'bramble', 'panda', 'ember', ...extra];
  };

  const main = makeMedallion(scene, MARGIN, GAME_HEIGHT - MARGIN, GUIDE_ID, true, 'walker-switch');

  const apply = (id: CastSkin): void => {
    if (hero.puppet.skin !== id) hero.setSkin(id);
    hero.wearRunway(progress.child.runway?.looks[id]);
    markState('walker', id);
    paintGuide(scene);
    main.portrait.setTexture(paintWalkerBadge(scene, id)).setDisplaySize(SIZE - 12, SIZE - 12);
  };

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
      const x = MARGIN + (SIZE + GAP) * (i + 1);
      const y = GAME_HEIGHT - MARGIN;
      const picked = id === progress.walker;
      const item = makeMedallion(scene, x, y, id, picked, `walker-choice-${id}`);
      if (!picked) item.container.setAlpha(0.88);
      item.container.on(Phaser.Input.Events.POINTER_DOWN, () => {
        sound.play(Tones.tap);
        if (progress.setWalker(id, met())) apply(id);
        close();
      });
      row.push(item.container);
    });
  };

  main.container.on(Phaser.Input.Events.POINTER_DOWN, () => {
    sound.play(Tones.tap);
    if (open) close();
    else show();
  });

  apply(progress.walker);
  const off = progress.onChange(() => apply(progress.walker));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    off();
    close();
    main.container.destroy();
  });
}
