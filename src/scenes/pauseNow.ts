import Phaser from 'phaser';

/** The part of a scene this needs. */
export interface Pausable {
  input: { enabled: boolean };
  scene: { pause(): unknown };
  events: { once(event: string, fn: () => void): unknown; off(event: string, fn: () => void): unknown };
}

/** The scenes that are resting now: a second thing opened over one must not note down "hears nothing" as how it was. */
const resting = new WeakSet<Pausable>();

/**
 * Pause a scene because something opens over it. It stops hearing taps at once.
 *
 * Phaser's own pause waits for the next step, and it hears taps anywhere on the page. So a tap in that one
 * frame still reached the room under what had just opened: a child who tapped the train's tile again and
 * again set off on the walk home, and was on the map when the train table closed (found 2027-01-01, PR 418).
 * It hears taps again when it is resumed, or when it is shut down (a scene keeps its input for the next start).
 */
export function pauseNow(scene: Pausable): void {
  scene.scene.pause();
  if (resting.has(scene)) return;
  resting.add(scene);
  const { input, events } = scene;
  const { RESUME, SHUTDOWN } = Phaser.Scenes.Events;
  const before = input.enabled;
  input.enabled = false;
  const wake = (): void => {
    events.off(RESUME, wake);
    events.off(SHUTDOWN, wake);
    input.enabled = before;
    resting.delete(scene);
  };
  events.once(RESUME, wake);
  events.once(SHUTDOWN, wake);
}
