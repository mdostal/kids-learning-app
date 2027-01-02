import Phaser from 'phaser';
import { line } from '../../../content';
import { PictureWord } from '../../../core/activities/letters/picture-word';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawWord } from './draw';
import { addPicture, checkMark, Points, roundBox, sayThenRun, wordLine } from './kit';
import { CARD, cardAt, pictureAt, placedAt } from './layout';

const CARD_K = 0.8;

interface Card {
  word: string;
  box: Phaser.GameObjects.Container;
  home: { x: number; y: number };
}

/**
 * Picture and word (SP-08): three pictures and three word cards. Drag a card
 * onto its picture, or tap the card and then the picture.
 */
export class PictureWordView implements ActivityView {
  private readonly game: PictureWord;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private cards: Card[] = [];
  private selected: Card | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new PictureWord(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.picture.intro')];
  }

  /** In Hard's last level the words differ only in the middle letter (pan, pen, pin). */
  private get middle(): boolean {
    const r = this.game.current;
    return !!r && r.cards.every((c) => c.word[0] === r.cards[0].word[0]);
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.selected = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    r.pictures.forEach((w, i) => {
      const at = pictureAt(i);
      const frame = this.s.add.graphics();
      roundBox(frame, at.x, at.y, 270, 230, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, w.picture, at.x, at.y, 230, 190);
      const zone = tapZone(this.s, at.x, at.y, 270, 230, () => this.tapPicture(w.word, pic)).setName(`picture-${w.word}`);
      this.roundObjects.push(frame, pic, zone);
    });
    this.cards = r.cards.map((w, i) => {
      const home = cardAt(i);
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, CARD.width, CARD.height, Palette.cream, Palette.wood, 22);
      drawWord(g, w.word, 0, 0, CARD_K);
      const box = this.s.add.container(home.x, home.y, [g]).setSize(CARD.width, CARD.height).setName(`card-${w.word}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const card = { word: w.word, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.select(card));
      this.roundObjects.push(box);
      return card;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private select(card: Card): void {
    if (this.s.locked || this.game.current?.placed.has(card.word)) return;
    this.cards.forEach((c) => c.box.setScale(1).setDepth(0));
    this.selected = card;
    card.box.setScale(1.08).setDepth(10);
    // The card's word is heard before it is put down.
    if (this.game.spoken) this.s.sayAndWait([wordLine(card.word)]);
    this.updateTarget();
  }

  private tapPicture(word: string, pic: Phaser.GameObjects.Image): void {
    if (this.s.locked) return;
    if (!this.selected) {
      // No word is picked yet: the picture says its own word, so the press is heard.
      this.s.say(wordLine(word));
      this.s.pop(pic);
      return;
    }
    this.place(this.selected, word);
  }

  /** A dragged card let go: on a picture it is placed there; anywhere else it goes home (and stays picked). */
  private drop(obj: Phaser.GameObjects.Container): void {
    const card = this.cards.find((c) => c.box === obj);
    const r = this.game.current;
    if (!card || !r || this.s.locked) return;
    const i = r.pictures.findIndex((_, j) => {
      const at = pictureAt(j);
      return Math.abs(obj.x - at.x) < 150 && Math.abs(obj.y - at.y) < 150;
    });
    if (i < 0) {
      this.goHome(card);
      return;
    }
    this.place(card, r.pictures[i].word);
  }

  private goHome(card: Card): void {
    this.s.tweens.add({ targets: card.box, x: card.home.x, y: card.home.y, duration: 220, ease: 'Quad.easeOut' });
  }

  private place(card: Card, picture: string): void {
    const r = this.game.current;
    if (!r) return;
    const out = this.game.place(card.word, picture);
    this.s.feedback(out, {
      // The answer is the card and the picture: another card on this picture is another answer.
      answer: `${card.word}>${picture}`,
      say: this.middle ? line('letters.picture.hint-middle') : line('letters.picture.hint'),
      show: () => {
        const at = pictureAt(r.pictures.findIndex((w) => w.word === card.word));
        this.s.glow(at.x, at.y, 140);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(card);
      this.s.time.delayedCall(240, () => this.s.shake(card.box));
      return;
    }
    if (out.verdict !== 'right') return;
    this.selected = null;
    this.points.set(this.game.points);
    const to = placedAt(r.pictures.findIndex((w) => w.word === card.word));
    card.box.disableInteractive().setScale(1).setDepth(0);
    this.s.tweens.add({ targets: card.box, x: to.x, y: to.y, duration: 260, ease: 'Quad.easeOut', onComplete: () => this.s.pop(card.box) });
    if (!out.roundDone) {
      this.s.sayAndWait([wordLine(card.word)]);
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    markState('target', '');
    this.s.time.delayedCall(400, () => {
      checkMark(this.s, 590, 600);
      sayThenRun(this.s, [wordLine(card.word)], () => {
        if (out.done) {
          this.s.finish(line('letters.picture.done'));
          return;
        }
        this.s.praise();
        this.s.locked = false;
        this.showRound();
      });
    });
  }

  /** For the e2e tests: the next card to pick up, then its picture. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (this.selected) {
      const at = pictureAt(r.pictures.findIndex((w) => w.word === this.selected!.word));
      this.s.setTarget(at.x, at.y);
      return;
    }
    const next = this.cards.find((c) => !r.placed.has(c.word));
    if (next) this.s.setTarget(next.home.x, next.home.y);
  }
}
