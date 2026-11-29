import { findWorld, SceneKey, WORLDS, type WorldDef } from '../core/worlds';
import { Tones } from '../core/sound';
import { line } from '../content';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';

/** A world behind a door. For now one stub world with one placeholder activity spot. */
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
    return { sky: this.world.sky, ground: this.world.ground };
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

    const star = this.add.image(840, 560, Tex.Star).setDepth(1).setName('activity-spot');
    this.tweens.add({ targets: star, y: 545, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.addSpot(star, { x: 720, y: 680 }, () => {
      this.svc.sound.play(Tones.sparkle);
      this.say(this.world.starLine);
      this.tweens.add({ targets: star, angle: star.angle + 360, duration: 600, ease: 'Back.easeOut' });
    });

    // Let the door's line finish first, then Nubbin introduces the new place.
    this.time.delayedCall(900, () => this.say(this.world.arriveLine));
  }
}
