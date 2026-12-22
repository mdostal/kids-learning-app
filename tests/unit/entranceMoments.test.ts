import { describe, expect, it } from 'vitest';
import {
  DOOR_THRESHOLD_ATLAS,
  DOOR_THRESHOLD_CELL,
  DOOR_THRESHOLD_FILE,
  ENTRANCE_MOMENT_MAX_MS,
  ENTRANCE_PARTICLE_POOL,
  ENTRANCE_REDUCED_MS,
  ENTRANCE_SPECS,
  entranceFor,
  entranceFrame,
  newEntranceFrame,
  planEntranceMoment,
  type EntranceId,
  type EntranceVariant,
} from '../../src/core/lantern/entranceMoments';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';

const ALL_IDS: readonly EntranceId[] = [
  'letters',
  'house',
  'writing',
  'numbers',
  'calm',
  'woods',
  'christmas',
  'hanukkah',
  'kwanzaa',
];

const VARIANTS: readonly EntranceVariant[] = ['rich', 'lite', 'reduced'];

describe('entrance moments (PANT-2818)', () => {
  it('registers the 3x3 doorway threshold atlas in LANTERN_ASSETS', () => {
    const asset = LANTERN_ASSETS.find((a) => a.key === DOOR_THRESHOLD_ATLAS);
    expect(asset).toBeDefined();
    expect(asset?.file).toBe(DOOR_THRESHOLD_FILE);
    expect(asset?.frame).toEqual({ frameWidth: DOOR_THRESHOLD_CELL, frameHeight: DOOR_THRESHOLD_CELL });
  });

  it('gives all 9 core hubs unique frames 0..8', () => {
    const frames = new Set(ALL_IDS.map((id) => ENTRANCE_SPECS[id].frame));
    expect(frames.size).toBe(9);
    for (let i = 0; i < 9; i++) {
      expect(frames.has(i)).toBe(true);
    }
  });

  it('maps painted place ids to their owning doorway hub', () => {
    expect(entranceFor('reading-cabin').id).toBe('letters');
    expect(entranceFor('dress-up-house').id).toBe('house');
    expect(entranceFor('big-letters-cabin').id).toBe('writing');
    expect(entranceFor('tide-pools-hut').id).toBe('numbers');
    expect(entranceFor('cloud-meadow-sky').id).toBe('calm');
    expect(entranceFor('leafy-trail').id).toBe('woods');
    expect(entranceFor('christmas-living-room').id).toBe('christmas');
    expect(entranceFor('hanukkah-dining-room').id).toBe('hanukkah');
    expect(entranceFor('kwanzaa-family-room').id).toBe('kwanzaa');
    expect(entranceFor(undefined).id).toBe('christmas');
  });

  it.each(ALL_IDS)('%s runs within 850 ms across Rich, Lite, and Reduced tiers', (id) => {
    expect(ENTRANCE_SPECS[id].durationMs).toBeLessThanOrEqual(ENTRANCE_MOMENT_MAX_MS);
    for (const variant of VARIANTS) {
      const plan = planEntranceMoment(id, variant);
      expect(plan.durationMs).toBeLessThanOrEqual(ENTRANCE_MOMENT_MAX_MS);
      expect(plan.particles).toBeLessThanOrEqual(ENTRANCE_PARTICLE_POOL);

      const start = entranceFrame(plan, 0);
      expect(start.veilAlpha).toBe(0);

      const end = entranceFrame(plan, plan.durationMs);
      expect(end.veilAlpha).toBeCloseTo(1, 5);
    }
  });

  it('uses half particles on Lite and zero particles / static scale on Reduced', () => {
    for (const id of ALL_IDS) {
      const rich = planEntranceMoment(id, 'rich');
      const lite = planEntranceMoment(id, 'lite');
      const reduced = planEntranceMoment(id, 'reduced');

      expect(lite.particles).toBe(Math.ceil(rich.particles / 2));
      expect(reduced.durationMs).toBe(ENTRANCE_REDUCED_MS);
      expect(reduced.particles).toBe(0);

      const frame = newEntranceFrame();
      for (let t = 0; t <= reduced.durationMs; t += 20) {
        entranceFrame(reduced, t, frame);
        expect(frame.doorScale).toBe(1);
        expect(frame.particles.every((p) => !p.visible)).toBe(true);
      }
    }
  });

  it('is deterministic and reuses the provided frame buffer', () => {
    const plan = planEntranceMoment('cloud-meadow-sky', 'rich');
    const buf = newEntranceFrame();
    const out = entranceFrame(plan, 320, buf);
    expect(out).toBe(buf);
    expect(entranceFrame(plan, 320)).toEqual(out);
    expect(out.doorAlpha).toBeGreaterThan(0.9);
    expect(out.doorScale).toBeGreaterThan(1);
  });
});
