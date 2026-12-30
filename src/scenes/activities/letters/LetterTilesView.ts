import Phaser from 'phaser';
import { line } from '../../../content';
import { LetterTiles, type TileRound } from '../../../core/activities/letters/letter-tiles';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawLetter } from './draw';
import { addPicture, checkMark, nameLine, Points, roundBox, sayThenRun, spelledLines, wordLine } from './kit';
import { tileAt, TILES_PICTURE, TILES_PICTURE_BOX, tileSlotAt, tileW } from './layout';
import { notAnAnswer } from '../cueMarks';

/** A loose tile: its letter, where it started, and its box. */
interface Tile {
  letter: string;
  home: { x: number; y: number };
  box: Phaser.GameObjects.Container;
}

/**
 * Letter tiles (SP-22): the word's picture above a tray of empty slots, and
 * the word's letters (plus extras from L2) as tiles below. Drag a tile into
 * the slot it belongs in (or tap it and it goes there); a wrong tile floats
 * back with a hint. The tray full: check mark, and the word spelled out loud.
 * Tap the picture to hear the word again.
 */
export class LetterTilesView implements ActivityView {
  private readonly game: LetterTiles;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private tiles: Tile[] = [];
  private slots: { round: TileRound; graphics: Phaser.GameObjects.Graphics[] } | null = null;
  private dragged = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new LetterTiles(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG_START, () => {
      this.dragged = true;
    });
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (!this.s.locked) obj.setPosition(x, y);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => {
      this.drop(obj);
      this.s.time.delayedCall(0, () => {
        this.dragged = false;
      });
    });
    this.showRound();
  }

  intro(): string[] {
    const ids = [line('letters.tiles.intro')];
    const word = this.game.current?.word;
    if (word) ids.push(wordLine(word));
    return ids;
  }

  private ask(): string[] {
    const word = this.game.current?.word;
    return word ? [wordLine(word)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.tiles = [];
    this.slots = null;
    const r = this.game.current;
    if (!r) return;
    const n = r.word.length;
    markState('word', r.word);
    markState('check', 'none');

    const pic = addPicture(this.s, r.picture, TILES_PICTURE.x, TILES_PICTURE.y, TILES_PICTURE_BOX.width, TILES_PICTURE_BOX.height);
    notAnAnswer(pic).setInteractive({ useHandCursor: true });
    pic.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (this.s.locked) return;
      this.s.pop(pic);
      this.s.sayChain(this.ask());
    });
    this.roundObjects.push(pic);

    // The tray of slots, left to right; a filled slot shows its letter.
    const w = tileW(n);
    const graphics = r.placed.map((_, i) => {
      const at = tileSlotAt(i, n);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      this.drawSlot(g, w, r.placed[i]);
      this.roundObjects.push(g);
      return g;
    });
    this.slots = { round: r, graphics };

    // The loose tiles.
    r.tiles.forEach((letter, i) => {
      const at = tileAt(i, r.tiles.length);
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, w, w, Palette.cream, Palette.wood, 18);
      drawLetter(g, letter, 0, 0, 0.9);
      const box = this.s.add.container(at.x, at.y, [g]).setSize(w, w).setName(`tile-${letter}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.tap(letter, box));
      box.setScale(0);
      this.s.tweens.add({ targets: box, scale: 1, duration: 260, delay: i * 60, ease: 'Back.easeOut' });
      this.roundObjects.push(box);
      this.tiles.push({ letter, home: at, box });
    });

    this.points.set(this.game.points);
    this.updateTarget();
  }

  /** One slot: a tray outline when empty, the letter written once its tile lands. */
  private drawSlot(g: Phaser.GameObjects.Graphics, w: number, letter: string | null): void {
    if (letter) {
      roundBox(g, 0, 0, w, w, Palette.white, Palette.leaf, 18);
      drawLetter(g, letter, 0, 0, 0.9);
    } else {
      g.lineStyle(8, Palette.wood, 1).strokeRoundedRect(-w / 2, -w / 2, w, w, 18);
      g.lineStyle(6, Palette.potato, 1).lineBetween(-w / 2 + 16, w / 4, w / 2 - 16, w / 4);
    }
  }

  /** Where to tap next: a loose tile that fits the first open slot. */
  private updateTarget(): void {
    const r = this.game.current;
    const slot = this.game.openSlot;
    const tile = r && slot !== undefined ? this.tiles.find((t) => t.letter === r.word[slot]) : undefined;
    if (tile) this.s.setTarget(tile.box.x, tile.box.y);
    else this.s.clearTarget();
  }

  /** A tile tapped (not dropped on a slot): it goes to the slot it belongs in. */
  private tap(letter: string, box: Phaser.GameObjects.Container): void {
    if (this.s.locked || this.dragged) return;
    const r = this.game.current;
    const word = r?.word;
    const slot = r?.placed.findIndex((p, i) => p === null && r.word[i] === letter);
    const out = this.game.placeLoose(letter);
    if (out.verdict === 'ignored' || !word) return;
    this.settle(out, letter, box, word, slot !== undefined && slot >= 0 ? slot : undefined);
  }

  /** A tile let go: over an empty slot it answers; anywhere else it floats home. */
  private drop(box: Phaser.GameObjects.Container): void {
    if (this.s.locked) return;
    const tile = this.tiles.find((t) => t.box === box);
    const r = this.game.current;
    if (!tile || !r) return;
    const n = r.word.length;
    const w = tileW(n);
    const slot = r.placed.findIndex((_p, j) => r.placed[j] === null && Math.abs(box.x - tileSlotAt(j, n).x) < w / 2 + 16 && Math.abs(box.y - tileSlotAt(j, n).y) < w / 2 + 26);
    if (slot < 0) return this.goHome(tile);
    const word = r.word;
    const out = this.game.place(tile.letter, slot);
    if (out.verdict === 'ignored') return;
    this.settle(out, tile.letter, box, word, slot);
  }

  /** The answer, right or wrong: the tile lands in its slot, or shakes home with a hint. */
  private settle(out: ReturnType<LetterTiles['placeLoose']>, letter: string, box: Phaser.GameObjects.Container, word: string, slot: number | undefined): void {
    this.s.feedback(out, {
      // The answer is the tile and the slot it was put in (a tapped tile has no slot of its own).
      answer: `${letter}>${slot ?? 'tap'}`,
      say: [line('letters.tiles.again'), wordLine(word)],
      show: () => {
        const open = this.game.openSlot;
        const tile = open === undefined ? undefined : this.tiles.find((t) => t.letter === word[open]);
        if (tile) this.s.glow(tile.box.x, tile.box.y, tileW(word.length) / 2 + 14);
      },
    });
    if (out.verdict !== 'right') {
      const tile = this.tiles.find((t) => t.box === box);
      if (tile) this.goHome(tile);
      return;
    }
    // The tile lands in its slot.
    const n = word.length;
    const at = tileSlotAt(slot ?? n - 1, n);
    const tile = this.tiles.find((t) => t.box === box);
    this.tiles = this.tiles.filter((t) => t !== tile);
    this.s.tweens.add({ targets: box, x: at.x, y: at.y, scale: 1, duration: 200, ease: 'Quad.easeOut', onComplete: () => box.destroy() });
    const g = this.slots?.graphics[slot ?? 0];
    if (g) {
      g.clear();
      this.drawSlot(g, tileW(n), letter);
    }
    this.points.set(this.game.points);
    if (!out.roundDone) {
      this.s.sayChain([nameLine(letter)]);
      return this.updateTarget();
    }
    this.s.locked = true;
    this.s.clearTarget();
    const mid = tileSlotAt((n - 1) / 2, n);
    checkMark(this.s, mid.x, mid.y);
    sayThenRun(this.s, spelledLines(word), () => {
      if (out.done) return this.s.finish(line('letters.tiles.done'));
      this.s.praise();
      this.s.time.delayedCall(700, () => {
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.ask());
      });
    });
  }

  private goHome(tile: Tile): void {
    this.s.tweens.add({ targets: tile.box, x: tile.home.x, y: tile.home.y, duration: 220, ease: 'Quad.easeOut' });
  }
}
