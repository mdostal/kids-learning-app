import Phaser from 'phaser';
import { line } from '../../../content';
import { BigBlocks } from '../../../core/activities/letters/big-blocks';
import { HolidayWords } from '../../../core/activities/letters/holiday-words';
import { type SpinBlock, SpinBlocks, type SpinGame } from '../../../core/activities/letters/spin-blocks';
import type { HolidayWord, Word } from '../../../core/activities/letters/words';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { WORLDS } from '../../../core/worlds';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter, drawWord, wordWidth } from './draw';
import { addPicture, checkMark, meaningLine, nameLine, Points, roundBox, sayThenRun, soundLine, spelledLines, wordLine } from './kit';
import { BLOCK_Y, blockAt, blockSize, PICTURE, PICTURE_BOX, WORD_SIGN } from './layout';
import { notAnAnswer } from '../cueMarks';

/** How long a block may rest on a wrong letter before Nubbin helps. */
const SETTLE_MS = 2200;
/** How long the word shows in Hard's peek level. */
const PEEK_MS = 3500;
const SIGN_K = 0.95;
const BLOCK_K = 1.25;

interface BlockView {
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  letter: Phaser.GameObjects.Graphics;
  x: number;
  size: number;
}

/**
 * Spin the blocks (SP-06): a picture over one spinning letter block per
 * letter. Tap a block to turn it; it locks with a click on the right letter.
 * Every block locked: check mark, a point, and the word is said and spelled.
 * Holiday words (SP-20) is the same game with words from the holiday worlds,
 * on a sign in that world's door color, and Nubbin says what the word means.
 * Bigger words (SP-17) is the same game with 4- and 5-letter words.
 */
export class SpinBlocksView implements ActivityView {
  private readonly game: SpinGame<Word | HolidayWord>;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private blocks: BlockView[] = [];
  private signLetters: Phaser.GameObjects.Graphics | null = null;
  private letterAt: { x: number; y: number }[] = [];
  private settleTimer: Phaser.Time.TimerEvent | null = null;
  private peekTimer: Phaser.Time.TimerEvent | null = null;

  constructor(
    private readonly s: ActivityScene,
    private readonly words: 'spin' | 'holiday' | 'big' = 'spin',
  ) {
    const level = s.level + 1;
    this.game = words === 'holiday' ? new HolidayWords(s.mode, s.rng, level) : words === 'big' ? new BigBlocks(s.mode, s.rng, level) : new SpinBlocks(s.mode, s.rng, level);
    this.points = new Points(s);
    this.showRound();
  }

  intro(): string[] {
    const word = this.game.current?.word.word;
    const intro = this.holiday
      ? line('letters.holiday.intro')
      : this.words === 'big'
        ? line('letters.bigwords.intro')
        : this.game.peek || this.s.mode === 'hard'
          ? line('letters.spin.intro-hard')
          : line('letters.spin.intro');
    const ids = [intro];
    if (this.game.peek) ids.push(line('letters.spin.peek'));
    if (word) ids.push(wordLine(word));
    return ids;
  }

  private get holiday(): boolean {
    return this.words === 'holiday';
  }

