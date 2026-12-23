import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAKED_PROPS } from '../../src/core/lantern/devMapBaseline';
import { placePart, poseOf, toSegment, unplacePart } from '../../src/core/lantern/devMapOps';
import {
  ART_SCALE, BRIDGE_ANCHOR, DECK, deckLocal, FOOTBRIDGE_ART, fromArt, ICICLE_SPOTS, onDeck, PLANK_PITCH, PLANK_SPOTS,
} from '../../src/core/lantern/footbridge';
import { HOME_SPOTS, TRAIL_EDGES, TRAIL_NODES, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { bakedAt } from '../../src/core/lantern/bakedProps';
import { CHIME_BRIDGE, inPlacedArea, pickAt, plankAt, SLED, SLED_RIDE, WORLD_THINGS } from '../../src/core/lantern/worldThings';

/**
 * The founder's 12-20 note: "the chime footbridge was solid a few revisions ago and now it looks like it
 * wants to be a staircase". And where it lies (founder, 12-22): it "can go up just north, an entire grid
 * square", turned "from the walking path that's over there in the circle towards the hill, which basically
 * gives them a walking path out of there across the little Christmas house's lawn area into that little
 * hill". So the deck lies on the cabin's lawn along the trail from the west of the plaza ring (`plazaW`)
 * to Sled Hill, turned there on the ground (`ground` in the baked pose).
 */
describe('the Frosted Chime Footbridge is one solid deck on its trail', () => {
  const pose = poseOf(BAKED_PROPS['chime-bridge']!);
  /** A point of the bridge as drawn, on the map, and back: the baked pose turns about the middle of the deck. */
  const placed = (p: Pt): Pt => placePart(p, BRIDGE_ANCHOR, pose, DECK.centre);
  const drawn = (p: Pt): Pt => unplacePart(p, BRIDGE_ANCHOR, pose, DECK.centre);
  const a = TRAIL_NODES.sledHill;
  const b = TRAIL_NODES.plazaW;
  const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
  const icicles = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('icicle-'));
  const half = (PLANK_SPOTS.length * PLANK_PITCH) / 2;
  const hasEdge = (p: TrailNode, q: TrailNode): boolean => TRAIL_EDGES.some(([m, n]) => (m === p && n === q) || (m === q && n === p));

  it('stays where the founder put it (12-22): a grid square north on the cabin lawn, turned on the ground, on the plaza ring → Sled Hill trail', () => {
    expect(BAKED_PROPS['chime-bridge']).toEqual({ x: 451, y: 496, scale: 1.1, ground: -33 });
    expect(BRIDGE_ANCHOR).toEqual({ x: 135, y: 535 });
    // The pose sets down the anchor; the deck's middle is 11 px south of it as drawn, and no turn moves it.
    const mid = placed(DECK.centre);
    expect(mid.x).toBeCloseTo(pose.x + (DECK.centre.x - BRIDGE_ANCHOR.x) * pose.scale, 9);
    expect(mid.y).toBeCloseTo(pose.y + (DECK.centre.y - BRIDGE_ANCHOR.y) * pose.scale, 9);
    // Its trail: from the west of the plaza ring to Sled Hill. The old one from the ring's south-west, which ran under it, is cut.
    expect(hasEdge('plazaW', 'sledHill')).toBe(true);
    expect(hasEdge('plazaSW', 'sledHill')).toBe(false);
  });

  it('the baked pose lays the deck along the plaza ring → Sled Hill trail: its middle line is on the trail, end to end', () => {
    // On the map (painting px), where the guide walks: the deck's two ends and every point between.
    const west = placed(onDeck(-half, 0));
    const east = placed(onDeck(half, 0));
    const deckAngle = (Math.atan2(east.y - west.y, east.x - west.x) * 180) / Math.PI;
    const trailAngle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    expect(Math.abs(deckAngle - trailAngle)).toBeLessThan(0.5);
    for (let t = -0.5; t <= 0.5001; t += 0.05) {
      const at = toSegment(placed(onDeck(t * 2 * half, 0)), a, b);
      // On the trail itself (not past either end of it), and under a pixel off its line.
      expect(at.t).toBeGreaterThan(0);
      expect(at.t).toBeLessThan(1);
      expect(at.d).toBeLessThan(1);
    }
    // The west end (plank 0, the low note) is the Sled Hill end.
    expect(Math.hypot(west.x - a.x, west.y - a.y)).toBeLessThan(Math.hypot(east.x - a.x, east.y - a.y));
    // And read in the bridge as drawn, the trail runs along the deck: the planks are stepped on along their middles.
    for (let k = 0; k <= 20; k++) {
      const at = deckLocal(drawn({ x: west.x + ((east.x - west.x) * k) / 20, y: west.y + ((east.y - west.y) * k) / 20 }));
      expect(Math.abs(at.across)).toBeLessThan(1e-6);
    }
    const across = [0.3, 0.5, 0.7].map((t) => deckLocal(drawn({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })).across);
    for (const off of across) expect(Math.abs(off)).toBeLessThan(2);
  });

  it('six planks side by side, flat and tight: no gap, no slant, no step', () => {
    const { planks: art, deck } = FOOTBRIDGE_ART;
    expect(art).toHaveLength(6);
    expect(art[0]![0]).toBe(deck.left);
    expect(art[art.length - 1]![1]).toBe(deck.right);
    for (let i = 1; i < art.length; i++) expect(art[i]![0]).toBe(art[i - 1]![1]);
    for (const [i, spot] of PLANK_SPOTS.entries()) {
      const at = deckLocal(spot);
      // On the deck's middle line, about a pitch apart, west to east.
      expect(Math.abs(at.across)).toBeLessThan(1e-9);
      if (i > 0) expect(at.along - deckLocal(PLANK_SPOTS[i - 1]!).along).toBeCloseTo(PLANK_PITCH, -0.5);
      expect(planks[i]!.at).toEqual(spot);
    }
  });

  it('walking the trail steps on every plank once, in order: up the scale towards the plaza, down towards Sled Hill', () => {
    const walk = (from: Pt, to: Pt): string[] => {
      const met: string[] = [];
      for (let k = 0; k <= 2000; k++) {
        const t = k / 2000;
        const hit = plankAt(drawn({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
        if (hit && met[met.length - 1] !== hit.id) met.push(hit.id);
      }
      return met;
    };
    expect(walk(a, b)).toEqual(planks.map((p) => p.id));
    expect(walk(b, a)).toEqual(planks.map((p) => p.id).reverse());
  });

  it('no junction is on a plank: a guide resting at either end of the trail, or at the cabin door, holds no plank down', () => {
    for (const id of ['plazaW', 'sledHill', 'christmas', 'plazaNW', 'plazaSW'] as const) expect(plankAt(drawn(TRAIL_NODES[id])), id).toBeUndefined();
    // The trails that meet the bridge's trail at the ring do not cross the deck.
    for (const [from, to] of [['plazaW', 'christmas'], ['plazaW', 'plazaNW'], ['plazaW', 'plazaSW'], ['plazaNW', 'christmas']] as const) {
      expect(hasEdge(from, to), `${from}–${to}`).toBe(true);
      for (let k = 0; k <= 200; k++) {
        const t = k / 200;
        const p = { x: TRAIL_NODES[from].x + (TRAIL_NODES[to].x - TRAIL_NODES[from].x) * t, y: TRAIL_NODES[from].y + (TRAIL_NODES[to].y - TRAIL_NODES[from].y) * t };
        expect(plankAt(drawn(p)), `${from}–${to} at ${t}`).toBeUndefined();
      }
    }
  });

  it('keeps clear of its neighbours: the Christmas sign, the cabin door and the sled, at rest and all down its run', () => {
    const parts = CHIME_BRIDGE.parts.map((p) => placed(p.at));
    const clear = (p: Pt): number => Math.min(...parts.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    const christmas = HOME_SPOTS.find((s) => s.id === 'christmas')!;
    // The signpost stands off the deck's west end, the door is up on the cabin.
    expect(clear(christmas.sign)).toBeGreaterThan(45);
    expect(plankAt(drawn(christmas.sign))).toBeUndefined();
    expect(clear(christmas.door!)).toBeGreaterThan(90);
    // Its touch area, turned on the ground with it, lies over no other thing's (the plaza's ice, the cabin's door and lanterns, the sled).
    const placing = { place: placed, unplace: drawn, pose };
    for (const other of WORLD_THINGS) {
      if (other.id === CHIME_BRIDGE.id) continue;
      const at = bakedAt(`thing-${other.id}`, other.area);
      for (let x = at.x - other.area.width / 2; x <= at.x + other.area.width / 2; x += 2) {
        for (let y = at.y - other.area.height / 2; y <= at.y + other.area.height / 2; y += 2) {
          if (inPlacedArea(CHIME_BRIDGE, { x, y }, placing)) expect.fail(`the footbridge's touch area lies over ${other.id} at ${x},${y}`);
        }
      }
    }
    // The sled rests at the crest, far west of the deck, and nowhere on its run does it come near the bridge.
    expect(clear(SLED.parts[0]!.at)).toBeGreaterThan(250);
    for (let i = 1; i < SLED_RIDE.length; i++) {
      for (let k = 0; k <= 50; k++) {
        const t = k / 50;
        const p = { x: SLED_RIDE[i - 1]!.x + (SLED_RIDE[i]!.x - SLED_RIDE[i - 1]!.x) * t, y: SLED_RIDE[i - 1]!.y + (SLED_RIDE[i]!.y - SLED_RIDE[i - 1]!.y) * t };
        expect(clear(p), `sled run leg ${i} at ${t}`).toBeGreaterThan(100);
      }
    }
  });

  it('the icicles hang under the front beam, below the deck, and a tap on any plank or icicle reaches it', () => {
    const hang = deckLocal(fromArt({ x: 0, y: FOOTBRIDGE_ART.hang })).across;
    const deckFront = deckLocal(fromArt({ x: 0, y: FOOTBRIDGE_ART.deck.bottom })).across;
    for (const [i, part] of icicles.entries()) {
      expect(part.at).toEqual(ICICLE_SPOTS[i]);
      const at = deckLocal(part.at);
      expect(at.across).toBeGreaterThan(deckFront);
      expect(Math.abs(at.across - hang)).toBeLessThanOrEqual(4);
      expect(Math.abs(at.along)).toBeLessThan((PLANK_SPOTS.length * PLANK_PITCH) / 2);
    }
    for (const part of CHIME_BRIDGE.parts) expect(pickAt(CHIME_BRIDGE, part.at, new Set())?.id).toBe(part.id);
  });

  it('the picture is small and sized to what it shows (about 2x on the map, for a DPR 2 tablet)', () => {
    const file = `public/assets/lantern/${FOOTBRIDGE_ART.file}`;
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(40_000);
    // Shown at the baked size: 1.1 x the painting px, the painting at ~1.24 design px per px.
    const shown = FOOTBRIDGE_ART.width * ART_SCALE * 1.1 * 1.2385;
    expect(FOOTBRIDGE_ART.width / shown).toBeGreaterThan(1.6);
    expect(FOOTBRIDGE_ART.width / shown).toBeLessThan(2.4);
  });
});
