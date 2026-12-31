/*
 * Pixel checks the deploy check runs on screenshots of the real site (PANT-2040,
 * docs/plan/playtest.md). Pure functions over { width, height, data } RGBA images, so
 * tests/unit/frameChecks.test.ts can prove each one fails on the fault it is for.
 *
 *   findTears   C1  a line or band straight across the whole screen: the seam where a repeating
 *                   canvas texture bled its bottom into its top, or the white band behind the top bar
 *   motion      C6  did anything move between two boot frames
 *   isBlank     C6  a frame that is one flat colour (nothing drawn yet)
 *   guideCompare C4 an in-app crop of the guide (or its eyes) against the test bed's render: colour
 *                   difference over the guide's own pixels, and fine detail as a share of the
 *                   reference's. The same measure as PANT-2038's scripts/guide-check.mjs.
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

/**
 * Lines that belong there, by the step's name: where the picture map's wooden frame meets its paper, top and bottom
 * (design px; MAP_SHEET.paper in src/core/layout.ts, held by tests/unit/frameChecks.test.ts). Since the open land is
 * as wide as the frame (ow-10) that edge crosses more than nine tenths of the screen.
 */
export const FRAME_EDGES = { map: [142, 796] };

/** The findings that are not a frame's own edge: only a single edge within one design px of it is let through. */
export function realTears(tears, step, scale = 1) {
  const own = FRAME_EDGES[step] ?? [];
  return tears.filter((t) => !(t.kind === 'edge' && t.rows <= scale && own.some((y) => Math.abs(t.y / scale - y) <= 1)));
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

/**
 * C4: compare an app crop with a reference crop (PANT-2038, tests/reference/guide-c4) over the
 * reference's solid pixels (opaque, with opaque neighbours, so the map behind the guide does not
 * count), at the shift of up to `shift` px each way that matches best.
 *   diff   mean colour difference, 0 to 255
 *   sharp  luma steps to the right and down neighbour in the app crop, over the same in the
 *          reference: 1 the same, lower is softer, above 1 crunchy (shrunk without mipmaps)
 */
export function guideCompare(ref, app, shift = 3) {
  const at = (im, x, y) => (y * im.width + x) * 4;
  const solid = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => ref.data[at(ref, x + dx, y + dy) + 3] >= 250);
  const mask = [];
  for (let y = shift + 1; y < ref.height - shift - 1; y++) for (let x = shift + 1; x < ref.width - shift - 1; x++) if (solid(x, y)) mask.push(x, y);
  const inApp = (x, y) => x >= 0 && y >= 0 && x < app.width && y < app.height;
  let best = { diff: Infinity, ox: 0, oy: 0 };
  for (let oy = -shift; oy <= shift; oy++) {
    for (let ox = -shift; ox <= shift; ox++) {
      let sum = 0;
      let n = 0;
      for (let k = 0; k < mask.length; k += 2) {
        const ax = mask[k] + ox;
        const ay = mask[k + 1] + oy;
        if (!inApp(ax, ay)) continue;
        const i = at(ref, mask[k], mask[k + 1]);
        const j = at(app, ax, ay);
        sum += (Math.abs(ref.data[i] - app.data[j]) + Math.abs(ref.data[i + 1] - app.data[j + 1]) + Math.abs(ref.data[i + 2] - app.data[j + 2])) / 3;
        n++;
      }
      const diff = n ? sum / n : Infinity;
      if (diff < best.diff) best = { diff, ox, oy };
    }
  }
  const L = (im, x, y) => {
    const i = at(im, x, y);
    return 0.299 * im.data[i] + 0.587 * im.data[i + 1] + 0.114 * im.data[i + 2];
  };
  let gr = 0;
  let ga = 0;
  for (let k = 0; k < mask.length; k += 2) {
    const x = mask[k];
    const y = mask[k + 1];
    const ax = x + best.ox;
    const ay = y + best.oy;
    if (!inApp(ax, ay) || !inApp(ax + 1, ay + 1)) continue;
    gr += Math.abs(L(ref, x, y) - L(ref, x + 1, y)) + Math.abs(L(ref, x, y) - L(ref, x, y + 1));
    ga += Math.abs(L(app, ax, ay) - L(app, ax + 1, ay)) + Math.abs(L(app, ax, ay) - L(app, ax, ay + 1));
  }
  return { diff: best.diff, sharp: gr > 0 ? ga / gr : 0, offset: [best.ox, best.oy], pixels: mask.length / 2 };
}
