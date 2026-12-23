import { describe, expect, it } from 'vitest';
import { BAKED_PROPS } from '../../src/core/lantern/devMapBaseline';
import { emptyDevMapPatch, generateTypeScriptPatch, parseDevMapPatch } from '../../src/core/lantern/devMapEditor';
import {
  aimGround,
  groundBearing,
  groundTurn,
  listPatchChanges,
  normalizeRotation,
  placeMember,
  placePart,
  poseOf,
  poseStep,
  propEdit,
  rebaseDevMapPatch,
  rotateAbout,
  samePose,
  skewStep,
  unplacePart,
  unposeStep,
  type DevPose,
  type DrawnMember,
  type PlacedMember,
} from '../../src/core/lantern/devMapOps';
import { devMapBaseline } from '../../src/core/lantern/devMapBaseline';
import { ART_MID, ART_SCALE, BRIDGE_ANCHOR, DECK, DECK_AXIS, FOOTBRIDGE_ART, fromArt, ICICLE_SPOTS, onDeck, PLANK_PITCH } from '../../src/core/lantern/footbridge';
import { GROUND_RATIO, HOME_MAP, PLAZA_RING, toScreen, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { placedPart } from '../../src/core/lantern/mapCrowd';
import { BEAVER_AT, CHIME_BRIDGE, inPlacedArea, pickAt, pickPlaced, plankAt, type ThingPlacing } from '../../src/core/lantern/worldThings';
import { PropGroup } from '../../src/scenes/lantern/propGroup';

/**
 * Founder, 2026-12-22, on turning the chime footbridge in Dev Mode: "you did not give me the freedom to
 * turn it on any axis. You only allow me to turn it from a really weird spot, which makes it look really
 * ugly when I turn it, rather than me being able to shift it so that I could aim it as a different
 * bridge to different areas, it just makes it look like it's trying to go up instead of down".
 *
 * The old turn spun the picture on the screen, about a point 11 px off the deck's middle. The home map
 * is painted from above at an angle, so a flat thing spun on the screen tips up a slope. A turn on the
 * ground (`ground` in a prop edit) turns it in the ground plane and squashes it as the painting does:
 * P·R·P⁻¹, P = diag(1, GROUND_RATIO). Every turn now pivots about the middle of the deck.
 */

const DEG = Math.PI / 180;
const S = HOME_MAP.scale;
/** The bridge as the map bakes it: since 12-22 that pose itself carries a turn on the ground. */
const BAKED = poseOf(BAKED_PROPS['chime-bridge']!);
/**
 * The bridge with no turn on the ground, where it lay until 12-22: the pose every "nothing changes" and
 * "turned by this much" case starts from. Built here, not read from the baked map, so a later bake of the
 * bridge moves none of these cases.
 */
const FLAT: DevPose = { x: 427, y: 560, rotation: 0, scale: 1.1 };
const ANGLES = [-150, -90, -35, 5, 20, 45, 90, 135, 180];
const near = (a: Pt, b: Pt, digits = 6): void => {
  expect(a.x).toBeCloseTo(b.x, digits);
  expect(a.y).toBeCloseTo(b.y, digits);
};

/** Solve a small linear system (Gaussian elimination with pivoting). */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[best]![c]!)) best = r;
    [m[c], m[best]] = [m[best]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

describe('the ground ratio comes from the painting (GROUND_RATIO)', () => {
  it('is how tall the plaza ring, a circle painted flat on the snow, is against its width', () => {
    const ring = PLAZA_RING.map((id) => TRAIL_NODES[id]);
    const xs = ring.map((p) => p.x);
    const ys = ring.map((p) => p.y);
    // Its bounding box.
    const box = (Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs));
    expect(Math.abs(box - GROUND_RATIO)).toBeLessThan(0.01);
    // The upright ellipse that best fits its ten points: a·X² + b·Y² + d·X + e·Y = 1 (least squares).
    const mx = xs.reduce((t, v) => t + v, 0) / ring.length;
    const my = ys.reduce((t, v) => t + v, 0) / ring.length;
    const rows = ring.map((p) => [(p.x - mx) ** 2, (p.y - my) ** 2, p.x - mx, p.y - my]);
    const ata = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => rows.reduce((t, r) => t + r[i]! * r[j]!, 0)));
    const atb = [0, 1, 2, 3].map((i) => rows.reduce((t, r) => t + r[i]!, 0));
    const [a, b] = solve(ata, atb);
    const fitted = Math.sqrt(a! / b!);
    expect(fitted).toBeGreaterThan(0.54);
    expect(fitted).toBeLessThan(0.57);
    expect(Math.abs(fitted - GROUND_RATIO)).toBeLessThan(0.01);
  });
});

