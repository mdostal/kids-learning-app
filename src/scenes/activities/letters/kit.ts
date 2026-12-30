import { guideScale } from '../../lantern/guidePortrait';
import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { phonemeId } from '../../../core/activities/letters/phonics';
import { sightLineId } from '../../../core/activities/letters/sight';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { artSize, Tex } from '../../textures';
import type { ActivityScene } from '../ActivityScene';
import { numberStyle } from '../common';
import { POINTS } from './layout';

/*
 * What the Letter Garden views share: the spoken letters and words, the points
 * counter, the check mark for a finished word, and word pictures.
 */

// Every letter name, letter sound and word is spoken (the lines test reads these prefixes).
const NAMES = new Set(lineGroup('letters.name.'));
const SOUNDS = new Set(lineGroup('letters.sound.'));
const WORDS = new Set(lineGroup('words.'));
const PHONEMES = new Set(lineGroup('letters.phoneme.'));
const BEATS = new Set(lineGroup('letters.clap.beats.'));

function known(set: Set<string>, id: string): string {
  if (!set.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

/** "B." */
export const nameLine = (letter: string): string => known(NAMES, `letters.name.${letter.toLowerCase()}`);
/** "B, like ball." */
export const soundLine = (letter: string): string => known(SOUNDS, `letters.sound.${letter.toLowerCase()}`);
/** "Cat." */
export const wordLine = (word: string): string => known(WORDS, `words.${word}`);
/** Any word, spoken: its own line (words.<word>) or, failing that, its sight word line. */
export const anyWordLine = (word: string): string => (WORDS.has(`words.${word}`) ? `words.${word}` : sightLine(word));
/** A sight word, spoken: "Said." (words.sight.<word>). */
export const sightLine = (word: string): string => known(WORDS, sightLineId(word));
/** A letter's sound on its own: "Mmm." (TTS until the recorded sounds land, docs/decisions.md). */
export const phonemeLine = (letter: string): string => known(PHONEMES, phonemeId(letter));
/** A word said in beats: "Ba... na... na." */
export const beatsLine = (word: string): string => known(BEATS, `letters.clap.beats.${word}`);
/** What a holiday word means, if it has a line. */
export const meaningLine = (word: string): string | undefined => (WORDS.has(`words.meaning.${word}`) ? `words.meaning.${word}` : undefined);

/** The word said, spelled letter by letter, and said again: "You spelled it! Cat. C. A. T. Cat." */
export function spelledLines(word: string): string[] {
  return [line('letters.spin.spelled'), anyWordLine(word), ...word.split('').map(nameLine), anyWordLine(word)];
}

/**
 * Say lines, then run `next` once: when the lines end, or after a generous
 * guess if a newer line cut them off (so a round never gets stuck).
 */
export function sayThenRun(s: ActivityScene, ids: string[], next: () => void): void {
  let ran = false;
  const run = () => {
    if (ran) return;
    ran = true;
    timer.remove();
    next();
  };
  const timer = s.time.delayedCall(2500 + ids.length * 1200, run);
  s.sayChain(ids, run);
}

/**
 * Ask a round's question (the game's taps wait until it has been said: ActivityScene.hear), then run
 * `next` once: when the lines end, or after a generous guess if a newer line cut them off.
 */
export function hearThenRun(s: ActivityScene, ids: string[], next: () => void): void {
  let ran = false;
  const run = () => {
    if (ran) return;
    ran = true;
    timer.remove();
    next();
  };
  const timer = s.time.delayedCall(2500 + ids.length * 1200, run);
  s.hear(ids, run);
}

/** The points counter: a star and a number in the top bar. One point per right letter or word. */
export class Points {
  private readonly text: Phaser.GameObjects.Text;
  private readonly star: Phaser.GameObjects.Image;

  constructor(private readonly s: ActivityScene) {
    this.star = s.add.image(POINTS.x, POINTS.y, Tex.Star).setScale(0.45);
    this.text = s.add.text(POINTS.x + 34, POINTS.y, '0', numberStyle(48)).setOrigin(0, 0.5).setName('points');
    markState('points', 0);
  }

  set(points: number): void {
    if (this.text.text === String(points)) return;
    this.text.setText(String(points));
    markState('points', points);
    this.s.pop(this.star);
    this.s.pop(this.text);
  }
}

/** A big green check mark that pops in over (x, y), then fades. */
export function checkMark(s: ActivityScene, x: number, y: number): void {
  const g = s.add.graphics({ x, y }).setDepth(60);
  const pts = [
    { x: -60, y: 0 },
    { x: -18, y: 44 },
    { x: 66, y: -50 },
  ];
  g.lineStyle(44, Palette.white, 1).strokePoints(pts);
  g.fillStyle(Palette.white, 1);
  pts.forEach((p) => g.fillCircle(p.x, p.y, 22));
  g.lineStyle(28, Palette.leafDark, 1).strokePoints(pts);
  g.fillStyle(Palette.leafDark, 1);
  pts.forEach((p) => g.fillCircle(p.x, p.y, 14));
  g.setScale(0);
  markState('check', 'shown');
  s.tweens.add({ targets: g, scale: 1.4, duration: 260, ease: 'Back.easeOut' });
  s.tweens.add({ targets: g, alpha: 0, delay: 1400, duration: 300, onComplete: () => g.destroy() });
}

/** A word's picture, fitted into a box. */
export function addPicture(s: ActivityScene, key: string, x: number, y: number, w: number, h: number): Phaser.GameObjects.Image {
  const size = artSize(key);
  // The guide's picture is drawn larger than its art size in the painted look (guidePortrait.ts).
  const res = key === Tex.Guide ? guideScale(s) : 1;
  return s.add.image(x, y, key).setScale(Math.min(w / size.width, h / size.height) * res);
}

/** A card, sign or block: a rounded box with an outline. */
export function roundBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, edge: number = Palette.ink, r = 24): void {
  g.fillStyle(fill, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
  g.lineStyle(6, edge, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
}
