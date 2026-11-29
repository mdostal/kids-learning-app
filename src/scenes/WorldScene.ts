import Phaser from 'phaser';
import { findWorld, SceneKey, WORLDS, type ActivitySpot, type WorldDef } from '../core/worlds';
import { Tones } from '../core/sound';
import { line } from '../content';
import { HUD } from '../core/layout';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from './activities/ActivityScene';

/**
 * A world behind a door, with its activity spots. Finishing a spot gives a star
 * (saved on the device), its sticker, and a surprise that stays in the world.
 * A spot with an activity kind opens the activity panel (ActivityScene) over
 * the world; finishing it reports back here. Spots without one (the stub
 * world) are placeholders: tapping the star finishes it.
 */
export class WorldScene extends WalkScene {
  private world: WorldDef = WORLDS[0];

  constructor() {
    super(SceneKey.World);
  }

  init(data: { worldId?: string }): void {
    this.world = (data.worldId && findWorld(data.worldId)) || WORLDS[0];
    this.showDone.clear();
  }

  protected sceneName(): string {
    return `world:${this.world.id}`;
  }

  protected colors() {
    const { sky, ground, hill, snow, night } = this.world;
    return { sky, ground, hill, snow, night };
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

    // A finished activity panel reports back; the reward happens here in the world.
    const onDone = (d: ActivityDone) => {
      if (d.worldId !== this.world.id) return;
      const spot = this.world.activities.find((a) => a.id === d.activityId);
      const star = spot && this.children.getByName(`activity-${spot.id}`);
      if (spot && star) this.reward(spot, star as Phaser.GameObjects.Image);
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(ACTIVITY_DONE, onDone));

    // Let the door's line finish first, then Nubbin introduces the new place.
    this.time.delayedCall(900, () => this.say(this.world.arriveLine));
  }

  private readonly showDone = new Map<string, () => void>();

  private addActivity(spot: ActivitySpot): void {
    const { progress } = this.svc;
    const star = this.add.image(spot.x, spot.y, Tex.Star).setDepth(1).setName(`activity-${spot.id}`);
    const bob = this.tweens.add({ targets: star, y: spot.y - 15, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.showDone.set(spot.id, () => {
      bob.stop();
      star.setY(spot.y).setScale(0.8);
    });
    // Surprises already earned are simply there when the child comes back.
    if (progress.isDone(this.world.id, spot.id)) {
      this.showDone.get(spot.id)!();
      spot.surprise.forEach((p) => this.addProp(p));
    }

    this.addSpot(star, spot.standAt, () => {
      this.tweens.add({ targets: star, angle: star.angle + 360, duration: 600, ease: 'Back.easeOut' });
      if (spot.kind) {
        // The activity panel opens over the world (which pauses until it closes).
        const launch: ActivityLaunch = { worldId: this.world.id, activityId: spot.id, kind: spot.kind };
        this.scene.launch(SceneKey.Activity, launch);
        this.scene.pause();
        return;
      }
      this.reward(spot, star);
    });
  }

  /** The activity is finished: a new star (with sticker and surprise), or a cheer if it was already earned. */
  private reward(spot: ActivitySpot, star: Phaser.GameObjects.Image): void {
    const { progress } = this.svc;
    if (!progress.complete(this.world.id, spot.id)) {
      this.say(this.world.againLine);
      return;
    }
    this.svc.sound.play(Tones.sparkle);
    this.showDone.get(spot.id)?.();
    this.flyStarToCounter(star);
    this.popSurprise(spot);
    this.dance();
    const allDone = this.world.activities.every((a) => progress.isDone(this.world.id, a.id));
    this.say(allDone ? this.world.allDoneLine : this.world.starLine);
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
