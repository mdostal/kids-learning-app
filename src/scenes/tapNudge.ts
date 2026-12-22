import type Phaser from 'phaser';
import { reducedMotion } from '../core/motion';
import { Tones } from '../core/sound';
import { markState, services } from '../services';

let nudges = 0;

/**
 * A tap on something with nothing else to do right now (the tab of the page that is already open, a
 * room that is already showing...) still answers: the tap sound and a small bounce, so a child never taps
 * and gets nothing back (founder, t-017: "many click actions don't seem to work"; found by the tap sweep,
 * tools/taps/sweep.mjs). Under reduced motion or Calm it is the sound alone.
 *
 * `target` is what bounces (one thing, or a few drawn as one); `name` (else the first target's name) goes in
 * `data-tap-nudge`, which says what answered last ("<name>:<count>"), for the tests.
 */
type Bouncy = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

export function tapNudge(scene: Phaser.Scene, target: Bouncy | readonly Bouncy[], name?: string, opts: { bounce?: boolean } = {}): void {
  const targets: readonly Bouncy[] = Array.isArray(target) ? target : [target as Bouncy];
  const { sound, progress } = services(scene);
  sound.play(Tones.tap);
  markState('tapNudge', `${name || targets[0]?.name || 'thing'}:${++nudges}`);
  // `bounce: false` for a thing that moves on its own answer (a puppet's hop): the sound and the marker only.
  if (opts.bounce === false || reducedMotion(progress.child.calm)) return;
  for (const t of targets) {
    if (scene.tweens.isTweening(t)) continue;
    const sx = t.scaleX;
    const sy = t.scaleY;
    scene.tweens.add({
      targets: t,
      scaleX: sx * 1.08,
      scaleY: sy * 1.08,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => t.setScale(sx, sy),
    });
  }
}
