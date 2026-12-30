/**
 * The Frosted Chime Footbridge as one painted picture laid along its trail (founder 12-20: "the chime
 * footbridge was solid a few revisions ago and now it looks like it wants to be a staircase").
 *
 * The picture (public/assets/lantern/props/footbridge.webp, cut by tools/lantern/footbridge/build.py)
 * is a flat deck of six planks side by side, one log rail along each side and a beam along the front.
 * footbridgeArt.json says where its deck, its six planks and the row the icicles hang from are, in
 * the picture's own px. Everything here is in the bridge as drawn (painting px, before the baked pose
 * moves, turns and sizes the group; see PropGroup), so the plank notes, the icicles and the picture
 * come from the same numbers.
 */
import ART from './footbridgeArt.json' with { type: 'json' };
import type { Pt } from './homeMap';

export { ART as FOOTBRIDGE_ART };

/**
 * The point of the bridge as drawn that the baked pose (devMapBaked.json `props.chime-bridge`) puts in
 * place and sizes it about: the middle of its planks as they were drawn before the deck was laid along
 * the trail. Fixed, so laying the deck along the trail did not move the bridge on the map. It is not
 * where the bridge turns: that is the middle of its deck (`DECK.centre`), 11 px south of here, so a
 * turn in Dev Mode keeps the deck where it lies (founder, 12-22: it turned "from a really weird spot").
 */
export const BRIDGE_ANCHOR: Pt = { x: 135, y: 535 };

/**
 * The deck's middle and its turn in the bridge as drawn (degrees, clockwise on the screen): how the picture
 * is laid before the baked pose moves, sizes and turns the whole bridge. The 10.3° is from where the bridge
 * lay until 12-22, flat along the old trail from Sled Hill to the south-west of the plaza ring: with that
 * pose (427, 560, size 1.1) the trail ran, in the bridge as drawn, from (-27.7, 516.8) to (286.8, 574.1),
 * 10.3° down to the east, through (134.5, 546.4).
 *
 * Where it lies now (founder, 12-22): a grid square north, on the Christmas cabin's lawn, along the trail
 * from the west of the plaza ring (`plazaW`) to Sled Hill, the old trail cut. The baked pose (451, 496,
 * size 1.1, `ground` -33) turns the bridge on the ground about this middle, which takes the deck from its
 * 10.3° as drawn onto that trail (on the map it rises about 9° to the east, the Sled Hill end the low one).
 * tests/unit/footbridge.test.ts checks the placed deck against the trail, end to end.
 */
export const DECK = { centre: { x: 134.5, y: 546.4 }, angle: 10.3 } as const;

/** One step east along the deck, in the bridge as drawn: the way the bridge points, for Dev Mode's aim knob. */
export const DECK_AXIS: Pt = { x: Math.cos((DECK.angle * Math.PI) / 180), y: Math.sin((DECK.angle * Math.PI) / 180) };

/** How far apart the planks are along the deck (painting px): the deck is six of them long. */
export const PLANK_PITCH = 21;

/** Painting px per picture px: the picture's six planks span six pitches. */
export const ART_SCALE = (ART.planks.length * PLANK_PITCH) / (ART.deck.right - ART.deck.left);

/** The middle of the deck in the picture (px): it sits on DECK.centre. */
export const ART_MID: Pt = { x: (ART.deck.left + ART.deck.right) / 2, y: (ART.deck.top + ART.deck.bottom) / 2 };

const RAD = (DECK.angle * Math.PI) / 180;
const COS = Math.cos(RAD);
const SIN = Math.sin(RAD);

/** A point `along` the deck (east +) and `across` it (south +), painting px from its middle, in the bridge as drawn. */
export function onDeck(along: number, across: number): Pt {
  return { x: DECK.centre.x + along * COS - across * SIN, y: DECK.centre.y + along * SIN + across * COS };
}

/** A point in the bridge as drawn, as how far along and across the deck it is from the deck's middle. */
export function deckLocal(p: Pt): { along: number; across: number } {
  const dx = p.x - DECK.centre.x;
  const dy = p.y - DECK.centre.y;
  return { along: dx * COS + dy * SIN, across: -dx * SIN + dy * COS };
}

/** A point of the picture (its px) in the bridge as drawn. */
export function fromArt(p: Pt): Pt {
  return onDeck((p.x - ART_MID.x) * ART_SCALE, (p.y - ART_MID.y) * ART_SCALE);
}

/** Each plank's middle in the bridge as drawn, west to east (where its note is stepped on and tapped). */
export const PLANK_SPOTS: readonly Pt[] = ART.planks.map(([l, r]) => fromArt({ x: (l! + r!) / 2, y: ART_MID.y }));

/** How far apart the icicles hang along the deck (painting px), and how far up under the beam their tops tuck. */
const ICICLE_GAP = 26;
const ICICLE_TUCK = 3;

/** Where the four icicles hang from, under the front beam (their tops; they hang straight down from there). */
export const ICICLE_SPOTS: readonly Pt[] = [-1.5, -0.5, 0.5, 1.5].map((k) => {
  const hang = deckLocal(fromArt({ x: ART_MID.x, y: ART.hang })).across;
  return onDeck(k * ICICLE_GAP, hang - ICICLE_TUCK);
});
