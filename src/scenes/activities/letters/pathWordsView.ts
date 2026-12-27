import Phaser from 'phaser';
import { line } from '../../../content';
import type { LadderRecord } from '../../../core/activities/letters/phonemeLadder';
import { PathWordsGame, pictureOf, type BlendWordRound, type ReadWordRound, type TrickyRound } from '../../../core/activities/letters/pathWords';
import type { PathStep } from '../../../core/activities/letters/readingPath';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { bounce } from '../../steady';
import { tapNudge } from '../../tapNudge';
import type { ActivityScene } from '../ActivityScene';
import { tapZone } from '../common';
import { cabinSoundLine, drawGrapheme, REMIND_EVERY_MS, SlideRow, SlideVoice } from './cabin';
import { drawWord, wordWidth } from './draw';
import { addPicture, roundBox, sayThenRun, sightLine, wordLine } from './kit';
import {
  PATH_TRICKY_CARD,
  PATH_WORD,
  PATH_WORD_CARD,
  pathTrickyAt,
  SLED_CARD,
  SLED_CX,
  SLED_TRACK_Y,
  sledChoiceAt,
  SLIDE_TILE,
  slideTileAt,
} from './layout';
import { notAnAnswer } from '../cueMarks';

type Shown = Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;

/**
 * A Blend or Words stone on the reading path, played (pathWords.ts has the
 * rules). Blend: slide under the sounds, hear the word, tap its picture (or,
 * for a word with no picture, just read it). Words: read a whole word and tap
 * its picture (tap the word to hear its sounds), and find tricky words by how
 * they look. The Sound Bench view owns the board around it and calls `onDone`
 * once the last round is answered (the stars are already counted then).
 */
export class PathWordsPlay {
  readonly game: PathWordsGame;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private row?: SlideRow;
  private readonly at = new Map<string, { x: number; y: number }>();
  /** The first tricky word of the sitting says what a tricky word is (set when its round is shown). */
  private trickySeen = false;
  private explainTricky = false;
  private readonly voice: SlideVoice;
  /** The how-to-play lines already said on this stone. */
  private readonly told = new Set<string>();
  private remindedAt = -Infinity;

  constructor(
    private readonly s: ActivityScene,
    rec: LadderRecord,
    readonly step: PathStep,
    private readonly hooks: { points: (n: number) => void; save: () => void; done: () => void },
  ) {
    this.game = new PathWordsGame(s.mode, s.rng, rec, step);
    this.voice = new SlideVoice(s);
    hooks.save();
  }

  /** Show the first round and say the stone's opening, then what to do. */
  start(opening: string): void {
    this.showRound();
    this.s.hear([opening, ...this.asked()]);
  }

  /** What the guide says to ask the current round. */
  ask(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (r.kind === 'blend') return [r.choices.length > 0 ? line('letters.bench.blend') : line('letters.path.slide')];
    if (r.kind === 'read') return [line('letters.path.read')];
    return [...(this.explainTricky ? [line('letters.path.tricky')] : []), line('letters.path.findword'), sightLine(r.word)];
  }

  /**
   * What is said as a round begins. A tricky word is a question, asked every time. How to play a blend or
   * a read round is said once a stone, not before every word: said each time, a child who is already
   * sliding cuts it off, and all she hears is "slide, slide, slide" (founder, 2026-12-25). The guide
   * button says it again (`ask`), and so does a picture tapped before the slide.
   */
  private asked(): string[] {
    const r = this.game.current;
    if (!r) return [];
    const ask = this.ask();
    if (r.kind === 'tricky') return ask;
    const how = ask.filter((id) => !this.told.has(id));
    how.forEach((id) => this.told.add(id));
    return how;
  }

  destroy(): void {
    this.clear();
  }

  private clear(): void {
    this.voice.clear();
    this.row?.destroy();
    this.row = undefined;
    this.objects.forEach((o) => o.destroy());
    this.objects.length = 0;
    this.at.clear();
  }

