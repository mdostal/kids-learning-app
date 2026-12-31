#!/usr/bin/env node
/**
 * Bake a Dev Mode export into the source layout, so the released game draws it with no
 * localStorage:
 *
 *   npm run devmap:apply -- <export.json> [--dry-run] [--force] [--no-thin] [--date YYYY-MM-DD]
 *
 * What it writes (each step prints a line of the summary):
 * - trees      → DEFAULT_VILLAGE_TREES in src/core/lantern/devMapEditor.ts (moves, sizes, flips,
 *                removals and added trees, which keep their Dev Mode ids). A tree left standing on
 *                another of the same kind and height (the same tree drawn twice) is dropped.
 * - signs      → HOME_SPOTS `sign` in src/core/lantern/homeMap.ts
 * - games      → HOME_PLAYS and HOME_DOORS `at` and `stand` (the stand moves with the sign). A game moved out of
 *                view of its place's junction gets its own junction (`node`), an existing one if
 *                one is near enough, else a new stop where the guide stands, joined to the trails.
 * - critters   → HOME_PLAYS `critters` and SPOT_CRITTERS `at`
 * - friends    → FRIEND_SPOTS `at` in src/core/lantern/friends.ts
 * - props      → src/core/lantern/devMapBaked.json `props` (place, turn and size of every prop:
 *                music toys, lantern posts, kettle, sled bells, treasures, critters...). The scene
 *                puts each prop there on every host, through the same handles Dev Mode drags.
 * - trail      → TRAIL_NODES / TRAIL_EDGES in homeMap.ts: moved and added points, added and cut
 *                edges, deleted points.
 * - drawn paths→ trails: each stroke not baked before becomes walk points every ~50 px joined to
 *                the junctions it passes (devMapOps.fitStrokes); old straight trails it follows are cut.
 * - fewer points→ every run of walk points then keeps only the points its shape needs, no step over
 *                ~150 px (devMapOps.thinTrails, like the plaza's eight-sided ring); junctions, trail
 *                ends and walk points the code or tests name stay. --no-thin skips it.
 * - notes      → the export is kept under content/devmap/exports/<date>.json; its strokes and
 *                comment pins go to content/devmap/notes.json (Dev Mode's Notes layer).
 *
 * It is idempotent: a second run with the same export changes nothing (an export already listed in
 * devMapBaked.json `bakes` is skipped, so an old export never undoes a later bake; --force re-bakes). Every value an export set is
 * remembered in devMapBaked.json `history`, so a browser still holding that patch loads it as
 * "no changes" even after a later bake moved the thing again (devMapOps.rebaseDevMapPatch).
 * After writing, it reloads the layout and checks every junction can still be walked to.
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { openLoader, ROOT } from './load.mjs';

const FILES = {
  editor: join(ROOT, 'src/core/lantern/devMapEditor.ts'),
  homeMap: join(ROOT, 'src/core/lantern/homeMap.ts'),
  friends: join(ROOT, 'src/core/lantern/friends.ts'),
  baked: join(ROOT, 'src/core/lantern/devMapBaked.json'),
  notes: join(ROOT, 'content/devmap/notes.json'),
  exports: join(ROOT, 'content/devmap/exports'),
};

/** Screen limits the game sign tests hold (tests/unit/lantern.test.ts), in painting px. */
function gameReach(layout) {
  const s = layout.scale;
  return { far: layout.gameWidth / 2 / s, dx: (layout.gameWidth / 2 - 56) / s, dy: (layout.gameHeight / 2 - 118 - 56) / s };
}

const xy = (p) => `{ x: ${Math.round(p.x)}, y: ${Math.round(p.y)} }`;
const same = (a, b) => Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y);
const ek = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text between `start` (a line that begins the block) and the first `end` after it. */
function block(src, start, end) {
  const a = src.indexOf(start);
  if (a < 0) throw new Error(`cannot find ${start}`);
  const b = src.indexOf(end, a);
  if (b < 0) throw new Error(`cannot find the end of ${start}`);
  return { a, b, text: src.slice(a, b) };
}

function replaceBlock(src, start, end, fn) {
  const { a, b, text } = block(src, start, end);
  return src.slice(0, a) + fn(text) + src.slice(b);
}

function parseArgs(argv) {
  const out = { file: null, dry: false, date: null, force: false, noThin: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dry-run') out.dry = true;
    else if (argv[i] === '--force') out.force = true;
    else if (argv[i] === '--no-thin') out.noThin = true;
    else if (argv[i] === '--date') out.date = argv[++i];
    else if (!out.file) out.file = argv[i];
  }
  return out;
}

/** Walk point ids the bake makes (s<stroke>p<k>, x<batch>n<k>) and Dev Mode's own (custom<n>). */
const WALK_POINT = /^(s\d+p\d+|x\d+n\d+|custom\d+)$/;

/**
 * Walk points the code or the tests name (a thing's junction, a game's own stop, a check on a path):
 * they stay when the trails are thinned. Every quoted walk point id in src/ and tests/, except in the
 * trail lists themselves.
 */
