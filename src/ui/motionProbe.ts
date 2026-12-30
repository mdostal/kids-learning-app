import type Phaser from 'phaser';

/** One running tween, as the reduced-motion browser test sees it. */
export interface RunningTween {
  scene: string;
  /** What it moves: each target's name, or its type when it has none ("Container", "Object" for a counter). */
  targets: string[];
  /** It repeats for ever (a glow, a bob, a sway). */
  forever: boolean;
  /** What it changes ("alpha", "y", ...), and an image's texture, to tell glows from creatures. */
  props: string[];
  texture?: string;
}

/**
 * The tweens running now in every running scene (ui-redo slice 5, AC3). Only
 * the browser tests read it (main.ts sets it on the page under
 * `navigator.webdriver`): with reduced motion or Calm, once the interface
 * settles, nothing on the top bar, the sheets, the pins or the tray may still move.
 */
export function motionProbe(game: Phaser.Game): RunningTween[] {
  const out: RunningTween[] = [];
  for (const scene of game.scene.getScenes(true)) {
    for (const t of scene.tweens.getTweens()) {
      if (!t.isPlaying()) continue;
      const data = (t as unknown as { data?: { repeat?: number; key?: string }[] }).data ?? [];
      const forever = t.loop === -1 || data.some((d) => d.repeat === -1);
      const targets = (t.targets as unknown[]).map((o) => {
        const g = o as { name?: string; type?: string };
        return g.name || g.type || 'Object';
      });
      const first = (t.targets as unknown[])[0] as { texture?: { key?: string } } | undefined;
      out.push({ scene: scene.scene.key, targets, forever, props: [...new Set(data.map((d) => d.key ?? ''))], ...(first?.texture?.key ? { texture: first.texture.key } : {}) });
    }
  }
  return out;
}
