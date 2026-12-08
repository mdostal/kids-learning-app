/**
 * Frame check C1 (PANT-2034): a line across the whole width of a frame. A picture that wraps on
 * WebGL (a power-of-two canvas texture, src/scenes/canvasTexture.ts) or a strip drawn over the map
 * shows as one to three rows that are lighter or darker than the rows on both sides, edge to
 * edge; a painted map never has one. The founder saw it under the top bar (playtest 2026-12-05).
 *
 * Works on grey levels (0-255, one byte a pixel, row by row) so it runs on a screenshot from any
 * renderer: tests/e2e/frames.spec.ts. Pure, so tests/unit/frameCheck.test.ts checks it on frames
 * drawn by hand.
 */
export interface Tear {
  /** The first row of the line. */
  row: number;
  /** How many rows thick it is. */
  rows: number;
  /** The share of the width the line runs across (0-1). */
  cover: number;
}

export interface TearOptions {
  /** How far a pixel's grey must be from both sides to count as part of a line. */
  step?: number;
  /** The share of the width a line must run across to be a tear. */
  cover?: number;
  /** The thickest line looked for (rows). */
  thickest?: number;
}

/** Grey level (0-255) of RGBA pixels, row by row. */
export function toGrey(rgba: ArrayLike<number>, width: number, height: number): Uint8Array {
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  return grey;
}

/**
 * Every line `rows` thick (1 to `thickest`) whose pixels are all lighter, or all darker, than the
 * pixel just above the line and the one just below it, by `step` or more, across `cover` of the
 * width. A line on the top or bottom edge of the frame has only one side, so it must stand out
 * from the row past it while that row matches the next one in (the picture goes on, the line
 * does not). The thinnest reading of each line is reported once.
 */
export function findTears(grey: ArrayLike<number>, width: number, height: number, opts: TearOptions = {}): Tear[] {
  const step = opts.step ?? 24;
  const need = opts.cover ?? 0.9;
  const thickest = opts.thickest ?? 3;
  const px = (x: number, y: number) => grey[y * width + x];
  const tears: Tear[] = [];
  const taken = new Set<number>();
  for (let rows = 1; rows <= thickest; rows++) {
    for (let row = 0; row + rows <= height; row++) {
      if (taken.has(row)) continue;
      const above = row - 1;
      const below = row + rows;
      if (above < 0 && below >= height) continue;
      let hits = 0;
      for (let x = 0; x < width; x++) {
        // Each side to compare with: the row next to the line, and (on a frame edge) a check that the picture carries on past it.
        const sides: number[] = [];
        if (above >= 0) sides.push(px(x, above));
        else if (below + 1 < height && Math.abs(px(x, below) - px(x, below + 1)) < step) sides.push(px(x, below));
        else continue;
        if (below < height) sides.push(px(x, below));
        else if (above - 1 >= 0 && Math.abs(px(x, above) - px(x, above - 1)) < step) sides.push(px(x, above));
        else continue;
        let lighter = true;
        let darker = true;
        for (let y = row; y < below; y++) {
          const v = px(x, y);
          for (const s of sides) {
            if (v - s < step) lighter = false;
            if (s - v < step) darker = false;
          }
        }
        if (lighter || darker) hits++;
      }
      const cover = hits / width;
      if (cover >= need) {
        tears.push({ row, rows, cover: Math.round(cover * 1000) / 1000 });
        for (let y = row - 1; y <= below; y++) taken.add(y);
      }
    }
  }
  return tears.sort((a, b) => a.row - b.row);
}
