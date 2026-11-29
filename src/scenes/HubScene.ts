import { SceneKey, WORLDS } from '../core/worlds';
import { Tones } from '../core/sound';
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
    return { sky: 0xbfe8ff, ground: 0x8fd16a };
  }

  protected buildPlace(): void {
    for (const world of WORLDS) {
      const door = this.add.image(world.doorX, world.doorY, Tex.Door).setOrigin(0.5, 1).setTint(0xffffff);
      // Colored glow behind the door so each world reads by color, not by words.
      const glow = this.add.ellipse(world.doorX, world.doorY - 90, 190, 230, world.door, 0.45).setDepth(-1);
      door.setDepth(1);
      this.tweens.add({ targets: glow, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
      this.addSpot(door, { x: world.doorX, y: world.doorY + 30 }, () => {
        this.svc.sound.play(Tones.door);
        this.leave(() => this.svc.nav.enterWorld(world.id));
      });
      door.setName(`door-${world.id}`);
    }
  }
}
