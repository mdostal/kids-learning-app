import type Phaser from 'phaser';

const HEART_COLORS = [0xff6b8b, 0xff8fa3, 0xff5c7c, 0xffb3c1];

/**
 * Soft painted hearts that pop up around `at` and float skyward, then fade
 * (the mitten hand-off's payoff, shared with errands since PANT-2651). Pass 3
 * in calm mode, 6 otherwise.
 */
export function heartBurst(scene: Phaser.Scene, at: { x: number; y: number }, count: number, depth: number, colors = HEART_COLORS): void {
  for (let i = 0; i < count; i++) {
    const hx = at.x + (i - (count - 1) / 2) * 24 + (Math.random() - 0.5) * 12;
    const hy = at.y + (Math.random() - 0.5) * 16;
    const heart = scene.add
      .text(hx, hy, '♥', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: `${24 + (i % 3) * 6}px`,
        color: `#${colors[i % colors.length]!.toString(16).padStart(6, '0')}`,
        stroke: '#fffaf2',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScale(0.3)
      .setAlpha(0)
      .setDepth(depth);
    scene.tweens.chain({
      targets: heart,
      tweens: [
        { alpha: 1, scale: 1.12, y: hy - 26, delay: 140 + i * 110, duration: 280, ease: 'Back.easeOut' },
        {
          x: hx + (i % 2 === 0 ? 18 : -18),
          y: hy - 115 - (i % 3) * 18,
          scale: 0.78,
          alpha: 0,
          duration: 950,
          ease: 'Sine.easeOut',
        },
      ],
      onComplete: () => heart.destroy(),
    });
  }
}
