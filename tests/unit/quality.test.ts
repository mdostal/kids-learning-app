import { describe, expect, it } from 'vitest';
import {
  parseQualityPreference,
  qualityProfile,
  readQualityPreference,
  resolveQualityTier,
} from '../../src/core/lantern/quality';

describe('adaptive quality tier for hybrid 2.5D + on-demand 3D', () => {
  it('parses valid preferences and ignores unknown strings', () => {
    expect(parseQualityPreference('auto')).toBe('auto');
    expect(parseQualityPreference('lite')).toBe('lite');
    expect(parseQualityPreference('rich')).toBe('rich');
    expect(parseQualityPreference('ultra')).toBeNull();
    expect(parseQualityPreference(null)).toBeNull();
  });

  it('prefers explicit URL query overrides over auto defaults', () => {
    expect(readQualityPreference('?quality=lite')).toBe('lite');
    expect(readQualityPreference('?look=lantern&quality=rich')).toBe('rich');
    expect(readQualityPreference('?look=lantern')).toBe('auto');
  });

  it('resolves auto mode to lite on low-RAM, low-core, reduced-motion, or non-WebGL devices', () => {
    expect(resolveQualityTier('auto', { deviceMemory: 8, hardwareConcurrency: 8, hasWebGL: true })).toBe('rich');
    expect(resolveQualityTier('auto', { deviceMemory: 2, hardwareConcurrency: 4, hasWebGL: true })).toBe('lite');
    expect(resolveQualityTier('auto', { deviceMemory: 8, hardwareConcurrency: 2, hasWebGL: true })).toBe('lite');
    expect(resolveQualityTier('auto', { deviceMemory: 8, hardwareConcurrency: 8, hasWebGL: false })).toBe('lite');
    expect(resolveQualityTier('auto', { deviceMemory: 8, hardwareConcurrency: 8, hasWebGL: true, reducedMotion: true })).toBe('lite');
  });

  it('honors explicit user overrides regardless of device facts', () => {
    expect(resolveQualityTier('rich', { deviceMemory: 2, hasWebGL: false })).toBe('rich');
    expect(resolveQualityTier('lite', { deviceMemory: 16, hardwareConcurrency: 12, hasWebGL: true })).toBe('lite');
  });

  it('exposes clean feature flags for rich vs lite profiles', () => {
    const rich = qualityProfile('rich');
    const lite = qualityProfile('lite');
    expect(rich).toEqual({
      tier: 'rich',
      largeTiles: true,
      foregroundTrees: true,
      warmLightPools: true,
      cinematic3d: true,
      snowScale: 1,
      twilightFx: 'full',
    });
    expect(lite).toEqual({
      tier: 'lite',
      largeTiles: false,
      foregroundTrees: false,
      warmLightPools: false,
      cinematic3d: false,
      snowScale: 0.35,
      twilightFx: 'flat',
    });
  });
});
