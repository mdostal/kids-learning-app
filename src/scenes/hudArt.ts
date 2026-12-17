import type Phaser from 'phaser';

/**
 * The top bar's own textures (PANT-2661, #177): the sculpted wool-felt set,
 * painted and cut by tools/ui/hud. They are drawn at `HUD_SIZE` and loaded at
 * twice that, so the bigger buttons stay sharp on a tablet. They are kept apart
 * from `Tex.Book`, `Tex.Star` and the rest, which other scenes show at their own
 * sizes in the flat look, and out of textures.ts, which holds only the flat look.
 */
export const HudTex = {
  Book: 'hud-book',
  Map: 'hud-map',
  Star: 'hud-star',
  GrownUp: 'hud-grownup',
  Speaker: 'hud-speaker',
  SpeakerOff: 'hud-speaker-off',
} as const;

/** Where the felt HUD PNGs sit, under public/ (relative, like `LANTERN_ASSET_ROOT`). */
export const HUD_ART_ROOT = 'assets/ui/hud/';

/** HUD texture key -> file under `HUD_ART_ROOT` and its size in pixels (2x the display size). */
export const HUD_ART: Record<string, { file: string; width: number; height: number }> = {
  [HudTex.Book]: { file: 'book.png', width: 224, height: 224 },
  [HudTex.Map]: { file: 'map.png', width: 224, height: 224 },
  [HudTex.Star]: { file: 'star.png', width: 144, height: 144 },
  [HudTex.GrownUp]: { file: 'grownup.png', width: 128, height: 128 },
  [HudTex.Speaker]: { file: 'speaker.png', width: 224, height: 224 },
  [HudTex.SpeakerOff]: { file: 'speaker-off.png', width: 224, height: 224 },
};

/** Queue the top bar's felt art for loading (call from a scene's preload, beside `loadArt`). */
export function loadHudArt(scene: Phaser.Scene): void {
  for (const [key, a] of Object.entries(HUD_ART)) scene.load.image(key, HUD_ART_ROOT + a.file);
}
