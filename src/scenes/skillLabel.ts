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
  place: { font: 20, wrap: 170, padX: 11, padY: 4, rim: 2.5 },
  game: { font: 18, wrap: 150, padX: 10, padY: 3, rim: 2 },
  homeGame: { font: 16, wrap: 98, padX: 6, padY: 2, rim: 2 },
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
 * so the tests can find it. It never moves (words that bob are hard to read).
 * It takes no taps of its own: a world passes a tap on a game's label to the
 * game's sign (WorldScene.addSkillLabel).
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
  const r = Math.min(14, h / 2);
  tag.fillStyle(0x000000, 0.14).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
  // Solid, never see-through (ui-redo slice 1: the washed-out tags on snow were hard to read in glare).
  tag.fillStyle(Palette.cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  tag.lineStyle(S.rim, Palette.wood, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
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

/** A rectangle by its edges. */
export interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * How far to shift a label's box so it lies inside `safe` (ui-redo slice 1:
 * labels were cut off at the top of the screen, under the top bar, and ran
 * off the right edge). A box wider or taller than `safe` keeps its left or
 * top edge in. Returns {dx: 0, dy: 0} when it already fits.
 */
export function keepInView(box: { x: number; y: number; width: number; height: number }, safe: Edges): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  if (box.x + box.width > safe.right) dx = safe.right - (box.x + box.width);
  if (box.x + dx < safe.left) dx = safe.left - box.x;
  if (box.y + box.height > safe.bottom) dy = safe.bottom - (box.y + box.height);
  if (box.y + dy < safe.top) dy = safe.top - box.y;
  return { dx, dy };
}

/**
 * Keep a drawn label inside `safe` (world coordinates) without moving the
 * label itself: its tag and words shift inside it, so the label's own spot
 * (which Dev Mode drags and spreadLabels moves) is never changed.
 */
export function nudgeSkillLabel(label: Phaser.GameObjects.Container, safe: Edges): void {
  const { dx, dy } = keepInView(skillLabelBox(label), safe);
  for (const part of label.list as unknown as Phaser.GameObjects.Components.Transform[]) part.setPosition(dx, dy);
}

/** A label's box for spreadLabels: `fixed` ones stay where they are (a game's label belongs under its own sign). */
export interface LabelBox {
  x: number;
  y: number;
  width: number;
  height: number;
  fixed?: boolean;
}

const boxesTouch = (a: LabelBox, b: LabelBox, gap: number): boolean =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** How many pairs of labels touch (closer than `gap`). */
export function labelOverlaps(boxes: readonly LabelBox[], gap = 0): number {
  let n = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (boxesTouch(boxes[i]!, boxes[j]!, gap)) n++;
  return n;
}

/**
 * Move labels up or down so that no two touch (playtest 2026-12-11: "Learning to write" sat on top of
 * the next signpost's label). Returns how far each box moves down (negative: up). Of two touching
 * labels the upper one goes up, unless it is fixed: then the other goes down. Two fixed labels are left.
 */
export function spreadLabels(boxes: readonly LabelBox[], gap = 8): number[] {
  const b = boxes.map((o) => ({ ...o }));
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < b.length; i++) {
      for (let j = i + 1; j < b.length; j++) {
        const [up, down] = b[i]!.y + b[i]!.height / 2 <= b[j]!.y + b[j]!.height / 2 ? [b[i]!, b[j]!] : [b[j]!, b[i]!];
        if (!boxesTouch(up, down, gap) || (up.fixed && down.fixed)) continue;
        const by = up.y + up.height + gap - down.y;
        if (!up.fixed) up.y -= by;
        else down.y += by;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return b.map((o, i) => o.y - boxes[i]!.y);
}

/** Labels sit over the map and the world (houses, trees, the guide) and under the snow, the top bar and the name card. */
export const SKILL_LABEL_DEPTH = 30_000;

/** The labels a screen shows, for the tests: `id=words` joined by `|` (e.g. `letters=Letters and reading|...`). */
export function labelList(labels: readonly { id: string; text: string }[]): string {
  return labels.map((l) => `${l.id}=${l.text}`).join('|') || 'none';
}
