import Phaser from 'phaser';
import { line } from '../../../content';
import { BlendIt } from '../../../core/activities/letters/blend-it';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, phonemeLine, Points, roundBox, sayThenRun, wordLine } from './kit';
import { BLEND_CARD, blendChoiceAt, ROBOT } from './layout';
import { notAnAnswer } from '../cueMarks';

/** Blend it (SP-16): Robo says a word one sound at a time; tap the picture it makes. Tap Robo to hear it again. */
export class BlendItView implements ActivityView {
  private readonly game: BlendIt;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly robot: Phaser.GameObjects.Image;
  private at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new BlendIt(s.mode, s.rng, s.level + 1);
    // The word's sounds are only said: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    this.robot = s.add.image(ROBOT.x, ROBOT.y, Tex.Robot).setScale(2);
    notAnAnswer(tapZone(s, ROBOT.x, ROBOT.y, 260, 260, () => {
      if (this.s.locked) return;
      this.s.pop(this.robot);
      this.s.sayChain(this.sounds());
    }).setName('robot'));
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.blend.intro'), ...this.sounds()];
  }

  /** The word, one sound at a time: "Kuh. Aah. Tuh." */
  private sounds(): string[] {
    return this.game.current?.sounds.map(phonemeLine) ?? [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    markState('word', r.answer);
    r.choices.forEach((w, i) => {
      const at = blendChoiceAt(i, r.choices.length);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, BLEND_CARD.width, BLEND_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, this.game.word(w).picture, at.x, at.y, BLEND_CARD.width - 40, BLEND_CARD.height - 40);
      const k = pic.scale;
      pic.setScale(0);
      this.s.tweens.add({ targets: pic, scale: k, delay: i * 90, duration: 300, ease: 'Back.easeOut' });
      const z = tapZone(this.s, at.x, at.y, BLEND_CARD.width, BLEND_CARD.height, () => this.answer(w, pic)).setName(`blend-${w}`);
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
      say: [line('letters.blend.again'), ...this.sounds()],
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, BLEND_CARD.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(pic);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(pic);
    thereAndBack(this.s, this.robot, { angle: 8 }, { duration: 120, repeat: 2 });
    // The sounds, then the whole word: "Kuh. Aah. Tuh. Cat."
    sayThenRun(this.s, [...r.sounds.map(phonemeLine), wordLine(r.answer)], () => {
      if (out.done) {
        this.s.finish(line('letters.blend.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.sounds());
      });
    });
  }
}
