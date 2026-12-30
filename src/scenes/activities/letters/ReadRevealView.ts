import Phaser from 'phaser';
import { line } from '../../../content';
import { ReadReveal } from '../../../core/activities/letters/read-reveal';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { CabinLadder, cabinSoundLine, drawGrapheme, SlideRow, SlideVoice } from './cabin';
import { drawWord } from './draw';
import { addPicture, anyWordLine, Points, roundBox } from './kit';
import { BOOK_PICTURE, BOOK_PICTURE_BOX, BOOK_TRACK_Y, SENTENCE_TILE, SLED_CX, SLIDE_TILE, slideTileAt } from './layout';

/** A finger lifted part way and stayed away this long: the page reminds, once, to slide to the end. */
const REMIND_AFTER_MS = 6000;

/**
 * Story Book (Reading Cabin, PANT-2636): slide a finger under the word; each
 * sound plays as the finger passes it, and once read to the end the picture
 * paints itself in and the page turns. Nothing here is ever wrong.
 */
export class ReadRevealView implements ActivityView {
  private readonly game: ReadReveal;
  private readonly points: Points;
  private readonly pageObjects: Phaser.GameObjects.GameObject[] = [];
  private row?: SlideRow;
  private readonly voice: SlideVoice;
  /** The one reminder a page may give, a while after a finger lifted part way. */
  private reminder?: Phaser.Time.TimerEvent;
  private reminded = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new ReadReveal(s.mode, s.rng, new CabinLadder(s).rec);
    this.points = new Points(s);
    this.voice = new SlideVoice(s);
    this.showPage();
  }

  intro(): string[] {
    return [line('letters.book.intro')];
  }

  /** A word page says sounds; a sentence page says whole words. */
  private tileLine(tile: string, sentence: boolean): string {
    return sentence ? anyWordLine(tile) : cabinSoundLine(tile);
  }

  private showPage(): void {
    this.voice.clear();
    this.reminder?.remove();
    this.reminded = false;
    this.row?.destroy();
    this.pageObjects.forEach((o) => o.destroy());
    this.pageObjects.length = 0;
    const p = this.game.current;
    if (!p) return;
    markState('word', p.text);
    // The page, and the picture's frame waiting to be painted.
    const frame = this.s.add.graphics();
    roundBox(frame, BOOK_PICTURE.x, BOOK_PICTURE.y, BOOK_PICTURE_BOX.width + 30, BOOK_PICTURE_BOX.height + 30, Palette.cream, Palette.woodDark, 30);
    this.pageObjects.push(frame);
    const tile = p.sentence ? SENTENCE_TILE : SLIDE_TILE;
    const n = p.tiles.length;
    this.row = new SlideRow(this.s, {
      at: p.tiles.map((_, i) => slideTileAt(i, n, SLED_CX, BOOK_TRACK_Y, tile.step)),
      width: tile.width,
      height: tile.height,
      face: (i, g) => {
        if (p.sentence) drawWord(g, p.tiles[i], 0, 0, Math.min(0.6, 1.6 / p.tiles[i].length));
        else {
          const t = drawGrapheme(this.s, g, p.tiles[i], tile.height);
          if (t) this.pageObjects.push(t);
        }
      },
      reach: (i) => {
        const said = this.game.slide(i);
        if (said.length === 0) return;
        this.row?.light(this.game.track.passed);
        this.reminder?.remove();
        // Each sound (or word) is said in full, in turn, however fast the finger goes (SlideVoice).
        this.voice.add(said.map((t) => this.tileLine(t, p.sentence)));
      },
      tooFar: (i) => this.game.track.tooFar(i),
      lift: () => this.lift(),
      name: 'slide-track',
    });
    this.points.set(this.game.points);
    const first = slideTileAt(0, n, SLED_CX, BOOK_TRACK_Y, tile.step);
    this.s.setTarget(first.x, first.y);
  }

  private lift(): void {
    if (this.s.locked) return;
    const p = this.game.current;
    if (!p) return;
    const passed = this.game.track.passed;
    const out = this.game.finishPage();
    if (out.verdict !== 'right') {
      // Lifted part way: never a miss, and nothing is said at once. Tapping the tiles one by one is reading
      // too, and a reminder on every lift cut each sound off ("slide, slide, slide": founder, 2026-12-25).
      // Only a finger that has stayed away a while gets the reminder, once a page.
      this.reminder?.remove();
      if (passed > 0 && !this.reminded) {
        this.reminder = this.s.time.delayedCall(REMIND_AFTER_MS, () => {
          if (this.s.locked || this.voice.busy || this.reminded) return;
          this.reminded = true;
          this.s.say(line('letters.book.again'));
        });
      }
      return;
    }
    this.reminder?.remove();
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    // The picture paints itself in.
    const pic = addPicture(this.s, p.picture, BOOK_PICTURE.x, BOOK_PICTURE.y, BOOK_PICTURE_BOX.width, BOOK_PICTURE_BOX.height);
    const k = pic.scale;
    pic.setScale(k * 0.6).setAlpha(0);
    this.s.tweens.add({ targets: pic, alpha: 1, scale: k, duration: 600, ease: 'Back.easeOut' });
    this.pageObjects.push(pic);
    markState('painted', p.picture);
    // The last page: "all done" shows at once, and the page is still read out before the star.
    if (out.done) this.s.allDone();
    // The sounds still waiting are said first, then the page is read out: "p, i, t. Pit."
    const read = p.sentence ? p.tiles.map(anyWordLine) : [anyWordLine(p.text)];
    this.voice.finish(read, () => {
      if (out.done) {
        this.s.finish(line('letters.book.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showPage();
      });
    });
  }
}
