import Phaser from 'phaser';
import { line } from '../../../content';
import { RhymeTime } from '../../../core/activities/letters/rhyme-time';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { guideScale } from '../../lantern/guidePortrait';
import { Tex } from '../../textures';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, Points, roundBox, sayThenRun, wordLine } from './kit';
import { RHYME_CARD, RHYME_PROMPT, rhymeChoiceAt } from './layout';
import { notAnAnswer } from '../cueMarks';

/** Rhyme time (SP-10): Nubbin says a word; tap the picture that rhymes with it. */
export class RhymeTimeView implements ActivityView {
  private readonly game: RhymeTime;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new RhymeTime(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    const k = guideScale(s);
    s.add.image(RHYME_PROMPT.x - 230, RHYME_PROMPT.y + 70, k < 1 ? Tex.Guide : Tex.GuideTalk).setScale(0.8 * k).setOrigin(0.5, 1);
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.rhyme.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const r = this.game.current;
    return r ? [line('letters.rhyme.ask'), wordLine(r.prompt.word)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    markState('word', r.prompt.word);
    const frame = this.s.add.graphics();
    roundBox(frame, RHYME_PROMPT.x, RHYME_PROMPT.y, 240, 190, Palette.cream, Palette.wood, 30);
    const prompt = addPicture(this.s, r.prompt.picture, RHYME_PROMPT.x, RHYME_PROMPT.y, 200, 160);
    const pz = notAnAnswer(tapZone(this.s, RHYME_PROMPT.x, RHYME_PROMPT.y, 240, 190, () => {
      this.s.pop(prompt);
      this.s.say(wordLine(r.prompt.word));
    }).setName('rhyme-prompt'));
    this.roundObjects.push(frame, prompt, pz);
    r.choices.forEach((w, i) => {
      const at = rhymeChoiceAt(i, r.choices.length);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, RHYME_CARD.width, RHYME_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, this.game.word(w).picture, at.x, at.y, RHYME_CARD.width - 50, RHYME_CARD.height - 40);
      const z = tapZone(this.s, at.x, at.y, RHYME_CARD.width, RHYME_CARD.height, () => this.answer(w, pic)).setName(`rhyme-${w}`);
      this.roundObjects.push(g, pic, z);
    });
    this.points.set(this.game.points);
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private answer(w: string, pic: Phaser.GameObjects.Image): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(w);
    this.s.feedback(out, {
      // First a plain "what rhymes with cat?"; with the glow, the pair is said together.
      say: out.hint === 'show' ? [wordLine(r.prompt.word), wordLine(r.answer), line('letters.rhyme.again')] : [wordLine(w), ...this.ask()],
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, RHYME_CARD.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(pic);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    thereAndBack(this.s, pic, { angle: 12 }, { duration: 140, repeat: 1 });
    sayThenRun(this.s, [wordLine(r.prompt.word), wordLine(r.answer)], () => {
      if (out.done) {
        this.s.finish(line('letters.rhyme.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.ask());
      });
    });
  }
}
