import Phaser from 'phaser';
import { line } from '../../../content';
import { MAX_TAPS, SETTLE_MS, SyllableClap } from '../../../core/activities/letters/syllable-clap';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState, services } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, beatsLine, Points, sayThenRun, wordLine } from './kit';
import { beatDotAt, CLAP_PICTURE, DRUM, DRUM_SIZE } from './layout';
import { notAnAnswer } from '../cueMarks';

/**
 * Syllable clap (SP-15): a picture word; tap the drum once for each beat.
 * When the taps stop for a moment the count is checked: right moves on,
 * wrong claps the word together and starts the try over.
 */
export class SyllableClapView implements ActivityView {
  private readonly game: SyllableClap;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly drum: Phaser.GameObjects.Image;
  private dots: Phaser.GameObjects.Arc[] = [];
  private settleTimer: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new SyllableClap(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    this.drum = s.add.image(DRUM.x, DRUM.y, Tex.WordDrum).setScale(DRUM_SIZE / 160);
    tapZone(s, DRUM.x, DRUM.y, DRUM_SIZE, DRUM_SIZE, () => this.tap()).setName('drum');
    this.showRound();
  }

  intro(): string[] {
    const w = this.game.current;
    return w ? [line('letters.clap.intro'), wordLine(w.word)] : [line('letters.clap.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const w = this.game.current;
    if (!w) return;
    markState('word', w.word);
    markState('beats', w.beats.length);
    const pic = addPicture(this.s, w.picture, CLAP_PICTURE.x, CLAP_PICTURE.y, 240, 180);
    const z = notAnAnswer(tapZone(this.s, CLAP_PICTURE.x, CLAP_PICTURE.y, 260, 200, () => {
      if (this.s.locked) return;
      this.s.pop(pic);
      this.s.say(wordLine(w.word));
    }).setName('clap-picture'));
    this.roundObjects.push(pic, z);
    this.dots = Array.from({ length: MAX_TAPS }, (_, i) => {
      const at = beatDotAt(i, MAX_TAPS);
      const dot = this.s.add.circle(at.x, at.y, 22, Palette.white).setStrokeStyle(5, Palette.snowShade);
      this.roundObjects.push(dot);
      return dot;
    });
    this.points.set(this.game.points);
    this.s.setTarget(DRUM.x, DRUM.y);
  }

  private lightDots(n: number): void {
    this.dots.forEach((d, i) => {
      d.setFillStyle(i < n ? Palette.sun : Palette.white).setStrokeStyle(5, i < n ? Palette.ink : Palette.snowShade);
    });
  }

  private tap(): void {
    if (this.s.locked || !this.game.tap()) return;
    services(this.s).sound.play(Tones.tap);
    this.lightDots(this.game.taps);
    this.s.pop(this.dots[this.game.taps - 1]);
    this.drum.setScale((DRUM_SIZE / 160) * 0.94);
    this.s.time.delayedCall(90, () => this.drum.setScale(DRUM_SIZE / 160));
    markState('taps', this.game.taps);
    // The target is what to tap next: once the beats are all tapped, nothing (wait for the check).
    if (this.game.taps >= (this.game.current?.beats.length ?? 0)) this.s.clearTarget();
    this.settleTimer?.remove();
    this.settleTimer = this.s.time.delayedCall(SETTLE_MS, () => this.settle());
  }

  private settle(): void {
    this.settleTimer = null;
    const w = this.game.current;
    if (!w) return;
    const claps = this.game.taps;
    const out = this.game.settle();
    markState('taps', 0);
    this.s.feedback(out, {
      // Every try is taps on the drum: the answer is how many.
      answer: `claps:${claps}`,
      say: [line('letters.clap.again'), beatsLine(w.word)],
      show: () => this.s.glow(DRUM.x, DRUM.y, DRUM_SIZE / 2 + 10),
    });
    if (out.verdict === 'wrong') {
      this.s.shake(this.drum);
      this.s.time.delayedCall(500, () => this.lightDots(0));
      this.s.setTarget(DRUM.x, DRUM.y);
      return;
    }
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    sayThenRun(this.s, [beatsLine(w.word)], () => {
      if (out.done) {
        this.s.finish(line('letters.clap.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        const next = this.game.current;
        if (next) this.s.hear([wordLine(next.word)]);
      });
    });
  }
}
