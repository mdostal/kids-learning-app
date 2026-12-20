import { describe, expect, it } from 'vitest';
import {
  countPatchChanges,
  DEFAULT_VILLAGE_TREES,
  deleteCustomTrailNode,
  DEV_MAP_STORAGE_KEY,
  effectiveTrailGraph,
  effectiveTrees,
  emptyDevMapPatch,
  generateHtmlReport,
  generateTypeScriptPatch,
  isDevMapAllowed,
  loadDevMapPatch,
  saveDevMapPatch,
  shouldAutoOpenDevMap,
  splitTrailEdge,
  toggleTrailEdge,
} from '../../src/core/lantern/devMapEditor';
import { TRAIL_EDGES, TRAIL_NODES } from '../../src/core/lantern/homeMap';

describe('Dev Map Editor gating (production safety)', () => {
  it('never enables Dev Mode on production Ramble Hollow domains', () => {
    for (const host of [
      'kids-learning-app-jade.vercel.app',
      'ramblehollow.app',
      'www.ramblehollow.app',
      'ramblehollow.com',
      'www.ramblehollow.com',
      'ramblehollow.org',
      'www.ramblehollow.org',
    ]) {
      expect(isDevMapAllowed({ isDev: false, hostname: host, search: '' })).toBe(false);
      expect(isDevMapAllowed({ isDev: false, hostname: host, search: '?dev=1&devEdit=1' })).toBe(false);
      expect(isDevMapAllowed({ isDev: true, hostname: host, search: '?devEdit=1' })).toBe(false);
    }
  });

  it('never enables Dev Mode in the store app, which serves itself from localhost', () => {
    expect(isDevMapAllowed({ isNative: true, isDev: false, hostname: 'localhost', search: '' })).toBe(false);
    expect(isDevMapAllowed({ isNative: true, isDev: false, hostname: 'localhost', search: '?dev=1&devEdit=1' })).toBe(false);
    expect(isDevMapAllowed({ isNative: true, isDev: true, hostname: 'localhost', search: '' })).toBe(false);
    const w = window as unknown as { Capacitor?: { isNativePlatform: () => boolean } };
    w.Capacitor = { isNativePlatform: () => true };
    try {
      expect(isDevMapAllowed({ isDev: false, hostname: 'localhost', search: '' })).toBe(false);
    } finally {
      delete w.Capacitor;
    }
    expect(isDevMapAllowed({ isDev: false, hostname: 'localhost', search: '' })).toBe(true);
  });

  it('enables Dev Mode in Vite dev, localhost, Vercel previews, or explicit ?dev=1 on non-prod hosts', () => {
    expect(isDevMapAllowed({ isDev: true, hostname: 'localhost', search: '' })).toBe(true);
    expect(isDevMapAllowed({ isDev: false, hostname: 'localhost', search: '' })).toBe(true);
    expect(isDevMapAllowed({ isDev: false, hostname: '127.0.0.1', search: '' })).toBe(true);
    expect(isDevMapAllowed({ isDev: false, hostname: 'kids-learning-app-git-dev.vercel.app', search: '' })).toBe(true);
    expect(isDevMapAllowed({ isDev: false, hostname: 'staging.example.org', search: '?dev=1' })).toBe(true);
    expect(isDevMapAllowed({ isDev: false, hostname: 'staging.example.org', search: '' })).toBe(false);
  });

  it('auto-opens only when allowed and ?devEdit=1 is present', () => {
    expect(shouldAutoOpenDevMap('?devEdit=1', true)).toBe(true);
    expect(shouldAutoOpenDevMap('?dev=1', true)).toBe(false);
    expect(shouldAutoOpenDevMap('?devEdit=1', false)).toBe(false);
    expect(shouldAutoOpenDevMap('?devmap=1', true)).toBe(true);
    expect(shouldAutoOpenDevMap('?devmap=1', false)).toBe(false);
  });
});

