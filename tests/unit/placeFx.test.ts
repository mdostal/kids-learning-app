import type Phaser from 'phaser';
import { expect, it, vi } from 'vitest';
import { CLOUD_PRINT_TIERS } from '../../src/core/lantern/cloudPrints';
import { PlaceFx } from '../../src/scenes/lantern/placeFx';

vi.mock('../../src/services', () => ({ markState: vi.fn() }));

it.each(['rich', 'lite'] as const)('reuses the %s print pool without new images or tweens', (tier) => {
  const { pool, fadeMs } = CLOUD_PRINT_TIERS[tier];
  const image = vi.fn(() => ({
    setVisible: vi.fn().mockReturnThis(),
    setDepth: vi.fn().mockReturnThis(),
    setName: vi.fn().mockReturnThis(),
    setAlpha: vi.fn().mockReturnThis(),
    setScale: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
    setRotation: vi.fn().mockReturnThis(),
  }));
  const scene = { textures: { exists: () => true }, add: { image }, tweens: { add: vi.fn() } };
  const fx = new PlaceFx(scene as unknown as Phaser.Scene, tier);
  const first = image.mock.results[0].value;
  fx.landing(1, 2, 1);
  expect(first.setScale).toHaveBeenLastCalledWith(1.8);
  fx.tick(fadeMs / 2);
  expect(first.setScale).toHaveBeenLastCalledWith(expect.closeTo(1.8 * (1 + 0.3 * Math.SQRT1_2)));
  fx.tick(fadeMs / 2);
  expect(first.setVisible).toHaveBeenLastCalledWith(false);
  for (let i = 1; i <= pool * 3; i++) {
    fx.print(i, 2, 1, 0, 1);
    fx.tick(160);
  }
  expect(first.setPosition).toHaveBeenLastCalledWith(pool * 3, 2);
  expect(image).toHaveBeenCalledTimes(pool);
  expect(scene.tweens.add).never.toHaveBeenCalled();
});
