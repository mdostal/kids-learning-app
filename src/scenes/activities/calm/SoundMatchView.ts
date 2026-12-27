import Phaser from 'phaser';
import { line } from '../../../content';
import { SoundMatch } from '../../../core/activities/calm/soundMatch';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { SOUND_THINGS, tuneMs, type SoundThing } from '../../../core/tune';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { FONT, tapZone } from '../common';
import { addPicture, Points, roundBox } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { drawSoundShape, drawSpeaker } from './musicKit';
import { CAPTION_AT, CHOICE, SPEAKER, SPEAKER_AT, cardAt, cardSize, choiceAt } from './layout';
import { notAnAnswer } from '../cueMarks';

/** Each sound's picture (art already in docs/art). */
export const SOUND_TEX: Record<SoundThing, string> = {
  cat: Tex.WordCat,
  dog: Tex.WordDog,
  duck: Tex.WordDuck,
  pig: Tex.WordPig,
  hen: Tex.WordHen,
  frog: Tex.Frog,
  bird: Tex.Bird,
  bee: Tex.Bee,
  owl: Tex.CritterOwlet,
  train: Tex.Train,
};

/** How long two cards that sound different stay open. */
const MISS_MS = 1400;

/**
 * Sound match (CA-06): hear a sound, tap the picture that makes it. L1 two
 * pictures, L2 four; L3 is sound memory (cards play a sound; find the two
 * that sound the same). Every sound has a caption: its word for children who
 * read (bands B and C) and, for everyone, a line that rises and falls with it.
 */
export class SoundMatchView implements ActivityView {
  private readonly game: SoundMatch;
  private readonly points: Points;
  private readonly round: Phaser.GameObjects.GameObject[] = [];
  private caption!: Phaser.GameObjects.Text;
  private shape!: Phaser.GameObjects.Graphics;
  private readonly backs: Phaser.GameObjects.Container[] = [];
  private readonly faces: Phaser.GameObjects.Container[] = [];
  private readonly opened: Phaser.GameObjects.Graphics[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new SoundMatch(s.mode, s.rng, s.level + 1);
    // The question is a sound: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    s.setInstruction(this.introLine());
    if (this.game.pairs) this.buildCards();
    else this.buildChoiceScreen();
    markState('sound', this.game.pairs ? 'pairs' : this.game.answer);
  }

  private introLine(): string {
    return this.game.pairs ? line('calm.sound.pairs') : line('calm.sound.intro');
  }

  intro(): string[] {
    return [this.introLine()];
  }

  start(): void {
    if (this.game.pairs) {
      this.s.sayChain(this.intro());
      this.markPairTarget();
      return;
    }
    this.s.sayThen(this.introLine(), () => this.playAnswer(true));
  }

  // ---- Choice levels -------------------------------------------------------

  private buildChoiceScreen(): void {
    const s = this.s;
    const g = s.add.graphics();
    roundBox(g, SPEAKER_AT.x, SPEAKER_AT.y, SPEAKER, SPEAKER, Palette.skyHigh, Palette.ink, 64);
    drawSpeaker(g, SPEAKER_AT.x, SPEAKER_AT.y, 80);
    notAnAnswer(tapZone(s, SPEAKER_AT.x, SPEAKER_AT.y, SPEAKER, SPEAKER, () => this.playAnswer()).setName('speaker'));
    const reads = s.svc.progress.child.band !== 'a';
    this.caption = s.add
      .text(CAPTION_AT.x, CAPTION_AT.y - 34, '', { fontFamily: FONT, fontSize: '44px', fontStyle: 'bold', color: '#2b3a55' })
      .setOrigin(0, 0.5)
      .setVisible(reads)
      .setName('caption');
    this.shape = s.add.graphics();
    this.drawRound();
  }

