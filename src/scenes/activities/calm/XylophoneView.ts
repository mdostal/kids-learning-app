import { TUNE_WRONG_MS } from '../../../core/listen';
import Phaser from 'phaser';
import { line } from '../../../content';
import { Xylophone } from '../../../core/activities/calm/xylophone';
import { Palette } from '../../../core/palette';
import { BARS, barNote, barTune, tuneMs } from '../../../core/tune';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { Points, roundBox } from '../letters/kit';
import { drawDots, isCalm } from '../numbers/kit';
import { thereAndBack } from '../../steady';
import { drawSpeaker } from './musicKit';
import { BUTTON, XYLO, XYLO_LISTEN, barAt, barHeight } from './layout';
import { notAnAnswer } from '../cueMarks';

/** Bar colors, low to high (a rainbow). Each bar also has its number, that many dots and its own length, so color is never the only cue. */
const BAR_COLORS = [Palette.berry, Palette.coral, Palette.sun, Palette.leaf, Palette.guide, Palette.portal, Palette.blue, Palette.lilac] as const;

/**
 * Rainbow xylophone (CA-05): tap the bars to play. L1 is free play (every bar
 * once earns the star); L2 and L3 play a short tune and the child plays it
 * back. Notes are made in code (src/core/tune.ts); nothing flashes, a played
 * bar only dips a little.
 */
export class XylophoneView implements ActivityView {
  private readonly game: Xylophone;
  private readonly points: Points;
  private readonly bars: Phaser.GameObjects.Container[] = [];
  /** True while the view plays the tune to copy: taps wait. */
  private playing = false;
  /** Taps are judged again from this time (ms on the scene clock). */
  private judgeFrom = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new Xylophone(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction((this.game.free ? line('calm.music.intro') : line('calm.music.echo')));
    for (let i = 0; i < BARS; i++) {
      const at = barAt(i);
      const h = barHeight(i);
      const g = s.add.graphics();
      roundBox(g, 0, 0, XYLO.width, h, BAR_COLORS[i], Palette.ink, 22);
      // Two pegs hold each bar, like a real xylophone.
      g.fillStyle(Palette.woodDark, 1).fillCircle(0, -h / 2 + 22, 8).fillCircle(0, h / 2 - 22, 8);
      drawDots(g, i + 1, 0, -20, 7, Palette.white);
      const n = s.add.text(0, h / 2 - 66, String(i + 1), numberStyle(40)).setOrigin(0.5);
      this.bars.push(s.add.container(at.x, at.y, [g, n]).setName(`bar-${i}`));
      tapZone(s, at.x, at.y, XYLO.width, h, () => this.tap(i));
    }
    if (!this.game.free) {
      const g = s.add.graphics();
      roundBox(g, XYLO_LISTEN.x, XYLO_LISTEN.y, BUTTON, BUTTON, Palette.skyHigh, Palette.ink, 48);
      drawSpeaker(g, XYLO_LISTEN.x, XYLO_LISTEN.y, 56);
      notAnAnswer(tapZone(s, XYLO_LISTEN.x, XYLO_LISTEN.y, BUTTON, BUTTON, () => this.playTune()).setName('listen'));
    }
    markState('bars', String(BARS));
    this.markTarget();
  }

  intro(): string[] {
    return [(this.game.free ? line('calm.music.intro') : line('calm.music.echo'))];
  }

  start(): void {
    if (this.game.free) {
      this.s.sayChain(this.intro());
      return;
    }
    this.s.sayThen(line('calm.music.echo'), () => this.playTune());
  }

  /** Play the tune to copy, dipping each bar as its note sounds. */
  private playTune(): void {
    if (this.game.free || this.game.done || this.playing) return;
    const tune = this.game.tune;
    this.playing = true;
    this.s.clearTarget();
    markState('tune', 'playing');
    this.s.svc.sound.play(barTune(tune));
    const step = tuneMs(barTune([0]));
    tune.forEach((b, k) => this.s.time.delayedCall(k * step, () => this.dip(b)));
    this.s.time.delayedCall(tune.length * step, () => {
      this.playing = false;
      markState('tune', 'ready');
      this.markTarget();
    });
  }

  private dip(i: number): void {
    const bar = this.bars[i];
    if (isCalm(this.s)) return;
    thereAndBack(this.s, bar, { y: barAt(i).y + 10 }, { duration: 90 });
  }

  private markTarget(): void {
    if (this.game.done || this.playing) return this.s.clearTarget();
    const at = barAt(this.game.target);
    this.s.setTarget(at.x, at.y);
  }

  private tap(i: number): void {
    if (this.s.locked) return;
    // Every tap plays its note (even during a tune, or one already played): it is an instrument first.
    this.s.svc.sound.play(barNote(i));
    this.dip(i);
    if (this.playing) return;
    // After a miss the bars still sound, but nothing counts while "listen again" is said: fast misses
    // must not climb to the glow one after another (src/core/listen.ts).
    if (this.s.time.now < this.judgeFrom) return;
    const out = this.game.tap(i);
    if (out.verdict === 'ignored') return;
    if (out.verdict === 'wrong') {
      this.judgeFrom = this.s.time.now + TUNE_WRONG_MS;
      // The note already sounded: no "oops" tone over the music, only the gentle hint line (and from the third miss, the glow).
      this.s.noteRound(out.hint === 'show' ? 'glow' : 'hint');
      markState('hint', out.hint);
      this.s.say(line('calm.music.again'));
      if (out.hint === 'show') {
        const at = barAt(this.game.target);
        this.s.glow(at.x, at.y, XYLO.width);
      }
      return;
    }
    markState('hint', 'none');
    this.s.noteRound('first');
    this.points.set(this.game.points);
    markState('played', this.game.free ? String(this.game.played.size) : String(this.game.pos));
    if (out.roundDone) this.s.endRound();
    if (out.done) {
      this.s.clearTarget();
      // The last note sounds first; then the "all done" cue and its own sound.
      this.s.time.delayedCall(250, () => this.s.finish(line('calm.music.done')));
      return;
    }
    if (out.roundDone && !this.game.free) {
      this.s.praise();
      this.s.clearTarget();
      this.s.time.delayedCall(1200, () => this.playTune());
      return;
    }
    this.markTarget();
  }
}
