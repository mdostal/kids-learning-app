import Phaser from 'phaser';
import { line } from '../../../content';
import { CompoundWords, secondHalf } from '../../../core/activities/letters/compound-words';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawWord, wordWidth } from './draw';
import { addPicture, checkMark, Points, roundBox, sayThenRun, wordLine } from './kit';
import { COMPOUND_FIRST, COMPOUND_PIECE, COMPOUND_RESULT, COMPOUND_SLOT, compoundPieceAt } from './layout';
import { notAnAnswer } from '../cueMarks';

const KNOB = 26;

interface Piece {
  word: string;
  box: Phaser.GameObjects.Container;
  home: { x: number; y: number };
}

/**
 * Word puzzles (SP-19): the first half of a compound word is a puzzle piece on
 * the left, with a gap beside it. Drag the piece that fits into the gap (or
 * tap it, then the gap); the two words join, the new word is read and its
 * picture appears.
 */
export class CompoundWordsView implements ActivityView {
  private readonly game: CompoundWords;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private pieces: Piece[] = [];
  private selected: Piece | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new CompoundWords(s.mode, s.rng, s.level + 1);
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
    const first = this.game.current?.compound.first.word;
    const intro = this.game.pictures ? line('letters.compound.intro') : line('letters.compound.intro-words');
    return first ? [intro, wordLine(first)] : [intro];
  }

  /** A puzzle piece: a card with a knob on its left (the second halves) or a notch on its right (the first half). */
  private piece(word: string, picture: string | undefined, knob: boolean): Phaser.GameObjects.Container {
    const { width: w, height: h } = COMPOUND_PIECE;
    const g = this.s.add.graphics();
    const fill = knob ? Palette.sun : Palette.grassLight;
    const edge = knob ? Palette.sunDark : Palette.leafDark;
    if (knob) {
      g.fillStyle(fill, 1).fillCircle(-w / 2, 0, KNOB);
      g.lineStyle(6, edge, 1).strokeCircle(-w / 2, 0, KNOB);
    }
    roundBox(g, 0, 0, w, h, fill, edge, 22);
    if (knob) g.fillStyle(fill, 1).fillCircle(-w / 2, 0, KNOB - 3);
    else {
      // The notch the next piece's knob fits into.
      g.fillStyle(Palette.cream, 1).fillCircle(w / 2, 0, KNOB);
      g.lineStyle(6, edge, 1)
        .beginPath()
        .arc(w / 2, 0, KNOB, Math.PI / 2, (3 * Math.PI) / 2)
        .strokePath();
    }
    const parts: Phaser.GameObjects.GameObject[] = [g];
    const k = (size: number) => Math.min(size, (w - 50) / wordWidth(word, 1));
    if (picture) {
      parts.push(addPicture(this.s, picture, 0, -32, w - 70, h - 90));
      drawWord(g, word, 0, h / 2 - 34, k(0.5));
    } else drawWord(g, word, 0, 0, k(0.8));
    return this.s.add.container(0, 0, parts);
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.selected = null;
    const r = this.game.current;
    if (!r) return;
    const { compound } = r;
    markState('word', compound.word);
    markState('check', 'none');
    const pics = this.game.pictures;

    const first = this.piece(compound.first.word, pics ? compound.first.picture : undefined, false).setPosition(COMPOUND_FIRST.x, COMPOUND_FIRST.y);
    const firstZone = notAnAnswer(tapZone(this.s, COMPOUND_FIRST.x, COMPOUND_FIRST.y, COMPOUND_PIECE.width, COMPOUND_PIECE.height, () => {
      if (this.s.locked) return;
      this.s.pop(first);
      this.s.say(wordLine(compound.first.word));
    }).setName('compound-first'));
    // The gap: a dashed outline where the second half goes.
    const slot = this.s.add.graphics();
    slot.lineStyle(6, Palette.wood, 1);
    const { width: w, height: h } = COMPOUND_PIECE;
    const x0 = COMPOUND_SLOT.x - w / 2;
    const y0 = COMPOUND_SLOT.y - h / 2;
    for (let d = 0; d < w; d += 30) {
      slot.lineBetween(x0 + d, y0, x0 + Math.min(d + 16, w), y0);
      slot.lineBetween(x0 + d, y0 + h, x0 + Math.min(d + 16, w), y0 + h);
    }
    for (let d = 0; d < h; d += 30) slot.lineBetween(x0 + w, y0 + d, x0 + w, y0 + Math.min(d + 16, h));
    const slotZone = tapZone(this.s, COMPOUND_SLOT.x, COMPOUND_SLOT.y, w, h, () => {
      if (this.selected && !this.s.locked) this.place(this.selected);
    }).setName('compound-slot');
    this.roundObjects.push(first, firstZone, slot, slotZone);

    this.pieces = r.choices.map((word, i) => {
      const home = compoundPieceAt(i, r.choices.length);
      const box = this.piece(word, pics ? secondHalf(word)?.picture : undefined, true).setPosition(home.x, home.y);
      box.setSize(w, h).setName(`piece-${word}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const piece = { word, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.select(piece));
      box.setScale(0);
      this.s.tweens.add({
        targets: box,
        scale: 1,
        duration: 260,
        delay: i * 80,
        ease: 'Back.easeOut',
      });
      this.roundObjects.push(box);
      return piece;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private select(piece: Piece): void {
    if (this.s.locked) return;
    this.pieces.forEach((p) => p.box.setScale(1).setDepth(0));
    this.selected = piece;
    piece.box.setScale(1.06).setDepth(10);
    // Level 3 is for reading: the pieces are not read out.
    if (this.game.pictures) this.s.say(wordLine(piece.word));
    this.updateTarget();
  }

  /** A dragged piece let go: on the gap it is tried there; anywhere else it goes home (and stays picked). */
  private drop(obj: Phaser.GameObjects.Container): void {
    const piece = this.pieces.find((p) => p.box === obj);
    if (!piece || this.s.locked) return;
    if (Math.abs(obj.x - COMPOUND_SLOT.x) < 170 && Math.abs(obj.y - COMPOUND_SLOT.y) < 160) this.place(piece);
    else this.goHome(piece);
  }

  private goHome(piece: Piece): void {
    this.s.tweens.add({
      targets: piece.box,
      x: piece.home.x,
      y: piece.home.y,
      duration: 220,
      ease: 'Quad.easeOut',
    });
  }

  private place(piece: Piece): void {
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(piece.word);
    this.s.feedback(out, {
      // Every piece is put in the one gap: the answer is the piece.
      answer: piece.word,
      say: line('letters.compound.hint'),
      show: () => {
        const at = compoundPieceAt(r.choices.indexOf(r.answer), r.choices.length);
        this.s.glow(at.x, at.y, COMPOUND_PIECE.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(piece);
      this.s.time.delayedCall(240, () => this.s.shake(piece.box));
      return;
    }
    if (out.verdict !== 'right') return;
    this.selected = null;
    this.s.locked = true;
    markState('target', '');
    this.points.set(this.game.points);
    piece.box.disableInteractive().setScale(1).setDepth(0);
    // The piece clicks into the gap; the joined word's picture pops in.
    this.s.tweens.add({
      targets: piece.box,
      x: COMPOUND_SLOT.x,
      y: COMPOUND_SLOT.y,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => this.s.pop(piece.box),
    });
    const { compound } = r;
    this.s.time.delayedCall(350, () => {
      const frame = this.s.add.graphics();
      roundBox(frame, COMPOUND_RESULT.x, COMPOUND_RESULT.y, 300, 280, Palette.white, Palette.snowShade, 30);
      const pic = addPicture(this.s, compound.picture, COMPOUND_RESULT.x, COMPOUND_RESULT.y - 20, 240, 200);
      const g = this.s.add.graphics();
      drawWord(g, compound.word, COMPOUND_RESULT.x, COMPOUND_RESULT.y + 105, Math.min(0.55, 260 / wordWidth(compound.word, 1)));
      const scale = pic.scale;
      pic.setScale(0);
      this.s.tweens.add({
        targets: pic,
        scale,
        duration: 320,
        ease: 'Back.easeOut',
      });
      this.roundObjects.push(frame, pic, g);
      checkMark(this.s, COMPOUND_SLOT.x + 100, COMPOUND_SLOT.y - 100);
      const ids = [line('letters.compound.joined'), wordLine(compound.first.word), wordLine(compound.second.word), wordLine(compound.word)];
      sayThenRun(this.s, ids, () => {
        if (out.done) {
          this.s.finish(line('letters.compound.done'));
          return;
        }
        this.s.praise();
        this.s.locked = false;
        this.showRound();
        const next = this.game.current?.compound.first.word;
        if (next) this.s.hear([wordLine(next)]);
      });
    });
  }

  /** For the e2e tests: the right piece, then the gap once it is picked. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (this.selected?.word === r.answer) {
      this.s.setTarget(COMPOUND_SLOT.x, COMPOUND_SLOT.y);
      return;
    }
    const at = compoundPieceAt(r.choices.indexOf(r.answer), r.choices.length);
    this.s.setTarget(at.x, at.y);
  }
}
