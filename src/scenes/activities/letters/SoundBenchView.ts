import Phaser from 'phaser';
import { line } from '../../../content';
import { introducedSounds } from '../../../core/activities/letters/phonemeLadder';
import {
  glowingStep,
  isOpen,
  isPlayable,
  openSteps,
  pathWindow,
  planStepSitting,
  refreshStars,
  stageFill,
  STAGES,
  starsOf,
  tileSounds,
  waitingOnMastery,
  type PathStep,
  type Stage,
} from '../../../core/activities/letters/readingPath';
import { pictureOf, stoneWords } from '../../../core/activities/letters/pathWords';
import { SoundBench, type BlendRound, type FindRound } from '../../../core/activities/letters/sound-bench';
import { PATH_BOARD, pathStarAt } from '../../../core/layout';
import { reducedMotion } from '../../../core/motion';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { bounce } from '../../steady';
import { tapNudge } from '../../tapNudge';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { CabinLadder, cabinSoundLine, drawGrapheme, drawMouth, mouthOf, REMIND_EVERY_MS, SlideRow, SlideVoice } from './cabin';
import { addPicture, nameLine, Points, roundBox, sayThenRun, wordLine } from './kit';
import { PathWordsPlay } from './pathWordsView';
import { BENCH_CX, MOUTH, MOUTH_CARD, SLED_CARD, SLED_TRACK_Y, sledChoiceAt, SLIDE_TILE, slideTileAt, SOUND_CARD, soundCardAt } from './layout';
import { notAnAnswer } from '../cueMarks';

const TILE_COLORS = [Palette.cream, Palette.portalLight, Palette.guideBelly];

/** Each stage's color on the ribbon and on its stones. */
const STAGE_COLOR: Record<Stage, number> = {
  sounds: Palette.coral,
  blend: Palette.portal,
  words: Palette.guide,
  sentences: Palette.lilac,
  stories: Palette.gold,
};

const STAR_SCALE = PATH_BOARD.stars.size / 128;

/** An empty star slot: a five-pointed star drawn in grey (drawn, not recolored: the Canvas renderer cannot recolor a picture). */
function starSlot(s: ActivityScene, at: { x: number; y: number }): Phaser.GameObjects.Graphics {
  const g = s.add.graphics({ x: at.x, y: at.y });
  const r = PATH_BOARD.stars.size / 2;
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 === 0 ? r : r * 0.45;
    pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d });
  }
  g.fillStyle(Palette.silver, 0.8).fillPoints(pts, true);
  g.lineStyle(2, Palette.silverDark, 1).strokePoints(pts, true);
  return g;
}

/**
 * The Sound Bench (Reading Cabin core call-out, PANT-2636) and the reading
 * path (epic reading-path). The bench opens on the path board: a ribbon of
 * the 5 stages and 7 stones, each with up to 3 stars; one stone glows. Tapping
 * it (or an earlier open stone) plays that stone: a sound plays while the
 * plush mouth card shows how it is made, and the child taps the tile that makes
 * it (tap the mouth to hear it again). The sitting is planned around the
 * stone's sounds (mostly wins, the stone's sounds twice each, the easy-win
 * swap after two misses) and ends on one slide-and-pick word once two can be
 * read. Blend and Words stones play in pathWordsView.ts. Then the board comes
 * back, the stone's stars fill in, and the game ends. Nothing is counted until
 * a stone is tapped.
 */
export class SoundBenchView implements ActivityView {
  private readonly ladder: CabinLadder;
  private game?: SoundBench;
  /** A Blend or Words stone being played. */
  private words?: PathWordsPlay;
  private step?: PathStep;
  /** The stones drawn on the board, to bounce a tap on one that is not open yet. */
  private readonly stoneShapes = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly boardObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly mouth: Phaser.GameObjects.Graphics;
  /** Which sound each queued line is, for the mouth card. */
  private readonly mouthFor = new Map<string, string>();
  private mouthZone?: Phaser.GameObjects.Zone;
  private row?: SlideRow;
  private readonly voice: SlideVoice;
  private toldBlend = false;
  private remindedAt = -Infinity;
  private at = new Map<string, { x: number; y: number }>();
  /** The stone's stars and the open stones when the sitting began, to tell what changed. */
  private before = { stars: 0, open: new Set<string>() };
  private readonly still: boolean;