  /** Easy blocks only turn forward; with the whole alphabet, the top half turns back. */
  private get twoWay(): boolean {
    return (this.game.current?.blocks[0]?.ring.length ?? 0) > 4;
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.settleTimer?.remove();
    this.peekTimer?.remove();
    const r = this.game.current;
    if (!r) return;
    const word = r.word.word;
    markState('word', word);
    markState('check', 'none');
    markState('ring', r.blocks[0]?.ring.length ?? 0);

    const pic = addPicture(this.s, r.word.picture, PICTURE.x, PICTURE.y, PICTURE_BOX.width, PICTURE_BOX.height);
    const picZone = notAnAnswer(tapZone(this.s, PICTURE.x, PICTURE.y, PICTURE_BOX.width, PICTURE_BOX.height, () => {
      if (this.s.locked) return;
      this.s.pop(pic);
      this.s.say(wordLine(word));
      if (this.game.peek) this.peek();
    }).setName('spin-picture'));
    this.roundObjects.push(pic, picZone);

    // The word on a sign; holiday words use their world's door color.
    const edge = 'world' in r.word ? (WORLDS.find((w) => w.id === (r.word as HolidayWord).world)?.door ?? Palette.ink) : Palette.woodDark;
    const sign = this.s.add.graphics();
    const signW = wordWidth(word, SIGN_K) + 90;
    roundBox(sign, WORD_SIGN.x, WORD_SIGN.y, signW, 150, Palette.white, edge, 30);
    sign.lineStyle(12, edge, 1).strokeRoundedRect(WORD_SIGN.x - signW / 2 - 6, WORD_SIGN.y - 81, signW + 12, 162, 36);
    this.signLetters = this.s.add.graphics();
    this.letterAt = drawWord(this.signLetters, word, WORD_SIGN.x, WORD_SIGN.y, SIGN_K);
    this.roundObjects.push(sign, this.signLetters);
    if (this.game.peek) this.peekTimer = this.s.time.delayedCall(PEEK_MS, () => this.hideWord());

    const n = word.length;
    const size = blockSize(n);
    this.blocks = r.blocks.map((_, i) => {
      const { x } = blockAt(i, n);
      const bg = this.s.add.graphics();
      const letter = this.s.add.graphics();
      const box = this.s.add.container(x, BLOCK_Y, [bg, letter]);
      const view = { box, bg, letter, x, size };
      this.drawBlock(i, view);
      box.setScale(0);
      this.s.tweens.add({
        targets: box,
        scale: 1,
        duration: 260,
        delay: i * 70,
        ease: 'Back.easeOut',
      });
      const zone = tapZone(this.s, x, BLOCK_Y, size, size, (p) => this.tapBlock(i, p.worldY < BLOCK_Y && this.twoWay ? -1 : 1)).setName(`block-${i}`);
      this.roundObjects.push(box, zone);
      return view;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private drawBlock(i: number, v: BlockView, block?: SpinBlock): void {
    const b = block ?? this.game.current?.blocks[i];
    if (!b) return;
    const h = v.size / 2;
    v.bg.clear();
    roundBox(v.bg, 0, 0, v.size, v.size, b.locked ? Palette.grassLight : Palette.sun, b.locked ? Palette.leafDark : Palette.sunDark, 22);
    if (this.twoWay && !b.locked) {
      // Little arrows: up turns back, down turns forward.
      v.bg.fillStyle(Palette.sunDark, 1);
      v.bg.fillTriangle(-12, -h + 20, 12, -h + 20, 0, -h + 8);
      v.bg.fillTriangle(-12, h - 20, 12, h - 20, 0, h - 8);
    }
    v.letter.clear();
    drawLetter(v.letter, b.ring[b.face], 0, 0, BLOCK_K * (v.size / 130));
  }

  private tapBlock(i: number, dir: 1 | -1): void {
    if (this.s.locked) return;
    const v = this.blocks[i];
    // Keep this round's block: locking the last one moves the game on to the next word.
    const block = this.game.current?.blocks[i];
    const { letter, out } = this.game.spin(i, dir);
    if (out.verdict === 'ignored' && this.game.current?.blocks[i]?.locked) return;
    this.s.svc.sound.play(Tones.tap);
    // A quick flip to the next letter.
    this.s.tweens.killTweensOf(v.box);
    v.box.setScale(1);
    const locked = out.verdict === 'right';
    // steady-ok: guarded by hand, the two lines above end the old flip and put the block back at size 1
    this.s.tweens.add({
      targets: v.box,
      scaleY: 0,
      duration: 70,
      yoyo: true,
      onYoyo: () => this.drawBlock(i, v, block),
      // The lock pop starts only once the flip is over: pop() scales from the current
      // size, so starting it mid-flip (a slow frame) could leave the block flat.
      onComplete: () => {
        if (!locked) return;
        v.box.setScale(1);
        this.s.pop(v.box);
      },
    });
    this.settleTimer?.remove();
    this.settleTimer = null;
    if (out.verdict !== 'right') {
      this.settleTimer = this.s.time.delayedCall(SETTLE_MS, () => this.settle(i));
      this.updateTarget();
      return;
    }
    this.s.feedback(out, { say: '', show: () => {} });
    this.points.set(this.game.points);
    if (!out.roundDone) {
      this.s.say(nameLine(letter));
      this.updateTarget();
      return;
    }
    this.wordDone();
  }

  /** The block rested on a wrong letter: its sound; if it stays there, the letter glows on the sign. */
  private settle(i: number): void {
    if (this.s.locked) return;
    const target = this.game.current?.blocks[i]?.target;
    const out = this.game.settle(i);
    if (!target || out.verdict !== 'wrong') return;
    this.s.feedback(out, {
      say: out.hint === 'show' ? line('letters.spin.hint') : soundLine(target),
      show: () => {
        if (this.game.peek) this.peek();
        const at = this.letterAt[i];
        this.s.glow(at.x, at.y, 52);
        this.s.time.delayedCall(2200, () => this.s.say(soundLine(target)));
      },
    }, false, false);
    this.s.shake(this.blocks[i].box);
    // Still stuck after the sound? Wait a little longer, then show the letter on the sign.
    if (out.hint === 'say') this.settleTimer = this.s.time.delayedCall(SETTLE_MS * 2, () => this.settle(i));
  }

  /** Every block locked: check mark, the word said and spelled, then the next word or the star. */
  private wordDone(): void {
    const r = this.game.rounds[this.game.round - 1];
    if (!r) return;
    this.s.locked = true;
    this.peekTimer?.remove();
    this.showWord();
    markState('target', '');
    // On the picture's corner, so the locked blocks stay in view.
    checkMark(this.s, PICTURE.x + 120, PICTURE.y + 70);
    const word = r.word.word;
    const ids = spelledLines(word);
    const meaning = this.holiday ? meaningLine(word) : undefined;
    if (meaning) ids.push(meaning);
    this.s.time.delayedCall(500, () =>
      sayThenRun(this.s, ids, () => {
        if (this.game.done) {
          this.s.finish(this.holiday ? line('letters.holiday.done') : this.words === 'big' ? line('letters.bigwords.done') : line('letters.spin.done'));
          return;
        }
        this.s.locked = false;
        this.showRound();
        const next = this.game.current?.word.word;
        if (next) this.s.hear([wordLine(next)]);
      }),
    );
  }

  /** Hard's last level shows the word only for a moment; tapping the picture shows it again. */
  private peek(): void {
    this.showWord();
    this.peekTimer?.remove();
    this.peekTimer = this.s.time.delayedCall(PEEK_MS, () => this.hideWord());
  }

  private showWord(): void {
    if (!this.signLetters) return;
    this.s.tweens.killTweensOf(this.signLetters);
    this.signLetters.setAlpha(1);
    markState('peek', 'shown');
  }

  private hideWord(): void {
    if (!this.signLetters || this.s.locked) return;
    this.s.tweens.add({ targets: this.signLetters, alpha: 0, duration: 400 });
    markState('peek', 'hidden');
  }

  /** For the e2e tests: the half of the next unlocked block that reaches its letter soonest. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    const i = r.blocks.findIndex((b) => !b.locked);
    if (i < 0) return;
    const b = r.blocks[i];
    const n = b.ring.length;
    const forward = (b.ring.indexOf(b.target) - b.face + n) % n;
    const back = this.twoWay && n - forward < forward;
    const at = blockAt(i, r.blocks.length);
    this.s.setTarget(at.x, at.y + (back ? -30 : 30));
    markState('block', i);
    markState('steps', back ? n - forward : forward);
  }
}
