/**
 * Tactile rounded bottom-right preview control bar for testing the Hybrid
 * Layered 2.5D ISO + On-Demand 3D Fly-In and Adaptive Quality (`Rich` / `Lite`).
 *
 * Uses soft shadows and rounded storybook pills (previewing our Issue #177 HUD polish).
 * Positioned at the bottom-right corner clear of all gameplay signs, top bar controls,
 * and the bottom-left walker switcher medallion.
 */
import Phaser from 'phaser';
import { GAME_HEIGHT, PATH_LANTERN } from '../../core/layout';
import { Palette } from '../../core/palette';
import type { QualityTier } from '../../core/lantern/quality';

const DEPTH = 46_000;
const PILL_H = 50;
const DEV_W = 136;
const SWOOP_W = 148;
const TIER_W = 116;
const GAP = 12;
const MARGIN_Y = 44;

export interface PreviewBarOptions {
  readonly tier: QualityTier;
  readonly onSwoop: () => void;
  readonly onToggleTier: () => void;
  readonly onToggleDevMode?: () => void;
}

export interface PreviewBarHandle {
  setTier(tier: QualityTier): void;
  setDevMode(active: boolean): void;
  setVisible(visible: boolean): void;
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
): { container: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text; redraw: (fill: number, stroke: number) => void } {
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x1b2b4a, 0.28);
  shadow.fillRoundedRect(-w / 2, -h / 2 + 4, w, h, h / 2);

  const bg = scene.add.graphics();
  const redraw = (fill: number, stroke: number) => {
    bg.clear();
    bg.fillStyle(fill, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.lineStyle(3, stroke, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  };
  redraw(bgColor, borderColor);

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

  return { container, bg, text, redraw };
}

export function addPreviewBar(scene: Phaser.Scene, opts: PreviewBarOptions): PreviewBarHandle {
  const y = GAME_HEIGHT - MARGIN_Y;
  // Left of today's path's lantern (PATH_LANTERN), which owns the bottom right corner.
  const tierX = PATH_LANTERN.x - PATH_LANTERN.width / 2 - GAP - TIER_W / 2;
  const swoopX = tierX - TIER_W / 2 - GAP - SWOOP_W / 2;
  const devX = swoopX - SWOOP_W / 2 - GAP - DEV_W / 2;

  const swoop = makeRoundedPill(
    scene,
    swoopX,
    y,
    SWOOP_W,
    PILL_H,
    0x2d4a7c,
    0xf5cf7a,
    '▶ Replay Intro',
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
    opts.tier === 'rich' ? '✨ Rich' : '⚡ Lite',
    '#2B334E',
    'preview-quality-btn',
  );

  const devBtn = opts.onToggleDevMode
    ? makeRoundedPill(
        scene,
        devX,
        y,
        DEV_W,
        PILL_H,
        0x1d3557,
        0x8ad8ff,
        '🛠 Dev Mode',
        '#EAF4FF',
        'preview-dev-btn',
      )
    : null;

  swoop.container.on(Phaser.Input.Events.POINTER_DOWN, () => opts.onSwoop());
  tierBtn.container.on(Phaser.Input.Events.POINTER_DOWN, () => opts.onToggleTier());
  devBtn?.container.on(Phaser.Input.Events.POINTER_DOWN, () => opts.onToggleDevMode?.());

  const setTier = (tier: QualityTier): void => {
    swoop.text.setText('▶ Replay Intro');
    tierBtn.text.setText(tier === 'rich' ? '✨ Rich' : '⚡ Lite');
  };

  const setDevMode = (active: boolean): void => {
    if (!devBtn) return;
    devBtn.redraw(active ? 0xf5cf7a : 0x1d3557, active ? 0x1b2845 : 0x8ad8ff);
    devBtn.text.setColor(active ? '#1B2845' : '#EAF4FF');
    devBtn.text.setText(active ? '🛠 Editing' : '🛠 Dev Mode');
  };

  const setVisible = (visible: boolean): void => {
    swoop.container.setVisible(visible);
    tierBtn.container.setVisible(visible);
    devBtn?.container.setVisible(visible);
  };

  const destroy = (): void => {
    swoop.container.destroy();
    tierBtn.container.destroy();
    devBtn?.container.destroy();
  };

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  return { setTier, setDevMode, setVisible, destroy };
}
