import Phaser from 'phaser';
import { line } from '../../../content';
import { familyPicture, WordFamily } from '../../../core/activities/letters/word-family';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { addPicture, Points, roundBox, sayThenRun, soundLine, wordLine } from './kit';
import { FAMILY_BLOCK, FAMILY_PICTURE, FAMILY_PICTURE_BOX, FAMILY_TREE, FAMILY_TREE_SIZE, familyBlockAt, FRUIT, FRUIT_R } from './layout';
import { notAnAnswer } from '../cueMarks';

/** How long the block may rest on another word before Nubbin helps. */
const SETTLE_MS = 2200;
const BLOCK_K = 1.3;

/**
 * Word families (SP-11): the word tree on the left, a word in blocks on the
 * right. Nubbin says a new word in the same family; the child taps the one
 * block that may change until the blocks spell it. Each word grows a fruit.
 * Resting on a non-word gets a soft "hmm"; resting on another real word gets
 * that word said. Either way the hint ladder climbs: the letter's sound, then
 * the block glows.
 */
export class WordFamilyView implements ActivityView {
  private readonly game: WordFamily;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private spinBox: Phaser.GameObjects.Container | null = null;
  private spinLetter: Phaser.GameObjects.Graphics | null = null;
  private settleTimer: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new WordFamily(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.add.image(FAMILY_TREE.x, FAMILY_TREE.y, Tex.BigWordTree).setDisplaySize(FAMILY_TREE_SIZE, FAMILY_TREE_SIZE);
    this.showRound();
  }

  intro(): string[] {
    const intro = this.game.config.change === 'any' ? line('letters.family.intro-change') : line('letters.family.intro');
    const target = this.game.current?.target;
    return target ? [intro, line('letters.family.make'), wordLine(target)] : [intro];
  }

