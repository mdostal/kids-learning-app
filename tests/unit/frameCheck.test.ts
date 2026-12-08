import { describe, expect, it } from 'vitest';
import { findTears, toGrey } from '../frameCheck';

// PANT-2034 (playtest C1): a line across the whole width of a frame, on frames drawn by hand.
const W = 200;
const H = 120;

/** A frame like a painted map: a soft slope with bumps, nothing straight across it. */
function painting(): Uint8Array {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = Math.round(120 + 40 * Math.sin(x / 9 + y / 13) + 30 * Math.cos(y / 7 - x / 17) + y * 0.3);
  return g;
}

function line(g: Uint8Array, row: number, rows: number, grey: number, from = 0, to = W): Uint8Array {
  for (let y = row; y < row + rows; y++) for (let x = from; x < to; x++) g[y * W + x] = grey;
  return g;
}

describe('frame check C1: a line across the frame', () => {
  it('finds nothing in a painting', () => {
    expect(findTears(painting(), W, H)).toEqual([]);
  });

  it('finds a light line under where the top bar was, one to three rows thick', () => {
    for (const rows of [1, 2, 3]) expect(findTears(line(painting(), 60, rows, 255), W, H)).toEqual([{ row: 60, rows, cover: 1 }]);
  });

  it('finds a dark line, and a line on the top edge of the frame', () => {
    expect(findTears(line(painting(), 30, 1, 0), W, H)).toEqual([{ row: 30, rows: 1, cover: 1 }]);
    const top = line(line(painting(), 0, 6, 200), 0, 1, 40);
    expect(findTears(top, W, H)).toEqual([{ row: 0, rows: 1, cover: 1 }]);
  });

  it('a line part of the way across is a thing in the picture, not a tear', () => {
    expect(findTears(line(painting(), 60, 1, 255, 0, W / 2), W, H)).toEqual([]);
  });

  it('a step from one colour to another is not a line', () => {
    const g = painting();
    for (let y = 0; y < 40; y++) for (let x = 0; x < W; x++) g[y * W + x] = 250;
    expect(findTears(g, W, H)).toEqual([]);
  });

  it('reads RGBA pixels as grey', () => {
    expect([...toGrey([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255], 3, 1)]).toEqual([255, 0, 76]);
  });
});
