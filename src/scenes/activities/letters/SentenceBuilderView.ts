import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { SentenceBuilder, sentenceLineId as sentenceId, type Motion, type Sentence } from '../../../core/activities/letters/sentence-builder';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawWord, wordWidth } from './draw';
import { addPicture, Points, roundBox, sayThenRun } from './kit';
import { SENTENCE_PICTURE, SENTENCE_PICTURE_BOX, SENTENCE_TILE_H, sentenceSlotAt, sentenceTileAt, sentenceTileW } from './layout';
import { pointerTravel } from '../../hiDpi';
import { notAnAnswer } from '../cueMarks';

// Every sentence is spoken (the lines test reads this prefix).
const SENTENCE_LINES = new Set(lineGroup('letters.sentence.'));
function sentenceLineId(s: Sentence): string {
  const id = sentenceId(s);
  if (!SENTENCE_LINES.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

interface Tile {
  i: number;
  word: string;
  box: Phaser.GameObjects.Container;
  home: { x: number; y: number };
}

/**
 * Sentence builder (SP-14): a picture, a row of empty slots and the word
 * tiles below. Tap a tile (or drag it up) and it goes into the next slot when
 * it is the word that comes next; otherwise it slides back home with a hint.
 * The built sentence is read aloud and the picture moves. Tap the picture to
 * hear the sentence again.
 */
export class SentenceBuilderView implements ActivityView {
  private readonly game: SentenceBuilder;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private tiles: Tile[] = [];
  private glowRing: Phaser.GameObjects.Graphics | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new SentenceBuilder(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(10);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.sentences.intro'), ...(this.game.config.extra > 0 ? [line('letters.sentences.intro-hard')] : []), ...this.sentence()];
  }

  private sentence(): string[] {
    const r = this.game.current;
    return r ? [sentenceLineId(r.sentence)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.glowRing = null;
    const r = this.game.current;
    if (!r) return;
    markState('word', r.sentence.id);
    const n = r.sentence.words.length;
    const frame = this.s.add.graphics();
    roundBox(frame, SENTENCE_PICTURE.x, SENTENCE_PICTURE.y, SENTENCE_PICTURE_BOX.width, SENTENCE_PICTURE_BOX.height, Palette.white, Palette.snowShade, 30);
    const pic = addPicture(this.s, r.sentence.picture, SENTENCE_PICTURE.x, SENTENCE_PICTURE.y, SENTENCE_PICTURE_BOX.width - 40, SENTENCE_PICTURE_BOX.height - 30);
    notAnAnswer(pic).setName('sentence-picture').setInteractive({ useHandCursor: true });
    pic.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (this.s.locked) return;
      this.s.pop(pic);
      this.s.sayChain(this.sentence());
    });
    this.roundObjects.push(frame, pic);

    // The empty slots, and the full stop after the last one.
    const w = sentenceTileW(n);
    const slots = this.s.add.graphics();
    for (let i = 0; i < n; i++) {
      const at = sentenceSlotAt(i, n);
      slots.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - w / 2, at.y - SENTENCE_TILE_H / 2, w, SENTENCE_TILE_H, 18);
      slots.lineStyle(4, Palette.wood, 1).strokeRoundedRect(at.x - w / 2, at.y - SENTENCE_TILE_H / 2, w, SENTENCE_TILE_H, 18);
    }
    const last = sentenceSlotAt(n - 1, n);
    slots.fillStyle(Palette.ink, 1).fillCircle(last.x + w / 2 + 12, last.y + 28, 7);
    this.roundObjects.push(slots);

    const m = r.tiles.length;
    this.tiles = r.tiles.map((word, i) => {
      const home = sentenceTileAt(i, m);
      const box = this.tile(word, sentenceTileW(m)).setPosition(home.x, home.y);
      box.setSize(sentenceTileW(m), SENTENCE_TILE_H).setName(`tile-${i}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const tile = { i, word, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
        // A tap (not the end of a drag) places the tile.
        if (pointerTravel(p) < 12) this.place(tile);
      });
      box.setScale(0);
      this.s.tweens.add({ targets: box, scale: 1, duration: 260, delay: i * 80, ease: 'Back.easeOut' });
      this.roundObjects.push(box);
      return tile;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  /** A word tile: a yellow card with the word drawn from our own letters. */
  private tile(word: string, w: number): Phaser.GameObjects.Container {
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, w, SENTENCE_TILE_H, Palette.sun, Palette.ink, 18);
    const k = Math.min(0.75, (w - 30) / wordWidth(word, 1));
    drawWord(g, word, 0, 0, k);
    return this.s.add.container(0, 0, [g]);
  }

  /** The due tile is the target; at L1 the first one glows. */
  private updateTarget(): void {
    this.glowRing?.destroy();
    this.glowRing = null;
    const r = this.game.current;
    const due = this.game.dueTile;
    if (!r || due < 0) return this.s.clearTarget();
    const at = sentenceTileAt(due, r.tiles.length);
    this.s.setTarget(at.x, at.y);
    if (this.game.glowTile >= 0) {
      const w = sentenceTileW(r.tiles.length);
      const ring = this.s.add.graphics().setDepth(1);
      ring.lineStyle(8, Palette.gold, 1).strokeRoundedRect(at.x - w / 2 - 10, at.y - SENTENCE_TILE_H / 2 - 10, w + 20, SENTENCE_TILE_H + 20, 24);
      this.s.tweens.add({ targets: ring, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      this.glowRing = ring;
      this.roundObjects.push(ring);
    }
  }

  /** A dragged tile let go: up near the slots it is tried; anywhere else it goes home. */
  private drop(obj: Phaser.GameObjects.Container): void {
    const tile = this.tiles.find((t) => t.box === obj);
    if (!tile) return;
    if (this.s.locked) return this.goHome(tile);
    const r = this.game.current;
    if (r && obj.y < sentenceSlotAt(0, r.sentence.words.length).y + 90) this.place(tile);
    else this.goHome(tile);
  }

  private goHome(tile: Tile): void {
    this.s.tweens.add({ targets: tile.box, x: tile.home.x, y: tile.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => tile.box.setDepth(0) });
  }

  private place(tile: Tile): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const slot = r.placed;
    const out = this.game.place(tile.i);
    this.s.feedback(out, {
      // Every tile goes to the next place in the row: the answer is the tile.
      answer: tile.i,
      say: [line('letters.sentences.again'), ...this.sentence()],
      show: () => {
        const due = this.game.dueTile;
        if (due >= 0) {
          const at = sentenceTileAt(due, r.tiles.length);
          this.s.glow(at.x, at.y, sentenceTileW(r.tiles.length) / 2 + 10);
        }
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(tile);
      this.s.time.delayedCall(240, () => this.s.shake(tile.box));
      return;
    }
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    tile.box.disableInteractive();
    const n = r.sentence.words.length;
    const at = sentenceSlotAt(slot, n);
    const w = sentenceTileW(n);
    this.s.tweens.add({
      targets: tile.box,
      x: at.x,
      y: at.y,
      scaleX: w / sentenceTileW(r.tiles.length),
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => tile.box.setDepth(0),
    });
    if (!out.roundDone) return this.updateTarget();
    this.s.locked = true;
    this.s.clearTarget();
    this.glowRing?.destroy();
    const pic = this.roundObjects.find((o) => o.name === 'sentence-picture') as Phaser.GameObjects.Image | undefined;
    if (pic) this.move(pic, r.sentence.motion);
    sayThenRun(this.s, [line('letters.sentences.built'), sentenceLineId(r.sentence)], () => {
      if (out.done) return this.s.finish(line('letters.sentences.done'));
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.sentence());
      });
    });
  }

  /** The picture acts out the sentence. */
  private move(pic: Phaser.GameObjects.Image, motion: Motion): void {
    const t = this.s.tweens;
    switch (motion) {
      case 'hop':
        return void thereAndBack(this.s, pic, { y: (rest) => rest - 40 }, { duration: 220, repeat: 2, ease: 'Quad.easeOut' });
      case 'run':
        return void thereAndBack(this.s, pic, { x: (rest) => rest + 60 }, { duration: 300, repeat: 1 });
      case 'spin':
        return void t.add({ targets: pic, angle: 360, duration: 900 });
      case 'wiggle':
        return void thereAndBack(this.s, pic, { angle: 10 }, { duration: 120, repeat: 4 });
      case 'grow':
        return void thereAndBack(this.s, pic, { scale: (rest) => rest * 1.25 }, { duration: 400 });
      case 'float':
        return void thereAndBack(this.s, pic, { y: (rest) => rest - 20 }, { duration: 500, repeat: 1, ease: 'Sine.easeInOut' });
      case 'nap':
        return void thereAndBack(this.s, pic, { scaleY: (rest) => rest * 0.9 }, { duration: 700, repeat: 1, ease: 'Sine.easeInOut' });
    }
  }
}