describe('Dev Map Editor graph & tree merging', () => {
  it('toggles base and custom trail edges cleanly without duplicates', () => {
    const patch = emptyDevMapPatch('2026-12-15T20:00:00Z');
    // Ignore self-loops
    expect(toggleTrailEdge(patch, 'plaza', 'plaza', TRAIL_EDGES)).toBe('noop');

    // Remove an existing base edge (reversed order still matches)
    expect(toggleTrailEdge(patch, 'hanukkah', 'plazaN', TRAIL_EDGES)).toBe('removed');
    expect(patch.removedEdges).toHaveLength(1);
    const g1 = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    expect(g1.edges.some(([a, b]) => (a === 'plazaN' && b === 'hanukkah') || (a === 'hanukkah' && b === 'plazaN'))).toBe(false);
    expect(g1.removedEdges).toHaveLength(1);

    // Toggling again restores the base edge
    expect(toggleTrailEdge(patch, 'plazaN', 'hanukkah', TRAIL_EDGES)).toBe('added');
    expect(patch.removedEdges).toHaveLength(0);

    // Add a brand-new edge between non-adjacent nodes
    expect(toggleTrailEdge(patch, 'sledHill', 'christmas', TRAIL_EDGES)).toBe('added');
    expect(patch.addedEdges).toHaveLength(1);
    const g2 = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    expect(g2.addedEdgeKeys.size).toBe(1);

    // Toggling again removes the added edge
    expect(toggleTrailEdge(patch, 'christmas', 'sledHill', TRAIL_EDGES)).toBe('removed');
    expect(patch.addedEdges).toHaveLength(0);
  });

  it('splits trail edges with a new waypoint and deletes custom nodes cleanly', () => {
    const patch = emptyDevMapPatch('2026-12-17T21:00:00Z');
    expect(splitTrailEdge(patch, 'plazaN', 'hanukkah', 'custom1', { x: 830.4, y: 500.6 }, TRAIL_EDGES)).toBe(true);
    const g1 = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    expect(g1.nodes.custom1).toEqual({ x: 830, y: 501 });
    expect(g1.edges.some(([a, b]) => (a === 'plazaN' && b === 'hanukkah') || (a === 'hanukkah' && b === 'plazaN'))).toBe(false);
    expect(g1.edges.some(([a, b]) => (a === 'plazaN' && b === 'custom1') || (a === 'custom1' && b === 'plazaN'))).toBe(true);
    expect(g1.edges.some(([a, b]) => (a === 'custom1' && b === 'hanukkah') || (a === 'hanukkah' && b === 'custom1'))).toBe(true);

    // Canonical base nodes cannot be deleted
    expect(deleteCustomTrailNode(patch, 'plazaN', TRAIL_NODES)).toBe(false);
    // Custom node and its attached edges are removed
    expect(deleteCustomTrailNode(patch, 'custom1', TRAIL_NODES)).toBe(true);
    expect(patch.trailNodes.custom1).toBeUndefined();
    expect(patch.addedEdges).toHaveLength(0);
  });

  it('merges moved and added custom trail nodes', () => {
    const patch = emptyDevMapPatch();
    patch.trailNodes.sledHill = { x: 200, y: 500 };
    patch.trailNodes['custom-1'] = { x: 350, y: 610 };
    patch.addedEdges.push(['sledHill', 'custom-1']);

    const graph = effectiveTrailGraph(patch, TRAIL_NODES, TRAIL_EDGES);
    expect(graph.nodes.sledHill).toEqual({ x: 200, y: 500 });
    expect(graph.nodes['custom-1']).toEqual({ x: 350, y: 610 });
    expect(graph.movedNodeIds.has('sledHill')).toBe(true);
    expect(graph.addedNodeIds.has('custom-1')).toBe(true);
    expect(graph.edges.some(([a, b]) => a === 'sledHill' && b === 'custom-1')).toBe(true);
  });

  it('merges tree moves, hides, and newly added trees', () => {
    const patch = emptyDevMapPatch();
    const first = DEFAULT_VILLAGE_TREES[0]!;
    patch.trees[first.id] = { id: first.id, x: first.x, y: first.y, kind: first.kind, h: first.h, hidden: true };
    patch.trees['tree-custom-1'] = { id: 'tree-custom-1', x: 700, y: 650, kind: 'spruce', h: 185, added: true };

    const merged = effectiveTrees(patch);
    expect(merged.find((t) => t.id === first.id)?.hidden).toBe(true);
    expect(merged.find((t) => t.id === 'tree-custom-1')).toMatchObject({ x: 700, y: 650, kind: 'spruce', added: true });
    expect(merged.length).toBe(DEFAULT_VILLAGE_TREES.length + 1);
  });
});

