import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { SentenceBuilder } from '../../src/core/activities/letters/sentence-builder';
import { SpellingBee } from '../../src/core/activities/letters/spelling-bee';
import { CARD_FRONTS, CARD_STICKERS, CARD_WORDS } from '../../src/core/activities/writing/words';
import { ACTIVITY_AREA } from '../../src/core/layout';
import type { Mode } from '../../src/core/progress';
import { BEE_KEY, beeKeyAt, K9_GAP, SENTENCE_TILE_H, sentenceSlotAt, sentenceTileAt, sentenceTileW } from '../../src/scenes/activities/letters/layout';
import { CARD_CHECK, CARD_DECORATE, FRONT_CARD, frontCardAt, NAME_CARD, nameCardAt, STICKER_BUTTON, stickerButtonAt, WORD_CARD, wordCardAt } from '../../src/scenes/activities/writing/layout';

/*
 * Story K9 layout: every tap target is at least band C (64 px; most are band
 * A, 96), 24 px from its neighbours, and inside the activity panel.
 */

type Box = { x: number; y: number; w: number; h: number; name: string };
const BAND_C = 64;
const GAP = 24;

function check(boxes: Box[], min = BAND_C): void {
  for (const b of boxes) {
    expect(Math.min(b.w, b.h), b.name).toBeGreaterThanOrEqual(min);
    expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(ACTIVITY_AREA.left);
    expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(ACTIVITY_AREA.right);
    expect(b.y - b.h / 2, b.name).toBeGreaterThanOrEqual(ACTIVITY_AREA.top);
    expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(ACTIVITY_AREA.bottom);
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
      const gapY = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
      expect(Math.max(gapX, gapY), `${a.name} / ${b.name}`).toBeGreaterThanOrEqual(GAP);
    }
}

const MODES: Mode[] = ['easy', 'hard'];
const SEEDS = [1, 2, 3, 42, 1234];

describe('K9 targets and spacing', () => {
  it('uses the 24 px gap', () => {
    expect(K9_GAP).toBe(GAP);
  });

  it('SP-14 slots and tiles: at least 64 px, 24 px apart, inside the panel, at every level', () => {
    for (const mode of MODES)
      for (const level of [1, 2, 3])
        for (const seed of SEEDS) {
          const g = new SentenceBuilder(mode, seededRng(seed), level);
          for (const r of g.rounds) {
            const n = r.sentence.words.length;
            const m = r.tiles.length;
            const slots = r.sentence.words.map((_, i) => ({ ...sentenceSlotAt(i, n), w: sentenceTileW(n), h: SENTENCE_TILE_H, name: `slot ${i}/${n}` }));
            const tiles = r.tiles.map((_, i) => ({ ...sentenceTileAt(i, m), w: sentenceTileW(m), h: SENTENCE_TILE_H, name: `tile ${i}/${m}` }));
            check([...slots, ...tiles]);
          }
        }
  });

  it('SP-18 keys: 88 px, 24 px apart, inside the panel, on the one-row and the full board', () => {
    for (const mode of MODES)
      for (const level of [1, 2, 3])
        for (const seed of SEEDS) {
          const g = new SpellingBee(mode, seededRng(seed), level);
          for (const r of g.rounds) {
            const keys = r.board.flatMap((row, ri) => row.map((k, i) => ({ ...beeKeyAt(i, row.length, ri, r.board.length), w: BEE_KEY, h: BEE_KEY, name: k })));
            check(keys, 88);
          }
        }
  });

  it('WR-19 letter cards: 150 px, 24 px apart, inside the panel', () => {
    for (const n of [2, 3, 4]) check(Array.from({ length: n }, (_, i) => ({ ...nameCardAt(i, n), w: NAME_CARD, h: NAME_CARD, name: `card ${i}/${n}` })), 96);
  });

  it('WR-20 fronts and words: band A or bigger, 24 px apart, inside the panel', () => {
    check(CARD_FRONTS.map((f, i) => ({ ...frontCardAt(i), w: FRONT_CARD.w, h: FRONT_CARD.h, name: f })), 96);
    check(CARD_WORDS.map((w, i) => ({ ...wordCardAt(i), w: WORD_CARD.w, h: WORD_CARD.h, name: w })), 96);
  });

  it('WR-20 stickers and the check: band A, 24 px apart, clear of the shrunken card (its widest)', () => {
    const stickers = Array.from({ length: CARD_STICKERS }, (_, i) => ({ ...stickerButtonAt(i), w: STICKER_BUTTON, h: STICKER_BUTTON, name: `sticker ${i}` }));
    const done = { x: CARD_CHECK.x, y: CARD_CHECK.y, w: CARD_CHECK.size, h: CARD_CHECK.size, name: 'check' };
    check([...stickers, done], 96);
    const card = { x: CARD_DECORATE.x, y: CARD_DECORATE.y, w: 1040 * CARD_DECORATE.scale, h: 380 * CARD_DECORATE.scale, name: 'card' };
    check([card, ...stickers, done], 96);
  });
});