  private showRound(): void {
    this.clear();
    const r = this.game.current;
    if (!r) return;
    markState('pathRound', r.kind);
    markState('word', r.word);
    markState('pathChoices', r.choices.join(' '));
    if (r.kind === 'blend') this.showBlend(r);
    else if (r.kind === 'read') this.showRead(r);
    else this.showTricky(r);
    this.hooks.points(this.game.points);
  }

  // Blend ------------------------------------------------------------------------

  private showBlend(r: BlendWordRound): void {
    const n = r.sounds.length;
    // A word with no picture sits in the middle; one with pictures sits on the track above them.
    const y = r.choices.length > 0 ? SLED_TRACK_Y : PATH_WORD.y + 80;
    this.row = new SlideRow(this.s, {
      at: r.sounds.map((_, i) => slideTileAt(i, n, SLED_CX, y)),
      width: SLIDE_TILE.width,
      height: SLIDE_TILE.height,
      face: (i, g) => {
        const t = drawGrapheme(this.s, g, r.sounds[i], SLIDE_TILE.height);
        if (t) this.objects.push(t);
      },
      reach: (i) => this.reach(r, i, y),
      tooFar: (i) => this.game.track.tooFar(i),
      name: 'slide-track',
    });
    this.pictures(r);
    const first = slideTileAt(0, n, SLED_CX, y);
    this.s.setTarget(first.x, first.y);
  }

  private reach(r: BlendWordRound, i: number, y: number): void {
    const said = this.game.slide(i);
    if (said.length === 0) return;
    this.row?.light(this.game.track.passed);
    // Each sound is said in full, in turn, however fast the finger goes (SlideVoice).
    this.voice.add(said.map(cabinSoundLine));
    if (!this.game.track.complete) {
      // The next tile to slide over (a child who taps tile by tile, and the tests, follow it).
      const next = slideTileAt(this.game.track.passed, r.sounds.length, SLED_CX, y);
      this.s.setTarget(next.x, next.y);
      return;
    }
    // The end of the word: the sounds still waiting, then the whole word, so a child in a hurry still
    // hears "p, a, n. Pan." (founder, 2026-12-25).
    if (r.choices.length > 0) {
      const target = this.at.get(r.word)!;
      this.s.setTarget(target.x, target.y);
      // The pictures wait until it has been said.
      this.voice.finish([wordLine(r.word)]);
      return;
    }
    // Nothing to pick: reading the word to the end is the round.
    this.s.locked = true;
    this.s.clearTarget();
    this.voice.finish([wordLine(r.word)], () => this.afterRight(this.game.slideDone()));
  }

