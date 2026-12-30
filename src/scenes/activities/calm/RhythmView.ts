import Phaser from 'phaser';
import { line } from '../../../content';
import { RhythmDrums } from '../../../core/activities/calm/rhythm';
import { Palette } from '../../../core/palette';
import { beatTimes, drumHit, rhythmTune, tuneMs, type Beat } from '../../../core/tune';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, Points, roundBox } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { thereAndBack } from '../../steady';
import { drawSpeaker } from './musicKit';
import { BUTTON, DRUM_AT, DRUM_R, FROG_AT, RHYTHM_LISTEN, beatDotAt } from './layout';
import { notAnAnswer } from '../cueMarks';

/**
 * Rhythm drums (CA-07): tap the big drum. L1 taps along with a frog that
 * bounces on a steady beat (any tap counts); L2 copies three even beats; L3
 * copies rhythms with long and short beats. The beats are drawn as dots (a
 * long beat is a long pill), so the rhythm can be seen as well as heard.
 * Timing is wide, and the grown-up can slow it down (tempo setting).
 */
export class RhythmView implements ActivityView {
  private readonly game: RhythmDrums;
  private readonly points: Points;
  private readonly frog: Phaser.GameObjects.Image;
  private readonly drum: Phaser.GameObjects.Container;
  private readonly dots: Phaser.GameObjects.Graphics;
  /** True while the view plays the rhythm to copy: taps wait. */
  private playing = false;
  /** L1: time to the frog's next bounce. */
  private nextBounce = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new RhythmDrums(s.mode, s.rng, s.svc.progress.child.tempo, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(this.introLine());

    const g = s.add.graphics();
    // A drum seen from the front and a little above: body, then the skin.
    g.fillStyle(Palette.coral, 1).fillRoundedRect(-DRUM_R, -10, DRUM_R * 2, DRUM_R * 0.9, 30);
    g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(-DRUM_R, -10, DRUM_R * 2, DRUM_R * 0.9, 30);
    g.lineStyle(6, Palette.sun, 1);
    for (let k = 0; k < 6; k++) {
      const x = -DRUM_R + 20 + k * ((DRUM_R * 2 - 40) / 5);
      g.lineBetween(x, 20, x + (k % 2 ? -30 : 30), DRUM_R * 0.8 - 16);
    }
    g.fillStyle(Palette.cream, 1).fillEllipse(0, -10, DRUM_R * 2, DRUM_R * 0.8);
    g.lineStyle(6, Palette.ink, 1).strokeEllipse(0, -10, DRUM_R * 2, DRUM_R * 0.8);
    this.drum = s.add.container(DRUM_AT.x, DRUM_AT.y, [g]).setName('drum');
    tapZone(s, DRUM_AT.x, DRUM_AT.y, DRUM_R * 2, DRUM_R * 2, (p) => this.tap(p.downTime));

    this.frog = addPicture(s, Tex.Frog, FROG_AT.x, FROG_AT.y, 200, 200).setName('frog');
    this.dots = s.add.graphics();
    if (!this.game.free) {
      const b = s.add.graphics();
      roundBox(b, RHYTHM_LISTEN.x, RHYTHM_LISTEN.y, BUTTON, BUTTON, Palette.skyHigh, Palette.ink, 48);
      drawSpeaker(b, RHYTHM_LISTEN.x, RHYTHM_LISTEN.y, 56);
      notAnAnswer(tapZone(s, RHYTHM_LISTEN.x, RHYTHM_LISTEN.y, BUTTON, BUTTON, () => this.playPattern()).setName('listen'));
      this.drawDots(-1);
    }
    markState('tempo', String(this.game.beatMs));
    this.markTarget();
  }

  private introLine(): string {
    return this.game.free ? line('calm.rhythm.intro') : line('calm.rhythm.copy');
  }

  intro(): string[] {
    return [this.introLine()];
  }

  start(): void {
    if (this.game.free) {
      this.s.sayChain(this.intro());
      return;
    }
    this.s.sayThen(this.introLine(), () => this.playPattern());
  }