describe('a turn on the ground (groundTurn): P·R·P⁻¹', () => {
  it('angle 0 is the identity: the very same step comes back', () => {
    const v = { x: 12.5, y: -7 };
    expect(groundTurn(v, 0)).toBe(v);
    expect(poseStep(v, { rotation: 0, scale: 1 })).toEqual(v);
    expect(poseStep(v, { rotation: 0, scale: 1, ground: 0 })).toEqual(v);
  });

  it('a step east turned a quarter points south, squashed; a step south turned a quarter points west, stretched back', () => {
    near(groundTurn({ x: 100, y: 0 }, 90), { x: 0, y: 100 * GROUND_RATIO });
    near(groundTurn({ x: 0, y: 56 }, 90), { x: -56 / GROUND_RATIO, y: 0 });
    near(groundTurn({ x: 100, y: 0 }, 180), { x: -100, y: 0 });
    near(groundTurn({ x: 100, y: 0 }, -90), { x: 0, y: -100 * GROUND_RATIO });
  });

  it('is the matrix P·R(angle)·P⁻¹ with P = diag(1, ratio), for any ratio', () => {
    for (const ratio of [GROUND_RATIO, 0.5, 0.8, 1]) {
      for (const deg of ANGLES) {
        const v = { x: 37, y: -21 };
        const onGround = { x: v.x, y: v.y / ratio }; // P⁻¹
        const turned = rotateAbout(onGround, { x: 0, y: 0 }, deg); // R
        near(groundTurn(v, deg, ratio), { x: turned.x, y: turned.y * ratio }, 9); // P
      }
    }
    // With no squash it is a plain turn.
    near(groundTurn({ x: 3, y: 4 }, 30, 1), rotateAbout({ x: 3, y: 4 }, { x: 0, y: 0 }, 30), 9);
  });

  it('a circle on the ground (an ellipse on the map) turns onto itself, and its area is kept', () => {
    const groundLength = (v: Pt): number => Math.hypot(v.x, v.y / GROUND_RATIO);
    for (const deg of ANGLES) {
      for (const from of [0, 40, 110, 250]) {
        const v = { x: 80 * Math.cos(from * DEG), y: 80 * GROUND_RATIO * Math.sin(from * DEG) };
        const t = groundTurn(v, deg);
        expect(groundLength(t)).toBeCloseTo(80, 9);
        expect(groundBearing(t) - groundBearing(v)).toSatisfy((d: number) => Math.abs((((d - deg) % 360) + 540) % 360 - 180) < 1e-9);
      }
      const a = groundTurn({ x: 1, y: 0 }, deg);
      const b = groundTurn({ x: 0, y: 1 }, deg);
      expect(a.x * b.y - a.y * b.x).toBeCloseTo(1, 12);
    }
  });

  it('two turns add up, and a turn back undoes it', () => {
    const v = { x: -14, y: 33 };
    near(groundTurn(groundTurn(v, 25), 40), groundTurn(v, 65), 9);
    near(groundTurn(groundTurn(v, 70), -70), v, 9);
    const pose = { rotation: 20, scale: 1.3, ground: -55 };
    near(unposeStep(poseStep(v, pose), pose), v, 9);
  });
});

describe('the pose with a ground turn: stored, compared and listed', () => {
  it('ground is kept only when it is not 0, in whole degrees, like the spin', () => {
    expect(propEdit({ x: 1, y: 2, rotation: 0, scale: 1, ground: 35 })).toEqual({ x: 1, y: 2, ground: 35 });
    expect(propEdit({ x: 1, y: 2, rotation: 0, scale: 1, ground: 0 })).toEqual({ x: 1, y: 2 });
    expect(propEdit({ x: 1, y: 2, rotation: 0, scale: 1, ground: 360 })).toEqual({ x: 1, y: 2 });
    expect(propEdit({ x: 1, y: 2, rotation: 15, scale: 1.1, ground: -190.4 })).toEqual({ x: 1, y: 2, rotation: 15, scale: 1.1, ground: 170 });
    expect(propEdit({ x: 1, y: 2, rotation: 0, scale: 1 })).toEqual({ x: 1, y: 2 });
    expect(poseOf({ x: 1, y: 2, ground: 35 })).toEqual({ x: 1, y: 2, rotation: 0, scale: 1, ground: 35 });
    // An edit without it is the pose it always was: nothing new appears.
    expect(poseOf({ x: 1, y: 2, rotation: 90, scale: 1.2 })).toEqual({ x: 1, y: 2, rotation: 90, scale: 1.2 });
    expect(poseOf({ x: 1, y: 2, ground: 0 })).toEqual({ x: 1, y: 2, rotation: 0, scale: 1 });
  });

  it('two poses that differ only by the ground turn are different poses', () => {
    expect(samePose({ x: 1, y: 2, ground: 35 }, { x: 1, y: 2 })).toBe(false);
    expect(samePose({ x: 1, y: 2, ground: 35 }, { x: 1, y: 2, ground: 35 })).toBe(true);
    expect(samePose({ x: 1, y: 2, ground: 0 }, { x: 1, y: 2 })).toBe(true);
    expect(samePose({ x: 1, y: 2, ground: 35 }, { x: 1, y: 2, rotation: 35 })).toBe(false);
  });

  it('the change list, the export text and a saved patch all carry it', () => {
    const p = emptyDevMapPatch();
    p.props['chime-bridge'] = { x: 427, y: 560, scale: 1.1, ground: 35 };
    expect(listPatchChanges(p).map((c) => c.text)).toEqual(['Prop chime-bridge → (427, 560) · turned 35° on the ground · ×1.1']);
    expect(generateTypeScriptPatch(p)).toMatch(/chime-bridge: at: \{ x: 427, y: 560, scale: 1\.1, ground: 35 \}/);
    const loaded = parseDevMapPatch(JSON.parse(JSON.stringify(p)));
    expect(loaded.props['chime-bridge']).toEqual({ x: 427, y: 560, scale: 1.1, ground: 35 });
    // An export without it reads and writes as before.
    const plain = emptyDevMapPatch();
    plain.props['chime-bridge'] = { x: 764, y: 565, rotation: 90 };
    expect(generateTypeScriptPatch(plain)).toMatch(/chime-bridge: at: \{ x: 764, y: 565, rotation: 90 \}/);
    expect(generateTypeScriptPatch(plain)).not.toContain('ground');
  });

  it('a saved patch that only turns the bridge on the ground is a real change over the baked map; the baked pose is none', () => {
    const base = devMapBaseline();
    const baked = BAKED_PROPS['chime-bridge']!;
    const other = normalizeRotation((baked.ground ?? 0) + 35);
    const turned = emptyDevMapPatch();
    turned.props['chime-bridge'] = { ...baked, ground: other };
    expect(rebaseDevMapPatch(turned, base).props['chime-bridge']).toEqual({ ...baked, ground: other });
    // The baked pose itself, turn and all, is no change.
    const same = emptyDevMapPatch();
    same.props['chime-bridge'] = { ...baked };
    expect(rebaseDevMapPatch(same, base).props).toEqual({});
    // The map bakes the bridge turned on the ground, so the same place with the turn taken off is a change too.
    expect(baked.ground).toBeTruthy();
    const flat = emptyDevMapPatch();
    flat.props['chime-bridge'] = propEdit({ ...poseOf(baked), ground: 0 });
    expect(flat.props['chime-bridge']).not.toHaveProperty('ground');
    expect(rebaseDevMapPatch(flat, base).props['chime-bridge']).toEqual(flat.props['chime-bridge']);
    // Where it lay before (12-20), flat: an archived bake, so a browser still holding it shows the map as it is now.
    const before = emptyDevMapPatch();
    before.props['chime-bridge'] = propEdit(FLAT);
    expect(rebaseDevMapPatch(before, base).props).toEqual({});
  });
});

