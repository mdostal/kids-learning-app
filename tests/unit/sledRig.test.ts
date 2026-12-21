import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PLUSH_CELL,
  PLUSH_FRAME,
  PLUSH_SEAT_ATLASES,
  PLUSH_SKINS,
  plushLookOfKey,
  plushSeatFrame,
  plushSpecFor,
  plushVariantForWorn,
  SEAT_FALLBACK,
  selectPlushPose,
  type PlushPoseInput,
} from '../../src/core/lantern/plushSprites';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import {
  deckSeat,
  MAX_TILT_DEG,
  MIN_TILT_DEG,
  nearEdgeY,
  railTopY,
  seatNudgeFor,
  seatPoint,
  SLED_DECK,
  SLED_RIDE_SCALE,
  SLED_SEAT_T,
  SLED_SEATS,
  sledBoardSpot,
  sledBoardWalk,
  slopeTiltDeg,
} from '../../src/core/lantern/sledRig';
import { SLED, SLED_RIDE } from '../../src/core/lantern/worldThings';
import { edgeKey, HOME_MAP, nearestTrailPoint, TRAIL_EDGES, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline, PAINTED_BLOCKERS, shareInside } from '../../src/core/lantern/paintedGround';
import sharp from 'sharp';

describe('sled ride rig (PANT-2632 plan §5)', () => {
  it('tilts half the slope, clamped to 6°…18°, and halves it in calm mode', () => {
    const [crest, mid, end] = SLED_RIDE as [typeof SLED_RIDE[0], typeof SLED_RIDE[0], typeof SLED_RIDE[0]];
    const down = slopeTiltDeg(crest, mid, false);
    expect(down).toBeCloseTo((0.5 * Math.atan2(96, 147) * 180) / Math.PI, 6); // ≈ 16.6°
    expect(slopeTiltDeg(crest, mid, true)).toBeCloseTo(down / 2, 6);
    expect(slopeTiltDeg(mid, end, false)).toBeGreaterThan(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 100, y: 2 }, false)).toBe(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 10, y: 100 }, false)).toBe(MAX_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 100 }, { x: 100, y: 0 }, false)).toBeLessThan(0);
  });

  // Founder 12-20: the riders sit ON the deck, not over it.
  it('puts every seat on the deck: just inside its near edge, under the near rail, back to front in order', () => {
    for (const seat of ['back', 'solo', 'front'] as const) {
      const p = deckSeat(seat);
      expect(SLED_SEATS[seat]).toEqual(p);
      // On the line along the deck's near edge, seatAbove px inside it.
      expect(nearEdgeY(p.x) - p.y, seat).toBeCloseTo(SLED_DECK.seatAbove, 6);
      // Between the backrest and the front board.
      expect(p.x).toBeGreaterThan(SLED_DECK.nearBack.x);
      expect(p.x).toBeLessThan(SLED_DECK.nearFront.x);
      // The near rail starts above the seat, so it is drawn over the rider's lower edge.
      expect(p.y - railTopY(p.x), seat).toBeCloseTo(SLED_DECK.railAbove - SLED_DECK.seatAbove, 6);
      expect(railTopY(p.x)).toBeLessThan(p.y);
    }
    expect(SLED_SEAT_T.back).toBeLessThan(SLED_SEAT_T.solo);
    expect(SLED_SEAT_T.solo).toBeLessThan(SLED_SEAT_T.front);
    // The deck runs down to the right (the front is nearer the bottom of the screen than the backrest).
    expect(deckSeat('front').y).toBeGreaterThan(deckSeat('back').y);
  });

  it('places a rider on its deck seat scaled with the sled, turning and mirroring with it', () => {
    const out = { x: 0, y: 0 };
    const f = SLED_SEATS.front;
    const b = SLED_SEATS.back;
    expect(seatPoint(100, 200, 0, 'front', { dx: 0, dy: 0 }, 1, out)).toEqual({ x: 100 + f.x, y: 200 + f.y });
    const k = HOME_MAP.scale * SLED_RIDE_SCALE;
    const back = seatPoint(100, 200, 0, 'back', { dx: 0, dy: 0 }, k, { x: 0, y: 0 });
    expect(back.x).toBeCloseTo(100 + b.x * k, 6);
    expect(back.y).toBeCloseTo(200 + b.y * k, 6);
    // A skin's nudge moves its seat in sled px.
    expect(seatPoint(0, 0, 0, 'front', { dx: 2, dy: -1 }, 2, { x: 0, y: 0 })).toEqual({ x: (f.x + 2) * 2, y: (f.y - 1) * 2 });
    // Turned 90° clockwise, the seat's +x points down the screen.
    const turned = seatPoint(0, 0, 90, 'front', { dx: 0, dy: 0 }, 1, out);
    expect(turned.x).toBeCloseTo(-f.y, 6);
    expect(turned.y).toBeCloseTo(f.x, 6);
    // Facing left (the sled image flipped), the seat mirrors about the sled's centre.
    const left = seatPoint(50, 0, 0, 'front', { dx: 0, dy: 0 }, 1, { x: 0, y: 0 }, -1);
    expect(left).toEqual({ x: 50 - f.x, y: f.y });
    // The front rider always stays ahead of the back rider along the deck, tilted or not.
    for (const tilt of [-18, 0, 16]) {
      const fr = seatPoint(0, 0, tilt, 'front', { dx: 0, dy: 0 }, k, { x: 0, y: 0 });
      const br = seatPoint(0, 0, tilt, 'back', { dx: 0, dy: 0 }, k, { x: 0, y: 0 });
      expect(fr.x).toBeGreaterThan(br.x);
    }
  });

  it('measured the deck from the sled art: wood under every seat and along the rail, snow above the backrest', async () => {
    const cut = SLED.parts[0]!.cut!;
    const left = Math.round(cut.x - cut.width / 2);
    const top = Math.round(cut.y - cut.height / 2);
    const { data, info } = await sharp(join(__dirname, '../../public/assets/lantern/worlds/winter-isometric-map.jpg'))
      .extract({ left, top, width: cut.width, height: cut.height })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const px = (lx: number, ly: number): [number, number, number] => {
      const i = (Math.round(ly + cut.height / 2) * info.width + Math.round(lx + cut.width / 2)) * info.channels;
      return [data[i]!, data[i + 1]!, data[i + 2]!];
    };
    // Painted wood is warm (red well over blue); the snow round the sled is cool (blue over red), lit or shaded.
    const wood = ([r, , b]: [number, number, number]) => r - b > 35;
    const snow = ([r, , b]: [number, number, number]) => b > r + 10;
    for (const seat of ['back', 'solo', 'front'] as const) {
      const p = deckSeat(seat);
      expect(wood(px(p.x, p.y + 1)), `${seat} seat on wood ${px(p.x, p.y + 1)}`).toBe(true);
      expect(wood(px(p.x, railTopY(p.x) + 2)), `${seat} rail is wood`).toBe(true);
    }
    // Above the deck's far edge, past the backrest, is snow.
    expect(snow(px(30, -30)), `${px(30, -30)}`).toBe(true);
  });

  it('defaults every skin to no seat nudge', () => {
    for (const spec of PLUSH_SKINS) expect(seatNudgeFor(spec.skin)).toEqual({ dx: 0, dy: 0 });
  });

  const seatInput = (spec: PlushPoseInput['spec'], extra: Partial<PlushPoseInput> = {}): PlushPoseInput => ({
    spec, time: 0, mode: 'ground', action: 'seat', actionTime: 0.3,
    speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1, ...extra,
  });

  it('uses the fallback seat for a skin without seated art: idle frame, sunk 18 px, bottom 22% cropped, no tilt of its own', () => {
    for (const spec of PLUSH_SKINS.map((s) => ({ ...s, seat: undefined }))) {
      const pose = selectPlushPose(seatInput(spec));
      expect(pose.texture).toBeUndefined();
      expect(pose.frame).toBe(PLUSH_FRAME.idle);
      expect(pose.offsetY).toBeCloseTo(SEAT_FALLBACK.offsetY, 6);
      expect(pose.cropBottom).toBe(0.22);
      expect(pose.rotRad).toBe(0);
    }
  });

  // Founder 12-20: "Draw the rabbit in a sitting position for the sprite as well on the sled, not with legs cut off."
  it('Nubbin rides in the seated frame for each look, legs whole (no crop), seat on the foot baseline', () => {
    const nubbin = plushSpecFor('nubbin')!;
    expect(nubbin.seat).toEqual({ key: 'lantern.plush.nubbin.seat', file: 'plush/nubbin-seat.webp', looks: [null, 'mittens', 'winter'] });
    for (const [look, cell] of [[null, 0], ['mittens', 1], ['winter', 2]] as const) {
      const pose = selectPlushPose(seatInput(nubbin, { look, blinking: true }));
      expect(pose.texture, String(look)).toBe('seat');
      expect(pose.frame, String(look)).toBe(cell);
      expect(pose.cropBottom).toBeUndefined();
      expect(Math.abs(pose.offsetY)).toBeLessThanOrEqual(SEAT_FALLBACK.joltPx);
      expect(pose.rotRad).toBe(0);
    }
    // The look comes from the texture the puppet wears.
    expect(plushLookOfKey(nubbin, nubbin.key)).toBeNull();
    expect(plushLookOfKey(nubbin, 'lantern.plush.nubbin.mittens')).toBe('mittens');
    expect(plushLookOfKey(nubbin, 'lantern.plush.nubbin.winter')).toBe('winter');
    // A hat anchor for every seat cell, so a Dress-up hat sits on the seated head.
    expect(nubbin.seatHatAnchor).toHaveLength(3);
    // If the seat atlas failed to load, the ride still works with the cropped fallback.
    const fallback = selectPlushPose(seatInput(nubbin, { seatArt: false }));
    expect(fallback.texture).toBeUndefined();
    expect(fallback.cropBottom).toBe(SEAT_FALLBACK.cropBottom);
  });

  // Founder review 12-20: every rider, not only Nubbin, sits with its legs whole.
  it('every skin has a seated frame for each look it can ride in, with a hat anchor per cell', () => {
    for (const spec of PLUSH_SKINS) {
      expect(spec.seat, spec.skin).toBeDefined();
      expect(spec.seat!.key).toBe(`lantern.plush.${spec.skin}.seat`);
      expect(spec.seat!.file).toBe(`plush/${spec.skin}-seat.webp`);
      expect(spec.seatHatAnchor, spec.skin).toHaveLength(spec.seat!.looks.length);
      for (const hat of [false, true]) {
        for (const mittens of [false, true]) {
          const look = plushVariantForWorn(spec, { hat, mittens });
          expect(plushSeatFrame(spec, look), `${spec.skin} ${look}`).toBeDefined();
          const pose = selectPlushPose(seatInput(spec, { look }));
          expect(pose.texture, `${spec.skin} ${look}`).toBe('seat');
          expect(pose.cropBottom).toBeUndefined();
        }
      }
    }
  });

  it('the seat atlas is on disk, one 256x320 cell per look, and the game loads it', () => {
    const loaded = new Map(LANTERN_ASSETS.map((a) => [a.key, a]));
    expect(PLUSH_SEAT_ATLASES.length).toBeGreaterThan(0);
    for (const seat of PLUSH_SEAT_ATLASES) {
      const path = join(__dirname, '../../public/assets/lantern', seat.file);
      expect(existsSync(path), seat.file).toBe(true);
      // WebP VP8X header: canvas width-1 and height-1 as 24-bit little-endian at bytes 24 and 27.
      const b = readFileSync(path);
      expect(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12)).toBe('RIFFWEBP');
      expect(b.toString('ascii', 12, 16)).toBe('VP8X');
      const w = 1 + b.readUIntLE(24, 3);
      const h = 1 + b.readUIntLE(27, 3);
      expect({ w, h }).toEqual({ w: PLUSH_CELL.width * seat.looks.length, h: PLUSH_CELL.height });
      expect(loaded.get(seat.key)).toMatchObject({ file: seat.file, frame: { frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height } });
    }
  });
});

