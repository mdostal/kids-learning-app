import { guideScale, paintGuide } from './lantern/guidePortrait';
import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { isBigKid } from '../core/skills';
import { BADGE_NAME } from '../core/progress';
import { Tones } from '../core/sound';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { badgeTex, Tex } from './textures';
import { thereAndBack } from './steady';
import { FOCUS } from '../core/mirrorLayout';
import { mirror } from '../ui/a11yMirrors';

/** Badges on the picker: this big, this far apart, centred in one row. */
const BADGE_SCALE = 1.4;
const BADGE_GAP = 240;
const ROW_Y = 470;

/**
 * "Who is playing?" (plan section 3): shown at launch when more than one
 * child plays on this tablet. One big badge per child; a child taps their own
 * animal. No words. With one child it never shows.
 */
export class WhoScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Who);
  }

  create(): void {
    this.picking = false;
    const { progress, lines, sound } = services(this);
    paintGuide(this);
    if (this.scene.isActive(SceneKey.Hub)) this.scene.pause(SceneKey.Hub);

    // Covers the hub and the top bar and catches every tap.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.sky).setOrigin(0).setInteractive();
    this.add.ellipse(GAME_WIDTH / 2, GAME_HEIGHT + 120, GAME_WIDTH * 1.6, 820, Palette.grass);
    this.add.image(GAME_WIDTH / 2, 250, Tex.Guide).setScale(guideScale(this)).setName('who-guide');

    const kids = progress.children;
    kids.forEach((child, i) => {
      const x = GAME_WIDTH / 2 + (i - (kids.length - 1) / 2) * BADGE_GAP;
      const badge = this.add
        .image(x, ROW_Y + 80, badgeTex(child.badge))
        .setScale(BADGE_SCALE)
        .setName(`who-${child.id}`)
        .setInteractive({ useHandCursor: true }); // 168 px across
      // A big-kid (band D or E) child's badge wears the wordless big-kid mark, on the badge's lower-right.
      if (isBigKid(child.band)) {
        this.add
          .image(x + 56, ROW_Y + 80 + 56, Tex.BigKid)
          .setScale(BADGE_SCALE)
          .setName(`who-big-kid-${child.id}`)
          .setDepth(badge.depth + 1);
      }
      badge.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        sound.play(Tones.tap);
        thereAndBack(this, badge, { scale: BADGE_SCALE * 1.12 }, { duration: 90 });
        // The pick follows the first tap by one bounce, whatever the taps after it do: a child who keeps
        // tapping her badge restarts the bounce each time, and must not wait for it to end.
        if (this.picking) return;
        this.picking = true;
        this.time.delayedCall(180, () => this.pick(child.id));
      });
      mirror(this, badge, { label: child.name?.trim() || BADGE_NAME[child.badge] || `Player ${i + 1}`, order: FOCUS.modal, modal: true });
    });

    lines.say(line('guide.who.pick'));
    markState('who', '1');
  }

  /** A badge was tapped and its child is about to be picked (set back when the picker opens again). */
  private picking = false;

  private pick(id: string): void {
    services(this).progress.selectChild(id);
    markState('who', '0');
    this.scene.stop();
    // Redraw the hub for this child (their stars on the doors, their calm setting).
    this.scene.get(SceneKey.Hub).scene.restart();
  }
}
