/**
 * Tactile rounded bottom-right preview control bar for testing the Hybrid
 * Layered 2.5D ISO + On-Demand 3D Fly-In and Adaptive Quality (`Rich` / `Lite`).
 *
 * Uses soft shadows and rounded storybook pills (previewing our Issue #177 HUD polish).
 * Positioned at the bottom-right corner clear of all gameplay signs, top bar controls,
 * and the bottom-left walker switcher medallion.
 */
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Palette } from '../../core/palette';
import type { QualityTier } from '../../core/lantern/quality';

const DEPTH = 46_000;
const PILL_H = 50;
const SWOOP_W = 148;
const TIER_W = 116;
const GAP = 12;
const MARGIN_X = 24;
const MARGIN_Y = 44;

export interface PreviewBarOptions {
  readonly tier: QualityTier;
  readonly onSwoop: () => void;
  readonly onToggleTier: () => void;
}

export interface PreviewBarHandle {
  setTier(tier: QualityTier): void;
  destroy(): void;
}

function makeRoundedPill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor: number,
  borderColor: number,
  label: string,
  textColor: string,
  name: string,
): { container: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text } {
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x1b2b4a, 0.28);
  shadow.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, h / 2);

  const bg = scene.add.graphics();
  const drawBg = (fill: number, stroke: number) => {
    bg.clear();
    bg.fillStyle(fill, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(3, stroke, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  };
  drawBg(bgColor, borderColor);

  const text = scene.add
    .text(0, -1, label, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: textColor,
    })
    .setOrigin(0.5);

  const container = scene.add
    .container(x, y, [shadow, bg, text])
    .setSize(w, h)
    .setScrollFactor(0)
    .setDepth(DEPTH)
    .setName(name)
    .setInteractive({ useHandCursor: true });

  return { container, bg, text };
}

export function addPreviewBar(scene: Phaser.Scene, opts: PreviewBarOptions): PreviewBarHandle {
  const y = GAME_HEIGHT - MARGIN_Y;
  const tierX = GAME_WIDTH - MARGIN_X - TIER_W / 2;
  const swoopX = tierX - TIER_W / 2 - GAP - SWOOP_W / 2;

  const swoop = makeRoundedPill(
    scene,
    swoopX,
    y,
    SWOOP_W,
    PILL_H,
    0x2d4a7c,
    0xf5cf7a,
    opts.tier === 'rich' ? '✨ 3D Swoop' : '✨ Glide In',
    '#FFF9ED',
    'preview-swoop-btn',
  );

  const tierBtn = makeRoundedPill(
    scene,
    tierX,
    y,
    TIER_W,
    PILL_H,
    Palette.cream,
    Palette.ink,
    opts.tier === 'rich' ? 'Rich 2.5D+' : 'Lite 2.5D',
    '#2B334E',
    'preview-quality-btn',
  );

  swoop.container.on(Phaser.Input.Events.POINTER_DOWN, () => opts.onSwoop());
  tierBtn.container.on(Phaser.Input.Events.POINTER_DOWN, () => opts.onToggleTier());

  const setTier = (tier: QualityTier): void => {
    swoop.text.setText(tier === 'rich' ? '✨ 3D Swoop' : '✨ Glide In');
    tierBtn.text.setText(tier === 'rich' ? 'Rich 2.5D+' : 'Lite 2.5D');
  };

  const destroy = (): void => {
    swoop.container.destroy();
    tierBtn.container.destroy();
  };

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  return { setTier, destroy };
}
