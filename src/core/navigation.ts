import { findWorld, SceneKey } from './worlds';

export type Place = { scene: typeof SceneKey.Hub } | { scene: typeof SceneKey.World; worldId: string };

export type SceneStarter = (place: Place) => void;

/**
 * Decides where the child is (hub or a world) and asks the renderer to show it.
 * Pure logic: the Phaser side passes a `start` callback that calls scene.start().
 */
export class Navigator {
  private current: Place = { scene: SceneKey.Hub };
  private busy = false;

  constructor(private readonly start: SceneStarter) {}

  get place(): Place {
    return this.current;
  }

  /** Go through a door into a world. Unknown worlds are ignored (returns false). */
  enterWorld(worldId: string): boolean {
    if (this.busy || !findWorld(worldId)) return false;
    if (this.current.scene === SceneKey.World && this.current.worldId === worldId) return false;
    return this.go({ scene: SceneKey.World, worldId });
  }

  /** Back to the hub from anywhere. */
  goHome(): boolean {
    if (this.busy || this.current.scene === SceneKey.Hub) return false;
    return this.go({ scene: SceneKey.Hub });
  }

  /** The renderer calls this once the new scene is on screen, so double taps can't stack transitions. */
  arrived(): void {
    this.busy = false;
  }

  private go(place: Place): boolean {
    this.busy = true;
    this.current = place;
    this.start(place);
    return true;
  }
}
