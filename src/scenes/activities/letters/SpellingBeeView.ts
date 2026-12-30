import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { beeSentenceLineId as beeId, SpellingBee } from '../../../core/activities/letters/spelling-bee';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawLetter } from './draw';
import { anyWordLine, checkMark, nameLine, Points, roundBox, sayThenRun, spelledLines } from './kit';
import { BEE_KEY, BEE_SPOT, beeBlankAt, beeKeyAt } from './layout';
import { notAnAnswer } from '../cueMarks';

// Every bee word's sentence is spoken (the lines test reads this prefix).
const BEE_LINES = new Set(lineGroup('letters.bee.say.'));
function beeSentenceLineId(word: string): string {
  const id = beeId(word);
  if (!BEE_LINES.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

/**
 * Spelling bee (SP-18): the bee says a word and a sentence that uses it; the
 * child taps its letters in order on the letter board. Each right letter is
 * written into the word's blanks; a wrong key gets the word said again, then
 * the right key glows. Tap the bee to hear the word again.
 */
export class SpellingBeeView implements ActivityView {
  private readonly game: SpellingBee;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private blanks: Phaser.GameObjects.Graphics | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new SpellingBee(s.mode, s.rng, s.level + 1);
    // The word to spell is only said: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    const bee = s.add.image(BEE_SPOT.x, BEE_SPOT.y, Tex.BeeBadge).setScale(1.4).setName('bee');
    notAnAnswer(bee).setInteractive({ useHandCursor: true });
    bee.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (this.s.locked) return;
      this.s.pop(bee);
      this.s.sayChain(this.ask());
    });
    s.tweens.add({ targets: bee, y: BEE_SPOT.y - 10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.bee.intro'), ...this.ask()];
  }

  /** The word, its sentence, and the word again. */
  private ask(): string[] {
    const r = this.game.current;
    return r ? [anyWordLine(r.word), beeSentenceLineId(r.word), anyWordLine(r.word)] : [];
  }

  private keyAt(letter: string): { x: number; y: number } | undefined {
    const r = this.game.current;
    if (!r) return undefined;
    for (let row = 0; row < r.board.length; row++) {
      const i = r.board[row].indexOf(letter);
      if (i >= 0) return beeKeyAt(i, r.board[row].length, row, r.board.length);
    }
    return undefined;
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('word', r.word);
    this.blanks = this.s.add.graphics();
    this.roundObjects.push(this.blanks);
    this.drawBlanks();
    r.board.forEach((keys, row) =>
      keys.forEach((letter, i) => {
        const at = beeKeyAt(i, keys.length, row, r.board.length);
        const g = this.s.add.graphics();
        roundBox(g, 0, 0, BEE_KEY, BEE_KEY, Palette.cream, Palette.wood, 18);
        drawLetter(g, letter, 0, 0, 0.8);
        const key = this.s.add.container(at.x, at.y, [g]).setSize(BEE_KEY, BEE_KEY).setName(`key-${letter}`);
        key.setInteractive({ useHandCursor: true });
        key.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.tap(letter, key));
        this.roundObjects.push(key);
      }),
    );
    this.points.set(this.game.points);
    this.updateTarget();
  }

  /** The word's blanks, with the letters spelled so far written in. */
  private drawBlanks(): void {
    const r = this.game.current;
    const g = this.blanks;
    if (!r || !g) return;
    g.clear();
    const n = r.word.length;
    for (let i = 0; i < n; i++) {
      const at = beeBlankAt(i, n);
      g.lineStyle(8, Palette.wood, 1).lineBetween(at.x - 40, at.y + 50, at.x + 40, at.y + 50);
      if (i < r.typed) drawLetter(g, r.word[i], at.x, at.y, 1.0);
    }
  }

  private updateTarget(): void {
    const due = this.game.due;
    const at = due ? this.keyAt(due) : undefined;
    if (at) this.s.setTarget(at.x, at.y);
    else this.s.clearTarget();
  }

  private tap(letter: string, key: Phaser.GameObjects.Container): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const word = r.word;
    const out = this.game.tap(letter);
    this.s.feedback(out, {
      say: [line('letters.bee.again'), anyWordLine(word)],
      show: () => {
        const due = this.game.due;
        const at = due ? this.keyAt(due) : undefined;
        if (at) this.s.glow(at.x, at.y, BEE_KEY / 2 + 14);
      },
    });
    if (out.verdict === 'wrong') return this.s.shake(key);
    if (out.verdict !== 'right') return;
    this.s.pop(key);
    this.points.set(this.game.points);
    this.drawBlanks();
    if (!out.roundDone) {
      this.s.sayChain([nameLine(letter)]);
      return this.updateTarget();
    }
    this.s.locked = true;
    this.s.clearTarget();
    const mid = beeBlankAt((word.length - 1) / 2, word.length);
    checkMark(this.s, mid.x, mid.y);
    sayThenRun(this.s, spelledLines(word), () => {
      if (out.done) return this.s.finish(line('letters.bee.done'));
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.ask());
      });
    });
  }
}
