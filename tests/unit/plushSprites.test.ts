import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import { friendsAtHome } from '../../src/core/lantern/friends';
import {
  ALL_PLUSH_FILES,
  isPlushSkin,
  PLUSH_CELL,
  PLUSH_FRAME,
  PLUSH_SKINS,
  plushSpecFor,
  plushHatAnchor,
  plushTextureKey,
  plushVariantForWorn,
  selectPlushPose,
  VILLAGE_TREE_ASSETS,
} from '../../src/core/lantern/plushSprites';

const ROOT = join(__dirname, '../../public/assets/lantern');

describe('cohesive 3D plushie sprite atlases and Lantern Kin townsfolk', () => {
  it('registers all twelve cohesive 3D plushie spritesheets, wearable variants, and snowy village trees on disk', () => {
    const assetByKey = new Map(LANTERN_ASSETS.map((a) => [a.key, a]));
    expect(PLUSH_SKINS.map((s) => s.skin)).toEqual([
      'lantern', 'wick', 'glim', 'pipkin', 'nubbin', 'bramble', 'panda', 'ember', 'puff', 'sprout', 'plum', 'pip',
    ]);

    for (const spec of PLUSH_SKINS) {
      expect(isPlushSkin(spec.skin)).toBe(true);
      const entry = assetByKey.get(spec.key);
      expect(entry, spec.key).toBeDefined();
      expect(entry?.frame).toEqual({ frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height });
      expect(existsSync(join(ROOT, spec.file)), spec.file).toBe(true);
    }

    // Wearable full-body model variants (Nubbin mittens/winter, Bramble boots, + Puff/Sprout/Plum/Pip mittens/winter)
    expect(ALL_PLUSH_FILES.length).toBe(PLUSH_SKINS.length + 11);
    for (const file of ALL_PLUSH_FILES) {
      const entry = assetByKey.get(file.key);
      expect(entry, file.key).toBeDefined();
      expect(existsSync(join(ROOT, file.file)), file.file).toBe(true);
    }
    const nubbin = plushSpecFor('nubbin')!;
    expect(plushTextureKey(nubbin, null)).toBe('lantern.plush.nubbin');
    expect(plushTextureKey(nubbin, 'mittens')).toBe('lantern.plush.nubbin.mittens');
    expect(plushTextureKey(nubbin, 'winter')).toBe('lantern.plush.nubbin.winter');
    const bramble = plushSpecFor('bramble')!;
    expect(plushTextureKey(bramble, 'boots')).toBe('lantern.plush.bramble.boots');
    for (const cid of ['puff', 'sprout', 'plum', 'pip'] as const) {
      const spec = plushSpecFor(cid)!;
      expect(plushTextureKey(spec, 'mittens')).toBe(`lantern.plush.${cid}.mittens`);
      expect(plushTextureKey(spec, 'winter')).toBe(`lantern.plush.${cid}.winter`);
    }

    // Lantern Kin & Ember radiate warm glows; non-glowing companions do not
    expect(plushSpecFor('lantern')?.hasLanternGlow).toBe(true);
    expect(plushSpecFor('wick')?.hasLanternGlow).toBe(true);
    expect(plushSpecFor('ember')?.hasLanternGlow).toBe(true);
    expect(plushSpecFor('nubbin')?.hasLanternGlow).toBe(false);
    expect(plushSpecFor('bramble')?.hasLanternGlow).toBe(false);
    expect(plushSpecFor('panda')?.hasLanternGlow).toBe(false);

    for (const tree of VILLAGE_TREE_ASSETS) {
      expect(assetByKey.get(tree.key)?.file).toBe(tree.file);
      expect(existsSync(join(ROOT, tree.file)), tree.file).toBe(true);
    }
  });

  it('gives every plush skin a measured head-crown hat anchor for each of its 8 frames', () => {
    for (const spec of PLUSH_SKINS) {
      expect(spec.hatAnchor, spec.skin).toHaveLength(8);
      for (const a of spec.hatAnchor) {
        // Inside the cell, on the head: well above the feet and below the cell top.
        expect(Math.abs(a.x), spec.skin).toBeLessThan(PLUSH_CELL.width / 2);
        expect(a.y, spec.skin).toBeLessThan(-180);
        expect(a.y, spec.skin).toBeGreaterThan(-PLUSH_CELL.footY);
      }
      expect(plushHatAnchor(spec, PLUSH_FRAME.walkBack)).toBe(spec.hatAnchor[PLUSH_FRAME.walkBack]);
    }
    // No more one fixed height for every head.
    expect(new Set(PLUSH_SKINS.map((s) => s.hatAnchor[0]!.y)).size).toBeGreaterThan(1);
  });

  it('dresses a plush in its worn-gear model when it has one, else the base model', () => {
    const nubbin = plushSpecFor('nubbin')!;
    expect(plushVariantForWorn(nubbin, { hat: true, mittens: true })).toBe('winter');
    expect(plushVariantForWorn(nubbin, { hat: false, mittens: true })).toBe('mittens');
    expect(plushVariantForWorn(nubbin, { hat: true, mittens: false })).toBeNull();
    const bramble = plushSpecFor('bramble')!;
    expect(plushVariantForWorn(bramble, { hat: true, mittens: true })).toBeNull();
  });

  it('places Lantern Kin, Rocket Panda, and Ember across the home map', () => {
    const homeIds = friendsAtHome().map((s) => s.id);
    expect(homeIds).toContain('wick');
    expect(homeIds).toContain('glim');
    expect(homeIds).toContain('pipkin');
    expect(homeIds).toContain('panda');
    expect(homeIds).toContain('ember');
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

    // Seated sled-ride pose: Lantern's own seated frame, legs whole (founder 12-20), no crop and no sink.
    const seated = selectPlushPose({
      spec: lantern, time: 0.5, mode: 'ground', action: 'seat', actionTime: 0.3,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1,
    });
    expect(seated.texture).toBe('seat');
    expect(seated.frame).toBe(0);
    expect(seated.cropBottom).toBeUndefined();
    // PANT-2632 §5 fallback seat (the seat atlas failed to load): the legs are cropped into the sled rather than squashed.
    const fallback = selectPlushPose({
      spec: lantern, time: 0.5, mode: 'ground', action: 'seat', actionTime: 0.3,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1, seatArt: false,
    });
    expect(fallback.offsetY).toBeGreaterThan(5);
    expect(fallback.cropBottom).toBeGreaterThan(0);
  });
});
