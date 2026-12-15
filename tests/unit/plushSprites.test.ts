import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import { friendsAtHome } from '../../src/core/lantern/friends';
import {
  isPlushSkin,
  PLUSH_CELL,
  PLUSH_FRAME,
  PLUSH_SKINS,
  plushSpecFor,
  selectPlushPose,
  VILLAGE_TREE_ASSETS,
} from '../../src/core/lantern/plushSprites';

const ROOT = join(__dirname, '../../public/assets/lantern');

describe('cohesive 3D plushie sprite atlases and Lantern Kin townsfolk', () => {
  it('registers all six cohesive 3D plushie spritesheets (Lantern Kin + Nubbin + Bramble) and both snowy village trees on disk', () => {
    const assetByKey = new Map(LANTERN_ASSETS.map((a) => [a.key, a]));
    expect(PLUSH_SKINS.map((s) => s.skin)).toEqual(['lantern', 'wick', 'glim', 'pipkin', 'nubbin', 'bramble']);

    for (const spec of PLUSH_SKINS) {
      expect(isPlushSkin(spec.skin)).toBe(true);
      const entry = assetByKey.get(spec.key);
      expect(entry, spec.key).toBeDefined();
      expect(entry?.frame).toEqual({ frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height });
      expect(existsSync(join(ROOT, spec.file)), spec.file).toBe(true);
    }

    // Lantern Kin radiate warm golden snow pools; plush animal companions (Nubbin & Bramble) do not
    expect(plushSpecFor('lantern')?.hasLanternGlow).toBe(true);
    expect(plushSpecFor('wick')?.hasLanternGlow).toBe(true);
    expect(plushSpecFor('nubbin')?.hasLanternGlow).toBe(false);
    expect(plushSpecFor('bramble')?.hasLanternGlow).toBe(false);

    for (const tree of VILLAGE_TREE_ASSETS) {
      expect(assetByKey.get(tree.key)?.file).toBe(tree.file);
      expect(existsSync(join(ROOT, tree.file)), tree.file).toBe(true);
    }
  });

  it('places Wick, Glim, and Pipkin across the home map so kids meet Lantern Kin in the village and trails', () => {
    const homeIds = friendsAtHome().map((s) => s.id);
    expect(homeIds).toContain('wick');
    expect(homeIds).toContain('glim');
    expect(homeIds).toContain('pipkin');
  });

  it('selects distinct frames and personalities for Lantern (curious) vs Wick (peppy ^‿^ hop)', () => {
    const lantern = plushSpecFor('lantern')!;
    const wick = plushSpecFor('wick')!;

    // Cheer hop: Wick hops higher and uses peppy cheer energy
    const lCheer = selectPlushPose({
      spec: lantern, time: 1, mode: 'ground', action: 'cheer', actionTime: 0.42,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1,
    });
    const wCheer = selectPlushPose({
      spec: wick, time: 1, mode: 'ground', action: 'cheer', actionTime: 0.42,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1,
    });
    expect(lCheer.frame).toBe(PLUSH_FRAME.cheer);
    expect(wCheer.frame).toBe(PLUSH_FRAME.cheer);
    expect(wCheer.offsetY).toBeLessThan(lCheer.offsetY);

    // Walking north shows the back view (scarf knot & pom-pom tail)
    const north = selectPlushPose({
      spec: lantern, time: 0.5, mode: 'walking', action: null, actionTime: 0,
      speaking: false, blinking: false, walkingNorth: true, vx: 0, facing: 1,
    });
    expect(north.frame).toBe(PLUSH_FRAME.walkBack);

    // Held / dragging shows the playful dangling pose with inertia swing
    const held = selectPlushPose({
      spec: wick, time: 0.5, mode: 'held', action: null, actionTime: 0,
      speaking: false, blinking: false, walkingNorth: false, vx: 320, facing: 1,
    });
    expect(held.frame).toBe(PLUSH_FRAME.dangle);
    expect(held.rotRad).not.toBe(0);

    // Blinking switches cleanly to cozy blink frame
    const blink = selectPlushPose({
      spec: lantern, time: 0.5, mode: 'ground', action: null, actionTime: 0,
      speaking: false, blinking: true, walkingNorth: false, vx: 0, facing: 1,
    });
    expect(blink.frame).toBe(PLUSH_FRAME.blink);

    // Grounded walk uses steady subtle forward posture (no alternating seesaw pendulum wobble)
    const walk1 = selectPlushPose({
      spec: lantern, time: 0.08, mode: 'walking', action: null, actionTime: 0,
      speaking: false, blinking: false, walkingNorth: false, vx: 200, facing: 1,
    });
    const walk2 = selectPlushPose({
      spec: lantern, time: 0.26, mode: 'walking', action: null, actionTime: 0,
      speaking: false, blinking: false, walkingNorth: false, vx: 200, facing: 1,
    });
    expect(walk1.rotRad).toBe(walk2.rotRad);
    expect(Math.abs(walk1.rotRad)).toBeLessThan(0.04);

    // Seated sled-ride pose tucks character firmly onto the sled deck
    const seated = selectPlushPose({
      spec: lantern, time: 0.5, mode: 'ground', action: 'seat', actionTime: 0.3,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1,
    });
    expect(seated.offsetY).toBeGreaterThan(5);
    expect(seated.scaleY).toBeLessThan(1);
  });
});