  /** With the whole alphabet on the block, its top half turns back. */
  private get twoWay(): boolean {
    return (this.game.current?.ring.length ?? 0) > 4;
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.settleTimer?.remove();
    const r = this.game.current;
    if (!r) return;
    markState('word', r.target);
    markState('from', r.from);
    markState('ring', r.ring.length);
    markState('check', 'none');

    const key = familyPicture(r.target);
    // A word with no picture is only said: a question for the ear (src/core/listen.ts).
    this.s.askByEar(!key);
    if (key) {
      const frame = this.s.add.graphics();
      roundBox(frame, FAMILY_PICTURE.x, FAMILY_PICTURE.y, FAMILY_PICTURE_BOX.width + 20, FAMILY_PICTURE_BOX.height + 20, Palette.white, Palette.snowShade, 28);
      const pic = addPicture(this.s, key, FAMILY_PICTURE.x, FAMILY_PICTURE.y, FAMILY_PICTURE_BOX.width, FAMILY_PICTURE_BOX.height);
      const zone = notAnAnswer(tapZone(this.s, FAMILY_PICTURE.x, FAMILY_PICTURE.y, FAMILY_PICTURE_BOX.width, FAMILY_PICTURE_BOX.height, () => {
        if (this.s.locked) return;
        this.s.pop(pic);
        this.s.say(wordLine(r.target));
      }).setName('family-picture'));
      this.roundObjects.push(frame, pic, zone);
    }

    const n = r.from.length;
    for (let i = 0; i < n; i++) {
      const at = familyBlockAt(i, n);
      const bg = this.s.add.graphics();
      const letter = this.s.add.graphics();
      const box = this.s.add.container(at.x, at.y, [bg, letter]);
      if (i === r.at) {
        this.spinBox = box;
        this.spinLetter = letter;
        this.drawSpinBlock(bg);
        const zone = tapZone(this.s, at.x, at.y, FAMILY_BLOCK, FAMILY_BLOCK, (p) => this.tap(p.worldY < at.y && this.twoWay ? -1 : 1)).setName('family-block');
        this.roundObjects.push(zone);
      } else {
        // The letters that stay: calm green blocks that do not turn.
        roundBox(bg, 0, 0, FAMILY_BLOCK, FAMILY_BLOCK, Palette.grassLight, Palette.leafDark, 22);
      }
      drawLetter(letter, i === r.at ? this.game.letter : r.from[i], 0, 0, BLOCK_K);
      box.setScale(0);
      this.s.tweens.add({
        targets: box,
        scale: 1,
        duration: 260,
        delay: i * 70,
        ease: 'Back.easeOut',
      });
      this.roundObjects.push(box);
    }
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private drawSpinBlock(bg: Phaser.GameObjects.Graphics): void {
    const h = FAMILY_BLOCK / 2;
    roundBox(bg, 0, 0, FAMILY_BLOCK, FAMILY_BLOCK, Palette.sun, Palette.sunDark, 22);
    bg.fillStyle(Palette.sunDark, 1);
    if (this.twoWay) bg.fillTriangle(-12, -h + 20, 12, -h + 20, 0, -h + 8);
    bg.fillTriangle(-12, h - 20, 12, h - 20, 0, h - 8);
  }

  private tap(dir: 1 | -1): void {
    if (this.s.locked || !this.spinBox || !this.spinLetter) return;
    const box = this.spinBox;
    const letter = this.spinLetter;
    const at = this.game.current?.at ?? 0;
    const { word, out } = this.game.spin(dir);
    this.s.svc.sound.play(Tones.tap);
    this.s.tweens.killTweensOf(box);
    box.setScale(1);
    const shown = word[at];
    // steady-ok: guarded by hand, the two lines above end the old flip and put the block back at size 1
    this.s.tweens.add({
      targets: box,
      scaleY: 0,
      duration: 70,
      yoyo: true,
      onYoyo: () => {
        letter.clear();
        drawLetter(letter, shown, 0, 0, BLOCK_K);
      },
    });
    this.settleTimer?.remove();
    this.settleTimer = null;
    markState('spelled', word);
    if (out.verdict !== 'right') {
      this.settleTimer = this.s.time.delayedCall(SETTLE_MS, () => this.settle());
      this.updateTarget();
      return;
    }
    this.s.feedback(out, { say: '', show: () => {} });
    this.made(word, out.done);
  }

  /** The block rested on another word: "hmm" for a non-word, the word said for a real one; then the hint ladder. */
  private settle(): void {
    if (this.s.locked) return;
    const r = this.game.current;
    const word = this.game.word;
    const { out, real } = this.game.settle();
    if (!r || out.verdict !== 'wrong') return;
    const first = real ? [wordLine(word), line('letters.family.again')] : [line('letters.family.hmm')];
    this.s.feedback(out, {
      say: out.hint === 'show' ? [...first, soundLine(r.target[r.at])] : [...first, wordLine(r.target)],
      show: () => {
        const at = familyBlockAt(r.at, r.from.length);
        this.s.glow(at.x, at.y, FAMILY_BLOCK / 2 + 20);
      },
    }, false, false);
    if (this.spinBox) this.s.shake(this.spinBox);
    if (out.hint === 'say') this.settleTimer = this.s.time.delayedCall(SETTLE_MS * 3, () => this.settle());
  }

  /** The asked-for word is made: a fruit grows on the tree, then the next word or the star. */
  private made(word: string, done: boolean): void {
    this.s.locked = true;
    markState('target', '');
    markState('check', 'shown');
    this.points.set(this.game.points);
    const spot = FRUIT[(this.game.made.length - 1) % FRUIT.length];
    const fruit = this.s.add.graphics({ x: spot.x, y: spot.y });
    fruit.fillStyle(Palette.berry, 1).fillCircle(0, 0, FRUIT_R);
    fruit.fillStyle(Palette.white, 0.7).fillCircle(-8, -9, 7);
    fruit.lineStyle(6, Palette.leafDark, 1).lineBetween(0, -FRUIT_R, 6, -FRUIT_R - 12);
    fruit.setScale(0);
    this.s.tweens.add({
      targets: fruit,
      scale: 1,
      duration: 400,
      ease: 'Back.easeOut',
    });
    markState('fruit', this.game.made.length);
    // The block is still flipping to its new letter (140 ms): the pop comes when it has landed.
    const landed = this.spinBox;
    if (landed) this.s.time.delayedCall(170, () => landed.scene && this.s.pop(landed));
    this.s.time.delayedCall(450, () =>
      sayThenRun(this.s, [line('letters.family.grow'), wordLine(word)], () => {
        if (done) {
          this.s.finish(line('letters.family.done'));
          return;
        }
        this.s.locked = false;
        this.showRound();
        const next = this.game.current?.target;
        if (next) this.s.hear([line('letters.family.make'), wordLine(next)]);
      }),
    );
  }

  /** For the e2e tests: the half of the block that reaches the asked-for letter soonest. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    const n = r.ring.length;
    const forward = (r.ring.indexOf(r.target[r.at]) - this.game.face + n) % n;
    const back = this.twoWay && n - forward < forward;
    const at = familyBlockAt(r.at, r.from.length);
    this.s.setTarget(at.x, at.y + (back ? -30 : 30));
    markState('steps', back ? n - forward : forward);
  }
}