  private drawRound(): void {
    this.round.forEach((o) => o.destroy());
    this.round.length = 0;
    const { choices, answer } = this.game;
    const thing = SOUND_THINGS[answer];
    this.caption.setText(thing.caption);
    this.shape.clear();
    const reads = this.caption.visible;
    drawSoundShape(this.shape, thing.tones, CAPTION_AT.x, reads ? CAPTION_AT.y + 34 : CAPTION_AT.y, 300, reads ? 40 : 80);
    choices.forEach((id, i) => {
      const at = choiceAt(i, choices.length);
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, CHOICE, CHOICE, Palette.white, Palette.ink, 28);
      const pic = addPicture(this.s, SOUND_TEX[id], 0, 0, CHOICE * 0.8, CHOICE * 0.8);
      const card = this.s.add.container(at.x, at.y, [g, pic]).setName(`choice-${id}`);
      const zone = tapZone(this.s, at.x, at.y, CHOICE, CHOICE, () => this.pick(id, card));
      this.round.push(card, zone);
    });
    markState('choices', choices.join(','));
    markState('sound', answer);
    this.markChoiceTarget();
  }

  /** Play the round's sound; taps wait while it plays. `fresh`: a new round's sound, not the same one again. */
  private playAnswer(fresh = false): void {
    if (this.game.done || this.game.pairs) return;
    const tones = SOUND_THINGS[this.game.answer].tones;
    this.s.svc.sound.play(tones);
    this.s.hearSound(tuneMs(tones), () => this.playAnswer(), fresh);
  }

  private markChoiceTarget(): void {
    if (this.game.done) return this.s.clearTarget();
    const { choices, answer } = this.game;
    const at = choiceAt(choices.indexOf(answer), choices.length);
    this.s.setTarget(at.x, at.y);
  }

  private pick(id: SoundThing, card: Phaser.GameObjects.Container): void {
    if (this.s.locked) return;
    const before = this.game.choices.slice();
    const answer = this.game.answer;
    const out = this.game.pick(id);
    this.s.feedback(out, {
      say: line('calm.sound.again'),
      show: () => {
        const at = choiceAt(before.indexOf(answer), before.length);
        this.s.glow(at.x, at.y, CHOICE / 2 + 10);
      },
    });
    if (out.verdict === 'ignored') return;
    if (out.verdict === 'wrong') {
      this.s.shake(card);
      this.s.time.delayedCall(2600, () => this.playAnswer());
      return;
    }
    this.points.set(this.game.points);
    this.s.pop(card);
    if (out.done) {
      this.s.clearTarget();
      this.s.finish(line('calm.sound.done'));
      return;
    }
    this.s.praise();
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(1200, () => {
      this.s.locked = false;
      this.drawRound();
      this.playAnswer(true);
    });
  }

  // ---- Sound memory (pairs) -------------------------------------------------

  private get grid(): { cols: number; rows: number } {
    const cols = this.game.config.cols;
    return { cols, rows: Math.ceil(this.game.cards.length / cols) };
  }

  private buildCards(): void {
    const s = this.s;
    const { cols, rows } = this.grid;
    const { width: w, height: h } = cardSize(cols, rows);
    this.game.cards.forEach((id, i) => {
      const at = cardAt(i, cols, rows);
      const back = s.add.graphics();
      roundBox(back, 0, 0, w, h, Palette.lilac, Palette.ink, 18);
      drawSpeaker(back, 0, 0, Math.min(w, h) * 0.5);
      // An open card: the speaker on a bright card, "listening".
      const open = s.add.graphics();
      roundBox(open, 0, 0, w, h, Palette.sun, Palette.ink, 18);
      drawSpeaker(open, 0, 0, Math.min(w, h) * 0.5);
      open.setVisible(false);
      const front = s.add.graphics();
      roundBox(front, 0, 0, w, h, Palette.cream, Palette.ink, 18);
      const pic = addPicture(s, SOUND_TEX[id], 0, 0, w * 0.8, h * 0.8);
      this.backs.push(s.add.container(at.x, at.y, [back, open]));
      this.opened.push(open);
      this.faces.push(s.add.container(at.x, at.y, [front, pic]).setVisible(false));
      tapZone(s, at.x, at.y, w, h, () => this.turn(i)).setName(`card-${i}`);
    });
    markState('cards', String(this.game.cards.length));
  }

  private syncCards(): void {
    this.game.cards.forEach((_, i) => {
      const matched = this.game.matched.has(i);
      const shown = this.faces[i].visible;
      if (matched && !shown) {
        this.faces[i].setVisible(true);
        this.backs[i].setVisible(false);
        if (!isCalm(this.s)) this.s.pop(this.faces[i]);
      }
      this.opened[i].setVisible(this.game.open.includes(i));
    });
    markState('open', this.game.open.join(','));
    markState('matched', String(this.game.matched.size));
  }

  private markPairTarget(): void {
    const { open, missShowing } = this.game;
    const i = open.length === 1 ? this.game.partner(open[0]) : this.game.cards.findIndex((_, j) => !this.game.matched.has(j));
    if (i < 0 || missShowing || this.game.done) return this.s.clearTarget();
    const at = cardAt(i, this.grid.cols, this.grid.rows);
    this.s.setTarget(at.x, at.y);
  }

  private turn(i: number): void {
    if (this.s.locked) return;
    const before = this.game.open.length;
    const out = this.game.turn(i);
    if (out.verdict === 'ignored') {
      if (before === 0 && this.game.open.length === 1) {
        this.s.svc.sound.play(SOUND_THINGS[this.game.cards[i]].tones);
        this.syncCards();
        this.markPairTarget();
      }
      return;
    }
    // Play the second card's sound first, then react once it has finished.
    const tones = SOUND_THINGS[this.game.cards[i]].tones;
    this.s.svc.sound.play(tones);
    this.syncCards();
    this.s.clearTarget();
    this.s.locked = true;
    this.s.time.delayedCall(tuneMs(tones) + 150, () => {
      this.s.locked = false;
      if (out.verdict === 'wrong') {
        this.s.noteRound(out.hint === 'show' ? 'glow' : 'hint');
        this.s.svc.sound.play(Tones.oops);
        markState('hint', out.hint);
        this.s.say(line('calm.sound.miss'));
        this.s.holdAfterWrong();
        const showMe = out.hint === 'show';
        this.s.time.delayedCall(MISS_MS, () => {
          this.game.hideMiss();
          this.syncCards();
          this.markPairTarget();
          if (showMe)
            for (const j of this.game.hint) {
              const at = cardAt(j, this.grid.cols, this.grid.rows);
              const { width, height } = cardSize(this.grid.cols, this.grid.rows);
              this.s.glow(at.x, at.y, Math.min(width, height) / 2);
            }
        });
        return;
      }
      this.s.feedback(out, { say: line('calm.sound.miss'), show: () => undefined });
      this.points.set(this.game.points);
      this.syncCards();
      if (out.done) this.s.finish(line('calm.sound.done'));
      else {
        this.s.praise();
        this.markPairTarget();
      }
    });
  }
}
