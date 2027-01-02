import Phaser from 'phaser';
import { line } from '../../../content';
import { SoundMatch } from '../../../core/activities/calm/soundMatch';
import { Palette } from '../../../core/palette';
import { SOUND_THINGS, tuneMs, type SoundThing } from '../../../core/tune';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { FONT, tapZone } from '../common';
import { addPicture, Points, roundBox } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { FlipCard, PairLooks } from '../pairLooks';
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

/**
 * Sound match (CA-06): hear a sound, tap the picture that makes it. L1 two
 * pictures, L2 four; L3 is sound memory (cards play a sound; find the two
 * that sound the same). Every sound has a caption: its word for children who
 * read (bands B and C) and, for everyone, a line that rises and falls with it.
 *
 * In sound memory two cards that sound different are listening, not a wrong
 * answer (backlog t-118; src/core/activities/pairs.ts): no hint line, no
 * "oops", no wait. They stay open while the second sound plays out and turn
 * back, and a press on another card turns them back at once. Help comes at 11
 * misses on the 6 cards: first every face-down card shows its picture for a
 * moment, then the partner of her first card glows.
 */
export class SoundMatchView implements ActivityView {
  private readonly game: SoundMatch;
  private readonly points: Points;
  private readonly round: Phaser.GameObjects.GameObject[] = [];
  private caption!: Phaser.GameObjects.Text;
  private shape!: Phaser.GameObjects.Graphics;
  /** Sound memory: a card's back is its speaker, its face the picture (shown once its pair is found). */
  private readonly cards: FlipCard[] = [];
  private readonly opened: Phaser.GameObjects.Graphics[] = [];
  private looks?: PairLooks;
  /** Presses that did something: a cheer is not said over a card opened since. */
  private turns = 0;
  /** When the game's answer to the pair found last is due, on the scene's clock: pairs are answered in the order found. */
  private reactAt = 0;
  /** The pairs whose sound is still being heard out, oldest first: they are answered in this order, whatever their timers do. */
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new SoundMatch(s.mode, s.rng, s.level + 1);
    // The question is a sound: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    s.setInstruction(this.introLine());
    if (this.game.pairs) {
      // Finding pairs: only the first hearing of the opening and the look-help hold a tap.
      s.findsPairs();
      this.buildCards();
    } else this.buildChoiceScreen();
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
      this.cards.push(new FlipCard(s, at.x, at.y, [back, open], [front, pic]));
      this.opened.push(open);
      tapZone(s, at.x, at.y, w, h, () => this.press(i)).setName(`card-${i}`);
    });
    markState('cards', String(this.game.cards.length));
    this.looks = new PairLooks(s, this.game.board, {
      draw: (help) => this.drawCards(help),
      spot: (i) => ({ ...cardAt(i, cols, rows), width: w, height: h }),
      cards: this.cards,
      // "Those sound different. Remember where they are!": said once, with the look-help, when the card's sound is over.
      lookLine: line('calm.sound.miss'),
    });
  }

  /** Draw every card as the rules have it: its picture once its pair is found and for the look-help, a bright speaker while it is open. */
  private drawCards(help = false): void {
    const board = this.game.board;
    const how = this.looks!.how(help);
    this.game.cards.forEach((_, i) => {
      const open = board.open.includes(i);
      this.cards[i].show(board.matched.has(i) || board.looking.includes(i) || (open && board.helpShowing), how);
      this.opened[i].setVisible(open);
    });
  }

  private press(i: number): void {
    const looks = this.looks!;
    const turn = looks.press(i, () => this.game.press(i));
    if (!turn) return;
    const turns = ++this.turns;
    // Every card plays its sound as it opens, and the sound is played out: the game says nothing over it.
    const tones = SOUND_THINGS[this.game.cards[i]].tones;
    this.s.svc.sound.play(tones);
    const soundMs = tuneMs(tones) + 150;
    markState('soundMs', soundMs);
    this.drawCards(turn.help === 'look');
    if (turn.kind !== 'match') {
      // The first card of a turn, or two that sound different: nothing is judged. The two stay open at least as
      // long as the sound, and the look-help's line waits for the sound to end.
      looks.after(turn, soundMs, soundMs);
      return;
    }
    looks.after(turn);
    // A pair: its second sound is heard out, then the game answers.
    const now = this.s.time.now;
    this.reactAt = Math.max(this.reactAt, now + soundMs);
    const answer = (): void => {
      looks.answer(turn);
      this.points.set(this.game.points);
      if (!isCalm(this.s)) for (const j of [i, this.game.partner(i)]) this.s.pop(this.cards[j].box);
      if (turn.out.done) this.s.finish(line('calm.sound.done'));
      // No cheer over a card she has opened since: its sound is what she is listening to.
      else if (this.turns === turns) this.s.praise();
    };
    this.waiting.push(answer);
    // After a hiccup of the tablet the timers can end in another order than they were set (a timer does not count the
    // time a stuck frame took, `now` does). The last pair closes the game, so a pair still waiting then would be lost.
    this.s.time.delayedCall(this.reactAt - now, () => {
      while (this.waiting.includes(answer)) this.waiting.shift()!();
    });
  }
}