function referencedWalkPoints() {
  const out = new Set();
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|mjs|js)$/.test(name)) files.push(path);
    }
  };
  walk(join(ROOT, 'src'));
  walk(join(ROOT, 'tests'));
  for (const path of files) {
    let text = readFileSync(path, 'utf8');
    if (path === FILES.homeMap) {
      for (const start of ['export const TRAIL_NODES', 'export const TRAIL_EDGES']) {
        const end = start.endsWith('NODES') ? '} as const satisfies Record<string, Pt>;' : '\n];';
        const a = text.indexOf(start);
        const b = text.indexOf(end, a);
        if (a >= 0 && b >= 0) text = text.slice(0, a) + text.slice(b);
      }
    }
    for (const m of text.matchAll(/['"`](s\d+p\d+|x\d+n\d+|custom\d+)['"`]/g)) out.add(m[1]);
  }
  return out;
}

export async function applyExport(file, { dry = false, date = null, force = false, noThin = false, log = console.log } = {}) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const loader = await openLoader();
  let editorMod, homeMap, friendsMod, castMod, ops, worlds, layoutMod, worldMod;
  try {
    editorMod = await loader.load('/src/core/lantern/devMapEditor.ts');
    homeMap = await loader.load('/src/core/lantern/homeMap.ts');
    friendsMod = await loader.load('/src/core/lantern/friends.ts');
    castMod = await loader.load('/src/core/lantern/cast.ts');
    ops = await loader.load('/src/core/lantern/devMapOps.ts');
    worlds = await loader.load('/src/core/worlds.ts');
    layoutMod = await loader.load('/src/core/layout.ts');
    worldMod = await loader.load('/src/core/lantern/worldMap.ts');
  } finally {
    await loader.close();
  }
  const patch = editorMod.parseDevMapPatch(raw);
  const day = date ?? (patch.updatedAt || new Date().toISOString()).slice(0, 10);
  const baked = JSON.parse(readFileSync(FILES.baked, 'utf8'));
  const notes = JSON.parse(readFileSync(FILES.notes, 'utf8'));
  // The archive name: <date>[-<label>].json, with the export's time added when another export of
  // the same day already holds that name.
  let archiveName = `${day}${raw.label ? `-${raw.label}` : ''}.json`;
  const holder = baked.bakes.find((b) => b.export === `content/devmap/exports/${archiveName}`);
  if (holder && holder.exportedAt !== patch.updatedAt) archiveName = archiveName.replace(/\.json$/, `-${(patch.updatedAt || '').slice(11, 16).replace(':', '') || 'again'}.json`);
  // An export baked before is not baked again: a later bake (another export, a hand edit) may have
  // moved things since, and re-running an old export must not quietly undo that. --force does.
  const earlier = baked.bakes.find((b) => b.export === `content/devmap/exports/${archiveName}` && b.exportedAt === patch.updatedAt);
  if (earlier && !force) {
    log(`nothing to change: this export is already baked (${earlier.export}); pass --force to bake it again over later changes`);
    return { summary: [], changedFiles: [], alreadyBaked: true };
  }
  const summary = [];
  const say = (line) => summary.push(line);
  const remember = (key, value) => {
    const list = (baked.history[key] ??= []);
    const v = JSON.stringify(value);
    if (!list.some((x) => JSON.stringify(x) === v)) list.push(value);
  };

  let editorSrc = readFileSync(FILES.editor, 'utf8');
  let mapSrc = readFileSync(FILES.homeMap, 'utf8');
  let friendsSrc = readFileSync(FILES.friends, 'utf8');

  // ── Trees ──────────────────────────────────────────────────────────────────
  {
    const trees = editorMod.DEFAULT_VILLAGE_TREES.map((t) => ({ ...t }));
    const mentioned = new Set(Object.keys(patch.trees));
    let moved = 0;
    let added = 0;
    let removed = 0;
    for (const [id, e] of Object.entries(patch.trees)) {
      const i = trees.findIndex((t) => t.id === id);
      remember(`trees/${id}`, { x: Math.round(e.x), y: Math.round(e.y), kind: e.kind, h: Math.round(e.h), flip: Boolean(e.flip), hidden: Boolean(e.hidden) });
      if (i >= 0) {
        if (e.hidden) {
          trees.splice(i, 1);
          removed++;
          continue;
        }
        const t = trees[i];
        const next = { ...t, x: Math.round(e.x), y: Math.round(e.y), kind: e.kind, key: editorMod.treeTextureKey(e.kind), h: Math.round(e.h) };
        if (e.flip) next.flip = true;
        else delete next.flip;
        if (!same(t, next) || t.h !== next.h || t.kind !== next.kind || Boolean(t.flip) !== Boolean(next.flip)) moved++;
        trees[i] = next;
      } else if (e.added && !e.hidden) {
        trees.push({ id, x: Math.round(e.x), y: Math.round(e.y), key: editorMod.treeTextureKey(e.kind), kind: e.kind, h: Math.round(e.h), ...(e.flip ? { flip: true } : {}) });
        added++;
      }
    }
    // The same tree drawn twice: keep the one the export names (its id is what a saved patch holds).
    const dropped = [];
    for (let i = 0; i < trees.length; i++) {
      for (let j = i + 1; j < trees.length; j++) {
        const a = trees[i];
        const b = trees[j];
        if (!a || !b || a.kind !== b.kind || a.h !== b.h || Math.hypot(a.x - b.x, a.y - b.y) > ops.STACKED_TREE_PX) continue;
        const drop = mentioned.has(a.id) && !mentioned.has(b.id) ? j : i;
        dropped.push(`${trees[drop].id} (on ${trees[drop === i ? j : i].id})`);
        trees.splice(drop, 1);
        i = -1;
        break;
      }
    }
    const body = trees
      .map((t) => `  { id: '${t.id}', x: ${t.x}, y: ${t.y}, key: '${t.key}', kind: '${t.kind}', h: ${t.h}${t.flip ? ', flip: true' : ''} },`)
      .join('\n');
    editorSrc = replaceBlock(editorSrc, 'export const DEFAULT_VILLAGE_TREES', '\n];', () => `export const DEFAULT_VILLAGE_TREES: readonly VillageTreeDef[] = [\n${body}`);
    say(`trees: ${moved} moved/resized, ${added} added, ${removed} removed${dropped.length ? `, ${dropped.length} stacked duplicate(s) dropped: ${dropped.join(', ')}` : ''} → ${trees.length} trees`);
  }

  // ── Trail points moved / added / deleted, edges added / cut ─────────────────
  const nodes = { ...homeMap.TRAIL_NODES };
  let edges = homeMap.TRAIL_EDGES.map(([a, b]) => [a, b]);
  const newNodes = {};
  const newEdges = [];
  const cut = new Set();
  {
    let moved = 0;
    for (const [id, p] of Object.entries(patch.trailNodes)) {
      remember(`trailNodes/${id}`, { x: Math.round(p.x), y: Math.round(p.y) });
      if (Object.hasOwn(nodes, id)) {
        if (!same(nodes[id], p)) moved++;
        nodes[id] = { x: Math.round(p.x), y: Math.round(p.y) };
      } else {
        nodes[id] = { x: Math.round(p.x), y: Math.round(p.y) };
        newNodes[id] = nodes[id];
      }
    }
    for (const [a, b] of patch.addedEdges) if (nodes[a] && nodes[b] && !edges.some(([u, v]) => ek(u, v) === ek(a, b))) newEdges.push([a, b]);
    for (const [a, b] of patch.removedEdges) cut.add(ek(a, b));
    for (const id of patch.removedNodes ?? []) {
      for (const [a, b] of edges) if (a === id || b === id) cut.add(ek(a, b));
      delete nodes[id];
    }
    say(`trail points: ${moved} moved, ${Object.keys(newNodes).length} added, ${(patch.removedNodes ?? []).length} deleted; edges: ${newEdges.length} added, ${cut.size} cut`);
  }

  // ── Drawn paths → trails ───────────────────────────────────────────────────
  const freshStrokes = patch.strokes.filter((s) => !baked.strokeIds.includes(s.id) && s.points.length >= 2);
  {
    if (freshStrokes.length > 0) {
      const strokeBase = baked.strokeIds.length;
      const batch = baked.bakes.length + 1;
      const handEdges = new Set(edges.filter(([a, b]) => !cut.has(ek(a, b))).map(([a, b]) => editorMod.edgeKey(a, b)));
      const liveEdges = [...edges.filter(([a, b]) => !cut.has(ek(a, b))), ...newEdges];
      const named = Object.keys(nodes).filter((id) => !/^s\d+p\d+$|^x\d+n\d+$/.test(id));
      const fit = ops.fitStrokes(
        {
          nodes,
          edges: liveEdges,
          joinable: new Set(named),
          replaceable: handEdges,
          pull: new Set(Object.keys(patch.trailNodes).filter((id) => Object.hasOwn(homeMap.TRAIL_NODES, id) && !same(homeMap.TRAIL_NODES[id], patch.trailNodes[id]))),
        },
        freshStrokes,
        (si, k) => (si === freshStrokes.length ? `x${batch}n${k}` : `s${strokeBase + si + 1}p${k}`),
      );
      Object.assign(nodes, fit.nodes);
      Object.assign(newNodes, fit.nodes);
      newEdges.push(...fit.edges);
      for (const [a, b] of fit.removed) cut.add(ek(a, b));
      say(
        `drawn paths: ${freshStrokes.length} traced into ${Object.keys(fit.nodes).length} walk points and ${fit.edges.length} edges` +
          `${fit.spurs.length ? `; spurs from ${fit.spurs.map(([a, b]) => (nodes[a] && !fit.nodes[a] ? a : b)).join(', ')}` : ''}` +
          `; old trails replaced: ${fit.removed.map(([a, b]) => `${a}↔${b}`).join(', ') || 'none'}`,
      );
    } else say('drawn paths: none new (already baked)');
  }

  // ── Knots and fewer walk points ────────────────────────────────────────────
  // Drawn paths that meet near one spot leave a knot of points a few px apart: they become one
  // (devMapOps.mergeKnots). Then every run of plain walk points keeps only the points its shape needs
  // (devMapOps.thinTrails), as the plaza circle became an eight-sided ring: junctions, trail ends and
  // walk points the code or tests name stay.
  const dropped = new Set(patch.removedNodes ?? []);
  if (!noThin) {
    const named = referencedWalkPoints();
    const plain = (id) => WALK_POINT.test(id) && !named.has(id);
    const liveNow = () => [...edges.filter(([a, b]) => !cut.has(ek(a, b))), ...newEdges];
    const drop = (id) => {
      dropped.add(id);
      delete nodes[id];
      delete newNodes[id];
    };
    const swapEdges = (gone, added) => {
      for (let i = newEdges.length - 1; i >= 0; i--) if (gone.has(ek(...newEdges[i]))) newEdges.splice(i, 1);
      for (const k of gone) if (edges.some(([a, b]) => ek(a, b) === k)) cut.add(k);
      const have = new Set(liveNow().map(([a, b]) => ek(a, b)));
      for (const [a, b] of added) {
        if (a === b || have.has(ek(a, b))) continue;
        have.add(ek(a, b));
        newEdges.push([a, b]);
      }
    };

    // A straight step may join points in one world tile or two that share an edge, never two that only
    // touch at a corner (tests/unit/worldMap.test.ts): the window streams the tiles a walk crosses.
    const sameOrNextTile = (a, b) => {
      const ta = worldMod.tileAt(a);
      const tb = worldMod.tileAt(b);
      return Math.abs(ta.col - tb.col) + Math.abs(ta.row - tb.row) <= 1;
    };

    // Merge and thin until nothing changes: a merge can leave a new trail end beside a knot, and a
    // thinned run can bring two meeting points into reach of each other.
    let merged = 0;
    let meets = new Set();
    let thinned = 0;
    let joined = 0;
    for (let round = 0; round < 6; round++) {
      const knots = ops.mergeKnots(nodes, liveNow(), plain);
      const into = Object.keys(knots.into);
      if (into.length > 0) {
        const gone = new Set();
        const added = [];
        for (const [a, b] of liveNow()) {
          const A = knots.into[a] ?? a;
          const B = knots.into[b] ?? b;
          if (A === a && B === b) continue;
          gone.add(ek(a, b));
          if (A !== B) added.push([A, B]);
        }
        for (const [id, p] of Object.entries(knots.moved)) {
          nodes[id] = p;
          if (newNodes[id]) newNodes[id] = p;
        }
        for (const id of into) drop(id);
        swapEdges(gone, added);
        merged += into.length;
        meets = new Set([...[...meets].filter((m) => !knots.into[m]), ...Object.values(knots.into)]);
      }
      const ends = ops.joinEnds(nodes, liveNow(), plain);
      for (const [id, p] of Object.entries(ends.moved)) {
        nodes[id] = p;
        if (newNodes[id]) newNodes[id] = p;
      }
      swapEdges(new Set(ends.cut.map(([a, b]) => ek(a, b))), ends.added);
      joined += Object.keys(ends.moved).length;
      const thin = ops.thinTrails(nodes, liveNow(), (id) => !plain(id), { ...ops.THIN_DEFAULTS, allow: sameOrNextTile });
      for (const id of thin.removed) drop(id);
      swapEdges(new Set(thin.cut.map(([a, b]) => ek(a, b))), thin.added);
      thinned += thin.removed.length;
      if (into.length === 0 && thin.removed.length === 0 && Object.keys(ends.moved).length === 0) break;
    }
    say(`walk points: ${merged} merged into ${meets.size} meeting points; ${joined} path ends joined to the trail they end on; ${thinned} more dropped where the path runs straight (${Object.keys(nodes).length} junctions and points left)`);

    // A step from one tile to one that only touches its corner gets a point in the tile beside both.
    const corners = ops.splitCornerSteps(nodes, liveNow(), worldMod.tileAt);
    Object.assign(nodes, corners.points);
    Object.assign(newNodes, corners.points);
    swapEdges(new Set(corners.cut.map(([a, b]) => ek(a, b))), corners.added);
    if (corners.cut.length > 0) say(`corner steps: ${corners.cut.map(([a, b]) => `${a}↔${b}`).join(', ')} split in the tile beside both ends`);
  }

  // ── Games, critters, signs, friends ────────────────────────────────────────
  const plays = homeMap.HOME_PLAYS.map((p) => ({ ...p, games: p.games.map((g) => ({ ...g })), critters: p.critters.map((c) => ({ ...c })) }));
  const doors = homeMap.HOME_DOORS.map((d) => ({ ...d }));
  const layoutInfo = { scale: homeMap.HOME_MAP.scale, gameWidth: layoutMod.GAME_WIDTH, gameHeight: layoutMod.GAME_HEIGHT };
  const reach = gameReach(layoutInfo);
  {
    let moved = 0;
    const ownNodes = [];
    for (const [key, p] of Object.entries(patch.games)) {
      remember(`games/${key}`, { x: Math.round(p.x), y: Math.round(p.y) });
      const [placeId, activityId] = key.split('/');
      const play = plays.find((q) => q.placeId === placeId);
      // A game with a second door outdoors (HOME_DOORS): the painted thing it stands by stays, the sign and its stand move.
      const door = doors.find((q) => q.placeId === placeId && q.activityId === activityId);
      const g = door ?? play?.games.find((q) => q.activityId === activityId);
      if (!g) {
        say(`  ! game ${key} is not on the map; skipped`);
        continue;
      }
      if (same(g.at, p)) continue;
      const dx = Math.round(p.x) - g.at.x;
      const dy = Math.round(p.y) - g.at.y;
      g.at = { x: g.at.x + dx, y: g.at.y + dy };
      g.stand = { x: g.stand.x + dx, y: g.stand.y + dy };
      moved++;
    }
    // A game out of view of its place's junction gets its own: an existing junction that sees it, else a stop.
    const live = () => [...edges.filter(([a, b]) => !cut.has(ek(a, b))), ...newEdges];
    for (const play of plays) {
      const home = nodes[play.node];
      for (const g of play.games) {
        const sees = (n) => n && Math.hypot(g.stand.x - n.x, g.stand.y - n.y) <= reach.far && Math.abs(g.at.x - n.x) <= reach.dx && Math.abs(g.at.y - n.y) <= reach.dy;
        if (sees(home)) {
          delete g.node;
          continue;
        }
        if (g.node && sees(nodes[g.node])) continue;
        const walkable = ops.reachableFrom(homeMap.HOME_START, live());
        const own = g.at;
        const candidates = Object.keys(nodes)
          .filter((id) => walkable.has(id) && sees(nodes[id]) && !(own.y < nodes[id].y && Math.abs(own.x - nodes[id].x) < 120))
          .sort((a, b) => Math.hypot(nodes[a].x - g.stand.x, nodes[a].y - g.stand.y) - Math.hypot(nodes[b].x - g.stand.x, nodes[b].y - g.stand.y));
        if (candidates[0]) {
          g.node = candidates[0];
          ownNodes.push(`${play.placeId}/${g.activityId} → ${g.node}`);
          continue;
        }
        const stopId = `${g.activityId.replace(/-([a-z])/g, (_, c) => c.toUpperCase())}Stop`;
        nodes[stopId] = { x: g.stand.x, y: g.stand.y };
        newNodes[stopId] = nodes[stopId];
        const from = [...walkable].filter((id) => nodes[id] && id !== stopId).sort((a, b) => Math.hypot(nodes[a].x - g.stand.x, nodes[a].y - g.stand.y) - Math.hypot(nodes[b].x - g.stand.x, nodes[b].y - g.stand.y))[0];
        newEdges.push([from, stopId]);
        g.node = stopId;
        ownNodes.push(`${play.placeId}/${g.activityId} → new stop ${stopId} ${xy(nodes[stopId])} joined to ${from}`);
      }
    }
    say(`games: ${moved} moved (stands moved with them)${ownNodes.length ? `; own junctions: ${ownNodes.join('; ')}` : ''}`);
    mapSrc = replaceBlock(mapSrc, 'export const HOME_PLAYS', '\n];', (text) => {
      let out = text;
      for (const play of plays) {
        const pb = out.indexOf(`placeId: '${play.placeId}'`);
        if (pb < 0) continue;
        for (const g of play.games) {
          const re = new RegExp(`\\{ activityId: '${reEsc(g.activityId)}'[^\\n]*\\},`);
          const tail = out.slice(pb);
          const m = tail.match(re);
          if (!m) continue;
          const line = `{ activityId: '${g.activityId}', at: ${xy(g.at)}, stand: ${xy(g.stand)}${g.node ? `, node: '${g.node}'` : ''} },`;
          out = out.slice(0, pb) + tail.replace(re, line);
        }
      }
      return out;
    });

    mapSrc = replaceBlock(mapSrc, 'export const HOME_DOORS', '\n];', (text) =>
      doors.reduce(
        (out, d) =>
          out.replace(
            new RegExp(`(\\{ placeId: '${reEsc(d.placeId)}', activityId: '${reEsc(d.activityId)}', at: )\\{[^}]*\\}(, stand: )\\{[^}]*\\}`),
            (_, head, stand) => `${head}${xy(d.at)}${stand}${xy(d.stand)}`,
          ),
        text,
      ),
    );

    // Critters: ids are critter-<place>-<zone>, in the place's zone order.
    let critterMoves = 0;
    for (const [id, p] of Object.entries(patch.critters)) {
      remember(`critters/${id}`, { x: Math.round(p.x), y: Math.round(p.y) });
      for (const play of plays) {
        const world = worlds.findWorld(play.placeId);
        if (!world) continue;
        const i = worlds.zonesOf(world).findIndex((z) => `critter-${play.placeId}-${z.id}` === id);
        if (i < 0 || !play.critters[i] || same(play.critters[i], p)) continue;
        play.critters[i] = { x: Math.round(p.x), y: Math.round(p.y) };
        critterMoves++;
        mapSrc = replaceBlock(mapSrc, 'export const HOME_PLAYS', '\n];', (text) => {
          const pb = text.indexOf(`placeId: '${play.placeId}'`);
          const tail = text.slice(pb);
          return text.slice(0, pb) + tail.replace(/critters: \[[^\]]*\],/, `critters: [${play.critters.map(xy).join(', ')}],`);
        });
      }
    }
    // The signposts' critters (SPOT_CRITTERS): one line each, keyed by the find id.
    for (const [id, p] of Object.entries(patch.critters)) {
      const sc = (homeMap.SPOT_CRITTERS ?? []).find((c) => c.id === id);
      if (!sc || same(sc.at, p)) continue;
      mapSrc = replaceBlock(mapSrc, 'export const SPOT_CRITTERS', '\n];', (text) =>
        text.replace(new RegExp(`(\\{ id: '${reEsc(id)}',[^\\n]*?at: )\\{ x: -?\\d+, y: -?\\d+ \\}`), `$1${xy(p)}`),
      );
      critterMoves++;
    }
    say(`critters: ${critterMoves} moved`);

    let signMoves = 0;
    for (const [id, p] of Object.entries(patch.signs)) {
      remember(`signs/${id}`, { x: Math.round(p.x), y: Math.round(p.y) });
      const spot = homeMap.HOME_SPOTS.find((s) => s.id === id);
      if (!spot) {
        say(`  ! sign ${id} is not on the map; skipped`);
        continue;
      }
      if (same(spot.sign, p)) continue;
      mapSrc = replaceBlock(mapSrc, 'export const HOME_SPOTS', '\n];', (text) =>
        text.replace(new RegExp(`(\\{ id: '${reEsc(id)}',[^\\n]*?sign: )\\{ x: -?\\d+, y: -?\\d+ \\}`), `$1${xy(p)}`),
      );
      signMoves++;
    }
    say(`signs: ${signMoves} moved`);

    let friendMoves = 0;
    for (const [id, p] of Object.entries(patch.friends)) {
      remember(`friends/${id}`, { x: Math.round(p.x), y: Math.round(p.y) });
      const spot = friendsMod.FRIEND_SPOTS.find((f) => f.id === id && f.where === 'home');
      if (!spot) {
        say(`  ! friend ${id} has no spot on the home map; skipped`);
        continue;
      }
      if (same(spot.at, p)) continue;
      // The first friend's line names it by its constant (cast.ts FIRST_FRIEND_ID), not by its id.
      const idRe = id === castMod.FIRST_FRIEND_ID ? `(?:'${reEsc(id)}'|FIRST_FRIEND_ID as FriendId)` : `'${reEsc(id)}'`;
      const before = friendsSrc;
      friendsSrc = replaceBlock(friendsSrc, 'export const FRIEND_SPOTS', '\n];', (text) =>
        text.replace(new RegExp(`(\\{ id: ${idRe}, where: 'home', at: )\\{ x: -?\\d+, y: -?\\d+ \\}`), `$1${xy(p)}`),
      );
      if (friendsSrc === before) say(`  ! friend ${id}: its line in friends.ts was not found; move it by hand`);
      else friendMoves++;
    }
    say(`friends: ${friendMoves} moved`);
  }

  // ── Trail source ───────────────────────────────────────────────────────────
  // Named junctions stay on their own lines (moved ones get their new place). Every walk point and
  // every trail that touches one is written again, as one block at the end of each list.
  {
    const natural = (id) => {
      const m = id.match(/^(s|x|custom)(\d+)(?:[pn](\d+))?$/);
      return m ? [{ s: 0, x: 1, custom: 2 }[m[1]], Number(m[2]), Number(m[3] ?? 0)] : [9, 0, 0];
    };
    const byId = (a, b) => {
      const p = natural(a);
      const q = natural(b);
      return p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || a.localeCompare(b);
    };
    const walkEntry = /(?<=^|[ \t])(s\d+p\d+|x\d+n\d+|custom\d+): \{ x: -?\d+, y: -?\d+ \},[ \t]*/g;
    const walkPair = /\['([A-Za-z0-9]+)', '([A-Za-z0-9]+)'\],[ \t]*/g;
    const WALK_NOTE = /^[ \t]*\/\/ (Walk points (along|from)|Trails (along|from)|Walk points and trails along)/;
    const tidyLines = (text) =>
      text
        .split('\n')
        .filter((line) => !WALK_NOTE.test(line))
        .map((line) => (/^[ \t]*\S/.test(line) ? line.replace(/[ \t]+$/, '').replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 ') : line))
        .filter((line, i, all) => line.trim() !== '' || (i > 0 && all[i - 1].trim() !== ''))
        .join('\n');
    const finalEdges = [...edges.filter(([a, b]) => !cut.has(ek(a, b))), ...newEdges];
    const sources = baked.bakes.map((b) => b.export.replace('content/devmap/exports/', '')).concat(baked.bakes.some((b) => b.export.endsWith(archiveName)) ? [] : [archiveName]);
    const about = `Dev Mode exports in content/devmap/exports/ (${sources.join(', ')}), npm run devmap:apply`;

    mapSrc = replaceBlock(mapSrc, 'export const TRAIL_NODES', '} as const satisfies Record<string, Pt>;', (text) => {
      let out = text;
      for (const [id, p] of Object.entries(nodes)) {
        if (WALK_POINT.test(id) || newNodes[id]) continue;
        out = out.replace(new RegExp(`(?<=\\s)(${reEsc(id)}: )\\{ x: -?\\d+, y: -?\\d+ \\}`), `$1${xy(p)}`);
      }
      for (const id of dropped) {
        if (WALK_POINT.test(id)) continue;
        // A named point alone on its line goes with its line (and its comment); one of several goes alone.
        const alone = new RegExp(`\\n[ \\t]*${reEsc(id)}: \\{ x: -?\\d+, y: -?\\d+ \\},[ \\t]*(?:\\/\\/[^\\n]*)?(?=\\n)`);
        out = alone.test(out) ? out.replace(alone, '') : out.replace(new RegExp(`(?<=\\s)${reEsc(id)}: \\{ x: -?\\d+, y: -?\\d+ \\}, ?`), '');
      }
      out = out
        .split('\n')
        .map((line) => {
          if (!walkEntry.test(line)) return line;
          walkEntry.lastIndex = 0;
          const rest = line.replace(walkEntry, '').replace(/^[ \t]+/, '  ');
          return rest.trim() === '' ? null : rest;
        })
        .filter((line) => line !== null)
        .join('\n');
      out = tidyLines(out).replace(/\n+$/, '\n');
      const stops = Object.entries(newNodes).filter(([id]) => !WALK_POINT.test(id));
      if (stops.length > 0) {
        out += `\n  // Stops from Dev Mode export content/devmap/exports/${archiveName} (npm run devmap:apply).\n`;
        for (let i = 0; i < stops.length; i += 4) out += `  ${stops.slice(i, i + 4).map(([id, p]) => `${id}: ${xy(p)},`).join(' ')}\n`;
      }
      const walk = Object.keys(nodes).filter((id) => WALK_POINT.test(id)).sort(byId);
      if (walk.length > 0) {
        out += `\n  // Walk points along the drawn paths (${about}; each export says who drew it): fitted to the strokes, knots merged, thinned.\n`;
        for (let i = 0; i < walk.length; i += 4) out += `  ${walk.slice(i, i + 4).map((id) => `${id}: ${xy(nodes[id])},`).join(' ')}\n`;
      }
      return out;
    });

    const unremovable = [];
    mapSrc = replaceBlock(mapSrc, 'export const TRAIL_EDGES', '\n];', (text) => {
      const listed = new Set();
      let out = text
        .split('\n')
        .map((line) => {
          if (/^[ \t]*\/\//.test(line) || !walkPair.test(line)) return line;
          walkPair.lastIndex = 0;
          const rest = line.replace(walkPair, (all, a, b) => {
            if (WALK_POINT.test(a) || WALK_POINT.test(b) || cut.has(ek(a, b))) return '';
            listed.add(ek(a, b));
            return all;
          });
          return rest.trim() === '' ? null : rest.replace(/^[ \t]+/, '  ');
        })
        .filter((line) => line !== null)
        .join('\n');
      out = tidyLines(out).replace(/\n+$/, '');
      for (const key of cut) {
        // Not in the list: built in code (the plaza ring).
        if (!listed.has(key) && !WALK_POINT.test(key.split('|')[0]) && !WALK_POINT.test(key.split('|')[1]) && homeMap.TRAIL_EDGES.some(([u, v]) => ek(u, v) === key) && !text.includes(`'${key.split('|')[0]}', '${key.split('|')[1]}'`) && !text.includes(`'${key.split('|')[1]}', '${key.split('|')[0]}'`)) {
          unremovable.push(key.replace('|', '↔'));
        }
      }
      const namedNew = newEdges.filter(([a, b]) => !WALK_POINT.test(a) && !WALK_POINT.test(b) && !listed.has(ek(a, b)));
      if (namedNew.length > 0) {
        out += `\n  // Trails between junctions from Dev Mode export content/devmap/exports/${archiveName} (npm run devmap:apply).`;
        for (let i = 0; i < namedNew.length; i += 4) out += `\n  ${namedNew.slice(i, i + 4).map(([a, b]) => `['${a}', '${b}'],`).join(' ')}`;
      }
      const walk = finalEdges
        .filter(([a, b]) => WALK_POINT.test(a) || WALK_POINT.test(b))
        .map(([a, b]) => (byId(a, b) <= 0 ? [a, b] : [b, a]))
        .sort(([a, b], [c, d]) => byId(a, c) || byId(b, d));
      if (walk.length > 0) {
        out += `\n  // Trails along the drawn paths (${about}; each export says who drew it).`;
        for (let i = 0; i < walk.length; i += 5) out += `\n  ${walk.slice(i, i + 5).map(([a, b]) => `['${a}', '${b}'],`).join(' ')}`;
      }
      return out;
    });
    if (unremovable.length) say(`  ! edges built in code (the plaza ring) cannot be cut here, cut them by hand: ${unremovable.join(', ')}`);
    edges = edges.filter(([a, b]) => !cut.has(ek(a, b)));
  }

  // ── Props ──────────────────────────────────────────────────────────────────
  {
    let changed = 0;
    for (const [id, e] of Object.entries(patch.props)) {
      const edit = ops.propEdit(ops.poseOf(e));
      remember(`props/${id}`, edit);
      if (!baked.props[id] || !ops.samePose(baked.props[id], edit)) changed++;
      baked.props[id] = edit;
    }
    baked.props = Object.fromEntries(Object.entries(baked.props).sort(([a], [b]) => a.localeCompare(b)));
    say(`props: ${changed} placed/turned/sized (${Object.keys(baked.props).length} baked in all)`);
  }

  // ── Notes and the archive ─────────────────────────────────────────────────
  const archivePath = join(FILES.exports, archiveName);
  const archived = { ...raw, snaps: (raw.snaps ?? []).map((s) => ({ ...s, dataUrl: '(screencap left out of the archive)' })) };
  {
    const strokeIds = new Set(notes.strokes.map((s) => s.id));
    const commentIds = new Set(notes.comments.map((c) => c.id));
    for (const s of patch.strokes) if (!strokeIds.has(s.id)) notes.strokes.push({ ...s, from: archiveName });
    for (const c of patch.comments) if (!commentIds.has(c.id)) notes.comments.push({ ...c, from: archiveName });
    for (const s of patch.strokes) if (!baked.strokeIds.includes(s.id)) baked.strokeIds.push(s.id);
    for (const c of patch.comments) if (!baked.commentIds.includes(c.id)) baked.commentIds.push(c.id);
    if (!baked.bakes.some((b) => b.export === `content/devmap/exports/${archiveName}`)) {
      baked.bakes.push({ date: day, export: `content/devmap/exports/${archiveName}`, exportedAt: patch.updatedAt });
    }
    say(`notes: ${notes.strokes.length} drawn paths and ${notes.comments.length} comment pins kept for Dev Mode's Notes layer; export archived as content/devmap/exports/${archiveName}`);
  }

  // ── Write, then check ──────────────────────────────────────────────────────
  const writes = [
    [FILES.editor, editorSrc],
    [FILES.homeMap, mapSrc],
    [FILES.friends, friendsSrc],
    [FILES.baked, `${JSON.stringify(baked, null, 2)}\n`],
    [FILES.notes, `${JSON.stringify(notes, null, 1)}\n`],
    [archivePath, `${JSON.stringify(archived, null, 2)}\n`],
  ];
  const changedFiles = writes.filter(([path, text]) => !existsSync(path) || readFileSync(path, 'utf8') !== text).map(([path]) => relative(ROOT, path));
  if (!dry) for (const [path, text] of writes) writeFileSync(path, text);
  say(changedFiles.length ? `files ${dry ? 'that would change' : 'written'}: ${changedFiles.join(', ')}` : 'nothing to change: this export is already baked');

  if (!dry) {
    const check = await openLoader();
    try {
      const fresh = await check.load('/src/core/lantern/homeMap.ts');
      const walk = ops.reachableFrom(fresh.HOME_START, [...fresh.TRAIL_EDGES, ...fresh.HIDDEN_EDGES]);
      const cutOff = Object.keys(fresh.TRAIL_NODES).filter((n) => !walk.has(n));
      const near = [];
      for (const s of fresh.HOME_SPOTS) {
        let best = Infinity;
        for (const [a, b] of fresh.TRAIL_EDGES) best = Math.min(best, ops.toSegment(s.sign, fresh.TRAIL_NODES[a], fresh.TRAIL_NODES[b]).d);
        if (best < 20) near.push(`${s.id} (${Math.round(best)} px)`);
      }
      say(cutOff.length ? `  ! junctions cut off from the plaza: ${cutOff.join(', ')}` : `check: all ${Object.keys(fresh.TRAIL_NODES).length} junctions can be walked to`);
      if (near.length) say(`  ! signs standing on a trail (move them beside it): ${near.join(', ')}`);
    } finally {
      await check.close();
    }
  }
  for (const line of summary) log(line);
  return { summary, changedFiles, props: baked.props };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) {
    console.error('usage: npm run devmap:apply -- <export.json> [--dry-run] [--force] [--no-thin] [--date YYYY-MM-DD]');
    process.exit(2);
  }
  const file = resolve(process.cwd(), args.file);
  console.log(`Baking ${relative(ROOT, file) || file}${args.dry ? ' (dry run)' : ''}`);
  await applyExport(file, { dry: args.dry, date: args.date, force: args.force, noThin: args.noThin });
}

