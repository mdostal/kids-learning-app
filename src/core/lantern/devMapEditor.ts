/**
 * Pure data model, gating, serialization, and export helpers for the
 * dev/preview-only Interactive Map Editor (`🛠 Dev Mode`).
 *
 * Strictly gated away from normal production kid sessions on production
 * Ramble Hollow domains (`isDevMapAllowed`). Zero Phaser imports so every
 * graph merge, coordinate diff, and report exporter is unit-tested directly.
 */

import type { Pt } from './homeMap';

export const DEV_MAP_STORAGE_KEY = 'ramble.devMapLayout.v1';

/** Production hostnames where the dev map editor is never surfaced to kids. */
const PRODUCTION_HOSTS = new Set([
  'kids-learning-app-jade.vercel.app',
  'ramblehollow.app',
  'www.ramblehollow.app',
  'ramblehollow.com',
  'www.ramblehollow.com',
  'ramblehollow.org',
  'www.ramblehollow.org',
]);

export type DevTreeKind = 'spruce' | 'fir';

export interface VillageTreeDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly key: string;
  readonly kind: DevTreeKind;
  readonly h: number;
  readonly flip?: boolean;
}

/**
 * Canonical foreground 3D snowy diorama pine trees framing Ramble Hollow plaza.
 * Shared by HomeScene and the Dev Map Editor so every tree has a stable id for
 * moving, hiding, resizing, and exporting coordinate patches.
 */
export const DEFAULT_VILLAGE_TREES: readonly VillageTreeDef[] = [
  { id: 'tree-sled-spruce', x: 221, y: 441, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 205 },
  { id: 'tree-sled-fir', x: -489, y: 225, key: 'lantern.village.tree-fir', kind: 'fir', h: 142, flip: true },
  { id: 'tree-north-fir', x: 520, y: 256, key: 'lantern.village.tree-fir', kind: 'fir', h: 128 },
  { id: 'tree-hanukkah-spruce', x: 947, y: 160, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 196, flip: true },
  { id: 'tree-hanukkah-fir', x: 893, y: 224, key: 'lantern.village.tree-fir', kind: 'fir', h: 126 },
  { id: 'tree-sw-spruce', x: 318, y: 805, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 212 },
  { id: 'tree-east-spruce', x: 1260, y: 538, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 204, flip: true },
  { id: 'tree-se-fir', x: 1218, y: 748, key: 'lantern.village.tree-fir', kind: 'fir', h: 148 },
  { id: 'tree-west-spruce-2', x: -377, y: 324, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 198 },
  { id: 'tree-custom-mxs27czj-1', x: 126, y: 405, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 198 },
  { id: 'tree-custom-mxs27gjq-2', x: -22, y: 480, key: 'lantern.village.tree-fir', kind: 'fir', h: 140 },
  { id: 'tree-custom-mxs27s20-3', x: 169, y: 428, key: 'lantern.village.tree-fir', kind: 'fir', h: 140 },
  { id: 'tree-custom-mxs2816x-4', x: -182, y: 477, key: 'lantern.village.tree-spruce', kind: 'spruce', h: 198 },
];

/** A zone in a tree's display box: |dx| ≤ halfW × w, and from upMin × h to upMax × h above the foot. */
export interface TreeZone {
  readonly halfW: number;
  readonly upMin: number;
  readonly upMax: number;
}

/**
 * Where each kind of pine hides a plushie (PANT-2632, plan §4). The trunk never fades (depth alone
 * puts a plushie in front of or behind it); the canopy fades to peek-a-boo translucency when a
 * plushie behind the tree overlaps it. The Dev Map Editor can draw these for review.
 */
export const TREE_ZONES: Readonly<Record<DevTreeKind, { readonly trunk: TreeZone; readonly canopy: TreeZone }>> = {
  spruce: { trunk: { halfW: 0.1, upMin: 0, upMax: 0.18 }, canopy: { halfW: 0.42, upMin: 0.12, upMax: 0.95 } },
  fir: { trunk: { halfW: 0.1, upMin: 0, upMax: 0.2 }, canopy: { halfW: 0.4, upMin: 0.14, upMax: 0.94 } },
};

export function treeTextureKey(kind: DevTreeKind): string {
  return kind === 'spruce' ? 'lantern.village.tree-spruce' : 'lantern.village.tree-fir';
}

export interface DevTreeEdit {
  id: string;
  x: number;
  y: number;
  kind: DevTreeKind;
  h: number;
  flip?: boolean;
  hidden?: boolean;
  added?: boolean;
}