  /** Picture cards to choose from (a blend or a read round). */
  private pictures(r: BlendWordRound | ReadWordRound): void {
    r.choices.forEach((w, i) => {
      const at = sledChoiceAt(i, r.choices.length, SLED_CX);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, SLED_CARD.width, SLED_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, pictureOf(w)!, at.x, at.y, SLED_CARD.width - 40, SLED_CARD.height - 40);
      const z = tapZone(this.s, at.x, at.y, SLED_CARD.width, SLED_CARD.height, () => this.answer(w, pic)).setName(`path-${w}`);
      this.objects.push(g, pic, z);
    });
  }

  // Read -------------------------------------------------------------------------

  private showRead(r: ReadWordRound): void {
    const g = this.wordCard(r.word, PATH_WORD.x, PATH_WORD.y, PATH_WORD_CARD.width, PATH_WORD_CARD.height, Palette.cream);
    const z = notAnAnswer(tapZone(this.s, PATH_WORD.x, PATH_WORD.y, PATH_WORD_CARD.width, PATH_WORD_CARD.height, () => this.help(g)).setName('path-word'));
    this.objects.push(z);
    this.pictures(r);
    const target = this.at.get(r.word)!;
    this.s.setTarget(target.x, target.y);
  }

  /** Tapping the word: its sounds, then the word (counted once as a help). */
  private help(g: Phaser.GameObjects.Graphics): void {
    const r = this.game.current;
    if (this.s.locked || !r || r.kind !== 'read') return;
    this.game.help();
    markState('pathHelped', this.game.helped);
    this.s.pop(g);
    this.s.sayChain([...r.sounds.map(cabinSoundLine), wordLine(r.word)]);
  }

  // Tricky -----------------------------------------------------------------------

  private showTricky(r: TrickyRound): void {
    this.explainTricky = !this.trickySeen;
    this.trickySeen = true;
    r.choices.forEach((w, i) => {
      const at = pathTrickyAt(i, r.choices.length);
      this.at.set(w, at);
      const g = this.wordCard(w, at.x, at.y, PATH_TRICKY_CARD.width, PATH_TRICKY_CARD.height, i % 2 === 0 ? Palette.cream : Palette.portalLight);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 300, delay: i * 80, ease: 'Back.easeOut' });
      const z = tapZone(this.s, at.x, at.y, PATH_TRICKY_CARD.width, PATH_TRICKY_CARD.height, () => this.answer(w, g)).setName(`path-${w}`);
      this.objects.push(z);
    });
    const target = this.at.get(r.word)!;
    this.s.setTarget(target.x, target.y);
  }

  /** A card with a word written on it (drawn letters, the way the game writes words). */
  private wordCard(word: string, x: number, y: number, w: number, h: number, fill: number): Phaser.GameObjects.Graphics {
    const g = this.s.add.graphics({ x, y });
    roundBox(g, 0, 0, w, h, fill, Palette.ink, 30);
    drawWord(g, word, 0, 0, Math.min(0.9, (w - 60) / wordWidth(word, 1), (h - 30) / 120));
    this.objects.push(g);
    return g;
  }

  // Answers ----------------------------------------------------------------------

  private answer(choice: string, obj: Shown): void {
    const r = this.game.current;
    if (this.s.locked || !r) return;
    if (r.kind === 'blend' && !this.game.track.complete) {
      // A picture before the slide is not wrong: it answers, and points at the slide.
      tapNudge(this.s, obj, `path-${choice}`);
      // The reminder never cuts a sound off, and is not said over and over.
      if (!this.voice.busy && this.s.time.now - this.remindedAt > REMIND_EVERY_MS) {
        this.remindedAt = this.s.time.now;
        this.s.say(line('letters.bench.blend'));
      }
      const next = slideTileAt(this.game.track.passed, r.sounds.length, SLED_CX, SLED_TRACK_Y);
      this.s.glow(next.x, next.y, SLIDE_TILE.width / 2 + 20);
      return;
    }
    // The sounds and the word are still being said (the wait can end early if something else spoke).
    if (this.voice.busy) return;
    const out = this.game.answer(choice);
    this.hooks.save();
    markState('pathHelped', this.game.helped);
    const again = r.kind === 'tricky' ? [sightLine(r.word)] : [...r.sounds.map(cabinSoundLine), wordLine(r.word)];
    this.s.feedback(out, {
      say: again,
      show: () => {
        const at = this.at.get(r.word);
        if (at) this.s.glow(at.x, at.y, (r.kind === 'tricky' ? PATH_TRICKY_CARD.width : SLED_CARD.width) / 2 + 20);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(obj);
    if (out.verdict !== 'right') return;
    this.s.locked = true;
    this.s.clearTarget();
    this.voice.clear();
    bounce(this.s, obj, 1.25, { duration: 160 });
    sayThenRun(this.s, [r.kind === 'tricky' ? sightLine(r.word) : wordLine(r.word)], () => this.afterRight(out));
  }

  /** A round was answered right (the scene is locked): the next round, or the end. */
  private afterRight(out: { done: boolean }): void {
    this.hooks.points(this.game.points);
    this.hooks.save();
    if (out.done) {
      // Stays locked: the board comes back with the stars.
      this.clear();
      this.hooks.done();
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(700, () => {
      this.s.locked = false;
      this.showRound();
      this.s.hear(this.asked());
    });
  }
}
