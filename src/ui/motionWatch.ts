import Phaser from 'phaser';
import { MotionWatch, WATCHED, type MotionFault, type MoveNote, type WatchedValue } from '../core/motionWatch';

/**
 * Feeds the motion watch (src/core/motionWatch.ts) from the running game: every tween any scene adds
 * is noted as it begins and as it ends, so a thing left bigger, smaller or somewhere else by
 * overlapping there-and-back moves is found whichever code made the tweens.
 *
 * Only the tools and the browser tests switch it on (main.ts: under `navigator.webdriver`): it wraps
 * Phaser's `tweens.add` for the life of the page.
 */
export interface MotionWatchHandle {
  faults(): MotionFault[];
  reset(): void;
}

interface TweenLike {
  targets?: unknown[];
  data?: ({ key?: string; yoyo?: boolean; repeat?: number } | null)[];
  loop?: number;
  on?: (event: string, fn: () => void) => unknown;
}

function describe(scene: Phaser.Scene, target: object): string {
  const o = target as { name?: string; type?: string; texture?: { key?: string }; frame?: { name?: string }; x?: number; y?: number };
  const picture = o.texture?.key && o.texture.key !== '__DEFAULT' ? ` picture "${o.texture.key}"` : '';
  const at = typeof o.x === 'number' && typeof o.y === 'number' ? ` near ${Math.round(o.x)},${Math.round(o.y)}` : '';
  return `${scene.scene.key}: ${o.name || o.type || 'thing'}${picture}${at}`;
}

export function watchMotion(game: Phaser.Game): MotionWatchHandle {
  const watch = new MotionWatch(() => Math.round(performance.now()));
  // Ended moves are judged after the frame's callbacks have run (a hand-made onComplete that puts the thing back counts).
  let ended: (() => void)[] = [];
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    if (ended.length === 0) return;
    const run = ended;
    ended = [];
    for (const fn of run) fn();
  });

  const proto = Phaser.Tweens.TweenManager.prototype as unknown as { add: (this: Phaser.Tweens.TweenManager, config: object) => Phaser.Tweens.Tween; __watched?: boolean };
  if (!proto.__watched) {
    proto.__watched = true;
    const add = proto.add;
    proto.add = function (this: Phaser.Tweens.TweenManager, config: object): Phaser.Tweens.Tween {
      const tween = add.call(this, config);
      try {
        note(this.scene, tween as unknown as TweenLike);
      } catch {
        // The watch must never break the game it watches.
      }
      return tween;
    };
  }

  function note(scene: Phaser.Scene, tween: TweenLike): void {
    const data = (tween.data ?? []).filter((d): d is NonNullable<typeof d> => !!d);
    const notes = new Map<WatchedValue, MoveNote>();
    for (const d of data) {
      if (!d.key || !(WATCHED as readonly string[]).includes(d.key)) continue;
      const value = d.key as WatchedValue;
      notes.set(value, { value, back: !!d.yoyo, forever: d.repeat === -1 || tween.loop === -1 });
    }
    if (notes.size === 0 || typeof tween.on !== 'function') return;
    for (const target of tween.targets ?? []) {
      if (!target || typeof target !== 'object') continue;
      const t = target as Record<string, unknown> & { scene?: unknown; active?: boolean };
      // Game objects only: a plain counter a tween steps has no rest to come back to.
      if (!('scene' in t)) continue;
      const read = (value: WatchedValue): number => (typeof t[value] === 'number' ? (t[value] as number) : NaN);
      const thing = (): string => describe(scene, target);
      watch.begin(tween, target, [...notes.values()], read, thing, (old) => {
        const o = old as { isDestroyed?: () => boolean; isPendingRemove?: () => boolean; isRemoved?: () => boolean };
        return !(o.isDestroyed?.() || o.isPendingRemove?.() || o.isRemoved?.());
      });
      let done = false;
      const end = (): void => {
        if (done) return;
        done = true;
        ended.push(() => watch.end(tween, target, read, thing, !t.scene));
      };
      tween.on('complete', end);
      tween.on('stop', end);
    }
  }

  return { faults: () => watch.faults(), reset: () => watch.reset() };
}