  /** L1: the frog bounces on every beat, so the child can tap along. */
  update(deltaMs: number): void {
    if (!this.game.free || this.game.done) return;
    this.nextBounce -= deltaMs;
    if (this.nextBounce > 0) return;
    this.nextBounce += this.game.beatMs;
    if (this.nextBounce < 0) this.nextBounce = this.game.beatMs;
    this.bounce();
  }

  private bounce(): void {
    if (isCalm(this.s)) return;
    thereAndBack(this.s, this.frog, { y: FROG_AT.y - 40 }, { duration: 140, ease: 'Sine.easeOut' });
  }

  /** The beat dots of the rhythm; dot `lit` is the one sounding now (-1: none). */
  private drawDots(lit: number): void {
    const g = this.dots.clear();
    const pattern = this.game.pattern;
    const starts = beatTimes(pattern, 1);
    const total = starts[starts.length - 1] + 1;
    pattern.forEach((beat: Beat, i) => {
      const at = beatDotAt(starts[i], total);
      const fill = i === lit ? Palette.sun : i < this.game.taps.length ? Palette.leaf : Palette.white;
      const w = beat === 2 ? 70 + 40 : 40;
      g.fillStyle(fill, 1).fillRoundedRect(at.x - 20, at.y - 20, w, 40, 20);
      g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(at.x - 20, at.y - 20, w, 40, 20);
    });
    markState('beats', pattern.join(''));
  }

  /** Play the rhythm, bouncing the frog and lighting each beat dot as it sounds. */
  private playPattern(): void {
    if (this.game.free || this.game.done || this.playing) return;
    const { pattern, beatMs } = this.game;
    this.playing = true;
    this.game.listen();
    this.s.clearTarget();
    markState('rhythm', 'playing');
    this.s.svc.sound.play(rhythmTune(pattern, beatMs));
    beatTimes(pattern, beatMs).forEach((t, i) =>
      this.s.time.delayedCall(t, () => {
        this.drawDots(i);
        this.bounce();
        this.hit();
      }),
    );
    this.s.time.delayedCall(tuneMs(rhythmTune(pattern, beatMs)), () => {
      this.playing = false;
      this.game.listen();
      this.drawDots(-1);
      markState('rhythm', 'ready');
      this.markTarget();
    });
  }

  /** The drum skin dips a little on a hit. */
  private hit(): void {
    if (isCalm(this.s)) return;
    thereAndBack(this.s, this.drum, { scaleY: 0.94 }, { duration: 70 });
  }

  private markTarget(): void {
    if (this.game.done || this.playing) return this.s.clearTarget();
    this.s.setTarget(DRUM_AT.x, DRUM_AT.y);
  }

  private tap(ms: number): void {
    if (this.s.locked) return;
    this.s.svc.sound.play(drumHit(false));
    this.hit();
    if (this.playing) return;
    const out = this.game.tap(ms);
    if (!this.game.free) this.drawDots(-1);
    if (out.verdict === 'ignored') return;
    if (out.verdict === 'wrong') {
      // No "oops" over the drum: the gentle line, then the rhythm again.
      this.s.noteRound(out.hint === 'show' ? 'glow' : 'hint');
      markState('hint', out.hint);
      this.s.sayThen(line('calm.rhythm.again'), () => this.s.time.delayedCall(400, () => this.playPattern()));
      return;
    }
    markState('hint', 'none');
    this.s.noteRound('first');
    this.points.set(this.game.points);
    if (out.roundDone) this.s.endRound();
    if (out.done) {
      this.s.clearTarget();
      // The last drum beat sounds first; then the "all done" cue and its own sound.
      this.s.time.delayedCall(250, () => this.s.finish(line('calm.rhythm.done')));
      return;
    }
    if (out.roundDone && !this.game.free) {
      this.s.praise();
      this.drawDots(-1);
      this.s.time.delayedCall(1500, () => this.playPattern());
    }
  }
}
