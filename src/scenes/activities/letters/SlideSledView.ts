import Phaser from 'phaser';
import { line } from '../../../content';
import { SlideBlend } from '../../../core/activities/letters/slide-blend';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { CabinLadder, cabinSoundLine, drawGrapheme, REMIND_EVERY_MS, SlideRow, SlideVoice } from './cabin';
import { addPicture, Points, roundBox, sayThenRun, wordLine } from './kit';
import { SLED_CARD, SLED_CX, SLED_TRACK_Y, sledChoiceAt, SLIDE_TILE, slideTileAt } from './layout';

/**
 * Slide Sled (Reading Cabin, PANT-2636): push the sled along the word's
 * letters; each sound plays as the sled passes it, then the whole word. Then
 * tap the word's picture. A picture tap before the ride just asks for the ride.
 */
export class SlideSledView implements ActivityView {
  private readonly game: SlideBlend;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private row?: SlideRow;
  private readonly voice: SlideVoice;
  private remindedAt = -Infinity;
  private at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new SlideBlend(s.mode, s.rng, new CabinLadder(s).rec, s.level + 1);
    this.points = new Points(s);
    this.voice = new SlideVoice(s);
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.sled.intro')];
  }

  private showRound(): void {
    this.voice.clear();
    this.row?.destroy();
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    markState('word', r.answer);
    const n = r.sounds.length;
    this.row = new SlideRow(this.s, {
      at: r.sounds.map((_, i) => slideTileAt(i, n, SLED_CX, SLED_TRACK_Y)),
      width: SLIDE_TILE.width,
      height: SLIDE_TILE.height,
      face: (i, g) => {
        const t = drawGrapheme(this.s, g, r.sounds[i], SLIDE_TILE.height);
        if (t) this.roundObjects.push(t);
      },
      reach: (i) => this.reach(i),
      tooFar: (i) => this.game.track.tooFar(i),
      rider: { key: Tex.Sled, width: 150, height: 110 },
      name: 'slide-track',
    });
    r.choices.forEach((w, i) => {
      const at = sledChoiceAt(i, r.choices.length);
      this.at.set(w, at);
      const g = this.s.add.graphics();
      roundBox(g, at.x, at.y, SLED_CARD.width, SLED_CARD.height, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, this.game.word(w).picture, at.x, at.y, SLED_CARD.width - 40, SLED_CARD.height - 40);
      const z = tapZone(this.s, at.x, at.y, SLED_CARD.width, SLED_CARD.height, () => this.answer(w, pic)).setName(`sled-${w}`);
      this.roundObjects.push(g, pic, z);
    });
    this.points.set(this.game.points);
    const first = slideTileAt(0, n, SLED_CX, SLED_TRACK_Y);
    this.s.setTarget(first.x, first.y);
  }

  private reach(i: number): void {
    const r = this.game.current;
    const said = this.game.slide(i);
    if (!r || said.length === 0) return;
    this.row?.light(this.game.track.passed);
    // Each sound is said in full, in turn, however fast the sled goes (SlideVoice).
    this.voice.add(said.map(cabinSoundLine));
    if (!this.game.track.complete) return;
    // The end of the track: the sounds still waiting, then the whole word, and the pictures wait until it
    // has been said, so a child in a hurry still hears "p, a, n. Pan." (founder, 2026-12-25).
    this.voice.finish([wordLine(r.answer)]);
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private answer(w: string, pic: Phaser.GameObjects.Image): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    if (!this.game.track.complete) {
      // Not wrong, just early: ride first. The reminder never cuts a sound off, and is not said over and over.
      if (!this.voice.busy && this.s.time.now - this.remindedAt > REMIND_EVERY_MS) {
        this.remindedAt = this.s.time.now;
        this.s.say(line('letters.sled.again'));
      }
      const first = slideTileAt(this.game.track.passed, r.sounds.length, SLED_CX, SLED_TRACK_Y);
      this.s.glow(first.x, first.y, SLIDE_TILE.width / 2 + 20);
      return;
    }
    // The sounds and the word are still being said (the wait can end early if something else spoke).
    if (this.voice.busy) return;
    const out = this.game.answer(w);
    this.s.feedback(out, {
      say: [line('letters.sled.again'), ...r.sounds.map(cabinSoundLine), wordLine(r.answer)],
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, SLED_CARD.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(pic);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.voice.clear();
    this.s.pop(pic);
    sayThenRun(this.s, [wordLine(r.answer)], () => {
      if (out.done) {
        this.s.finish(line('letters.sled.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
      });
    });
  }
}