/** The bridge's pictures as HomeToys draws them (before any pose), for placeMember. */
const deckPicture: DrawnMember = { at: DECK.centre, angle: DECK.angle, scaleX: ART_SCALE * S, scaleY: ART_SCALE * S, depth: (DECK.centre.y - 30) * S };

/** Where a pixel of the footbridge picture is drawn on screen (design px) by a placed deck picture. */
function drawnPixel(placed: PlacedMember, px: Pt): Pt {
  const own = rotateAbout({ x: (px.x - ART_MID.x) * placed.scaleX, y: (px.y - ART_MID.y) * placed.scaleY }, { x: 0, y: 0 }, placed.angle);
  const step = placed.skew ? skewStep(own, placed.skew) : own;
  return { x: placed.x + step.x, y: placed.y + step.y };
}

const bridgePlace = (p: Pt, pose: DevPose): Pt => placePart(p, BRIDGE_ANCHOR, pose, DECK.centre);
const bridgeUnplace = (p: Pt, pose: DevPose): Pt => unplacePart(p, BRIDGE_ANCHOR, pose, DECK.centre);
const part0 = (): Pt => CHIME_BRIDGE.parts[0]!.at;

describe('the chime footbridge turned on the ground', () => {
  const { deck, planks, hang } = FOOTBRIDGE_ART;

  it('with no ground turn nothing changes: every spot and the picture are placed exactly as before', () => {
    // The placement as it was before the ground turn existed (devMapOps at 66349fc5), written out.
    const before = (part: Pt, c: Pt, pose: DevPose): Pt => {
      const scaled = { x: c.x + (part.x - c.x) * pose.scale, y: c.y + (part.y - c.y) * pose.scale };
      const turned = rotateAbout(scaled, c, pose.rotation);
      return { x: turned.x + pose.x - c.x, y: turned.y + pose.y - c.y };
    };
    // With no turn at all, with a turn of 0, and where the map now bakes it with its turn taken off.
    for (const pose of [FLAT, { ...FLAT, ground: 0 }, { ...BAKED, ground: 0 }]) {
      for (const part of CHIME_BRIDGE.parts) {
        // toEqual on numbers is exact: not one bit of a coordinate moves.
        expect(bridgePlace(part.at, pose)).toEqual(before(part.at, BRIDGE_ANCHOR, pose));
      }
      const placed = placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre });
      const at = before(DECK.centre, BRIDGE_ANCHOR, pose);
      expect(placed).toEqual({
        x: at.x * S,
        y: at.y * S,
        angle: DECK.angle + pose.rotation,
        scaleX: deckPicture.scaleX * pose.scale,
        scaleY: deckPicture.scaleY * pose.scale,
        depth: pose.y * S + (deckPicture.depth - BRIDGE_ANCHOR.y * S) * pose.scale,
      });
      expect(placed.skew).toBeUndefined();
      // A shadow, an icicle and the beaver too: their kinds only matter once the ground is turned.
      for (const how of [{ castFrom: DECK.centre }, { stance: 'hung' as const }, { stance: 'standing' as const }]) {
        expect(placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre, ...how })).toEqual(placed);
      }
    }
  });

  it('the map bakes the bridge turned on the ground (12-22): every part is placed with that turn, about the middle of the deck', () => {
    expect(BAKED.ground).toBeTruthy();
    const untilted = { ...BAKED, ground: 0 };
    for (const part of CHIME_BRIDGE.parts) {
      // What the crowding guards and the scene both use for where a part is on the map.
      expect(placedPart(CHIME_BRIDGE, part.at)).toEqual(bridgePlace(part.at, BAKED));
      // The same step from the deck's middle as with no turn, turned on the ground.
      const mid = bridgePlace(DECK.centre, untilted);
      const flat = bridgePlace(part.at, untilted);
      const step = groundTurn({ x: flat.x - mid.x, y: flat.y - mid.y }, BAKED.ground!);
      near(bridgePlace(part.at, BAKED), { x: mid.x + step.x, y: mid.y + step.y }, 9);
      near(bridgeUnplace(bridgePlace(part.at, BAKED), BAKED), part.at, 8);
    }
    near(bridgePlace(DECK.centre, BAKED), bridgePlace(DECK.centre, untilted), 9);
    // The deck picture is drawn with the same turn: its two ends are where the map says the deck's ends are.
    const placed = placeMember(deckPicture, BRIDGE_ANCHOR, BAKED, S, { pivot: DECK.centre });
    expect(placed.skew).toEqual({ spin: BAKED.rotation, ground: BAKED.ground, ratio: GROUND_RATIO });
    for (const px of [{ x: FOOTBRIDGE_ART.deck.left, y: ART_MID.y }, { x: FOOTBRIDGE_ART.deck.right, y: ART_MID.y }]) near(toScreen(bridgePlace(fromArt(px), BAKED)), drawnPixel(placed, px), 6);
  });

  it('the middle of the deck stays where it lies for every turn: the pivot is the deck, not a point off it', () => {
    const home = bridgePlace(DECK.centre, FLAT);
    for (const ground of [0, ...ANGLES]) {
      for (const rotation of [0, 15, -90, 180]) {
        near(bridgePlace(DECK.centre, { ...FLAT, ground, rotation }), home, 9);
      }
    }
    // The old pivot, 11 px north of the deck's middle, swung the deck round it: up to 25 px on the map at a half turn.
    const old = placePart(DECK.centre, BRIDGE_ANCHOR, { ...FLAT, rotation: 180 });
    expect(Math.hypot(old.x - home.x, old.y - home.y)).toBeGreaterThan(24);
    expect(Math.hypot(DECK.centre.x - BRIDGE_ANCHOR.x, DECK.centre.y - BRIDGE_ANCHOR.y)).toBeCloseTo(11.4, 1);
  });

  for (const ground of ANGLES) {
    for (const rotation of [0, 15]) {
      const pose = { ...FLAT, ground, rotation };
      it(`turned ${ground}° on the ground${rotation ? ` and spun ${rotation}°` : ''}: the deck's ends, every plank and the icicle row are where the picture is drawn`, () => {
        const placed = placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre });
        expect(placed.skew).toEqual({ spin: rotation, ground, ratio: GROUND_RATIO });
        // The picture keeps its own angle and size; the two holders do the rest.
        expect(placed.angle).toBe(DECK.angle);
        expect(placed.scaleX).toBe(deckPicture.scaleX * pose.scale);
        const pixels: Pt[] = [
          { x: deck.left, y: ART_MID.y }, // the west end of the deck
          { x: deck.right, y: ART_MID.y }, // the east end
          { x: deck.left, y: deck.top },
          { x: deck.right, y: deck.bottom },
          { x: ART_MID.x, y: hang }, // the row the icicles hang from
          ...planks.flatMap(([l, r]) => [
            { x: (l! + r!) / 2, y: ART_MID.y },
            { x: l!, y: deck.top },
            { x: r!, y: deck.bottom },
          ]),
        ];
        for (const px of pixels) near(toScreen(bridgePlace(fromArt(px), pose)), drawnPixel(placed, px), 6);
        // The east end, worked out by hand: three planks along the deck, sized, turned on the ground, spun.
        const along = { x: 3 * PLANK_PITCH * DECK_AXIS.x * pose.scale, y: 3 * PLANK_PITCH * DECK_AXIS.y * pose.scale };
        const g = { x: along.x * Math.cos(ground * DEG) - (along.y / GROUND_RATIO) * Math.sin(ground * DEG), y: along.x * GROUND_RATIO * Math.sin(ground * DEG) + along.y * Math.cos(ground * DEG) };
        const step = rotateAbout(g, { x: 0, y: 0 }, rotation);
        const mid = bridgePlace(DECK.centre, FLAT);
        near(bridgePlace(onDeck(3 * PLANK_PITCH, 0), pose), { x: mid.x + step.x, y: mid.y + step.y }, 6);
      });

      it(`turned ${ground}° on the ground${rotation ? ` and spun ${rotation}°` : ''}: each plank still chimes where it is drawn, under a tap and under the guide's feet`, () => {
        const placed = placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre });
        const plankParts = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
        for (const [i, [l, r]] of planks.entries()) {
          // The middle of the plank in the picture, and points well inside its four corners.
          for (const px of [
            { x: (l! + r!) / 2, y: ART_MID.y },
            { x: l! + 8, y: deck.top + 12 },
            { x: r! - 8, y: deck.bottom - 12 },
          ]) {
            const screen = drawnPixel(placed, px);
            const drawn = bridgeUnplace({ x: screen.x / S, y: screen.y / S }, pose);
            expect(plankAt(drawn)?.id).toBe(`plank-${i}`);
          }
          const mid = drawnPixel(placed, { x: (l! + r!) / 2, y: ART_MID.y });
          expect(pickAt(CHIME_BRIDGE, bridgeUnplace({ x: mid.x / S, y: mid.y / S }, pose), new Set())?.id).toBe(plankParts[i]!.id);
        }
        // Off the end of the deck is no plank.
        const off = drawnPixel(placed, { x: deck.right + 60, y: ART_MID.y });
        expect(plankAt(bridgeUnplace({ x: off.x / S, y: off.y / S }, pose))).toBeUndefined();
        // There and back is the same point.
        for (const part of CHIME_BRIDGE.parts) near(bridgeUnplace(bridgePlace(part.at, pose), pose), part.at, 8);
      });
    }
  }

  it('an icicle hangs straight down from where the beam now is, and the beaver stands where the bank now is', () => {
    const pose = { ...FLAT, ground: 90 };
    const top = ICICLE_SPOTS[0]!;
    const icicle: DrawnMember = { at: top, angle: 0, scaleX: 0.2, scaleY: 0.2, depth: (DECK.centre.y - 31) * S };
    const hung = placeMember(icicle, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre, stance: 'hung' });
    near(hung, toScreen(bridgePlace(top, pose)), 9);
    expect(hung.skew).toBeUndefined();
    expect(hung.angle).toBe(0);
    expect(hung.scaleX).toBeCloseTo(0.2 * pose.scale, 12);
    // It keeps its place in the bridge's drawing order: just behind the deck picture.
    const deckPlaced = placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre });
    expect(hung.depth).toBeCloseTo(deckPlaced.depth - S * pose.scale, 9);

    const feet = toScreen(BEAVER_AT);
    const beaver: DrawnMember = { at: BEAVER_AT, angle: 0, scaleX: 0.7, scaleY: 0.7, depth: feet.y };
    const stood = placeMember(beaver, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre, stance: 'standing' });
    near(stood, toScreen(bridgePlace(BEAVER_AT, pose)), 9);
    expect(stood.skew).toBeUndefined();
    // It sorts by its feet, wherever the turn put them.
    expect(stood.depth).toBeCloseTo(stood.y, 9);
  });

  it("the shadow turns with the deck but is cast the same way: the light does not turn with the bridge", () => {
    const cast = { x: 3, y: 6 };
    const shadow: DrawnMember = { ...deckPicture, at: { x: DECK.centre.x + cast.x, y: DECK.centre.y + cast.y }, depth: deckPicture.depth - 2 };
    for (const ground of ANGLES) {
      const pose = { ...FLAT, ground };
      const deckPlaced = placeMember(deckPicture, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre });
      const placed = placeMember(shadow, BRIDGE_ANCHOR, pose, S, { pivot: DECK.centre, castFrom: DECK.centre });
      expect(placed.x - deckPlaced.x).toBeCloseTo(cast.x * pose.scale * S, 9);
      expect(placed.y - deckPlaced.y).toBeCloseTo(cast.y * pose.scale * S, 9);
      expect(placed.skew).toEqual(deckPlaced.skew);
      expect(placed.depth).toBeCloseTo(deckPlaced.depth - 2 * pose.scale, 9);
    }
  });

  it("the aim knob: dragging it to a spot turns the deck's long side to point there", () => {
    const mid = bridgePlace(DECK.centre, FLAT);
    for (const rotation of [0, 20]) {
      for (const ground of ANGLES) {
        const step = poseStep({ x: DECK_AXIS.x * 94, y: DECK_AXIS.y * 94 }, { rotation, scale: 1, ground });
        const knob = { x: mid.x + step.x, y: mid.y + step.y };
        expect(aimGround(mid, knob, DECK_AXIS, rotation)).toBe(ground);
        // Nearer or further along the same line aims it the same way.
        expect(aimGround(mid, { x: mid.x + step.x * 2.5, y: mid.y + step.y * 2.5 }, DECK_AXIS, rotation)).toBe(ground);
      }
    }
    // Shift snaps to 15° steps.
    const step = poseStep({ x: DECK_AXIS.x * 94, y: DECK_AXIS.y * 94 }, { rotation: 0, scale: 1, ground: 37 });
    expect(aimGround(mid, { x: mid.x + step.x, y: mid.y + step.y }, DECK_AXIS, 0, 15)).toBe(30);
    // The deck's east end is on the line from the middle to the knob.
    const east = bridgePlace(onDeck(3 * PLANK_PITCH, 0), { ...FLAT, ground: 37 });
    expect(Math.atan2(east.y - mid.y, east.x - mid.x)).toBeCloseTo(Math.atan2(step.y, step.x), 9);
  });
});

