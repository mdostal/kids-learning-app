/*
 * Pixel checks the deploy check runs on screenshots of the real site (PANT-2040,
 * docs/plan/playtest.md). Pure functions over { width, height, data } RGBA images, so
 * tests/unit/frameChecks.test.ts can prove each one fails on the fault it is for.
 *
 *   findTears   C1  a line or band straight across the whole screen: the seam where a repeating
 *                   canvas texture bled its bottom into its top, or the white band behind the top bar
 *   motion      C6  did anything move between two boot frames
 *   isBlank     C6  a frame that is one flat colour (nothing drawn yet)
 *   sharpness   C4  how crisp a crop is (variance of the Laplacian): an upscaled guide is soft
 *   cropDiff    C4  how far an in-app crop is from a reference render of the same size
 */

/** Rec. 601 luma of every pixel. */
export function luma({ width, height, data }) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return out;
}

/** A part of an image, clamped to its edges. Box in image pixels. */
export function crop(img, { x, y, w, h }) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(img.width, Math.ceil(x + w));
  const y1 = Math.min(img.height, Math.ceil(y + h));
  const width = Math.max(0, x1 - x0);
  const height = Math.max(0, y1 - y0);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let r = 0; r < height; r++) data.set(img.data.subarray(((y0 + r) * img.width + x0) * 4, ((y0 + r) * img.width + x1) * 4), r * width * 4);
  return { width, height, data };
}

export const TEAR = {
  /** A step in brightness this big (0-255) between two rows counts as an edge at that column. */
  edge: 18,
  /** A row is a tear when this share of the screen's width has an edge to the row above... */
  coverage: 0.9,
  /** ...and the edge mostly goes the same way (painted texture flips back and forth; a seam does not). */
  agree: 0.6,
  /** A band: rows this bright (mean luma) and this flat (luma spread) across the whole width... */
  bandLuma: 235,
  bandSpread: 8,
  /** ...at least this many rows tall, and less than this share of the screen (a white fade fills it all). */
  bandRows: 4,
  bandMaxShare: 0.5,
};

/**
 * C1: every row where something runs straight across the whole frame. Rows next to each other
 * are one finding. Returns [] for a good frame.
 * @returns {{ kind: 'edge' | 'band', y: number, rows: number, coverage: number }[]}
 */
export function findTears(img, opts = {}) {
  const o = { ...TEAR, ...opts };
  const { width, height } = img;
  const L = luma(img);
  const flagged = [];
  for (let y = 1; y < height; y++) {
    let edges = 0;
    let signed = 0;
    let abs = 0;
    for (let x = 0; x < width; x++) {
      const d = L[y * width + x] - L[(y - 1) * width + x];
      if (Math.abs(d) > o.edge) {
        edges++;
        signed += d;
        abs += Math.abs(d);
      }
    }
    const coverage = edges / width;
    if (coverage >= o.coverage && abs > 0 && Math.abs(signed) >= o.agree * abs) flagged.push({ kind: 'edge', y, coverage });
  }
  // Bright flat rows.
  let run = [];
  const bands = [];
  const closeRun = () => {
    if (run.length >= o.bandRows && run.length < o.bandMaxShare * height) bands.push({ kind: 'band', y: run[0], rows: run.length, coverage: 1 });
    run = [];
  };
  for (let y = 0; y < height; y++) {
    let sum = 0;
    let sq = 0;
    for (let x = 0; x < width; x++) {
      const v = L[y * width + x];
      sum += v;
      sq += v * v;
    }
    const mean = sum / width;
    const spread = Math.sqrt(Math.max(0, sq / width - mean * mean));
    if (mean >= o.bandLuma && spread <= o.bandSpread) run.push(y);
    else closeRun();
  }
  closeRun();
  // Merge neighbouring edge rows into one finding.
  const edges = [];
  for (const f of flagged) {
    const last = edges[edges.length - 1];
    if (last && f.y - (last.y + last.rows - 1) <= 2) {
      last.rows = f.y - last.y + 1;
      last.coverage = Math.max(last.coverage, f.coverage);
    } else edges.push({ ...f, rows: 1 });
  }
  return [...edges, ...bands].sort((a, b) => a.y - b.y);
}

/** Spread of luma over the frame (0 = one flat colour). */
export function spread(img) {
  const L = luma(img);
  let sum = 0;
  let sq = 0;
  for (const v of L) {
    sum += v;
    sq += v * v;
  }
  const mean = sum / L.length;
  return Math.sqrt(Math.max(0, sq / L.length - mean * mean));
}

/** C6: nothing drawn yet (one flat colour, a blank page). */
export function isBlank(img, maxSpread = 2) {
  return spread(img) <= maxSpread;
}

/** C6: the share of pixels whose brightness changed by more than `step` between two frames of the same size. */
export function motion(a, b, step = 8) {
  if (a.width !== b.width || a.height !== b.height) throw new Error('frames differ in size');
  const La = luma(a);
  const Lb = luma(b);
  let moved = 0;
  for (let i = 0; i < La.length; i++) if (Math.abs(La[i] - Lb[i]) > step) moved++;
  return moved / La.length;
}

/** C4: variance of the 4-neighbour Laplacian of luma. A soft (upscaled, blurred) picture scores low. */
export function sharpness(img) {
  const { width, height } = img;
  if (width < 3 || height < 3) return 0;
  const L = luma(img);
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - width] - L[i + width];
      sum += v;
      sq += v * v;
      n++;
    }
  }
  const mean = sum / n;
  return sq / n - mean * mean;
}

/** C4: mean difference in brightness (0 same, 1 opposite) of two crops of the same size; null when sizes differ. */
export function cropDiff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return null;
  const La = luma(a);
  const Lb = luma(b);
  let d = 0;
  for (let i = 0; i < La.length; i++) d += Math.abs(La[i] - Lb[i]);
  return d / La.length / 255;
}