export interface DevCommentPin {
  id: string;
  number: number;
  x: number;
  y: number;
  tile: string;
  text: string;
  createdAt: string;
}

export interface DevStroke {
  id: string;
  color: string;
  width: number;
  /** World painting pixel points so drawings stay pinned while panning/zooming. */
  points: Pt[];
}

export interface DevSnap {
  id: string;
  label: string;
  centerX: number;
  centerY: number;
  tile: string;
  dataUrl: string;
  createdAt: string;
}

/**
 * Where a prop (a music toy, a lantern post, a treasure, a kettle...) stands, and how it is turned
 * and sized: `rotation` in degrees clockwise on the screen (0 = as drawn), `scale` against its drawn
 * size (1 = as drawn), and `ground`, a turn on the ground in degrees clockwise seen from above (0 = as
 * drawn), for a flat thing lying on the snow such as the chime footbridge: it is turned in the ground
 * plane and then squashed as the painting squashes the ground (`GROUND_RATIO`), so it still lies flat.
 * Each is left out when it is the default, so a plain move stays `{ x, y }`.
 */
export interface DevPropEdit extends Pt {
  rotation?: number;
  scale?: number;
  ground?: number;
}

export interface DevMapPatch {
  version: 1;
  updatedAt: string;
  trees: Record<string, DevTreeEdit>;
  signs: Record<string, Pt>;
  games: Record<string, Pt>;
  critters: Record<string, Pt>;
  friends: Record<string, Pt>;
  props: Record<string, DevPropEdit>;
  trailNodes: Record<string, Pt>;
  /** Trail points taken off the map (their edges go with them). Older patches have none. */
  removedNodes: string[];
  addedEdges: [string, string][];
  removedEdges: [string, string][];
  comments: DevCommentPin[];
  strokes: DevStroke[];
  snaps: DevSnap[];
}

export interface DevGateContext {
  isDev?: boolean;
  /** The store app (Capacitor). It serves itself from `localhost`, so the host alone would let children in. */
  isNative?: boolean;
  search?: string;
  hostname?: string;
}

/**
 * Strictly controls whether the Dev Map Editor (`🛠 Dev Mode`) is available.
 * Never enabled on production kid domains or in the store app; enabled on Vite dev server, localhost,
 * Vercel preview deployments, or explicit `?dev=1` / `?devEdit=1` on non-prod hosts.
 */
export function isDevMapAllowed(ctx: DevGateContext = {}): boolean {
  const isDev = ctx.isDev ?? (typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV));
  const hostname = (ctx.hostname ?? (typeof location !== 'undefined' ? location.hostname : '')).toLowerCase();
  const search = ctx.search ?? (typeof location !== 'undefined' ? location.search : '');

  const isNative =
    ctx.isNative ??
    (typeof window !== 'undefined' &&
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()));

  if (isNative) return false;
  if (hostname && PRODUCTION_HOSTS.has(hostname)) return false;
  if (isDev) return true;

  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local') || hostname.endsWith('.vercel.app')) {
    return true;
  }

  const params = new URLSearchParams(search);
  return params.get('dev') === '1' || params.get('devEdit') === '1';
}

export function shouldAutoOpenDevMap(search: string, allowed: boolean): boolean {
  if (!allowed) return false;
  // `?devEdit=1` and `?devmap=1` (the name CONTRIBUTING.md has always used) both open Dev Mode at once.
  const params = new URLSearchParams(search);
  return params.get('devEdit') === '1' || params.get('devmap') === '1';
}

export function emptyDevMapPatch(now = new Date().toISOString()): DevMapPatch {
  return {
    version: 1,
    updatedAt: now,
    trees: {},
    signs: {},
    games: {},
    critters: {},
    friends: {},
    props: {},
    trailNodes: {},
    removedNodes: [],
    addedEdges: [],
    removedEdges: [],
    comments: [],
    strokes: [],
    snaps: [],
  };
}