/**
 * Taps on the bridge once it is turned on the ground, as the map now bakes it (12-22). Two things the
 * flat bridge never showed: the box round a turned touch area is far bigger than the area, and an icicle,
 * which hangs straight down whichever way the deck is turned, is not where the turned deck would put it.
 */
describe('taps on the bridge turned on the ground (pickPlaced, inPlacedArea)', () => {
  const none = new Set<string>();
  const placing = (pose: DevPose): ThingPlacing => ({ place: (p) => bridgePlace(p, pose), unplace: (p) => bridgeUnplace(p, pose), pose });
  const icicles = CHIME_BRIDGE.parts.filter((p) => p.hangs);
  const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
  /** An icicle as drawn: 24 painting px long, hanging from its top (HomeToys.addBridge). */
  const ICICLE_LONG = 24;
  /** A point `down` painting px (as drawn) down an icicle's body: it hangs straight down from its placed top, spun with the screen spin only. */
  const downIcicle = (top: Pt, down: number, pose: DevPose): Pt => {
    const hang = rotateAbout({ x: 0, y: down * pose.scale }, { x: 0, y: 0 }, pose.rotation);
    const at = bridgePlace(top, pose);
    return { x: at.x + hang.x, y: at.y + hang.y };
  };

  it('the icicles are the parts that hang; the planks lie flat', () => {
    expect(icicles.map((p) => p.id)).toEqual(['icicle-0', 'icicle-1', 'icicle-2', 'icicle-3']);
    expect(planks.every((p) => !p.hangs)).toBe(true);
  });

  it('with no ground turn it is pickAt read in the bridge as drawn, for every tap: nothing changes', () => {
    for (const pose of [FLAT, { ...FLAT, ground: 0 }, { ...FLAT, rotation: 25, scale: 1.4 }, { ...BAKED, ground: 0 }]) {
      const mid = bridgePlace(DECK.centre, pose);
      for (let dx = -140; dx <= 140; dx += 7) {
        for (let dy = -100; dy <= 110; dy += 7) {
          const tap = { x: mid.x + dx, y: mid.y + dy };
          expect(pickPlaced(CHIME_BRIDGE, tap, none, placing(pose))).toBe(pickAt(CHIME_BRIDGE, bridgeUnplace(tap, pose), none));
        }
      }
    }
    // A thing nobody has placed is read where it was drawn.
    for (const part of CHIME_BRIDGE.parts) expect(pickPlaced(CHIME_BRIDGE, part.at, none)?.id).toBe(part.id);
    expect(pickPlaced(CHIME_BRIDGE, { x: part0().x - 400, y: part0().y }, none)).toBeUndefined();
  });

  it('where the map bakes it, an icicle is tapped all down its body, and each plank from rail to rail', () => {
    expect(BAKED.ground).toBeTruthy();
    const at = placing(BAKED);
    for (const part of icicles) {
      for (let down = 0; down <= ICICLE_LONG; down += 2) expect(pickPlaced(CHIME_BRIDGE, downIcicle(part.at, down, BAKED), none, at)?.id, `${part.id} ${down} px down`).toBe(part.id);
    }
    // Read in the bridge as drawn (as every tap was until this turn was baked), the lower end of an icicle is the next one along.
    const tip = downIcicle(icicles[2]!.at, ICICLE_LONG - 3, BAKED);
    expect(pickAt(CHIME_BRIDGE, bridgeUnplace(tip, BAKED), none)?.id).toBe('icicle-1');
    const { deck, planks: art } = FOOTBRIDGE_ART;
    const placed = placeMember(deckPicture, BRIDGE_ANCHOR, BAKED, S, { pivot: DECK.centre });
    for (const [i, [l, r]] of art.entries()) {
      for (const y of [deck.top + 6, ART_MID.y, deck.bottom - 6]) {
        const screen = drawnPixel(placed, { x: (l! + r!) / 2, y });
        expect(pickPlaced(CHIME_BRIDGE, { x: screen.x / S, y: screen.y / S }, none, at)?.id, `plank-${i} at picture y ${y}`).toBe(`plank-${i}`);
      }
    }
  });

  for (const ground of ANGLES) {
    for (const rotation of [0, 15]) {
      it(`turned ${ground}° on the ground${rotation ? ` and spun ${rotation}°` : ''}: each plank's middle and each icicle's top take their own tap`, () => {
        const pose = { ...FLAT, ground, rotation };
        for (const part of CHIME_BRIDGE.parts) expect(pickPlaced(CHIME_BRIDGE, bridgePlace(part.at, pose), none, placing(pose))?.id).toBe(part.id);
        // The top of an icicle's body, just under the beam.
        for (const part of icicles) expect(pickPlaced(CHIME_BRIDGE, downIcicle(part.at, 3, pose), none, placing(pose))?.id).toBe(part.id);
        // A part already ringing is passed over, as in pickAt.
        const busy = new Set(['plank-2']);
        expect(pickPlaced(CHIME_BRIDGE, bridgePlace(planks[2]!.at, pose), busy, placing(pose))?.id).not.toBe('plank-2');
        // Far off the bridge is no part at all.
        const mid = bridgePlace(DECK.centre, pose);
        expect(pickPlaced(CHIME_BRIDGE, { x: mid.x + 400, y: mid.y - 300 }, none, placing(pose))).toBeUndefined();
      });
    }
  }

  it('the touch area is the turned shape, not the box round it: the ring and the cabin door spot beside the baked bridge are open snow', () => {
    const at = placing(BAKED);
    const { x, y, width, height } = CHIME_BRIDGE.area;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => bridgePlace({ x: x + (u! * width) / 2, y: y + (v! * height) / 2 }, BAKED));
    const box = { left: Math.min(...corners.map((c) => c.x)), right: Math.max(...corners.map((c) => c.x)), top: Math.min(...corners.map((c) => c.y)), bottom: Math.max(...corners.map((c) => c.y)) };
    const inBox = (p: Pt): boolean => p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
    // The turned shape is as big as the area ever was (a turn on the ground keeps areas); the box round it is near twice that.
    const shape = width * height * BAKED.scale ** 2;
    expect((box.right - box.left) * (box.bottom - box.top)).toBeGreaterThan(1.8 * shape);
    let inside = 0;
    for (let px = Math.floor(box.left); px <= box.right; px += 2) for (let py = Math.floor(box.top); py <= box.bottom; py += 2) if (inPlacedArea(CHIME_BRIDGE, { x: px, y: py }, at)) inside += 4;
    expect(Math.abs(inside - shape) / shape).toBeLessThan(0.03);
    // Every part, and every icicle down to its tip, is in the area.
    for (const part of CHIME_BRIDGE.parts) expect(inPlacedArea(CHIME_BRIDGE, bridgePlace(part.at, BAKED), at), part.id).toBe(true);
    for (const part of icicles) expect(inPlacedArea(CHIME_BRIDGE, downIcicle(part.at, ICICLE_LONG, BAKED), at), `${part.id} tip`).toBe(true);
    // In the box, not in the area: the ring's south-west junction and the snow by the cabin's door spot. A tap there walks the guide.
    const byDoor = { x: TRAIL_NODES.christmas.x + 8, y: TRAIL_NODES.christmas.y - 14 };
    for (const p of [TRAIL_NODES.plazaSW, byDoor]) {
      expect(inBox(p)).toBe(true);
      expect(inPlacedArea(CHIME_BRIDGE, p, at)).toBe(false);
    }
    // Not placed at all, or only moved: the area is the box it always was.
    expect(inPlacedArea(CHIME_BRIDGE, { x: x + width / 2, y: y - height / 2 })).toBe(true);
    expect(inPlacedArea(CHIME_BRIDGE, { x: x + width / 2 + 1, y })).toBe(false);
    const flat = placing(FLAT);
    expect(inPlacedArea(CHIME_BRIDGE, bridgePlace({ x: x - width / 2, y: y + height / 2 }, FLAT), flat)).toBe(true);
    expect(inPlacedArea(CHIME_BRIDGE, bridgePlace({ x: x - width / 2 - 1, y }, FLAT), flat)).toBe(false);
  });
});

