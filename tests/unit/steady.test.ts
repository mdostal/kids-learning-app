import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { bounce, hop, inFlight, restOf, settle, thereAndBack, wiggle } from '../../src/scenes/steady';

/**
 * A stand-in for Phaser's tween manager: it keeps what was asked for, and the test plays the part of
 * time (`mid` puts a thing part of the way out, `land` ends the tween the way Phaser does).
 */
interface Fake {
  config: Record<string, unknown> & { targets: Record<string, number>; onComplete?: () => void };
  stopped: boolean;
  foreign?: boolean;
  data: { key: string }[];
  stop(): void;
  isDestroyed(): boolean;
  isPendingRemove(): boolean;
}

function fakeScene() {
  const made: Fake[] = [];
  const scene = {
    tweens: {
      add(config: Fake['config']): Fake {
        const keys = Object.keys(config).filter((k) => ['x', 'y', 'scaleX', 'scaleY', 'angle', 'rotation', 'alpha'].includes(k));
        const t: Fake = {
          config,
          stopped: false,
          data: keys.map((key) => ({ key })),
          stop() {
            this.stopped = true;
          },
          isDestroyed: () => false,
          isPendingRemove() {
            return this.stopped;
          },
        };
        made.push(t);
        return t;
      },
      getTweensOf(target: object): Fake[] {
        return made.filter((t) => t.config.targets === target && !t.stopped);
      },
    },
  };
  /** Part of the way out: `k` 0 is rest, 1 is the far end. */
  const mid = (t: Fake, k: number, from: Record<string, number>): void => {
    for (const { key } of t.data) t.config.targets[key] = from[key] + ((t.config[key] as number) - from[key]) * k;
  };
  /** Phaser lands a yoyo on the value it started from, then calls onComplete. */
  const land = (t: Fake, from: Record<string, number>): void => {
    if (t.stopped) return;
    for (const { key } of t.data) t.config.targets[key] = from[key];
    t.stopped = true;
    t.config.onComplete?.();
  };
  return { scene: scene as unknown as Phaser.Scene, made, mid, land };
}

const thing = () => ({ x: 100, y: 200, scaleX: 1, scaleY: 1, angle: 0 });

describe('there-and-back moves come back to rest', () => {
  it('a pop goes 15% bigger and lands on the size it began with', () => {
    const { scene, made, land } = fakeScene();
    const o = thing();
    bounce(scene, o, 1.15);
    expect(made[0].config.scaleX).toBeCloseTo(1.15);
    expect(made[0].config.scaleY).toBeCloseTo(1.15);
    expect(made[0].config.yoyo).toBe(true);
    land(made[0], { scaleX: 1, scaleY: 1 });
    expect(o.scaleX).toBe(1);
    expect(inFlight(o)).toBe(false);
  });

  it('a second pop while the first is in the air starts from rest, not from the size in the air', () => {
    const { scene, made, mid } = fakeScene();
    const o = thing();
    bounce(scene, o, 1.15);
    mid(made[0], 0.7, { scaleX: 1, scaleY: 1 }); // about 1.105 now
    expect(o.scaleX).toBeGreaterThan(1.1);
    bounce(scene, o, 1.15);
    expect(made[0].stopped).toBe(true);
    // The hand-made pop this replaces aimed at 1.105 * 1.15 = 1.27 here and came back to 1.105.
    expect(made[1].config.scaleX).toBeCloseTo(1.15);
    expect(restOf(o, 'scaleX')).toBe(1);
  });

  it('fifty fast taps leave the thing the size it was', () => {
    const { scene, made, mid, land } = fakeScene();
    const o = thing();
    for (let i = 0; i < 50; i++) {
      bounce(scene, o, 1.15);
      mid(made[made.length - 1], 0.3 + (i % 5) * 0.15, { scaleX: 1, scaleY: 1 });
    }
    land(made[made.length - 1], { scaleX: 1, scaleY: 1 });
    expect(o.scaleX).toBe(1);
    expect(o.scaleY).toBe(1);
    expect(made.filter((t) => !t.stopped)).toHaveLength(0);
  });

  it('a wiggle hit again mid-way comes back to the place it began', () => {
    const { scene, made, mid, land } = fakeScene();
    const o = thing();
    wiggle(scene, o, 12);
    mid(made[0], 0.5, { x: 100 });
    expect(o.x).toBe(106);
    wiggle(scene, o, 12);
    expect(made[1].config.x).toBe(112);
    land(made[1], { x: 100 });
    expect(o.x).toBe(100);
  });

  it('a pop and a wiggle on the same thing do not end each other', () => {
    const { scene, made } = fakeScene();
    const o = thing();
    wiggle(scene, o);
    bounce(scene, o);
    hop(scene, o);
    expect(made.map((t) => t.stopped)).toEqual([false, false, false]);
  });

  it('an old move that was replaced does not run what was to follow it; the new one does, once', () => {
    const { scene, made, land } = fakeScene();
    const o = thing();
    const after = vi.fn();
    bounce(scene, o, 1.1, { onComplete: after });
    bounce(scene, o, 1.1, { onComplete: after });
    land(made[0], { scaleX: 1, scaleY: 1 });
    expect(after).not.toHaveBeenCalled();
    land(made[1], { scaleX: 1, scaleY: 1 });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('several things moved together run what follows once, when the last has landed', () => {
    const { scene, made, land } = fakeScene();
    const a = thing();
    const b = thing();
    const after = vi.fn();
    bounce(scene, [a, b], 1.2, { onComplete: after });
    land(made[0], { scaleX: 1, scaleY: 1 });
    expect(after).not.toHaveBeenCalled();
    land(made[1], { scaleX: 1, scaleY: 1 });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('settle ends a move and puts the thing back', () => {
    const { scene, made, mid } = fakeScene();
    const o = thing();
    thereAndBack(scene, o, { y: (rest) => rest - 20, angle: 8 }, { repeat: -1 });
    mid(made[0], 0.5, { y: 200, angle: 0 });
    settle(o);
    expect(o.y).toBe(200);
    expect(o.angle).toBe(0);
    expect(made[0].stopped).toBe(true);
    expect(inFlight(o)).toBe(false);
  });

  it('leaves a thing alone while a tween made elsewhere is still changing the same value', () => {
    const { scene, made } = fakeScene();
    const o = { ...thing(), scaleX: 0.4, scaleY: 0.4 }; // a card half-way through growing in
    (scene.tweens as unknown as { add(c: unknown): unknown }).add({ targets: o, scaleX: 1, scaleY: 1 });
    const after = vi.fn();
    bounce(scene, o, 1.15, { onComplete: after });
    expect(made).toHaveLength(1); // no bounce was added
    expect(inFlight(o)).toBe(false);
    expect(after).toHaveBeenCalledTimes(1); // what follows still follows
  });

  it('says whether anything moved, so a wiggle after a glide home can try again a moment later', () => {
    const { scene } = fakeScene();
    const gliding = thing();
    (scene.tweens as unknown as { add(c: unknown): unknown }).add({ targets: gliding, x: 500 }); // still going home
    expect(wiggle(scene, gliding, 12)).toBe(false);
    expect(wiggle(scene, thing(), 12)).toBe(true);
  });

  it('an absolute far end works too, and a thing with no such value is skipped', () => {
    const { scene, made } = fakeScene();
    const o = thing();
    thereAndBack(scene, o, { angle: 12 });
    expect(made[0].config.angle).toBe(12);
    const plain = { x: 5 } as unknown as object;
    thereAndBack(scene, plain, { scale: 2 });
    expect(made).toHaveLength(1);
  });
});
