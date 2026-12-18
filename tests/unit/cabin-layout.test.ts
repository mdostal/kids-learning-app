import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/core/layout';
import { soundsOf } from '../../src/core/activities/letters/phonemeLadder';
import { SENTENCE_PICTURES } from '../../src/core/activities/letters/read-reveal';
import { BENCH_TILES } from '../../src/core/activities/letters/sound-bench';
import { SLED_LEVELS } from '../../src/core/activities/letters/slide-blend';
import { PHONICS_WORDS } from '../../src/core/activities/letters/words';
import {
  BENCH_CX,
  BOOK_TRACK_Y,
  MOUTH,
  MOUTH_CARD,
  SENTENCE_TILE,
  SLED_CARD,
  SLED_CX,
  sledChoiceAt,
  SLIDE_TILE,
  slideTileAt,
  SOUND_CARD,
  soundCardAt,
} from '../../src/scenes/activities/letters/layout';

interface Box { left: number; top: number; right: number; bottom: number }
const around = (p: { x: number; y: number }, size: { width: number; height: number }): Box => ({
  left: p.x - size.width / 2,
  top: p.y - size.height / 2,
  right: p.x + size.width / 2,
  bottom: p.y + size.height / 2,
});
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const onScreen = (b: Box) => b.left >= 0 && b.top >= 0 && b.right <= GAME_WIDTH && b.bottom <= GAME_HEIGHT;
const row = (n: number, at: (i: number, n: number) => { x: number; y: number }, size: { width: number; height: number }) =>
  Array.from({ length: n }, (_, i) => around(at(i, n), size));
const apart = (boxes: Box[]) =>
  boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlaps(a, b)));

describe('Reading Cabin layout (PANT-2636)', () => {
  it('makes every tap target at least 112 px', () => {
    for (const size of [SOUND_CARD, MOUTH_CARD, SLIDE_TILE, SENTENCE_TILE, SLED_CARD]) {
      expect(Math.min(size.width, size.height), JSON.stringify(size)).toBeGreaterThanOrEqual(112);
    }
  });

  it('keeps the Sound Bench mouth, find tiles and blend pictures apart and on screen', () => {
    const mouth = around(MOUTH, MOUTH_CARD);
    for (let n = 2; n <= BENCH_TILES; n++) {
      const tiles = row(n, soundCardAt, SOUND_CARD);
      expect(apart([mouth, ...tiles])).toBe(true);
      expect([mouth, ...tiles].every(onScreen)).toBe(true);
    }
    const blend = row(2, (i, n) => sledChoiceAt(i, n, BENCH_CX), SLED_CARD);
    expect(apart([mouth, ...blend])).toBe(true);
    expect(blend.every(onScreen)).toBe(true);
  });

  it('keeps the Slide Sled pictures apart and on screen at every level', () => {
    for (const { pictures } of SLED_LEVELS) {
      const cards = row(pictures, (i, n) => sledChoiceAt(i, n), SLED_CARD);
      expect(apart(cards)).toBe(true);
      expect(cards.every(onScreen)).toBe(true);
    }
  });

  it('fits the longest word and sentence on a slide track without tiles touching', () => {
    const sounds = Math.max(...PHONICS_WORDS.map((w) => soundsOf(w.word).length));
    const words = Math.max(...Object.keys(SENTENCE_PICTURES).map((s) => s.split(' ').length));
    for (const [n, tile] of [[sounds, SLIDE_TILE], [words, SENTENCE_TILE]] as const) {
      const tiles = row(n, (i, k) => slideTileAt(i, k, SLED_CX, BOOK_TRACK_Y, tile.step), tile);
      expect(apart(tiles), `${n} tiles`).toBe(true);
      expect(tiles.every(onScreen), `${n} tiles`).toBe(true);
    }
  });
});
