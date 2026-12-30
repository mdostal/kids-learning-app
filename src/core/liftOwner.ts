/**
 * A finger's lift belongs to the scene that heard it land.
 *
 * Phaser gives a lift to whatever is under the finger when it comes up, in whichever scene hears
 * fingers at that moment, and says nothing about where the finger went down. A game's close button acts
 * when the finger lands: the game goes, the map under it wakes, and 50 to 200 ms later the same finger
 * lifts on the map, on a sign the child never pressed. The guide walked off and a "go in?" card opened
 * (found by the held-press sweep, backlog t-105, 2026-12-27). The same happens with every sheet that
 * goes away under a finger, and with a game that ends by itself while one is down.
 *
 * So each landing is noted with the scenes that heard it. A lift acts on the things of a scene only when
 * that scene heard this same landing and has not been paused, put to sleep or shut down since.
 *
 * Nothing here waits for a lift, so nothing can get stuck: a finger that never lifts, or whose lift is
 * lost, holds nothing back, and the next landing starts a new note.
 *
 * Pure rules; src/scenes/ownLifts.ts puts them into Phaser.
 */
export class LiftOwner<Finger extends object, Scene extends object> {
  private readonly heardBy = new Map<Finger, Set<Scene>>();

  /** A finger went down: whatever was known of its last press is over. Called before any scene hears it. */
  landed(finger: Finger): void {
    this.heardBy.set(finger, new Set());
  }

  /** This scene hears the landing. */
  heard(finger: Finger, scene: Scene): void {
    this.heardBy.get(finger)?.add(scene);
  }

  /** May this finger's lift act on the things of this scene? */
  mayAct(finger: Finger, scene: Scene): boolean {
    return this.heardBy.get(finger)?.has(scene) ?? false;
  }

  /** The finger is up, and every scene that hears it has heard that. */
  lifted(finger: Finger): void {
    this.heardBy.delete(finger);
  }

  /** The scene is paused, asleep or gone: the fingers on the glass are no longer pressing anything in it. */
  left(scene: Scene): void {
    for (const scenes of this.heardBy.values()) scenes.delete(scene);
  }
}