  constructor(private readonly s: ActivityScene) {
    this.ladder = new CabinLadder(s);
    this.voice = new SlideVoice(s, (id) => {
      // The mouth card follows the sound being said, not the finger (a fast finger is three tiles ahead).
      const sound = this.mouthFor.get(id);
      if (sound && this.mouth.scene) drawMouth(this.mouth, mouthOf(sound), MOUTH_CARD.width, MOUTH_CARD.height);
    });
    this.still = reducedMotion(s.svc.progress.child.calm);
    // Sounds mastered since the last visit (as wins, or in another sitting) fill their stones' stars now.
    refreshStars(this.ladder.rec);
    this.ladder.save();
    this.points = new Points(s);
    this.mouth = s.add.graphics({ x: MOUTH.x, y: MOUTH.y }).setVisible(false);
    this.showBoard();
  }

  intro(): string[] {
    if (this.words) return this.words.ask();
    if (!this.game) return [line('letters.path.intro'), ...(waitingOnMastery(this.ladder.rec) ? [line('letters.path.third')] : [])];
    return [line('letters.bench.intro'), ...this.ask()];
  }

  // The path board ----------------------------------------------------------------

  private clearBoard(): void {
    this.boardObjects.forEach((o) => o.destroy());
    this.boardObjects.length = 0;
    this.stoneShapes.clear();
  }

  /** The ribbon and the 7 stones; `grow` stars on the played stone pop in one by one. */
  private showBoard(played?: PathStep, grow = 0): void {
    this.clearBoard();
    const rec = this.ladder.rec;
    const glow = glowingStep(rec);
    const view = pathWindow(rec, glow);
    markState('path', glow.id);
    markState('pathStars', view.map((st) => `${st.id}:${starsOf(rec, st)}`).join(' '));

    // The ribbon: one segment per stage, filled by its own stones at 2 stars.
    const r = PATH_BOARD.ribbon;
    const fill = stageFill(rec);
    const w = (r.right - r.left - (STAGES.length - 1) * r.gap) / STAGES.length;
    STAGES.forEach((stage, i) => {
      const x = r.left + i * (w + r.gap);
      const g = this.s.add.graphics();
      g.fillStyle(Palette.cream, 1).fillRoundedRect(x, r.y - r.height / 2, w, r.height, r.height / 2);
      const f = Math.max(fill[stage] > 0 ? r.height : 0, w * fill[stage]);
      if (f > 0) g.fillStyle(STAGE_COLOR[stage], 1).fillRoundedRect(x, r.y - r.height / 2, f, r.height, r.height / 2);
      g.lineStyle(glow.stage === stage ? 5 : 3, glow.stage === stage ? Palette.goldDark : Palette.ink, 1).strokeRoundedRect(x, r.y - r.height / 2, w, r.height, r.height / 2);
      this.boardObjects.push(g);
    });

    // A path of little dots joins the stones.
    const dots = this.s.add.graphics();
    dots.fillStyle(Palette.earthDark, 0.6);
    for (let i = 1; i < view.length; i++) {
      const a = PATH_BOARD.stones[i - 1];
      const b = PATH_BOARD.stones[i];
      for (let t = 0.3; t < 0.75; t += 0.2) dots.fillCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 6);
    }
    this.boardObjects.push(dots);