describe('walking to the sled (t-045)', () => {
  const crest = SLED_RIDE[0]!;
  const len = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);
  const nodeAt = (p: Pt): TrailNode | undefined => (Object.keys(TRAIL_NODES) as TrailNode[]).find((n) => len(TRAIL_NODES[n], p) < 0.5);
  const edges = new Set(TRAIL_EDGES.map(([a, b]) => edgeKey(a, b)));

  it('the riders climb on from the trail just below the sled, clear of the painted ground', () => {
    for (const who of ['hero', 'rider'] as const) {
      const spot = sledBoardSpot(who);
      expect(len(spot, crest), who).toBeLessThan(90);
      expect(len(spot, nearestTrailPoint(spot)), `${who} stands on the trail`).toBeLessThan(6);
      for (const b of PAINTED_BLOCKERS) expect(insideOutline(spot, b.outline), `${who} on ${b.id}`).toBe(false);
    }
  });

  it('from s33p3, far off, the walk follows the trail junction by junction and ends at the sled', () => {
    const from = TRAIL_NODES.s33p3;
    const walk = sledBoardWalk(from, 'hero');
    expect(walk.at(-1)).toEqual(sledBoardSpot('hero'));
    const junctions = walk.map(nodeAt).filter((n): n is TrailNode => n !== undefined);
    expect(junctions).toEqual(['s33p6', 's33p9', 's33p11']);
    for (let i = 1; i < junctions.length; i++) expect(edges.has(edgeKey(junctions[i - 1]!, junctions[i]!)), `${junctions[i - 1]}-${junctions[i]}`).toBe(true);
    // Every step but the last two (onto the trail point and off it) is a trail edge.
    let at: Pt = from;
    for (const p of walk) {
      for (const b of PAINTED_BLOCKERS) expect(shareInside(at, p, b.outline), `step to ${p.x},${p.y} on ${b.id}`).toBe(0);
      at = p;
    }
  });

  it('from Sled Hill, beside it, the guide only steps along the trail to the sled', () => {
    const walk = sledBoardWalk(TRAIL_NODES.sledHill, 'hero');
    expect(walk.every((p) => nodeAt(p) === undefined)).toBe(true);
    expect(walk.reduce((sum, p, i) => sum + len(i === 0 ? TRAIL_NODES.sledHill : walk[i - 1]!, p), 0)).toBeLessThan(len(TRAIL_NODES.sledHill, crest));
  });

  it('a rider by the guide walks the short way to the back of the sled, and every walk keeps off the painting', () => {
    for (const node of ['plaza', 'westGate', 'christmas', 'letters', 'postsHigh'] as const) {
      for (const who of ['hero', 'rider'] as const) {
        let at: Pt = TRAIL_NODES[node];
        for (const p of sledBoardWalk(at, who)) {
          for (const b of PAINTED_BLOCKERS) expect(shareInside(at, p, b.outline), `${node} ${who} on ${b.id}`).toBe(0);
          at = p;
        }
        expect(at, `${node} ${who}`).toEqual(sledBoardSpot(who));
      }
    }
  });
});