/** A picture and a holder with Phaser's transform rules: what PropGroup reads, writes and makes. */
class Node {
  x = 0;
  y = 0;
  angle = 0;
  scaleX = 1;
  scaleY = 1;
  depth = 0;
  name = '';
  cameraFilter = 0;
  parent: Node | null = null;
  list: Node[] = [];
  destroyed = false;
  private data = new Map<string, unknown>();
  scene: { add: { container(x: number, y: number, children?: Node[]): Node } };
  constructor(readonly made: Node[]) {
    this.scene = {
      add: {
        container: (x, y, children = []) => {
          const c = new Node(made);
          c.setPosition(x, y);
          for (const child of children) c.add(child);
          made.push(c);
          return c;
        },
      },
    };
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setScale(x: number, y: number): this {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setAngle(a: number): this {
    this.angle = a;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setName(n: string): this {
    this.name = n;
    return this;
  }
  getData(k: string): unknown {
    return this.data.get(k);
  }
  setData(k: string, v: unknown): this {
    this.data.set(k, v);
    return this;
  }
  add(child: Node): this {
    child.parent = this;
    this.list.push(child);
    return this;
  }
  remove(child: Node): this {
    child.parent = null;
    this.list = this.list.filter((c) => c !== child);
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
  /** A step in this node's own frame, on screen: its own turn and size, then each holder's. */
  toScreen(v: Pt): Pt {
    const r = this.angle * DEG;
    const lx = v.x * this.scaleX;
    const ly = v.y * this.scaleY;
    const p = { x: this.x + lx * Math.cos(r) - ly * Math.sin(r), y: this.y + lx * Math.sin(r) + ly * Math.cos(r) };
    return this.parent ? this.parent.toScreen(p) : p;
  }
}

describe('PropGroup draws a ground turn with two holders per flat picture', () => {
  const build = (): { group: PropGroup; deck: Node; icicle: Node; made: Node[] } => {
    const made: Node[] = [];
    const deck = new Node(made).setPosition(DECK.centre.x * S, DECK.centre.y * S).setScale(ART_SCALE * S, ART_SCALE * S).setAngle(DECK.angle).setDepth((DECK.centre.y - 30) * S).setName('deck');
    const icicle = new Node(made).setPosition(ICICLE_SPOTS[1]!.x * S, ICICLE_SPOTS[1]!.y * S).setScale(0.2, 0.2).setDepth((DECK.centre.y - 31) * S).setName('icicle');
    const group = new PropGroup(BRIDGE_ANCHOR, DECK.centre);
    group.add(deck as never);
    group.add(icicle as never, { stance: 'hung' });
    return { group, deck, icicle, made };
  };

  it('with no ground turn there are no holders: the picture is placed by itself, as before', () => {
    const { group, deck, made } = build();
    group.place(FLAT);
    expect(made).toEqual([]);
    expect(deck.parent).toBeNull();
    expect(deck.angle).toBe(DECK.angle);
    const at = bridgePlace(DECK.centre, FLAT);
    expect({ x: deck.x, y: deck.y }).toEqual({ x: at.x * S, y: at.y * S });
    expect(deck.depth).toBe(FLAT.y * S + ((DECK.centre.y - 30) * S - BRIDGE_ANCHOR.y * S) * FLAT.scale);
  });

  it('the baked pose is turned on the ground, so the map opens with the deck in its two holders, drawn about the middle of the deck', () => {
    const { group, deck, icicle, made } = build();
    group.place(BAKED);
    expect(made).toHaveLength(2);
    expect(deck.parent!.parent!.name).toBe('deck-ground');
    expect(deck.angle).toBe(DECK.angle);
    const mid = toScreen(bridgePlace(DECK.centre, BAKED));
    near(deck.toScreen({ x: 0, y: 0 }), mid, 9);
    // The deck's east end, three planks along the picture from its middle.
    const eastPx = (3 * PLANK_PITCH) / ART_SCALE;
    near(deck.toScreen({ x: eastPx, y: 0 }), toScreen(bridgePlace(onDeck(3 * PLANK_PITCH, 0), BAKED)), 6);
    expect(icicle.parent).toBeNull();
    near(icicle, toScreen(bridgePlace(ICICLE_SPOTS[1]!, BAKED)), 9);
    expect(group.toDrawn(group.fromDrawn(ICICLE_SPOTS[1]!)).x).toBeCloseTo(ICICLE_SPOTS[1]!.x, 8);
  });

  for (const ground of [35, 90, -120]) {
    it(`turned ${ground}°: every pixel of the picture lands where P·R·P⁻¹ puts it, about the middle of the deck`, () => {
      const { group, deck, icicle } = build();
      const pose = { ...FLAT, ground, rotation: 10 };
      group.place(pose);
      expect(deck.parent?.parent).not.toBeNull();
      expect(deck.parent!.parent!.name).toBe('deck-ground');
      const mid = toScreen(bridgePlace(DECK.centre, FLAT));
      for (const px of [
        { x: 50, y: 31 },
        { x: 391, y: 146 },
        { x: 0, y: 0 },
        { x: 440, y: 220 },
        { x: ART_MID.x, y: ART_MID.y },
      ]) {
        // The pixel in the bridge as drawn and sized, then turned on the ground and spun, about the deck's middle.
        const own = rotateAbout({ x: (px.x - ART_MID.x) * ART_SCALE * S * pose.scale, y: (px.y - ART_MID.y) * ART_SCALE * S * pose.scale }, { x: 0, y: 0 }, DECK.angle);
        const want = rotateAbout(groundTurn(own, ground), { x: 0, y: 0 }, pose.rotation);
        near(deck.toScreen({ x: px.x - ART_MID.x, y: px.y - ART_MID.y }), { x: mid.x + want.x, y: mid.y + want.y }, 6);
      }
      // The icicle is not held: it hangs upright (spun with the screen spin) from its moved spot.
      expect(icicle.parent).toBeNull();
      near(icicle, toScreen(bridgePlace(ICICLE_SPOTS[1]!, pose)), 9);
      expect(icicle.angle).toBe(10);
      expect(group.middle.x).toBeCloseTo(mid.x / S, 9);
      expect(group.middle.y).toBeCloseTo(mid.y / S, 9);
    });
  }

  it('turned and turned back: the holders go and the picture is exactly where it was', () => {
    const { group, deck, icicle, made } = build();
    group.place(FLAT);
    const before = { x: deck.x, y: deck.y, angle: deck.angle, sx: deck.scaleX, sy: deck.scaleY, depth: deck.depth, ix: icicle.x, iy: icicle.y, idepth: icicle.depth };
    group.place({ ...FLAT, ground: 45 });
    group.place({ ...FLAT, ground: 80 });
    expect(made).toHaveLength(2); // made once, kept while it is turned
    group.place({ ...FLAT, ground: 0 });
    expect(deck.parent).toBeNull();
    expect(made.find((n) => n.name === 'deck-ground')?.destroyed).toBe(true);
    expect({ x: deck.x, y: deck.y, angle: deck.angle, sx: deck.scaleX, sy: deck.scaleY, depth: deck.depth, ix: icicle.x, iy: icicle.y, idepth: icicle.depth }).toEqual(before);
    expect(deck.getData('restAngle')).toBe(DECK.angle);
  });
});
