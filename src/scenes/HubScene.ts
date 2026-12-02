import { doorStarAt, HUB_DOOR } from '../core/layout';
import { allActivities, HUB, SceneKey, WORLDS } from '../core/worlds';
import { Tones } from '../core/sound';
import { line } from '../content';
import { FIRST_TAP } from '../services';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';

/** The hub: a small walkable place with a door for each world. */
export class HubScene extends WalkScene {
  constructor() {
    super(SceneKey.Hub);
  }

  protected sceneName(): string {
    return 'hub';
  }

  protected colors() {
    return { sky: HUB.sky, ground: HUB.ground };
  }

  protected props() {
    return HUB.props;
  }

  protected buildPlace(): void {
    // Nubbin says hello on the child's very first tap (sound may not start any earlier).
    const welcome = () => this.say(line('guide.welcome'));
    this.game.events.once(FIRST_TAP, welcome);
    this.events.once('shutdown', () => this.game.events.off(FIRST_TAP, welcome));

    for (const world of WORLDS) {
      // Colored glow behind the door so each world reads by color, not by words.
      const glow = this.add.ellipse(world.doorX, world.doorY - 100, HUB_DOOR.glowWidth, 250, world.door, 0.5).setDepth(0);
      const door = this.add.image(world.doorX, world.doorY, Tex.Door).setOrigin(0.5, 1).setDepth(1);
      this.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
      this.addSpot(door, { x: world.doorX, y: world.doorY + 40 }, () => {
        this.svc.sound.play(Tones.door);
        this.say(line('guide.door.go'));
        this.leave(() => this.svc.nav.enterWorld(world.id));
      });
      door.setName(`door-${world.id}`);
      this.addDoorStars(world.id, allActivities(world).length, world.doorX, world.doorY - 250);
    }
  }

  /** Small stars over a door: bright for each one found in that world, faint for the rest. */
  private addDoorStars(worldId: string, total: number, x: number, y: number): void {
    const found = this.svc.progress.starsIn(worldId);
    for (let i = 0; i < total; i++) {
      const at = doorStarAt(i, total);
      this.add
        .image(x + at.dx, y + at.dy, Tex.Star)
        .setScale(0.32)
        .setAlpha(i < found ? 1 : 0.3)
        .setDepth(2)
        .setName(`door-star-${worldId}-${i}`);
    }
  }
}
