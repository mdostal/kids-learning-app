import Phaser from 'phaser';
import { FIRST_FRIEND_ID, GUIDE_ID } from '../../core/lantern/cast';
import { walkChoices } from '../../core/lantern/walker';
import { WALKER_SWITCH, walkerTraySpot } from '../../core/layout';
import { reducedMotion } from '../../core/motion';
import { Palette } from '../../core/palette';
import { Tones } from '../../core/sound';
import type { CastSkin } from '../../lantern/rig';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { markState, services } from '../../services';
import { paintGuide, paintWalkerBadge } from './guidePortrait';
import { dressWorn } from './wool';
import { wornLabel } from '../../core/lantern/outfits';
import { wornOn } from '../../core/lantern/plushSprites';
import { findCastMember } from '../../core/lantern/cast';
import { FOCUS } from '../../core/mirrorLayout';
import { mirror } from '../../ui/a11yMirrors';

const DEPTH = 46_000;

interface Medallion {
  container: Phaser.GameObjects.Container;
  portrait: Phaser.GameObjects.Image;
}

/**
 * A round portrait on a cream disc. `picked` gets a thick gold ring and a
 * small check badge, so the child can see who walks now without telling
 * three similar faces apart (persona review: "two dark rings").
 */
function makeMedallion(scene: Phaser.Scene, x: number, y: number, id: CastSkin, size: number, picked: boolean, name: string): Medallion {
  const r = size / 2;
  const shadow = scene.add.circle(0, 5, r, Palette.woodDark, 0.3);
  const disc = scene.add.circle(0, 0, r, Palette.cream, 1);
  const portrait = scene.add.image(0, 1, paintWalkerBadge(scene, id)).setDisplaySize(size - 14, size - 14);
  const rim = scene.add.graphics();
  if (picked) rim.lineStyle(6, Palette.gold, 1).strokeCircle(0, 0, r - 1);
  else rim.lineStyle(4, Palette.cream, 1).strokeCircle(0, 0, r - 1);
  const parts: Phaser.GameObjects.GameObject[] = [shadow, disc, portrait, rim];
  if (picked) {
    // The check: a gold dot with an ink tick at the lower right.
    const check = scene.add.graphics();
    check.fillStyle(Palette.gold, 1).fillCircle(r * 0.68, r * 0.68, 13);
    check.lineStyle(3, Palette.cream, 1).strokeCircle(r * 0.68, r * 0.68, 13);
    check.lineStyle(4, Palette.ink, 1).beginPath();
    check.moveTo(r * 0.68 - 6, r * 0.68).lineTo(r * 0.68 - 1, r * 0.68 + 5).lineTo(r * 0.68 + 7, r * 0.68 - 5).strokePath();
    parts.push(check);
  }
  const container = scene.add
    .container(x, y, parts)
    .setSize(size, size)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setName(name)
    .setInteractive({ useHandCursor: true });
  return { container, portrait };
}

/**
 * Wordless switcher (ui-redo slice 1): one 96 px medallion of who is walking,
 * bottom left, with a gold badge that says "this opens". Its tray of choices
 * pops up in a column above it (two columns past five, WALKER_SWITCH), away
 * from the market art along the bottom edge and clear of the top bar. The
 * picked one wears a gold ring and a check. Tapping the medallion again, a
 * choice, or anywhere else closes the tray. Pictures only — no words.
 *
 * The new walker puts on its own saved outfit (verify 12-20: Wick took over in Lantern's hat), and
 * `onSwitch` lets the scene hide that friend's other self (t-046: a second Nubbin stood at the plaza).
 */