export function roundPt(p: Pt): Pt {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

export function normalizeEdge(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

export function edgeKey(a: string, b: string): string {
  const [u, v] = normalizeEdge(a, b);
  return `${u}<->${v}`;
}

/**
 * Toggle a trail edge between two nodes against the base graph.
 * - If edge exists in base: toggles presence in `removedEdges`.
 * - If edge is not in base: toggles presence in `addedEdges`.
 */
export function toggleTrailEdge(
  patch: DevMapPatch,
  a: string,
  b: string,
  baseEdges: readonly (readonly [string, string])[],
): 'added' | 'removed' | 'noop' {
  if (a === b) return 'noop';
  const norm = normalizeEdge(a, b);
  const target = edgeKey(norm[0], norm[1]);
  const inBase = baseEdges.some(([u, v]) => edgeKey(u, v) === target);

  if (inBase) {
    const idx = patch.removedEdges.findIndex(([u, v]) => edgeKey(u, v) === target);
    if (idx >= 0) {
      patch.removedEdges.splice(idx, 1);
      return 'added';
    }
    patch.removedEdges.push(norm);
    return 'removed';
  }

  const idx = patch.addedEdges.findIndex(([u, v]) => edgeKey(u, v) === target);
  if (idx >= 0) {
    patch.addedEdges.splice(idx, 1);
    return 'removed';
  }
  patch.addedEdges.push(norm);
  return 'added';
}

/**
 * Split an active edge `a <-> b` by inserting a new waypoint node `newId` at `pt`,
 * replacing `a <-> b` with `a <-> newId` and `newId <-> b`.
 */
export function splitTrailEdge(
  patch: DevMapPatch,
  a: string,
  b: string,
  newId: string,
  pt: Pt,
  baseEdges: readonly (readonly [string, string])[],
): boolean {
  if (a === b || !newId) return false;
  patch.trailNodes[newId] = roundPt(pt);
  toggleTrailEdge(patch, a, b, baseEdges);
  toggleTrailEdge(patch, a, newId, baseEdges);
  toggleTrailEdge(patch, newId, b, baseEdges);
  return true;
}

/**
 * Delete a user-added custom trail node and any added edges attached to it.
 * Canonical base trail nodes cannot be deleted (returns false).
 */
export function deleteCustomTrailNode(
  patch: DevMapPatch,
  id: string,
  baseNodes: Readonly<Record<string, Pt>>,
): boolean {
  if (Object.hasOwn(baseNodes, id) || !Object.hasOwn(patch.trailNodes, id)) return false;
  delete patch.trailNodes[id];
  patch.addedEdges = patch.addedEdges.filter(([u, v]) => u !== id && v !== id);
  return true;
}

export interface EffectiveTrailGraph {
  nodes: Record<string, Pt>;
  edges: [string, string][];
  addedEdgeKeys: Set<string>;
  removedEdges: [string, string][];
  movedNodeIds: Set<string>;
  addedNodeIds: Set<string>;
}

/** Merge base `TRAIL_NODES` / `TRAIL_EDGES` with a DevMapPatch. */
export function effectiveTrailGraph(
  patch: DevMapPatch,
  baseNodes: Readonly<Record<string, Pt>>,
  baseEdges: readonly (readonly [string, string])[],
): EffectiveTrailGraph {
  const nodes: Record<string, Pt> = {};
  const movedNodeIds = new Set<string>();
  const addedNodeIds = new Set<string>();

  const gone = new Set(patch.removedNodes ?? []);
  for (const [id, pt] of Object.entries(baseNodes)) {
    if (gone.has(id)) continue;
    const ov = patch.trailNodes[id];
    if (ov) {
      nodes[id] = { x: ov.x, y: ov.y };
      if (Math.round(ov.x) !== Math.round(pt.x) || Math.round(ov.y) !== Math.round(pt.y)) {
        movedNodeIds.add(id);
      }
    } else {
      nodes[id] = { x: pt.x, y: pt.y };
    }
  }
  for (const [id, pt] of Object.entries(patch.trailNodes)) {
    if (!Object.hasOwn(baseNodes, id) && !gone.has(id)) {
      nodes[id] = { x: pt.x, y: pt.y };
      addedNodeIds.add(id);
    }
  }

  const removedSet = new Set(patch.removedEdges.map(([a, b]) => edgeKey(a, b)));
  const addedEdgeKeys = new Set<string>();
  const edges: [string, string][] = [];
  const seen = new Set<string>();

  for (const [a, b] of baseEdges) {
    const k = edgeKey(a, b);
    if (removedSet.has(k) || seen.has(k) || !nodes[a] || !nodes[b]) continue;
    seen.add(k);
    edges.push([a, b]);
  }
  for (const [a, b] of patch.addedEdges) {
    if (!nodes[a] || !nodes[b]) continue;
    const k = edgeKey(a, b);
    if (seen.has(k)) continue;
    seen.add(k);
    addedEdgeKeys.add(k);
    edges.push([a, b]);
  }

  const removedEdges = patch.removedEdges.filter(([a, b]) => Boolean(nodes[a] && nodes[b]));
  return { nodes, edges, addedEdgeKeys, removedEdges, movedNodeIds, addedNodeIds };
}

/** Merge canonical village trees with user edits (moves, hides, resizes, flips, and newly added trees). */
export function effectiveTrees(
  patch: DevMapPatch,
  baseTrees: readonly VillageTreeDef[] = DEFAULT_VILLAGE_TREES,
): DevTreeEdit[] {
  const out: DevTreeEdit[] = [];
  const seen = new Set<string>();
  for (const t of baseTrees) {
    seen.add(t.id);
    const edit = patch.trees[t.id];
    if (edit) {
      out.push({ ...edit });
    } else {
      out.push({ id: t.id, x: t.x, y: t.y, kind: t.kind, h: t.h, flip: t.flip });
    }
  }
  for (const [id, edit] of Object.entries(patch.trees)) {
    if (!seen.has(id) && edit.added && !edit.hidden) {
      out.push({ ...edit });
    }
  }
  return out;
}

export interface PatchSummaryCounts {
  objects: number;
  paths: number;
  comments: number;
  strokes: number;
  snaps: number;
  total: number;
}

export function countPatchChanges(patch: DevMapPatch): PatchSummaryCounts {
  const objects =
    Object.keys(patch.trees).length +
    Object.keys(patch.signs).length +
    Object.keys(patch.games).length +
    Object.keys(patch.critters).length +
    Object.keys(patch.friends).length +
    Object.keys(patch.props).length;
  const paths = Object.keys(patch.trailNodes).length + (patch.removedNodes?.length ?? 0) + patch.addedEdges.length + patch.removedEdges.length;
  const comments = patch.comments.length;
  const strokes = patch.strokes.length;
  const snaps = patch.snaps.length;
  return { objects, paths, comments, strokes, snaps, total: objects + paths + comments + strokes + snaps };
}

export function loadDevMapPatch(storage?: Pick<Storage, 'getItem'>): DevMapPatch {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return emptyDevMapPatch();
  try {
    const raw = store.getItem(DEV_MAP_STORAGE_KEY);
    if (!raw) return emptyDevMapPatch();
    return parseDevMapPatch(JSON.parse(raw));
  } catch {
    return emptyDevMapPatch();
  }
}

/** A patch from JSON (localStorage or an exported file), with every missing part filled in. Not version 1: empty. */
export function parseDevMapPatch(value: unknown): DevMapPatch {
  const parsed = value as Partial<DevMapPatch> | null;
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return emptyDevMapPatch();
  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    trees: parsed.trees && typeof parsed.trees === 'object' ? parsed.trees : {},
    signs: parsed.signs && typeof parsed.signs === 'object' ? parsed.signs : {},
    games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {},
    critters: parsed.critters && typeof parsed.critters === 'object' ? parsed.critters : {},
    friends: parsed.friends && typeof parsed.friends === 'object' ? parsed.friends : {},
    props: parsed.props && typeof parsed.props === 'object' ? parsed.props : {},
    trailNodes: parsed.trailNodes && typeof parsed.trailNodes === 'object' ? parsed.trailNodes : {},
    removedNodes: Array.isArray(parsed.removedNodes) ? parsed.removedNodes.filter((id): id is string => typeof id === 'string') : [],
    addedEdges: Array.isArray(parsed.addedEdges) ? parsed.addedEdges : [],
    removedEdges: Array.isArray(parsed.removedEdges) ? parsed.removedEdges : [],
    comments: Array.isArray(parsed.comments) ? parsed.comments : [],
    strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
    snaps: Array.isArray(parsed.snaps) ? parsed.snaps : [],
  };
}

export function saveDevMapPatch(patch: DevMapPatch, storage?: Pick<Storage, 'setItem'>): boolean {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return false;
  patch.updatedAt = new Date().toISOString();
  try {
    store.setItem(DEV_MAP_STORAGE_KEY, JSON.stringify(patch));
    return true;
  } catch {
    // If embedded screencaps exceed localStorage quota, keep the layout/comments/strokes safe without snaps.
    try {
      const slim: DevMapPatch = { ...patch, snaps: [] };
      store.setItem(DEV_MAP_STORAGE_KEY, JSON.stringify(slim));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearDevMapPatch(storage?: Pick<Storage, 'removeItem'>): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  try {
    store?.removeItem(DEV_MAP_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

/** Generate a clean, ready-to-paste TypeScript coordinate patch for repo files. */
export function generateTypeScriptPatch(patch: DevMapPatch): string {
  const lines: string[] = [
    `// Ramble Hollow Dev Map Layout Patch (${patch.updatedAt})`,
    '// Bake it into the source with `npm run devmap:apply -- <export.json>` (tools/devmap/apply.mjs)',
    '',
  ];

  const treeEntries = Object.values(patch.trees);
  if (treeEntries.length > 0) {
    lines.push('// ── 3D Village Trees (src/core/lantern/devMapEditor.ts -> DEFAULT_VILLAGE_TREES) ──');
    for (const t of treeEntries) {
      if (t.hidden) {
        lines.push(`// REMOVE tree '${t.id}'`);
      } else {
        const flipPart = t.flip ? ', flip: true' : '';
        const tag = t.added ? ' // ADDED' : '';
        lines.push(
          `{ id: '${t.id}', x: ${Math.round(t.x)}, y: ${Math.round(t.y)}, key: '${treeTextureKey(t.kind)}', kind: '${t.kind}', h: ${Math.round(t.h)}${flipPart} },${tag}`,
        );
      }
    }
    lines.push('');
  }

  const signEntries = Object.entries(patch.signs);
  if (signEntries.length > 0) {
    lines.push('// ── Signposts (src/core/lantern/homeMap.ts -> HOME_SPOTS) ──');
    for (const [id, pt] of signEntries) {
      lines.push(`// ${id}: sign: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }`);
    }
    lines.push('');
  }

  const gameEntries = Object.entries(patch.games);
  if (gameEntries.length > 0) {
    lines.push('// ── Game Medallions (src/core/lantern/homeMap.ts -> HOME_PLAYS, HOME_DOORS) ──');
    for (const [id, pt] of gameEntries) {
      lines.push(`// ${id}: at: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }, stand: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y - 60)} }`);
    }
    lines.push('');
  }

  const critterEntries = Object.entries(patch.critters);
  if (critterEntries.length > 0) {
    lines.push('// ── Shy Critters (src/core/lantern/homeMap.ts -> HOME_PLAYS.critters, SPOT_CRITTERS) ──');
    for (const [id, pt] of critterEntries) {
      lines.push(`// ${id}: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }`);
    }
    lines.push('');
  }

  const friendEntries = Object.entries(patch.friends);
  if (friendEntries.length > 0) {
    lines.push('// ── Plushie Friends (src/core/lantern/friends.ts -> FRIEND_SPOTS) ──');
    for (const [id, pt] of friendEntries) {
      lines.push(`// ${id}: at: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }`);
    }
    lines.push('');
  }

  const propEntries = Object.entries(patch.props);
  if (propEntries.length > 0) {
    lines.push('// ── World Props (src/core/lantern/devMapBaked.json `props`) ──');
    for (const [id, pt] of propEntries) {
      const turn = pt.rotation ? `, rotation: ${Math.round(pt.rotation)}` : '';
      const size = pt.scale !== undefined && pt.scale !== 1 ? `, scale: ${Math.round(pt.scale * 100) / 100}` : '';
      const ground = pt.ground ? `, ground: ${Math.round(pt.ground)}` : '';
      lines.push(`// ${id}: at: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)}${turn}${size}${ground} }`);
    }
    lines.push('');
  }

  const nodeEntries = Object.entries(patch.trailNodes);
  if (nodeEntries.length > 0 || patch.addedEdges.length > 0 || patch.removedEdges.length > 0 || patch.removedNodes.length > 0) {
    lines.push('// ── Walkable Trail Nodes & Edges (src/core/lantern/homeMap.ts) ──');
    for (const [id, pt] of nodeEntries) {
      lines.push(`  ${id}: { x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} },`);
    }
    for (const [a, b] of patch.addedEdges) {
      lines.push(`  // ADD EDGE: ['${a}', '${b}'],`);
    }
    for (const [a, b] of patch.removedEdges) {
      lines.push(`  // REMOVE EDGE: ['${a}', '${b}'],`);
    }
    for (const id of patch.removedNodes) {
      lines.push(`  // REMOVE POINT: ${id}`);
    }
    lines.push('');
  }

  if (patch.comments.length > 0) {
    lines.push('// ── Map Review Comments ──');
    for (const c of patch.comments) {
      lines.push(`// #${c.number} [${c.tile} @ (${Math.round(c.x)}, ${Math.round(c.y)})]: ${c.text}`);
    }
    lines.push('');
  }

  if (countPatchChanges(patch).total === 0) {
    lines.push('// No edits recorded yet.');
  }

  return lines.join('\n');
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Generate a self-contained visual HTML review report with screencaps, comments, and patch snippet. */
export function generateHtmlReport(patch: DevMapPatch): string {
  const counts = countPatchChanges(patch);
  const tsSnippet = generateTypeScriptPatch(patch);
  const jsonText = JSON.stringify({ ...patch, snaps: patch.snaps.map((s) => ({ ...s, dataUrl: `[embedded:${s.id}]` })) }, null, 2);

  const commentRows =
    patch.comments.length === 0
      ? '<p class="muted">No map comment pins dropped.</p>'
      : `<table><thead><tr><th>#</th><th>Tile</th><th>Coords (px)</th><th>Note</th></tr></thead><tbody>${patch.comments
          .map(
            (c) =>
              `<tr><td><strong>#${c.number}</strong></td><td><code>${escapeHtml(c.tile)}</code></td><td><code>(${Math.round(c.x)}, ${Math.round(c.y)})</code></td><td>${escapeHtml(c.text)}</td></tr>`,
          )
          .join('')}</tbody></table>`;

  const snapCards =
    patch.snaps.length === 0
      ? '<p class="muted">No region screencaps captured.</p>'
      : `<div class="snaps">${patch.snaps
          .map(
            (s) =>
              `<figure class="snap"><img src="${s.dataUrl}" alt="${escapeHtml(s.label)}" /><figcaption><strong>${escapeHtml(s.label)}</strong> · <code>${escapeHtml(s.tile)}</code> · center (${Math.round(s.centerX)}, ${Math.round(s.centerY)})</figcaption></figure>`,
          )
          .join('')}</div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Ramble Hollow — Dev Map Layout Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #141c2c; color: #f4f7fb; margin: 0; padding: 28px; line-height: 1.5; }
  .wrap { max-width: 1120px; margin: 0 auto; }
  h1 { margin: 0 0 6px; font-size: 26px; color: #f6d37b; }
  h2 { margin: 28px 0 10px; font-size: 18px; color: #8ad8ff; border-bottom: 1px solid #2b3c5e; padding-bottom: 6px; }
  .meta { color: #a7b8d6; font-size: 13px; margin-bottom: 18px; }
  .pills { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0 22px; }
  .pill { background: #1f2d47; border: 1px solid #354c73; border-radius: 999px; padding: 6px 14px; font-size: 13px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; background: #1b2740; border-radius: 10px; overflow: hidden; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #2b3c5e; font-size: 14px; }
  th { background: #223252; color: #f6d37b; }
  pre { background: #0d1320; border: 1px solid #2b3c5e; border-radius: 10px; padding: 14px; overflow-x: auto; font-size: 12.5px; color: #d8ebff; }
  .snaps { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 16px; }
  .snap { margin: 0; background: #1b2740; border: 1px solid #354c73; border-radius: 12px; overflow: hidden; }
  .snap img { display: block; width: 100%; height: auto; }
  .snap figcaption { padding: 10px 12px; font-size: 13px; color: #c7d7f2; }
  .muted { color: #90a4c7; font-style: italic; }
</style>
</head>
<body>
<div class="wrap">
  <h1>🛠 Ramble Hollow — Dev Map Layout Report</h1>
  <div class="meta">Generated ${escapeHtml(patch.updatedAt)}</div>
  <div class="pills">
    <span class="pill">Objects Moved/Edited: ${counts.objects}</span>
    <span class="pill">Path Edits: ${counts.paths}</span>
    <span class="pill">Comments: ${counts.comments}</span>
    <span class="pill">Drawings: ${counts.strokes}</span>
    <span class="pill">Screencaps: ${counts.snaps}</span>
  </div>
  <h2>📸 Region Screencaps</h2>
  ${snapCards}
  <h2>💬 Map Comments</h2>
  ${commentRows}
  <h2>📝 TypeScript Coordinate Patch</h2>
  <pre>${escapeHtml(tsSnippet)}</pre>
  <h2>📦 Raw Layout Patch JSON</h2>
  <pre>${escapeHtml(jsonText)}</pre>
</div>
</body>
</html>`;
}
