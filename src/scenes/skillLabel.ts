import type Phaser from 'phaser';
import { Palette, PaletteHex } from '../core/palette';

/*
 * The big skill label over a place and over each of its games (playtest check
 * C7): "Learning to write", "Counting", "Letter sounds". Bold ink words on a
 * cream tag with an ink rim, so they read on snow, grass and painted rooms
 * alike. The words come from the data: a place's `skill` (core/places.ts) and
 * a game's skill tag (kindSkillLabel, core/skills.ts).
 */

const FONT = '"Baloo 2", "Nunito", "Trebuchet MS", system-ui, sans-serif';

/**
 * Label sizes: a place's (over its signpost or door), a game's (over its sign
 * in a world) and a game's on the home map, where the signs stand closer
 * together, so the words wrap narrower than the gap between two signs.
 */
export const SKILL_LABEL = {
  place: { font: 30, wrap: 280, padX: 18, padY: 6, rim: 4 },
  game: { font: 24, wrap: 190, padX: 14, padY: 4, rim: 3 },
  homeGame: { font: 20, wrap: 104, padX: 6, padY: 3, rim: 3 },
} as const;
export type SkillLabelSize = keyof typeof SKILL_LABEL;

/** Where a label goes: centred on `x`, its bottom edge on `y` when it sits over something, its top edge on `y` when under. */
export interface SkillLabelSpot {
  x: number;
  y: number;
  side: 'over' | 'under';
}

/**
 * Draw a skill label at a spot (SkillLabelSpot). Named `skill-label-<id>`
 * so the tests can find it. It never moves (words that bob are hard to read)
 * and takes no taps, so the thing under it is still what a child taps.
 */
export function addSkillLabel(
  scene: Phaser.Scene,
  spec: SkillLabelSpot & { id: string; text: string; size: SkillLabelSize; depth: number },
): Phaser.GameObjects.Container {
  const S = SKILL_LABEL[spec.size];
  const words = scene.add
    .text(0, 0, spec.text, {
      fontFamily: FONT,
      fontSize: `${S.font}px`,
      fontStyle: 'bold',
      color: PaletteHex.ink,
      align: 'center',
      wordWrap: { width: S.wrap, useAdvancedWrap: true },
    })
    .setOrigin(0.5);
  const w = words.width + S.padX * 2;
  const h = words.height + S.padY * 2;
  const tag = scene.add.graphics();
  tag.fillStyle(0x000000, 0.18).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, Math.min(18, h / 2));
  tag.fillStyle(Palette.cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(18, h / 2));
  tag.lineStyle(S.rim, Palette.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, Math.min(18, h / 2));
  const label = scene.add.container(0, 0, [tag, words]).setDepth(spec.depth).setSize(w, h).setName(`skill-label-${spec.id}`);
  return moveSkillLabel(label, spec);
}

/** Move a drawn label to another spot. */
export function moveSkillLabel(label: Phaser.GameObjects.Container, at: SkillLabelSpot): Phaser.GameObjects.Container {
  return label.setPosition(at.x, at.side === 'over' ? at.y - label.height / 2 : at.y + label.height / 2);
}

/** The box a label covers. */
export function skillLabelBox(label: Phaser.GameObjects.Container): { x: number; y: number; width: number; height: number } {
  return { x: label.x - label.width / 2, y: label.y - label.height / 2, width: label.width, height: label.height };
}

/** Labels sit over the map and the world (houses, trees, the guide) and under the snow, the top bar and the name card. */
export const SKILL_LABEL_DEPTH = 30_000;

/** The labels a screen shows, for the tests: `id=words` joined by `|` (e.g. `letters=Letters and reading|...`). */
export function labelList(labels: readonly { id: string; text: string }[]): string {
  return labels.map((l) => `${l.id}=${l.text}`).join('|') || 'none';
}