describe('Dev Map Editor persistence & exports', () => {
  it('round-trips through storage (including props) and falls back cleanly when snaps overflow quota', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > 500) throw new Error('QuotaExceededError');
        store.set(k, v);
      },
    };

    const patch = emptyDevMapPatch('2026-12-15T20:00:00Z');
    patch.signs.christmas = { x: 640, y: 420 };
    patch.props['cocoa-kettle'] = { x: 420, y: 520 };
    patch.snaps.push({
      id: 'snap-1',
      label: 'Sled Hill',
      centerX: 250,
      centerY: 540,
      tile: 'c0r0',
      dataUrl: `data:image/png;base64,${'A'.repeat(600)}`,
      createdAt: '2026-12-15T20:00:00Z',
    });

    expect(saveDevMapPatch(patch, mockStorage)).toBe(true);
    expect(store.has(DEV_MAP_STORAGE_KEY)).toBe(true);

    const loaded = loadDevMapPatch(mockStorage);
    expect(loaded.signs.christmas).toEqual({ x: 640, y: 420 });
    expect(loaded.props['cocoa-kettle']).toEqual({ x: 420, y: 520 });
    expect(loaded.snaps).toEqual([]);
  });

  it('generates clean TypeScript coordinate patches and XSS-safe HTML reports', () => {
    const patch = emptyDevMapPatch('2026-12-15T20:00:00Z');
    patch.trees['tree-sled-spruce'] = {
      id: 'tree-sled-spruce',
      x: 190,
      y: 440,
      kind: 'spruce',
      h: 205,
    };
    patch.signs.hanukkah = { x: 920, y: 310 };
    patch.friends.ember = { x: 1050, y: 1100 };
    patch.props['cocoa-kettle'] = { x: 410, y: 530 };
    patch.comments.push({
      id: 'c-1',
      number: 1,
      x: 248,
      y: 540,
      tile: 'c0r0',
      text: 'Move <tree> off sled run & widen trail',
      createdAt: '2026-12-15T20:00:00Z',
    });
    patch.snaps.push({
      id: 's-1',
      label: 'Sled Area',
      centerX: 248,
      centerY: 540,
      tile: 'c0r0',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      createdAt: '2026-12-15T20:00:00Z',
    });

    const counts = countPatchChanges(patch);
    expect(counts).toEqual({ objects: 4, paths: 0, comments: 1, strokes: 0, snaps: 1, total: 6 });

    const ts = generateTypeScriptPatch(patch);
    expect(ts).toContain('tree-sled-spruce');
    expect(ts).toContain('hanukkah: sign: { x: 920, y: 310 }');
    expect(ts).toContain('ember: at: { x: 1050, y: 1100 }');
    expect(ts).toContain('cocoa-kettle: at: { x: 410, y: 530 }');
    expect(ts).toContain('#1 [c0r0 @ (248, 540)]: Move <tree> off sled run & widen trail');

    const html = generateHtmlReport(patch);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('Move &lt;tree&gt; off sled run &amp; widen trail');
    expect(html).toContain('data:image/png;base64,iVBORw0KGgo=');
  });
});

describe('deleted trail points and turned props in a patch (devmap v2)', () => {
  it('drops a deleted point and its edges from the walk graph, and counts it as a change', async () => {
    const { effectiveTrailGraph: graphOf, emptyDevMapPatch: empty, countPatchChanges: count, parseDevMapPatch: parse, generateTypeScriptPatch: ts } = await import('../../src/core/lantern/devMapEditor');
    const p = empty();
    p.removedNodes.push('plazaS');
    const g = graphOf(p, TRAIL_NODES, TRAIL_EDGES);
    expect(g.nodes.plazaS).toBeUndefined();
    expect(g.edges.some(([a, b]) => a === 'plazaS' || b === 'plazaS')).toBe(false);
    expect(count(p).paths).toBeGreaterThan(0);
    expect(ts(p)).toContain('plazaS');
    // An old saved patch (no removedNodes, props without turn) still loads.
    const old = parse({ version: 1, props: { kettle: { x: 1, y: 2 } }, trees: {}, signs: {} });
    expect(old.removedNodes).toEqual([]);
    expect(old.props.kettle).toEqual({ x: 1, y: 2 });
    const turned = parse({ ...p, props: { 'chime-bridge': { x: 1, y: 2, rotation: 90, scale: 1.2 } } });
    expect(turned.props['chime-bridge']).toEqual({ x: 1, y: 2, rotation: 90, scale: 1.2 });
    expect(ts(turned)).toMatch(/chime-bridge.*rotation: 90.*scale: 1\.2/);
  });
});
