import { findWorld, SceneKey, WORLDS, type WorldDef } from '../core/worlds';
import { Tones } from '../core/sound';
import { Tex } from './textures';
import { WalkScene } from './WalkScene';

/** A world behind a door. The scaffold has one stub world with one placeholder activity spot. */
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

  protected buildPlace(): void {
    const home = this.add.image(140, 520, Tex.HomeDoor).setOrigin(0.5, 1).setDepth(1).setName('home');
    this.addSpot(home, { x: 160, y: 560 }, () => {
      this.svc.sound.play(Tones.door);
      this.leave(() => this.svc.nav.goHome());
    });

    const star = this.add.image(760, 520, Tex.Star).setDepth(1).setName('activity-spot');
    this.tweens.add({ targets: star, y: 505, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.addSpot(star, { x: 700, y: 620 }, () => {
      this.svc.sound.play(Tones.sparkle);
      this.tweens.add({ targets: star, angle: star.angle + 360, duration: 600, ease: 'Back.easeOut' });
    });
  }
}
