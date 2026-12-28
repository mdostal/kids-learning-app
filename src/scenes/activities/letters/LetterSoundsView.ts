import Phaser from 'phaser';
import { line } from '../../../content';
import { LetterSounds, type LetterSoundsKind } from '../../../core/activities/letters/letter-sounds';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { nameLine, phonemeLine, Points, roundBox, sayThenRun } from './kit';
import { BEE, SOUND_CARD, soundCardAt } from './layout';
import { notAnAnswer } from '../cueMarks';

const CARD_COLORS = [Palette.cream, Palette.portalLight, Palette.guideBelly, Palette.applesauce];

/**
 * Letter sounds (SP-03): the bee buzzes a sound; tap the letter that makes it. Tap the bee to hear it again.
 * Sound Bee (Reading Cabin, PANT-2636) is the same game on one phonics unit's letters.
 */
export class LetterSoundsView implements ActivityView {
  private readonly game: LetterSounds;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly bee: Phaser.GameObjects.Image;
  private at = new Map<string, { x: number; y: number }>();

  constructor(
    private readonly s: ActivityScene,
    kind: LetterSoundsKind = 'letter-sounds',
  ) {
    this.game = new LetterSounds(s.mode, s.rng, s.level + 1, kind);
    // A letter's sound cannot be pictured: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    this.bee = s.add.image(BEE.x, BEE.y, Tex.Bee).setScale(1.7);
    s.tweens.add({ targets: this.bee, y: BEE.y - 18, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    notAnAnswer(tapZone(s, BEE.x, BEE.y, 240, 240, () => this.replay()).setName('bee'));
    this.showRound();
  }

  intro(): string[] {
    const r = this.game.current;
    return r ? [line('letters.sounds.intro'), phonemeLine(r.answer)] : [line('letters.sounds.intro')];
  }

  private replay(): void {
    const r = this.game.current;
    if (!r || this.s.locked) return;
    this.s.pop(this.bee);
    this.s.say(phonemeLine(r.answer));
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    markState('letter', r.answer);
    r.choices.forEach((letter, i) => {
      const at = soundCardAt(i, r.choices.length);
      this.at.set(letter, at);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      roundBox(g, 0, 0, SOUND_CARD.width, SOUND_CARD.height, CARD_COLORS[i % CARD_COLORS.length], Palette.ink, 30);
      drawLetter(g, letter, 0, 0, 1.3);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 300, delay: i * 80, ease: 'Back.easeOut' });
      const zone = tapZone(this.s, at.x, at.y, SOUND_CARD.width, SOUND_CARD.height, () => this.answer(letter, g)).setName(`sound-${letter}`);
      this.roundObjects.push(g, zone);
    });
    this.points.set(this.game.points);
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private answer(letter: string, card: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      say: [line('letters.sounds.again'), phonemeLine(r.answer)],
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, SOUND_CARD.width / 2 + 24);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(card);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    thereAndBack(this.s, card, { scale: 1.25 }, { duration: 160 });
    // The bee flies to the letter and back.
    const at = this.at.get(r.answer)!;
    thereAndBack(this.s, this.bee, { x: at.x - 60 }, { duration: 380, ease: 'Sine.easeInOut' });
    this.s.time.delayedCall(250, () =>
      sayThenRun(this.s, [nameLine(r.answer), phonemeLine(r.answer)], () => {
        if (out.done) {
          this.s.finish(line('letters.sounds.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(700, () => {
          this.s.locked = false;
          this.showRound();
          const next = this.game.current;
          if (next) this.s.hear([phonemeLine(next.answer)]);
        });
      }),
    );
  }
}
