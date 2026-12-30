/**
 * The baked layout as a `DevMapBaseline`: what the game draws with no Dev Mode edits, built from
 * the source data that `npm run devmap:apply` writes. A patch saved in a browser is rebased over it
 * when the home map opens (`rebaseDevMapPatch`), so moves already baked change nothing and are not
 * listed as changes.
 */

import BAKED from './devMapBaked.json' with { type: 'json' };
import { DEFAULT_VILLAGE_TREES, type DevPropEdit } from './devMapEditor';
import type { DevMapBaseline } from './devMapOps';
import { friendsAtHome } from './friends';
import { HOME_DOORS, HOME_PLAYS, HOME_SPOTS, SPOT_CRITTERS, TRAIL_EDGES, TRAIL_NODES, type Pt } from './homeMap';
import { findWorld, zonesOf } from '../worlds';

interface BakedLayout {
  bakes: { date: string; export: string; exportedAt?: string }[];
  props: Record<string, DevPropEdit>;
  strokeIds: string[];
  commentIds: string[];
  /** Every value an archived export set, by `<part>/<id>` (devMapOps.rebaseDevMapPatch drops these). */
  history: Record<string, unknown[]>;
}

export const BAKED_LAYOUT = BAKED as BakedLayout;

/** Where each baked prop stands, how it is turned and sized (devMapBaked.json `props`). */
export const BAKED_PROPS: Readonly<Record<string, DevPropEdit>> = BAKED_LAYOUT.props;

/** A critter's id (`critter-<place>-<zone>`) for each place's critter spots, in zone order, then the signposts' critters (`SPOT_CRITTERS`). */
export function critterSpotIds(): Record<string, Pt> {
  const out: Record<string, Pt> = {};
  for (const c of SPOT_CRITTERS) out[c.id] = c.at;
  for (const play of HOME_PLAYS) {
    const world = findWorld(play.placeId);
    if (!world) continue;
    zonesOf(world).forEach((z, i) => {
      const at = play.critters[i];
      if (at) out[`critter-${play.placeId}-${z.id}`] = at;
    });
  }
  return out;
}

export function devMapBaseline(): DevMapBaseline {
  const games: Record<string, Pt> = {};
  for (const play of HOME_PLAYS) for (const g of play.games) games[`${play.placeId}/${g.activityId}`] = g.at;
  for (const g of HOME_DOORS) games[`${g.placeId}/${g.activityId}`] = g.at;
  return {
    trees: DEFAULT_VILLAGE_TREES,
    signs: Object.fromEntries(HOME_SPOTS.map((s) => [s.id, s.sign])),
    games,
    critters: critterSpotIds(),
    friends: Object.fromEntries(friendsAtHome().map((f) => [f.id, f.at])),
    props: BAKED_PROPS,
    trailNodes: TRAIL_NODES,
    trailEdges: TRAIL_EDGES,
    noteIds: new Set([...BAKED_LAYOUT.strokeIds, ...BAKED_LAYOUT.commentIds]),
    history: BAKED_LAYOUT.history,
  };
}