export function addWalkerSwitcher(scene: Phaser.Scene, hero: PuppetView, onTray?: (open: boolean) => void, onSwitch?: (id: CastSkin) => void): void {
  const { progress, sound } = services(scene);
  const W = WALKER_SWITCH;
  let open = false;
  let tray: Phaser.GameObjects.Container[] = [];

  const met = (): string[] => {
    const extra = (progress.child as { metFriends?: readonly string[] }).metFriends ?? [];
    return [FIRST_FRIEND_ID, 'wick', 'bramble', 'panda', 'ember', ...extra];
  };

  const main = makeMedallion(scene, W.main.x, W.main.y, GUIDE_ID, W.main.size, false, 'walker-switch');
  // The "opens" badge: a gold dot with an ink arrow pointing up, where the tray opens.
  // Drawn round its own middle, so turning it over (the arrow points down while the tray is open) keeps it in place.
  const { dx, dy, radius } = W.badge;
  const badge = scene.add.graphics({ x: dx, y: dy });
  badge.fillStyle(Palette.gold, 1).fillCircle(0, 0, radius);
  badge.lineStyle(3, Palette.cream, 1).strokeCircle(0, 0, radius);
  badge.fillStyle(Palette.ink, 1).fillTriangle(-7, 4, 7, 4, 0, -6);
  main.container.add(badge);

  const apply = (id: CastSkin): void => {
    if (hero.puppet.skin !== id) {
      hero.setSkin(id);
      // Dress the new walker in its own saved outfit: the old walker's pictures must not carry over
      // (a skin with no mitten art would hand a mitten-less outfit to Nubbin and lose its winter model).
      const worn = progress.outfitOf(id);
      dressWorn(scene, hero.puppet, worn);
      markState('outfit', wornLabel(wornOn(id, worn)));
      onSwitch?.(id);
    }
    hero.wearRunway(progress.child.runway?.looks[id]);
    markState('walker', id);
    paintGuide(scene);
    main.portrait.setTexture(paintWalkerBadge(scene, id)).setDisplaySize(W.main.size - 14, W.main.size - 14);
  };

  const close = (): void => {
    if (open) {
      markState('walkerTray', 'closed');
      onTray?.(false);
    }
    open = false;
    for (const obj of tray) obj.destroy();
    tray = [];
    badge.setAngle(0);
  };

  /**
   * Put the tray away when the finger lifts, not as it lands: gone at once, the lift would fall on
   * whatever is under the choice (a house or a sign by the plaza) and open its card.
   */
  const closeOnLift = (): void => {
    const lifted = (): void => {
      scene.input.off(Phaser.Input.Events.POINTER_UP, lifted);
      scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);
      close();
    };
    scene.input.on(Phaser.Input.Events.POINTER_UP, lifted);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);
  };

  const show = (): void => {
    close();
    open = true;
    const still = reducedMotion(progress.child.calm);
    const choices = walkChoices(met());
    choices.forEach((id, i) => {
      const at = walkerTraySpot(i);
      const picked = id === progress.walker;
      const item = makeMedallion(scene, at.x, at.y, id, W.choice, picked, `walker-choice-${id}`);
      item.container.on(Phaser.Input.Events.POINTER_DOWN, () => {
        sound.play(Tones.tap);
        if (progress.setWalker(id, met())) apply(id);
        closeOnLift();
      });
      // Pop in one after another from the medallion (the mockup's tray), or appear at once under reduced motion.
      if (!still) {
        item.container.setScale(0.6).setAlpha(0).setY(at.y + 30);
        scene.tweens.add({ targets: item.container, scale: 1, alpha: 1, y: at.y, duration: 250, delay: i * 40, ease: 'Back.easeOut' });
      }
      tray.push(item.container);
      mirror(scene, item.container, { label: findCastMember(id)?.name ?? id, order: FOCUS.home + 1, pressed: () => picked });
    });
    badge.setAngle(180);
    markState('walkerTray', `open:${choices.length}`);
    onTray?.(true);
  };

  main.container.on(Phaser.Input.Events.POINTER_DOWN, () => {
    sound.play(Tones.tap);
    if (open) close();
    else show();
  });
  // A tap anywhere else puts the tray away (the walk that tap starts still happens). The scene hears a tap after the
  // tapped thing does, so a tap on the medallion or a choice has already opened or closed the tray by then.
  const elsewhere = (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    if (open && !over.some((o) => o === main.container || tray.includes(o as Phaser.GameObjects.Container))) close();
  };
  scene.input.on(Phaser.Input.Events.POINTER_DOWN, elsewhere);
  mirror(scene, main.container, { label: 'Who walks', order: FOCUS.home, pressed: () => open });

  apply(progress.walker);
  markState('walkerTray', 'closed');
  const off = progress.onChange(() => apply(progress.walker));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    off();
    scene.input.off(Phaser.Input.Events.POINTER_DOWN, elsewhere);
    close();
    main.container.destroy();
  });
}
