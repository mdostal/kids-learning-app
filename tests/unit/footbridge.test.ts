import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAKED_PROPS } from '../../src/core/lantern/devMapBaseline';
import { placePart, poseOf, unplacePart } from '../../src/core/lantern/devMapOps';
import {
  ART_SCALE, BRIDGE_ANCHOR, DECK, deckLocal, FOOTBRIDGE_ART, fromArt, ICICLE_SPOTS, onDeck, PLANK_PITCH, PLANK_SPOTS,
} from '../../src/core/lantern/footbridge';
import { TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { CHIME_BRIDGE, pickAt, plankAt } from '../../src/core/lantern/worldThings';

/** The founder's 12-20 note: "the chime footbridge was solid a few revisions ago and now it looks like it wants to be a staircase". */
describe('the Frosted Chime Footbridge is one solid deck on its trail', () => {
  const pose = poseOf(BAKED_PROPS['chime-bridge']!);
  const drawn = (p: Pt): Pt => unplacePart(p, BRIDGE_ANCHOR, pose);
  const a = TRAIL_NODES.sledHill;
  const b = TRAIL_NODES.plazaSW;
  const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
  const icicles = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('icicle-'));

  it('stays where the founder put it: the baked pose still lands the same anchor at (427, 560)', () => {
    expect(BAKED_PROPS['chime-bridge']).toEqual({ x: 427, y: 560, scale: 1.1 });
    expect(BRIDGE_ANCHOR).toEqual({ x: 135, y: 535 });
    expect(placePart(BRIDGE_ANCHOR, BRIDGE_ANCHOR, pose)).toEqual({ x: 427, y: 560 });
    expect(TRAIL_EDGES.some(([p, q]) => (p === 'plazaSW' && q === 'sledHill') || (p === 'sledHill' && q === 'plazaSW'))).toBe(true);
  });

  it('the deck lies along the Sled Hill → plaza trail: its middle line is the trail, end to end', () => {
    const da = drawn(a);
    const db = drawn(b);
    const trailAngle = (Math.atan2(db.y - da.y, db.x - da.x) * 180) / Math.PI;
    expect(Math.abs(trailAngle - DECK.angle)).toBeLessThan(0.1);
    for (let t = -0.5; t <= 0.5; t += 0.05) {
      const p = onDeck(t * PLANK_SPOTS.length * PLANK_PITCH, 0);
      // Distance from the deck's middle line to the trail line (painting px, as drawn).
      const cross = ((db.x - da.x) * (p.y - da.y) - (db.y - da.y) * (p.x - da.x)) / Math.hypot(db.x - da.x, db.y - da.y);
      expect(Math.abs(cross)).toBeLessThan(0.5);
    }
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

  it('walking the trail steps on every plank once, in order: up the scale going east, down going west', () => {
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