    view.forEach((step, i) => {
      const at = PATH_BOARD.stones[i];
      const open = isOpen(rec, step);
      const stars = starsOf(rec, step);
      const shown = step === played ? stars - grow : stars;
      this.drawStone(step, at, open, step === glow, shown);
      if (step === played && grow > 0) this.growStars(at, shown, stars);
    });
    const at = PATH_BOARD.stones[view.indexOf(glow)];
    this.s.setTarget(at.x, at.y);
  }

  private drawStone(step: PathStep, at: { x: number; y: number }, open: boolean, glowing: boolean, stars: number): void {
    const R = PATH_BOARD.stone.radius;
    const playable = isPlayable(step);
    const g = this.s.add.graphics({ x: at.x, y: at.y });
    g.fillStyle(Palette.ink, 0.18).fillEllipse(4, R * 0.85, R * 1.9, R * 0.5);
    g.fillStyle(open ? Palette.cream : Palette.silver, 1).fillCircle(0, 0, R);
    g.fillStyle(STAGE_COLOR[step.stage], open ? 0.35 : 0.2).fillCircle(0, 0, R - 10);
    g.lineStyle(glowing ? 8 : 4, glowing ? Palette.gold : open ? Palette.ink : Palette.silverDark, 1).strokeCircle(0, 0, R);
    this.boardObjects.push(g);
    this.stoneShapes.set(step.id, g);
    if (glowing) {
      const ring = this.s.add.graphics({ x: at.x, y: at.y });
      ring.lineStyle(6, Palette.flame, 0.8).strokeCircle(0, 0, R + 12);
      this.boardObjects.push(ring);
      if (!this.still) this.s.tweens.add({ targets: ring, scale: 1.08, alpha: 0.4, duration: 800, yoyo: true, repeat: -1 });
    }
    // A Sounds stone shows its letters, a Blend stone the sled, a Words stone one of its pictures;
    // the later stages stay plain until their slices land.
    const face = playable && (open || stars > 0 || glowing);
    if (face && step.stage !== 'sounds') {
      const key = step.stage === 'blend' ? Tex.Sled : pictureOf(stoneWords(step).find((w) => pictureOf(w)) ?? '');
      if (key) this.boardObjects.push(addPicture(this.s, key, at.x, at.y, R * 1.25, R * 1.1).setAlpha(open ? 1 : 0.5));
    }
    if (face && step.stage === 'sounds') {
      const n = step.sounds.length;
      const size = n >= 3 ? 46 : n === 2 ? 60 : 78;
      step.sounds.forEach((id, k) => {
        const lg = this.s.add.graphics({ x: at.x + (k - (n - 1) / 2) * size * 0.85, y: at.y });
        const t = drawGrapheme(this.s, lg, id, size);
        lg.setAlpha(open ? 1 : 0.5);
        this.boardObjects.push(lg);
        if (t) this.boardObjects.push(t.setAlpha(open ? 1 : 0.5));
      });
    }
    if (playable) {
      for (let k = 0; k < 3; k++) {
        const p = pathStarAt(at, k);
        // An earned star is the game's star picture; a slot still to earn is a plain grey star shape.
        this.boardObjects.push(k < stars ? this.s.add.image(p.x, p.y, Tex.Star).setScale(STAR_SCALE) : starSlot(this.s, p));
      }
    }
    const zone = tapZone(this.s, at.x, at.y, R * 2, R * 2, () => this.tapStone(step)).setName(`stone-${step.id}`);
    this.boardObjects.push(zone);
  }

  /** New stars pop into their slots one after another, each with a chime. */
  private growStars(at: { x: number; y: number }, from: number, to: number): void {
    for (let k = from; k < to; k++) {
      const p = pathStarAt(at, k);
      const star = this.s.add.image(p.x, p.y, Tex.Star).setScale(this.still ? STAR_SCALE : 0).setDepth(5);
      this.boardObjects.push(star);
      const delay = 300 + (k - from) * 450;
      this.s.time.delayedCall(delay, () => this.s.svc.sound.play(Tones.sparkle));
      // steady-ok: the star is made here and pops in once; it is put at its size when the pop ends
      if (!this.still) this.s.tweens.add({ targets: star, scale: STAR_SCALE * 1.6, duration: 260, delay, yoyo: true, ease: 'Back.easeOut', onComplete: () => star.setScale(STAR_SCALE) });
    }
  }

  private tapStone(step: PathStep): void {
    if (this.s.locked || this.game || this.words) return;
    const rec = this.ladder.rec;
    if (!isOpen(rec, step)) {
      // A stone further along (or a stage still to come): no wrong taps, just point at the glowing one.
      const shape = this.stoneShapes.get(step.id);
      if (shape) tapNudge(this.s, shape, `stone-${step.id}`);
      this.s.say(line('letters.path.notyet'));
      const glow = glowingStep(rec);
      const at = PATH_BOARD.stones[pathWindow(rec, glow).indexOf(glow)];
      this.s.glow(at.x, at.y, PATH_BOARD.stone.radius + 16);
      return;
    }
    this.startStep(step);
  }

  /** Play a stone: the sitting is counted now (not when the bench opened). */
  private startStep(step: PathStep): void {
    const rec = this.ladder.rec;
    const fresh = starsOf(rec, step) === 0;
    const third = !fresh && step === glowingStep(rec) && waitingOnMastery(rec);
    this.before = { stars: starsOf(rec, step), open: new Set(openSteps(rec).map((st) => st.id)) };
    this.step = step;
    if (step.stage === 'blend' || step.stage === 'words') {
      this.startWords(step, third);
      return;
    }
    this.game = new SoundBench(this.s.mode, this.s.rng, rec, {
      plan: (r, rng) => planStepSitting(r, rng, step),
      tiles: (r) => tileSounds(r, step, introducedSounds(r)),
    });
    this.ladder.save();
    markState('pathStep', step.id);
    this.clearBoard();
    this.s.clearTarget();
    this.mouth.setVisible(true);
    this.mouthZone = notAnAnswer(tapZone(this.s, MOUTH.x, MOUTH.y, MOUTH_CARD.width, MOUTH_CARD.height, () => this.replay()).setName('mouth'));
    this.showRound();
    const opening = fresh ? line('letters.path.new') : third ? line('letters.path.third') : line('letters.path.again');
    this.s.hear([opening, ...this.asked()]);
  }

  /** Play a Blend or Words stone (pathWordsView.ts); the sitting is counted as it starts. */
  private startWords(step: PathStep, third: boolean): void {
    markState('pathStep', step.id);
    this.clearBoard();
    this.s.clearTarget();
    this.words = new PathWordsPlay(this.s, this.ladder.rec, step, {
      points: (n) => this.points.set(n),
      save: () => this.ladder.save(),
      done: () => this.endSitting(),
    });
    const opening = third ? line('letters.path.third') : step.stage === 'blend' ? line('letters.path.blend') : line('letters.path.words');
    this.words.start(opening);
  }

  /** The sitting is over: back to the board, the stars fill in, then the game's own star. */
  private endSitting(): void {
    const rec = this.ladder.rec;
    const step = this.step!;
    refreshStars(rec);
    this.ladder.save();
    const now = starsOf(rec, step);
    const opened = openSteps(rec).some((st) => !this.before.open.has(st.id));
    this.clear();
    this.mouth.setVisible(false);
    this.mouthZone?.destroy();
    this.mouthZone = undefined;
    this.game = undefined;
    this.words?.destroy();
    this.words = undefined;
    const grew = Math.max(0, now - this.before.stars);
    this.showBoard(step, grew);
    this.s.clearTarget();
    const lines = [
      ...(grew > 0 ? [now >= 3 ? (step.stage === 'sounds' ? line('letters.path.star3') : line('letters.path.star3words')) : now === 2 ? line('letters.path.star2') : line('letters.path.star1')] : []),
      ...(opened ? [line('letters.path.open')] : []),
    ];
    // sayThenRun: the game always ends, even if a voice never reports the end of a line.
    this.s.time.delayedCall(300 + grew * 450, () => sayThenRun(this.s, lines, () => this.s.finish(grew > 0 ? line('letters.path.done') : line('letters.bench.done'))));
  }

  /** What the bench says to ask the current round. */
  private ask(): string[] {
    const r = this.game?.current;
    if (!r) return [];
    if (r.step === 'blend') return [line('letters.bench.blend')];
    // A sound never asked before is introduced first: "A new sound! Watch my mouth."
    const fresh = (this.ladder.rec.sounds[r.answer]?.attempts ?? 0) === 0;
    return [...(fresh ? [line('letters.bench.new')] : []), line('letters.bench.find'), cabinSoundLine(r.answer)];
  }

  /**
   * What is said as a round begins. A sound to find is a question, asked every time. How to play the
   * blend step is said once a sitting, not before every word (see PathWordsPlay.asked).
   */
  private asked(): string[] {
    const r = this.game?.current;
    if (!r) return [];
    if (r.step !== 'blend') return this.ask();
    if (this.toldBlend) return [];
    this.toldBlend = true;
    return this.ask();
  }

  private replay(): void {
    const r = this.game?.current;
    if (!r || this.s.locked) return;
    this.s.pop(this.mouth);
    this.s.sayChain(r.step === 'find' ? [cabinSoundLine(r.answer)] : r.sounds.map(cabinSoundLine));
  }

  private clear(): void {
    this.voice.clear();
    this.row?.destroy();
    this.row = undefined;
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
  }

  private showRound(): void {
    this.clear();
    const game = this.game;
    const r = game?.current;
    if (!game || !r) return;
    if (r.step === 'find') this.showFind(r);
    else this.showBlend(r);
    this.points.set(game.points);
  }

  private showFind(r: FindRound): void {
    markState('sound', r.answer);
    markState('bench', r.prompt.kind);
    // A rescaffolded sound gets the big mouth card.
    const big = r.prompt.scaffold ? 1.15 : 1;
    drawMouth(this.mouth, mouthOf(r.answer), MOUTH_CARD.width * big, MOUTH_CARD.height * big);
    this.s.pop(this.mouth);
    r.choices.forEach((id, i) => {
      const at = soundCardAt(i, r.choices.length);
      this.at.set(id, at);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      roundBox(g, 0, 0, SOUND_CARD.width, SOUND_CARD.height, TILE_COLORS[i % TILE_COLORS.length], Palette.ink, 30);
      const t = drawGrapheme(this.s, g, id, SOUND_CARD.height);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 300, delay: i * 80, ease: 'Back.easeOut' });
      const zone = tapZone(this.s, at.x, at.y, SOUND_CARD.width, SOUND_CARD.height, () => this.answer(id, g)).setName(`bench-${id}`);
      this.roundObjects.push(g, zone);
      if (t) this.roundObjects.push(t);
    });
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private showBlend(r: BlendRound): void {
    markState('word', r.answer);
    markState('bench', 'blend');
    drawMouth(this.mouth, mouthOf(r.sounds[0]), MOUTH_CARD.width, MOUTH_CARD.height);
    const n = r.sounds.length;
    this.row = new SlideRow(this.s, {
      at: r.sounds.map((_, i) => slideTileAt(i, n, BENCH_CX, SLED_TRACK_Y)),
      width: SLIDE_TILE.width,
      height: SLIDE_TILE.height,
      face: (i, g) => {
        const t = drawGrapheme(this.s, g, r.sounds[i], SLIDE_TILE.height);
        if (t) this.roundObjects.push(t);
      },
      reach: (i) => {
        const game = this.game;
        if (!game) return;
        const said = game.slide(i);
        if (said.length === 0) return;
        this.row?.light(game.track.passed);
        // Each sound is said in full, in turn, however fast the finger goes (SlideVoice); the mouth card
        // changes as each one is said.
        for (const sound of said) this.mouthFor.set(cabinSoundLine(sound), sound);
        this.voice.add(said.map(cabinSoundLine));
        if (game.track.complete) {
          const target = this.at.get(r.answer)!;
          this.s.setTarget(target.x, target.y);
          // The sounds still waiting, then the whole word, and the pictures wait until it has been said
          // (founder, 2026-12-25).
          this.voice.finish([wordLine(r.answer)]);
        } else {
          // The next tile to slide over (a child who taps tile by tile, and the tests, follow it).
          const next = slideTileAt(game.track.passed, n, BENCH_CX, SLED_TRACK_Y);
          this.s.setTarget(next.x, next.y);
        }
      },
      tooFar: (i) => this.game?.track.tooFar(i) ?? false,
      name: 'slide-track',
    });
    r.choices.forEach((w, i) => {
      const at = sledChoiceAt(i, r.choices.length, BENCH_CX);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, SLED_CARD.width, SLED_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, this.game!.word(w).picture, at.x, at.y, SLED_CARD.width - 40, SLED_CARD.height - 40);
      const z = tapZone(this.s, at.x, at.y, SLED_CARD.width, SLED_CARD.height, () => this.answer(w, pic)).setName(`bench-${w}`);
      this.roundObjects.push(g, pic, z);
    });
    const first = slideTileAt(0, n, BENCH_CX, SLED_TRACK_Y);
    this.s.setTarget(first.x, first.y);
  }

  private answer(choice: string, obj: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image): void {
    const game = this.game;
    if (this.s.locked || !game) return;
    const r = game.current;
    if (!r) return;
    if (r.step === 'blend' && !game.track.complete) {
      // A picture before the slide is not wrong: it answers, and points at the slide.
      tapNudge(this.s, obj, `bench-${choice}`);
      // The reminder never cuts a sound off, and is not said over and over.
      if (!this.voice.busy && this.s.time.now - this.remindedAt > REMIND_EVERY_MS) {
        this.remindedAt = this.s.time.now;
        this.s.say(line('letters.bench.blend'));
      }
      const next = slideTileAt(game.track.passed, r.sounds.length, BENCH_CX, SLED_TRACK_Y);
      this.s.glow(next.x, next.y, SLIDE_TILE.width / 2 + 20);
      return;
    }
    // The sounds and the word are still being said (the wait can end early if something else spoke).
    if (this.voice.busy) return;
    const out = game.answer(choice);
    this.ladder.save();
    const again = r.step === 'find' ? [cabinSoundLine(r.answer)] : [...r.sounds.map(cabinSoundLine), wordLine(r.answer)];
    this.s.feedback(out, {
      say: again,
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, (r.step === 'find' ? SOUND_CARD.width : SLED_CARD.width) / 2 + 20);
        this.s.pop(this.mouth);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(obj);
    if (out.verdict !== 'right') return;
    this.points.set(game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.voice.clear();
    bounce(this.s, obj, 1.25, { duration: 160 });
    // A found sound is said again with its letter's name: "Sss. S."
    const echo = r.step === 'find' ? [cabinSoundLine(r.answer), ...(r.answer.length === 1 ? [nameLine(r.answer)] : [])] : [wordLine(r.answer)];
    sayThenRun(this.s, echo, () => {
      if (out.done) {
        // Stays locked: the board's stones wait while the stars fill in and the game ends.
        this.endSitting();
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.asked());
      });
    });
  }
}
