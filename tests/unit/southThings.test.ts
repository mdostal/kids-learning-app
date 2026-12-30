import { readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { POND_DUCKS } from '../../src/core/lantern/worldThings';
import { bobDuck, ringBell } from '../../src/scenes/lantern/southThings';

/*
 * The bell and the ducks fit reduced motion (ow-04, AC5): the device's own setting as well as the child's Calm switch.
 * How far they really move in the running game is measured in tests/e2e/open-south.spec.ts.
 */

interface Step {
  angle?: number;
  y?: number;
}

/** A scene that only notes what is asked of it. */
function noted(): { scene: Phaser.Scene; chains: { targets: { y?: number }; tweens: Step[] }[]; lines: () => number } {
  const chains: { targets: { y?: number }; tweens: Step[] }[] = [];
  let lines = 0;
  const thing = (x: number, y: number) => {
    const o: Record<string, unknown> = { x, y, displayWidth: 100, displayHeight: 100 };
    for (const f of ['setScale', 'setDepth', 'setOrigin', 'setStrokeStyle', 'setAlpha', 'destroy']) o[f] = () => o;
    o.setY = (v: number) => ((o.y = v), o);
    return o;
  };
  const scene = {
    textures: { exists: () => true, get: () => ({ has: () => true }) },
    add: { image: thing, ellipse: (x: number, y: number) => (lines++, thing(x, y)) },
    tweens: { chain: (c: (typeof chains)[number]) => chains.push(c) },
  };
  return { scene: scene as unknown as Phaser.Scene, chains, lines: () => lines };
}

const furthest = (steps: Step[], pick: (s: Step) => number) => Math.max(...steps.map((s) => Math.abs(pick(s))));

describe('with reduced motion', () => {
  it('the bell swings three degrees and sends out no rings; without, eleven and two', () => {
    for (const [still, angle, rings] of [[true, 3, 0], [false, 11, 2]] as const) {
      const n = noted();
      ringBell(n.scene, still);
      expect(furthest(n.chains[0]!.tweens, (s) => s.angle ?? 0)).toBe(angle);
      expect(n.lines()).toBe(rings);
    }
  });

  it.each(POND_DUCKS.parts.map((p) => [p.id, p] as const))('%s rises three px and does not tilt; without, thirteen px and nine degrees', (_id, part) => {
    for (const [still, up, tilt] of [[true, 3, 0], [false, 13, 9]] as const) {
      const n = noted();
      bobDuck(n.scene, part, still);
      const { targets, tweens } = n.chains[0]!;
      expect(furthest(tweens, (s) => s.y! - targets.y!)).toBeCloseTo(up);
      expect(furthest(tweens, (s) => s.angle!) + 0).toBe(tilt);
    }
  });

  it('the map asks for the small movement when the device asks for less motion, not only with Calm on', () => {
    const home = readFileSync('src/scenes/lantern/HomeScene.ts', 'utf8');
    const calls = [...home.matchAll(/\b(?:ringBell|bobDuck)\(this[^;]*;/g)].map((m) => m[0]);
    expect(calls).toHaveLength(2);
    for (const call of calls) expect(call).toContain('this.motionStill');
  });
});
