import Phaser from 'phaser';
import { lineGroup } from '../../../content';
import type { AnswerLook } from '../../../core/activities/numbers/levels';
import { Palette } from '../../../core/palette';
import type { ActivityScene } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { roundBox } from '../letters/kit';
import { CHOICE, choiceAt, type Pt } from './layout';

/*
 * What the Counting Cove views share: spoken number words, dot pictures of a
 * number, the row of number buttons, and the calm setting.
 */

// Every number word is spoken (the lines test reads this prefix).
const NUMBERS = new Set(lineGroup('numbers.'));

/** "Seven." */
export function numberLine(n: number): string {
  const id = `numbers.${n}`;
  if (!NUMBERS.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/numbers.json)`);
  return id;
}

/** Calm (grown-ups' setting): fewer moving things. Hops and flights happen at once instead of animating. */
export function isCalm(s: ActivityScene): boolean {
  return s.svc.progress.child.calm;
}

/** n dots in rows of five, centred on (x, y): the picture of a number band A reads before numerals. */
export function drawDots(g: Phaser.GameObjects.Graphics, n: number, x: number, y: number, r: number, color: number = Palette.coral): void {
  const perRow = 5;
  const rows = Math.ceil(n / perRow);
  const gap = r * 2.6;
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / perRow);
    const inRow = row === rows - 1 ? n - row * perRow : perRow;
    const cx = x + ((k % perRow) - (inRow - 1) / 2) * gap;
    const cy = y + (row - (rows - 1) / 2) * gap;
    g.fillStyle(color, 1).fillCircle(cx, cy, r);
    g.lineStyle(3, Palette.ink, 1).strokeCircle(cx, cy, r);
  }
}

/** A number drawn the way a level shows it: dots only, a numeral over small dots, or the numeral alone. */
export function drawNumber(s: ActivityScene, n: number, look: AnswerLook, w: number, h: number): Phaser.GameObjects.GameObject[] {
  const g = s.add.graphics();
  const parts: Phaser.GameObjects.GameObject[] = [g];
  if (look === 'dots') {
    drawDots(g, n, 0, 0, Math.min(14, (w - 30) / 13));
    return parts;
  }
  if (look === 'both') {
    parts.push(s.add.text(0, -h * 0.17, String(n), numberStyle(Math.round(h * 0.46))).setOrigin(0.5));
    drawDots(g, n, 0, h * (n > 5 ? 0.24 : 0.3), Math.min(6, (w - 20) / 15));
    return parts;
  }
  parts.push(s.add.text(0, 0, String(n), numberStyle(Math.round(h * 0.6))).setOrigin(0.5));
  return parts;
}

export interface ChoiceRow {
  objects: Phaser.GameObjects.GameObject[];
  /** Where number k's button is. */
  at(k: number): Pt;
  /** Number k's button (for a wiggle or a pop). */
  button(k: number): Phaser.GameObjects.Container;
}

/** A row of number buttons along the bottom; tapping one calls `onTap` with its number. */
export function choiceRow(s: ActivityScene, choices: readonly number[], look: AnswerLook, onTap: (k: number) => void, y?: number): ChoiceRow {
  const objects: Phaser.GameObjects.GameObject[] = [];
  const spots = new Map<number, Pt>();
  const buttons = new Map<number, Phaser.GameObjects.Container>();
  choices.forEach((k, i) => {
    const at = choiceAt(i, choices.length, y);
    spots.set(k, at);
    const g = s.add.graphics();
    roundBox(g, 0, 0, CHOICE.width, CHOICE.height, Palette.white, Palette.blue, 26);
    const box = s.add.container(at.x, at.y, [g, ...drawNumber(s, k, look, CHOICE.width, CHOICE.height)]).setName(`choice-${k}`);
    buttons.set(k, box);
    const zone = tapZone(s, at.x, at.y, CHOICE.width, CHOICE.height, () => onTap(k)).setName(`choice-zone-${k}`);
    objects.push(box, zone);
  });
  return {
    objects,
    at: (k) => spots.get(k) ?? { x: 0, y: 0 },
    button: (k) => buttons.get(k)!,
  };
}
