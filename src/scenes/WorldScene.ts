import Phaser from 'phaser';
import { findWorld, SceneKey, WORLDS, type ActivityGame, type ActivitySpot, type WorldDef } from '../core/worlds';
import type { ActivityData } from './activities/ActivityScene';
import { Tones } from '../core/sound';
import { line } from '../content';
import { HUD } from '../core/layout';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';

/**
 * A world behind a door, with its activity spots. Finishing a spot gives a star
 * (saved on the device), its sticker, and a surprise that stays in the world.
 * A spot with a game opens that activity (src/scenes/activities) and gives the
 * star when it is finished; the stub world's placeholder spots finish on a tap.
 */
export class WorldScene extends WalkScene {
  private world: WorldDef = WORLDS[0];

  constructor() {
    super(SceneKey.World);
  }

  init(data: { worldId?: string }): void {
    this.world = (data.worldId && findWorld(data.worldId)) || WORLDS[0];
  }

  protected sceneName(): string {
    return `world:${this.world.id}`;
  }

  protected colors() {
    const { sky, ground, hill, night } = this.world;
    return { sky, ground, hill, night };
  }

  protected props() {
    return this.world.props;
  }

  protected buildPlace(): void {
    const home = this.add.image(140, 620, Tex.HomeDoor).setOrigin(0.5, 1).setDepth(1).setName('home');
    this.addSpot(home, { x: 170, y: 660 }, () => {
      this.svc.sound.play(Tones.door);
      this.say(line('guide.home.back'));
      this.leave(() => this.svc.nav.goHome());
    });

    for (const spot of this.world.activities) this.addActivity(spot);

    // Let the door's line finish first, then Nubbin introduces the new place.
    this.time.delayedCall(900, () => this.say(this.world.arriveLine));
  }

  private addActivity(spot: ActivitySpot): void {
    const { progress } = this.svc;
    const star = this.add.image(spot.x, spot.y, Tex.Star).setDepth(1).setName(`activity-${spot.id}`);
    const bob = this.tweens.add({ targets: star, y: spot.y - 15, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const showDone = () => {
      bob.stop();
      star.setY(spot.y).setScale(0.8);
    };
    // Surprises already earned are simply there when the child comes back.
    if (progress.isDone(this.world.id, spot.id)) {
      showDone();
      spot.surprise.forEach((p) => this.addProp(p));
    }

    const award = () => {
      if (!progress.complete(this.world.id, spot.id)) {
        this.say(this.world.againLine);
        return;
      }
      this.svc.sound.play(Tones.sparkle);
      showDone();
      this.flyStarToCounter(star);
      this.popSurprise(spot);
      this.dance();
      const allDone = this.world.activities.every((a) => progress.isDone(this.world.id, a.id));
      this.say(allDone ? this.world.allDoneLine : this.world.starLine);
    };

    this.addSpot(star, spot.standAt, () => {
      this.tweens.add({ targets: star, angle: star.angle + 360, duration: 600, ease: 'Back.easeOut' });
      // Placeholder spots (the stub world) finish on a tap; real ones open their activity first.
      if (!spot.game) award();
      else this.openActivity(spot, spot.game, award);
    });
  }

  /** Open the activity over this world (paused meanwhile); finishing it gives the star. */
  private openActivity(spot: ActivitySpot, game: ActivityGame, award: () => void): void {
    const data: ActivityData = {
      worldId: this.world.id,
      spotId: spot.id,
      game,
      onExit: (done) => {
        this.scene.resume();
        if (done) award();
      },
    };
    this.scene.launch(SceneKey.Activity, data);
    this.scene.pause();
  }

  /** A copy of the star zooms up to the star counter in the corner. */
  private flyStarToCounter(from: Phaser.GameObjects.Image): void {
    const flyer = this.add.image(from.x, from.y, Tex.Star).setDepth(50);
    this.tweens.add({
      targets: flyer,
      x: HUD.stars.x,
      y: HUD.stars.y,
      scale: 0.4,
      duration: 700,
      ease: 'Cubic.easeIn',
      onComplete: () => flyer.destroy(),
    });
  }

  /** Decorations pop up out of the ground. */
  private popSurprise(spot: ActivitySpot): void {
    spot.surprise.forEach((p, i) => {
      const img = this.addProp(p);
      const scale = img.scale;
      img.setScale(0);
      this.tweens.add({ targets: img, scale, duration: 450, delay: 250 + i * 150, ease: 'Back.easeOut' });
    });
  }
}
