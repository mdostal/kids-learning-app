import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { CORNER_AT, CORNER_SCALE, glyphStrokes, LETTER_AT, textWidth } from '../../../core/activities/writing/geometry';
import type { TraceItem } from '../../../core/activities/writing/tracing';
import { CARD_FRONTS, CARD_WORDS, GreetingCard, nameFor, type CardFront, type CardWord } from '../../../core/activities/writing/words';
import type { PaintMark } from '../../../core/pictures';
import { Palette, PaletteHex } from '../../../core/palette';
import type { Piece } from '../../../core/activities/maker/board';
import { markState } from '../../../services';
import { artSize, Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawWord, wordWidth } from '../letters/draw';
import { roundBox, sayThenRun } from '../letters/kit';
import { CARD_BORDER, CARD_H, CARD_STICKER_KINDS, CARD_STICKER_SIZE, cardIconSpot, cardStickerSpot, cardWidth, FRONT_LOOK, frontIcon } from './cardLook';
import { drawLine, INK, TraceRunner } from './kit';

// Every word a card can say is spoken (the lines test reads this prefix).
const WORD_LINES = new Set(lineGroup('writing.greeting-card.word.'));
function cardWordLine(w: CardWord): string {
  const id = `writing.greeting-card.word.${w}`;
  if (!WORD_LINES.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/)`);
  return id;
}

/** The front cards to pick from: two rows of three. */
export const FRONT_CARD = { w: 240, h: 180 } as const;
export const frontCardAt = (i: number): { x: number; y: number } => ({ x: 320 + (i % 3) * 270, y: 420 + Math.floor(i / 3) * 220 });
/** The word cards: two rows of two. */
export const WORD_CARD = { w: 300, h: 180 } as const;
export const wordCardAt = (i: number): { x: number; y: number } => ({ x: 420 + (i % 2) * 340, y: 430 + Math.floor(i / 2) * 220 });
/** Decorating: the card moves left and gets smaller; the stickers wait on the right, with the check below. */
export const CARD_DECORATE = { x: 420, y: 510, scale: 0.62 } as const;
export const STICKER_BUTTON = 110;
export const stickerButtonAt = (i: number): { x: number; y: number } => ({ x: 830 + (i % 2) * 140, y: 330 + Math.floor(i / 2) * 135 });
export const CARD_CHECK = { x: 900, y: 715, size: 106 } as const;

/**
 * Greeting card (WR-20): pick a front, pick a word (love, joy, hi or your
 * own name), write it on the card, add stickers, and keep it in My pictures.
 * L1 the word is traced (the star leads); L2 written freely with the word
 * small in the corner to peek at; L3 written freely.
 *
 * The writing is the child's own ink, kept with the card. Printing it or
 * saving a copy as an image is a grown-up action behind the gate (My
 * pictures in the grown-up area); the child's side only keeps it on the
 * device's shelf.
 */
export class GreetingCardView implements ActivityView {
  private readonly a: GreetingCard;
  private readonly runner: TraceRunner;
  private readonly corner: Phaser.GameObjects.Graphics;
  private readonly badge: string;
  private picks: Phaser.GameObjects.GameObject[] = [];
  private card: Phaser.GameObjects.Container | null = null;
  private width = 900;
  private pieces: Piece[] = [];
  private marks: PaintMark[] = [];
  private busy = false;

  constructor(private readonly s: ActivityScene) {
    const child = s.svc.progress.child;
    this.badge = child.badge;
    this.a = new GreetingCard(s.mode, s.level + 1, nameFor(child).name, child.style);
    s.setInstruction(line('writing.greeting-card.intro'));
    this.corner = s.add.graphics().setDepth(3);
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.greeting-card.done'),
      itemLines: () => [],
      itemDone: (item, next) => this.decorate(item, next),
      decorate: (item) => this.drawCorner(item),
      free: { yes: line('writing.greeting-card.shine'), again: line('writing.greeting-card.again'), model: line('writing.greeting-card.model') },
    });
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('pick', ''));
    this.showFronts();
  }

  intro(): string[] {
    return [line('writing.greeting-card.intro')];
  }

  private clearPicks(): void {
    this.picks.forEach((o) => o.destroy());
    this.picks = [];
  }

  /** Mark the next tap for the hint and the tests: a front, a word, or the check. */
  private aim(at: { x: number; y: number } | null): void {
    if (at) this.s.setTarget(at.x, at.y);
    else this.s.clearTarget();
    markState('pick', at ? `${at.x},${at.y}` : '');
  }

  /** A button the child taps, with the card art drawn by `draw`. */
  private button(x: number, y: number, w: number, h: number, name: string, draw: (c: Phaser.GameObjects.Container) => void, tap: () => void): Phaser.GameObjects.Container {
    const c = this.s.add.container(x, y).setSize(w, h).setName(name);
    draw(c);
    c.setInteractive({ useHandCursor: true });
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (!this.busy) tap();
    });
    c.setScale(0);
    this.s.tweens.add({ targets: c, scale: 1, duration: 240, delay: this.picks.length * 60, ease: 'Back.easeOut' });
    this.picks.push(c);
    return c;
  }

  /** A front's face: its colour around a white middle, and its picture. */
  private frontFace(c: Phaser.GameObjects.Container, front: CardFront, w: number, h: number): void {
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, w, h, Palette[FRONT_LOOK[front].color], Palette.ink, 22);
    g.fillStyle(Palette.white, 1).fillRoundedRect(-w / 2 + 18, -h / 2 + 18, w - 36, h - 36, 14);
    const key = frontIcon(front, this.badge);
    const size = artSize(key);
    const img = this.s.add.image(0, 0, key).setScale(Math.min((w - 70) / size.width, (h - 60) / size.height));
    c.add([g, img]);
  }

  // Step 1: the front ------------------------------------------------------------

  private showFronts(): void {
    // The pen waits until there is a word to write.
    this.s.locked = true;
    CARD_FRONTS.forEach((front, i) => {
      const at = frontCardAt(i);
      this.button(at.x, at.y, FRONT_CARD.w, FRONT_CARD.h, `front-${front}`, (c) => this.frontFace(c, front, FRONT_CARD.w, FRONT_CARD.h), () => this.pickFront(front, i));
    });
    this.aim(frontCardAt(0));
  }

  private pickFront(front: CardFront, i: number): void {
    if (!this.a.pickFront(front)) return;
    this.busy = true;
    markState('front', front);
    this.s.pop(this.picks[i] as Phaser.GameObjects.Container);
    this.aim(null);
    this.s.time.delayedCall(450, () => {
      this.clearPicks();
      this.busy = false;
      this.showWords();
      this.s.setInstruction(line('writing.greeting-card.pick-word'));
      this.s.sayChain([line('writing.greeting-card.pick-word')]);
    });
  }

  // Step 2: the word -------------------------------------------------------------

  private showWords(): void {
    CARD_WORDS.forEach((word, i) => {
      const at = wordCardAt(i);
      const text = this.a.textOf(word);
      this.button(
        at.x,
        at.y,
        WORD_CARD.w,
        WORD_CARD.h,
        `word-${word}`,
        (c) => {
          const g = this.s.add.graphics();
          roundBox(g, 0, 0, WORD_CARD.w, WORD_CARD.h, Palette.sun, Palette.ink, 22);
          drawWord(g, text, 0, 0, Math.min(0.8, (WORD_CARD.w - 50) / wordWidth(text, 1)));
          c.add(g);
        },
        () => this.pickWord(word, i),
      );
    });
    this.aim(wordCardAt(0));
  }

  private pickWord(word: CardWord, i: number): void {
    if (!this.a.pickWord(word)) return;
    this.busy = true;
    markState('word', word);
    this.s.pop(this.picks[i] as Phaser.GameObjects.Container);
    this.aim(null);
    const free = this.a.item.kind === 'free';
    const how = free ? line('writing.greeting-card.write-free') : line('writing.greeting-card.write');
    this.s.setInstruction(how);
    this.s.time.delayedCall(450, () => {
      this.clearPicks();
      this.busy = false;
      this.makeCard();
      this.s.locked = false;
      this.runner.begin();
      this.s.sayChain([cardWordLine(word), how, ...(this.a.corner ? [line('writing.greeting-card.peek')] : [])]);
    });
  }

  // Step 3: write on the card ----------------------------------------------------

  /** The card behind the writing: the front's colour as a border, white inside, its picture in the corner. */
  private makeCard(): void {
    const front = this.a.front ?? 'winter';
    const w = (this.width = cardWidth(this.a.item.lines));
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, w, CARD_H, Palette[FRONT_LOOK[front].color], Palette.ink, 30);
    g.fillStyle(Palette.white, 1).fillRoundedRect(-w / 2 + CARD_BORDER, -CARD_H / 2 + CARD_BORDER, w - CARD_BORDER * 2, CARD_H - CARD_BORDER * 2, 18);
    const key = frontIcon(front, this.badge);
    const size = artSize(key);
    const spot = cardIconSpot(w);
    const icon = this.s.add.image(spot.x, spot.y, key).setScale(Math.min(110 / size.width, 100 / size.height));
    this.card = this.s.add.container(LETTER_AT.x, LETTER_AT.y, [g, icon]).setDepth(0).setName('card');
  }

  /** L2: the word, small, on a note in the corner to peek at. */
  private drawCorner(item: TraceItem): void {
    const g = this.corner.clear();
    if (!this.a.corner || this.a.step !== 'write') return;
    const k = Math.min(CORNER_SCALE, 150 / textWidth(item.label, this.a.style));
    const w = Math.max(150, textWidth(item.label, this.a.style) * k + 40);
    g.fillStyle(Palette.snow, 1).lineStyle(4, Palette.ink, 1);
    g.fillRoundedRect(CORNER_AT.x - w / 2, CORNER_AT.y - 60, w, 120, 18).strokeRoundedRect(CORNER_AT.x - w / 2, CORNER_AT.y - 60, w, 120, 18);
    for (const st of glyphStrokes(item.label, CORNER_AT, k, this.a.style)) drawLine(g, st, 6, Palette.silver);
  }

  // Step 4: stickers, then keep it --------------------------------------------------

  private decorate(_item: TraceItem, next: () => void): void {
    const s = this.s;
    const card = this.card;
    this.corner.clear();
    s.time.delayedCall(900, () => {
      // The child's own writing goes onto the card, in card space.
      const ink = s.add.graphics();
      this.marks = this.runner.childLines.map((l) => {
        const pts = l.map((p) => ({ x: p.x - LETTER_AT.x, y: p.y - LETTER_AT.y }));
        drawLine(ink, pts, INK.ink, Palette.coral);
        return { kind: 'stroke', tool: 'pen', color: PaletteHex.coral, widths: [INK.ink], points: pts.flatMap((p) => [Math.round(p.x), Math.round(p.y)]) };
      });
      this.runner.clearPage();
      card?.add(ink);
      if (card) s.tweens.add({ targets: card, x: CARD_DECORATE.x, y: CARD_DECORATE.y, scale: CARD_DECORATE.scale, duration: 500, ease: 'Quad.easeInOut' });
      s.setInstruction(line('writing.greeting-card.decorate'));
      s.sayChain([line('writing.greeting-card.decorate')]);
      s.time.delayedCall(520, () => this.showStickers(next));
    });
  }

  private showStickers(next: () => void): void {
    CARD_STICKER_KINDS.forEach((kind, i) => {
      const at = stickerButtonAt(i);
      this.button(
        at.x,
        at.y,
        STICKER_BUTTON,
        STICKER_BUTTON,
        `sticker-${kind}`,
        (c) => {
          const g = this.s.add.graphics();
          roundBox(g, 0, 0, STICKER_BUTTON, STICKER_BUTTON, Palette.cream, Palette.wood, 20);
          const size = artSize(kind);
          c.add([g, this.s.add.image(0, 0, kind).setScale(Math.min(80 / size.width, 80 / size.height))]);
        },
        () => this.addSticker(kind, i),
      );
    });
    this.button(
      CARD_CHECK.x,
      CARD_CHECK.y,
      CARD_CHECK.size,
      CARD_CHECK.size,
      'card-check',
      (c) => c.add(this.s.add.image(0, 0, Tex.Done).setDisplaySize(CARD_CHECK.size, CARD_CHECK.size)),
      () => this.keep(next),
    );
    this.aim(CARD_CHECK);
  }

  private addSticker(kind: string, i: number): void {
    const button = this.picks[i] as Phaser.GameObjects.Container;
    if (!this.a.addSticker()) {
      this.s.shake(button);
      this.s.sayChain([line('writing.greeting-card.full')]);
      return;
    }
    this.s.pop(button);
    const n = this.pieces.length;
    const spot = cardStickerSpot(n, this.width);
    const size = artSize(kind);
    const scale = Math.min(CARD_STICKER_SIZE / size.width, CARD_STICKER_SIZE / size.height);
    const img = this.s.add.image(spot.x, spot.y, kind).setScale(0);
    this.card?.add(img);
    this.s.tweens.add({ targets: img, scale, duration: 260, ease: 'Back.easeOut' });
    this.pieces.push({ uid: n + 1, kind, x: spot.x, y: spot.y, scale: 1, angle: 0 });
    markState('cardStickers', this.pieces.length);
  }

  /** Keep the card in My pictures (on this device only), then the star. */
  private keep(next: () => void): void {
    if (!this.a.save()) return;
    this.busy = true;
    this.aim(null);
    const s = this.s;
    const front = this.a.front ?? 'winter';
    const scene = { front, word: this.a.word ?? 'love', icon: frontIcon(front, this.badge), width: this.width, height: CARD_H };
    const { worldId, activityId } = s.launch;
    const done = (ok: boolean | null) => {
      if (!s.scene.isActive()) return;
      if (ok !== null) markState('picture', ok ? 'saved' : 'full');
      const said = ok === null ? [] : [ok ? line('writing.greeting-card.saved') : line('writing.greeting-card.shelf-full')];
      if (this.card) s.tweens.add({ targets: this.card, angle: -4, duration: 220, yoyo: true, repeat: 1 });
      sayThenRun(s, said, next);
    };
    s.svc.pictures.save(`${worldId}/${activityId}`, scene, this.pieces, { marks: this.marks }).then(
      (r) => done(r.ok),
      // The device would not store it (private browsing, say): nothing to tell the child; play goes on.
      () => done(null),
    );
  }
}
