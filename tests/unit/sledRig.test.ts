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
  SLED_ART,
  SLED_CONTACT_Y,
  SLED_DECK,
  SLED_FOOTPRINT,
  SLED_GROUND,
  SLED_HOP_OFF,
  SLED_LEVEL_OUT,
  SLED_MOUNT_TILT,
  SLED_REST_BOX,
  SLED_REST_SCALE,
  SLED_REST_WIDTH,
  SLED_RIDE_GROW,
  SLED_RIDE_SCALE,
  SLED_RUN_MS,
  SLED_SEAT_T,
  SLED_SEATS,
  SLED_TIP_IN,
  SLED_TOW_SCALE,
  SLED_TOW_WIDTH,
  sledBoardSpot,
  sledBoardWalk,
  sledRun,
  sledRunEase,
  sledRunPose,
  slopeTiltDeg,
} from '../../src/core/lantern/sledRig';
import { PICK_REACH, SLED, SLED_RIDE } from '../../src/core/lantern/worldThings';
import { edgeKey, HIDDEN_EDGES, HOME_MAP, nearestTrailPoint, TRAIL_EDGES, TRAIL_NODES, walkToSpot, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { insideOutline, PAINTED_BLOCKERS, shareInside } from '../../src/core/lantern/paintedGround';
import sharp from 'sharp';

const len = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

describe('sled ride rig (PANT-2632 plan §5)', () => {
  it('tilts half the slope, clamped to 6°…18°, and halves it in calm mode', () => {
    const [crest, mid] = SLED_RIDE as [Pt, Pt];
    const end = SLED_RIDE.at(-1)!;
    const down = slopeTiltDeg(crest, mid, false);
    expect(down).toBeCloseTo((0.5 * Math.atan2(mid.y - crest.y, mid.x - crest.x) * 180) / Math.PI, 6); // ≈ 14°
    expect(down).toBeGreaterThan(MIN_TILT_DEG);
    expect(down).toBeLessThan(MAX_TILT_DEG);
    expect(slopeTiltDeg(crest, mid, true)).toBeCloseTo(down / 2, 6);
    expect(slopeTiltDeg(SLED_RIDE.at(-2)!, end, false)).toBeGreaterThan(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 100, y: 2 }, false)).toBe(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 10, y: 100 }, false)).toBe(MAX_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 100 }, { x: 100, y: 0 }, false)).toBeLessThan(0);
  });

  // Founder 12-20: the riders sit ON the deck, not over it.
  it('puts every seat on the deck: just under its near edge, under the near rail, back to front in order', () => {
    for (const seat of ['back', 'solo', 'front'] as const) {
      const p = deckSeat(seat);
      expect(SLED_SEATS[seat]).toEqual(p);
      // On the line along the deck's near edge, seatBelow px under it.
      expect(p.y - nearEdgeY(p.x), seat).toBeCloseTo(SLED_DECK.seatBelow, 6);
      // Between the back of the deck and its front corner.
      expect(p.x).toBeGreaterThan(SLED_DECK.nearBack.x);
      expect(p.x).toBeLessThan(SLED_DECK.nearFront.x);
      // The near rail starts above the seat, so it is drawn over the rider's lower edge.
      expect(p.y - railTopY(p.x), seat).toBeCloseTo(SLED_DECK.railAbove + SLED_DECK.seatBelow, 6);
      expect(railTopY(p.x)).toBeLessThan(p.y);
    }
    expect(SLED_DECK.seatBelow).toBeGreaterThan(0);
    expect(SLED_DECK.railAbove).toBeGreaterThanOrEqual(0);
    expect(SLED_SEAT_T.back).toBeLessThan(SLED_SEAT_T.solo);
    expect(SLED_SEAT_T.solo).toBeLessThan(SLED_SEAT_T.front);
    // The deck runs down to the right (the front is nearer the bottom of the screen than the backrest).
    expect(deckSeat('front').y).toBeGreaterThan(deckSeat('back').y);
  });

  // Founder 12-21: the sled "bumps up in size a bit too much".
  it('rests on the hill at nearly its ride size: a pop of at most 1.15, and never bigger than the old ride sled', () => {
    expect(SLED_RIDE_GROW).toBeGreaterThanOrEqual(1);
    expect(SLED_RIDE_GROW).toBeLessThanOrEqual(1.15);
    expect(SLED_RIDE_SCALE / SLED_REST_SCALE).toBeCloseTo(SLED_RIDE_GROW, 9);
    // The old ride sled was the painted one (94 px across on the map) at 2.3 times its size.
    expect(SLED_REST_WIDTH * SLED_RIDE_GROW).toBeLessThanOrEqual(94 * 2.3);
    // The cocoa delivery's tow sled keeps its size: 1.6 times the painted one.
    expect(SLED_TOW_WIDTH).toBeCloseTo(94 * 1.6, 0);
    expect(SLED_TOW_SCALE * SLED_ART.width).toBeCloseTo(SLED_TOW_WIDTH, 9);
    // Its tap zone and Dev Mode handle are the resting sled's box, centred on the crest of the run.
    expect(SLED_REST_BOX).toEqual({ width: SLED_REST_WIDTH, height: Math.round((SLED_REST_WIDTH * SLED_ART.height) / SLED_ART.width) });
    expect(SLED.area).toEqual({ ...SLED_RIDE[0]!, ...SLED_REST_BOX });
    expect(SLED.parts[0]!.at).toEqual(SLED_RIDE[0]);
    // A tap anywhere in the zone reaches the sled.
    expect(SLED.parts[0]!.r + PICK_REACH).toBeGreaterThanOrEqual(Math.hypot(SLED_REST_BOX.width, SLED_REST_BOX.height) / 2);
    // Nothing is cut from the painted map any more.
    expect(SLED.parts[0]!.cut).toBeUndefined();
  });

  it('sorts at the near runner: the contact height is the middle of its ground line, below the deck', () => {
    const { ground, height } = SLED_ART;
    expect(SLED_CONTACT_Y).toBeCloseTo((ground.back.y + ground.front.y) / 2 - height / 2, 9);
    for (const seat of ['back', 'solo', 'front'] as const) expect(SLED_CONTACT_Y, seat).toBeGreaterThan(deckSeat(seat).y);
    expect(SLED_CONTACT_Y).toBeLessThan(height / 2);
  });

  // Two trails meet at Sled Hill and the sled rests in the wedge between them. The small painted sled sat on one.
  it("rests clear of the trails: none crosses the near runner, or comes far under the sled's deck", () => {
    const crest = SLED_RIDE[0]!;
    const onMap = (p: Pt): Pt => ({ x: crest.x + p.x * SLED_REST_SCALE, y: crest.y + p.y * SLED_REST_SCALE });
    const quad = SLED_FOOTPRINT.map(onMap) as [Pt, Pt, Pt, Pt];
    /** How far a point is to the inside of the side a -> b (painting px; the footprint runs anticlockwise on the screen). */
    const within = (p: Pt, a: Pt, b: Pt): number => -((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len(a, b);
    const depthIn = (p: Pt): number => Math.max(0, Math.min(...quad.map((a, i) => within(p, a, quad[(i + 1) % 4]!))));
    const middle = { x: (quad[0].x + quad[2].x) / 2, y: (quad[0].y + quad[2].y) / 2 };
    expect(depthIn(middle), 'the middle is inside').toBeGreaterThan(20);
    // The crowding check's circle is the biggest that fits in the footprint, about its middle.
    expect(len(middle, { x: crest.x + SLED_GROUND.dx, y: crest.y + SLED_GROUND.dy })).toBeLessThan(0.01);
    expect(SLED_GROUND.r).toBeCloseTo(depthIn(middle), 6);
    let deepest = 0;
    for (const [a, b] of [...TRAIL_EDGES, ...HIDDEN_EDGES]) {
      const A = TRAIL_NODES[a];
      const B = TRAIL_NODES[b];
      if (Math.min(len(A, crest), len(B, crest)) > 400) continue;
      const steps = Math.ceil(len(A, B));
      for (let i = 0; i <= steps; i++) {
        const p = { x: A.x + ((B.x - A.x) * i) / steps, y: A.y + ((B.y - A.y) * i) / steps };
        const depth = depthIn(p);
        deepest = Math.max(deepest, depth);
        // A trail that clips the footprint does so at its far side, under the deck: never by the near runner.
        if (depth > 0) expect(within(p, quad[0], quad[1]), `${a}-${b} at ${Math.round(p.x)},${Math.round(p.y)}`).toBeGreaterThan(30);
      }
    }
    // The trail behind the sled clips the far corner of its footprint, which the deck hides: the guide reads as walking behind it.
    expect(deepest).toBeLessThan(12);
    // The patch that paints out the map's own small sled lies over where it was painted, under the resting sled.
    expect(len(SLED_ART.bare, { x: 98, y: 452 })).toBeLessThan(12);
    expect(len(SLED_ART.bare, crest)).toBeLessThan(40);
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

  it('measured the deck from the sled picture: wood under every seat and along the rail, air above the deck and under it', async () => {
    const file = join(__dirname, '../../public/assets/lantern', SLED_ART.file);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect({ width: info.width, height: info.height }).toEqual({ width: SLED_ART.width, height: SLED_ART.height });
    // Sled-local px (from the picture's centre) to a pixel.
    const px = (lx: number, ly: number): [number, number, number, number] => {
      const i = (Math.round(ly + info.height / 2) * info.width + Math.round(lx + info.width / 2)) * info.channels;
      return [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    };
    // Painted wood is solid and warm (red well over blue).
    const wood = ([r, , b, a]: [number, number, number, number]) => a > 250 && r - b > 35;
    const clear = ([, , , a]: [number, number, number, number]) => a < 8;
    for (const seat of ['back', 'solo', 'front'] as const) {
      const p = deckSeat(seat);
      expect(wood(px(p.x, p.y)), `${seat} seat on wood ${px(p.x, p.y)}`).toBe(true);
      // The deck's top is just over the near edge, the rail (the slat's side and the side board) just under it.
      expect(wood(px(p.x, nearEdgeY(p.x) - 6)), `${seat} deck is wood`).toBe(true);
      expect(wood(px(p.x, railTopY(p.x) + 3)), `${seat} rail is wood`).toBe(true);
    }
    // Clean edges: the corners of the picture are clear, and so is the air between the deck and the near runner.
    for (const [x, y] of [[-0.48, -0.1], [0.48, -0.48], [0.48, 0.48], [-0.48, 0.48]] as const) expect(clear(px(x * info.width, y * info.height)), `${x},${y}`).toBe(true);
    const under = deckSeat('solo');
    expect(clear(px(under.x - 20, nearEdgeY(under.x - 20) + 28)), 'under the deck').toBe(true);
    // The near runner stands on its ground line.
    const g = { x: (SLED_ART.ground.back.x + SLED_ART.ground.front.x) / 2 - info.width / 2, y: SLED_CONTACT_Y };
    expect(wood(px(g.x, g.y - 4)), 'the runner over its ground line').toBe(true);
    expect(clear(px(g.x, g.y + 5)), 'snow under the runner').toBe(true);
    // The patch of bare snow is the size the tool says.
    const bare = await sharp(join(__dirname, '../../public/assets/lantern', SLED_ART.bare.file)).metadata();
    expect({ width: bare.width, height: bare.height }).toEqual({ width: SLED_ART.bare.width, height: SLED_ART.bare.height });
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
  const nodeAt = (p: Pt): TrailNode | undefined => (Object.keys(TRAIL_NODES) as TrailNode[]).find((n) => len(TRAIL_NODES[n], p) < 0.5);
  const edges = new Set(TRAIL_EDGES.map(([a, b]) => edgeKey(a, b)));

  it('the riders climb on from the trail just behind the sled, clear of the painted ground', () => {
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

describe('the run down the hill (founder 12-22: one long ride along the whole path)', () => {
  const run = sledRun(SLED_RIDE);
  const pose = (u: number, calm = false): { x: number; y: number; angle: number } => sledRunPose(run, u, calm, { x: 0, y: 0, angle: 0 });

  it('measures the path and follows it by distance, through every point', () => {
    expect(run.at[0]).toBe(0);
    expect(run.length).toBeCloseTo(SLED_RIDE.slice(1).reduce((sum, p, i) => sum + len(SLED_RIDE[i]!, p), 0), 9);
    expect(pose(0)).toMatchObject(SLED_RIDE[0]!);
    expect(pose(1)).toMatchObject(SLED_RIDE.at(-1)!);
    expect(pose(-1)).toMatchObject(SLED_RIDE[0]!);
    expect(pose(2)).toMatchObject(SLED_RIDE.at(-1)!);
    SLED_RIDE.forEach((p, i) => {
      const at = pose(run.at[i]! / run.length);
      expect(at.x).toBeCloseTo(p.x, 6);
      expect(at.y).toBeCloseTo(p.y, 6);
    });
    // An even pace along the line: equal steps of u are equal steps on the ground, and always downhill to the right.
    let last = pose(0);
    for (let u = 0.01; u <= 1.0001; u += 0.01) {
      const at = pose(u);
      // (A step across a bend is the chord of it: a hair shorter.)
      expect(len(last, at)).toBeCloseTo(run.length / 100, 2);
      expect(at.x).toBeGreaterThan(last.x);
      expect(at.y).toBeGreaterThan(last.y);
      last = at;
    }
  });

  it('tips with the slope, never snaps at a bend, and is level when it stops', () => {
    const slope = slopeTiltDeg(SLED_RIDE[0]!, SLED_RIDE[1]!, false);
    expect(pose(0).angle).toBeCloseTo(slope * SLED_MOUNT_TILT, 6);
    expect(pose(SLED_TIP_IN).angle).toBeCloseTo(slope, 6);
    expect(pose(0.4).angle).toBeGreaterThan(MIN_TILT_DEG);
    expect(pose(1).angle).toBe(0);
    expect(pose(1 - SLED_LEVEL_OUT / 2).angle).toBeGreaterThan(0);
    expect(pose(0.4, true).angle).toBeCloseTo(pose(0.4).angle / 2, 6);
    let last = pose(0).angle;
    for (let u = 0.002; u <= 1.0001; u += 0.002) {
      const angle = pose(u).angle;
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThanOrEqual(MAX_TILT_DEG);
      expect(Math.abs(angle - last), `a snap at ${u}`).toBeLessThan(0.5);
      last = angle;
    }
  });

  it('picks up speed, flies, and slows to a stop: never backwards, never a jump', () => {
    expect(sledRunEase(0)).toBe(0);
    expect(sledRunEase(1)).toBe(1);
    expect(sledRunEase(-1)).toBe(0);
    expect(sledRunEase(2)).toBe(1);
    let last = 0;
    let fastest = 0;
    for (let t = 0.01; t <= 1.0001; t += 0.01) {
      const v = sledRunEase(t);
      expect(v).toBeGreaterThan(last);
      fastest = Math.max(fastest, v - last);
      last = v;
    }
    // Slow off the crest and into the stop, at most one and a half times the even pace in between.
    expect(sledRunEase(0.01)).toBeLessThan(0.002);
    expect(1 - sledRunEase(0.99)).toBeLessThan(0.002);
    expect(fastest).toBeLessThan(0.015);
    // About 300 painting px a second on average: a quick ride, but long enough to enjoy (1 to 2 seconds).
    expect(SLED_RUN_MS).toBeGreaterThanOrEqual(1000);
    expect(SLED_RUN_MS).toBeLessThanOrEqual(2000);
    expect(run.length / (SLED_RUN_MS / 1000)).toBeGreaterThan(250);
  });
});

describe('after the ride (founder 12-21: nobody walks back up the hill)', () => {
  const crest = SLED_RIDE[0]!;
  const bottom = SLED_RIDE.at(-1)!;
  /** A hop-off spot as a point, painting px from the sled's centre. */
  const off = (who: 'hero' | 'rider'): Pt => ({ x: SLED_HOP_OFF[who].dx, y: SLED_HOP_OFF[who].dy });
  const landing = (who: 'hero' | 'rider'): Pt => ({ x: bottom.x + off(who).x, y: bottom.y + off(who).y });
  /** Is p (painting px from the sled's centre) on the ground the ride-size sled stands on? */
  const onFootprint = (p: Pt): boolean => {
    const quad = SLED_FOOTPRINT.map((q) => ({ x: q.x * SLED_RIDE_SCALE, y: q.y * SLED_RIDE_SCALE }));
    const side = quad.map((a, i) => {
      const b = quad[(i + 1) % quad.length]!;
      return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    });
    return side.every((v) => v >= 0) || side.every((v) => v <= 0);
  };

  // The founder (12-22), on a 50 px grid over the hill: "the footbridge is not in the way", "double up just the
  // length of the trip so that we can go all the way down the hill, a little ridiculous", then the exact end:
  // from the old bottom at (372, 644) "down one more block, right two blocks", "just at the edge of the walking path".
  it('runs all the way down the hill to the edge of the walking trail, where the founder drew it', () => {
    expect(bottom).toEqual({ x: 372 + 2 * 50, y: 644 + 50 });
    expect(SLED_RIDE).toContainEqual({ x: 372, y: 644 });
    const run = sledRun(SLED_RIDE);
    // Three times the 140 px run of 12-21, and more than the 317 px run before that.
    expect(run.length).toBeGreaterThan(3 * 140);
    // By the trail from s1p18 up to the plaza: within a sled's half width of its middle line.
    const { s1p18: a, plazaSW: b } = TRAIL_NODES;
    const t = Math.min(1, Math.max(0, ((bottom.x - a.x) * (b.x - a.x) + (bottom.y - a.y) * (b.y - a.y)) / len(a, b) ** 2));
    expect(len(bottom, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }), 'the sled stops by the trail').toBeLessThan(40);
    // Nothing solid on the way down or where anyone lands, and each landing is a step from a trail.
    const at = { x: 0, y: 0, angle: 0 };
    for (let u = 0; u <= 1; u += 0.005) {
      sledRunPose(run, u, false, at);
      for (const blocker of PAINTED_BLOCKERS) expect(insideOutline(at, blocker.outline), `the run crosses ${blocker.id} at ${u}`).toBe(false);
    }
    for (const who of ['hero', 'rider'] as const) expect(len(landing(who), nearestTrailPoint(landing(who))), `${who} lands by a trail`).toBeLessThan(110);
  });

  it('the riders hop out on the near side, off the runners and side by side', () => {
    for (const who of ['hero', 'rider'] as const) {
      expect(onFootprint(off(who)), `${who} lands on the sled`).toBe(false);
      expect(SLED_HOP_OFF[who].dy, `${who} lands beyond the runner`).toBeGreaterThan(SLED_FOOTPRINT[1]!.y * SLED_RIDE_SCALE + 16);
      // A hop, not a flight: within a sled's length of where it sat.
      const seat = SLED_SEATS[who === 'hero' ? 'front' : 'back'];
      expect(len({ x: seat.x * SLED_RIDE_SCALE, y: seat.y * SLED_RIDE_SCALE }, off(who)), `${who} hops`).toBeLessThan(SLED_REST_WIDTH * SLED_RIDE_GROW * 0.75);
      for (const b of PAINTED_BLOCKERS) expect(insideOutline(landing(who), b.outline), `${who} lands on ${b.id}`).toBe(false);
    }
    expect(len(off('hero'), off('rider')), 'room for two').toBeGreaterThan(75);
  });

  it('from the bottom the guide walks the trails straight to where it was, never back towards the crest first', () => {
    const from = landing('hero');
    const run = len(crest, bottom);
    for (const node of ['plazaSW', 's1p18', 'plaza', 'letters', 'southWestBend'] as const) {
      const home = TRAIL_NODES[node];
      const walk = walkToSpot(from, home);
      expect(walk.at(-1), node).toEqual(home);
      expect(Math.min(...walk.map((p) => len(p, crest))), `${node}: the walk keeps down the hill`).toBeGreaterThan(run - 60);
      let at: Pt = from;
      for (const p of walk) {
        for (const b of PAINTED_BLOCKERS) expect(shareInside(at, p, b.outline), `${node}: step to ${p.x},${p.y} on ${b.id}`).toBe(0);
        at = p;
      }
    }
  });

  it('a guide that was up at the crest junction gets back there by the trail, in fewer steps than the old climb and walk back', () => {
    const walk = walkToSpot(landing('hero'), TRAIL_NODES.sledHill);
    expect(walk.at(-1)).toEqual(TRAIL_NODES.sledHill);
    // It never goes to the sled first: the old ride walked the slope to the crest, then on to the junction.
    expect(Math.min(...walk.map((p) => len(p, crest)))).toBeGreaterThan(len(TRAIL_NODES.sledHill, crest) - 1);
  });
});
