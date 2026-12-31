/**
 * Load the game's own layout modules (TypeScript under src/) from a Node script, through Vite's
 * module loader, so the Dev Map tools read the same numbers the game draws: trail junctions and
 * edges, signs, games, friends, trees and the baked prop layout.
 *
 * Used by apply.mjs (bake a Dev Mode export) and picture.mjs (draw the walk graph over the map).
 */

import { createServer } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repo root, with a trailing slash. */
export const ROOT = `${resolve(dirname(fileURLToPath(import.meta.url)), '../..')}/`;

/** Load `src/...` modules by path; call `close()` when done. */
export async function openLoader() {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  return {
    load: (path) => server.ssrLoadModule(path),
    close: () => server.close(),
  };
}

/** The home map's layout as plain data (painting px). */
export async function loadLayout() {
  const loader = await openLoader();
  try {
    const homeMap = await loader.load('/src/core/lantern/homeMap.ts');
    const editor = await loader.load('/src/core/lantern/devMapEditor.ts');
    const friends = await loader.load('/src/core/lantern/friends.ts');
    const ground = await loader.load('/src/core/lantern/paintedGround.ts');
    return {
      nodes: { ...homeMap.TRAIL_NODES },
      edges: homeMap.TRAIL_EDGES.map(([a, b]) => [a, b]),
      hidden: homeMap.HIDDEN_EDGES.map(([a, b]) => [a, b]),
      spots: homeMap.HOME_SPOTS.map((s) => ({ id: s.id, sign: s.sign, node: homeMap.spotNode(s) })),
      plays: homeMap.HOME_PLAYS.map((p) => ({ placeId: p.placeId, node: p.node, games: p.games, critters: p.critters })),
      doors: homeMap.HOME_DOORS.map((d) => ({ ...d })),
      friends: friends.FRIEND_SPOTS.filter((f) => f.where === "home").map((f) => ({ id: f.id, at: f.at })),
      trees: editor.DEFAULT_VILLAGE_TREES.map((t) => ({ ...t })),
      ground: ground.PAINTED_BLOCKERS.map((b) => ({ id: b.id, kind: b.kind, outline: b.outline.map((p) => ({ ...p })) })),
    };
  } finally {
    await loader.close();
  }
}
