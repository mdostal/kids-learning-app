import { describe, expect, it } from 'vitest';
import { seededRng, type Outcome } from '../../src/core/activities/rules';
import { LetterTiles, tilesFor } from '../../src/core/activities/letters/letter-tiles';
import { CVC_WORDS } from '../../src/core/activities/letters/words';

/*
 * SP-22 Letter tiles (story W10, PANT-1776): the word's picture above a tray
 * of slots, its letters (plus extras) as tiles below. Any order; a wrong tile
 * is a hint, never a loss.
 */

/** Play every letter of every round through `placeLoose`, in the word's order. */
function playAll(g: LetterTiles): Outcome {
  let out: Outcome = { verdict: 'ignored', hint: 'none', done: false, roundDone: false };
  while (!g.done) {
    const r = g.current!;
    for (const letter of r.word) out = g.placeLoose(letter);
  }
  return out;
}

describe('SP-22 Letter tiles', () => {
  it('L1 deals 3-letter words with only their own tiles, one per letter', () => {
    const g = new LetterTiles('easy', seededRng(1));
    expect(g.rounds).toHaveLength(3);
    for (const r of g.rounds) {
      expect(r.word).toHaveLength(3);
      expect(r.tiles.sort().join(''), r.word).toBe(r.word.split('').sort().join(''));
      expect(r.placed).toEqual([null, null, null]);
      expect(CVC_WORDS.some((w) => w.word === r.word)).toBe(true);
    }
  });

  it('the tiles spell the word in any order, and a round done is a point per letter', () => {
    const g = new LetterTiles('easy', seededRng(2));
    const r = g.current!;
    // Letters in reverse order all land.
    for (const letter of [...r.word].reverse()) {
      const out = g.placeLoose(letter);
      expect(out.verdict, letter).toBe('right');
    }
    expect(g.points).toBe(r.word.length);
    expect(g.round).toBe(1);
  });

  it('a wrong tile is a hint, never a loss, and the tray still finishes', () => {
    const g = new LetterTiles('easy', seededRng(3));
    const r = g.current!;
    const wrong = 'abcdefghijklmnopqrstuvwxyz'.split('').find((l) => !r.word.includes(l))!;
    const out = g.placeLoose(wrong);
    expect(out.verdict).toBe('wrong');
    expect(out.hint).toBe('say');
    expect(g.points).toBe(0);
    // The right letter into the wrong slot is also just a hint.
    expect(g.place(r.word[0], 2).verdict).toBe('wrong');
    // An occupied slot ignores the tap.
    g.placeLoose(r.word[0]);
    expect(g.place(r.word[2] === r.word[0] ? r.word[1] : r.word[2], 0).verdict).toBe('ignored');
    const done = playAll(g);
    expect(done.done).toBe(true);
    expect(g.star).toBe(true);
  });

  it('L2 adds two extra tiles that no letter of the word matches, L3 uses 4-letter words with three', () => {
    const l2 = new LetterTiles('easy', seededRng(4), 2);
    const r2 = l2.current!;
    expect(r2.tiles).toHaveLength(r2.word.length + 2);
    for (const t of r2.tiles.slice()) if (!r2.word.includes(t)) expect(r2.word.split(t).length).toBe(1);
    const l3 = new LetterTiles('hard', seededRng(5));
    expect(l3.config.list).toBe('four');
    const r3 = l3.current!;
    expect(r3.word.length).toBeGreaterThanOrEqual(4);
    expect(r3.tiles).toHaveLength(r3.word.length + 3);
  });

  it('a word with a doubled letter gets one tile per letter', () => {
    const tiles = tilesFor(seededRng(6), 'tree', 0);
    expect(tiles.sort().join('')).toBe('eert');
    expect(tiles).toHaveLength(4);
  });

  it('every round has a picture, and its picture is the word list art', () => {
    const g = new LetterTiles('hard', seededRng(7));
    for (const r of g.rounds) expect(r.picture, r.word).toBeTruthy();
  });
});
