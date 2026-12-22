import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { applyExport } from '../../tools/devmap/apply.mjs';

/**
 * `npm run devmap:apply` (tools/devmap/apply.mjs), always as a dry run here: it reads the game's
 * own layout modules through Vite and says what it would write, without writing.
 */

const apply = applyExport;
const quiet = { log: () => undefined };
const dir = mkdtempSync(join(tmpdir(), 'devmap-apply-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('devmap:apply', () => {
  it('skips an export it has already baked, so an old export never undoes a later bake', async () => {
    const r = await apply('content/devmap/exports/2026-12-19.json', { dry: true, ...quiet });
    expect(r.alreadyBaked).toBe(true);
    expect(r.changedFiles).toEqual([]);
  }, 60_000);

  it('is idempotent: baking the latest export again changes nothing', async () => {
    const r = await apply('content/devmap/exports/2026-12-22-treasures.json', { dry: true, force: true, ...quiet });
    expect(r.changedFiles).toEqual([]);
  }, 60_000);

  it('would write a new export: a moved sign, a moved prop with its turn, and a drawn path traced into the trails', async () => {
    const file = join(dir, 'export.json');
    const exp = JSON.parse(readFileSync('content/devmap/exports/2026-12-19.json', 'utf8')) as Record<string, unknown>;
    writeFileSync(
      file,
      JSON.stringify({
        ...exp,
        updatedAt: '2026-12-20T10:00:00.000Z',
        label: 'spec',
        trees: {},
        signs: { numbers: { x: 640, y: 1225 } },
        games: {},
        critters: {},
        friends: {},
        props: { 'acorn-xylophone': { x: 640, y: -318, rotation: 10 } },
        trailNodes: {},
        comments: [],
        // A path drawn from the plaza down to the south junction, bowed out to the east.
        strokes: [{ id: 'stroke-spec', color: '#ff5a5f', width: 6, points: Array.from({ length: 21 }, (_, i) => ({ x: 765 + 80 * Math.sin((Math.PI * i) / 20), y: 500 + (132 * i) / 20 })) }],
        snaps: [],
      }),
    );
    const lines: string[] = [];
    const r = await apply(file, { dry: true, log: (l) => lines.push(l) });
    expect(r.alreadyBaked).toBeUndefined();
    expect(lines.join('\n')).toMatch(/signs: 1 moved/);
    expect(lines.join('\n')).toMatch(/drawn paths: 1 traced into \d+ walk points/);
    expect(r.changedFiles).toEqual(expect.arrayContaining(['src/core/lantern/homeMap.ts', 'src/core/lantern/devMapBaked.json', 'content/devmap/exports/2026-12-20-spec.json']));
  }, 60_000);

  it('carries a ground turn through: the footbridge aimed another way is baked with its `ground`, and with none it bakes as before', async () => {
    const exp = JSON.parse(readFileSync('content/devmap/exports/2026-12-19.json', 'utf8')) as Record<string, unknown>;
    const bake = async (name: string, bridge: Record<string, number>) => {
      const file = join(dir, `${name}.json`);
      writeFileSync(
        file,
        JSON.stringify({
          ...exp,
          updatedAt: '2026-12-22T15:00:00.000Z',
          label: name,
          trees: {},
          signs: {},
          games: {},
          critters: {},
          friends: {},
          props: { 'chime-bridge': bridge },
          trailNodes: {},
          addedEdges: [],
          removedEdges: [],
          removedNodes: [],
          comments: [],
          strokes: [],
          snaps: [],
        }),
      );
      const lines: string[] = [];
      const r = await apply(file, { dry: true, log: (l) => lines.push(l) });
      return { r, text: lines.join('\n') };
    };
    // Aimed 35° round on the ground, where the founder put it.
    const turned = await bake('ground', { x: 427, y: 560, scale: 1.1, ground: 35 });
    expect(turned.text).toMatch(/props: 1 placed\/turned\/sized/);
    expect(turned.r.props!['chime-bridge']).toEqual({ x: 427, y: 560, scale: 1.1, ground: 35 });
    expect(turned.r.changedFiles).toContain('src/core/lantern/devMapBaked.json');
    // Every other baked prop is as it was: none grows a `ground`.
    const now = JSON.parse(readFileSync('src/core/lantern/devMapBaked.json', 'utf8')) as { props: Record<string, unknown> };
    expect({ ...turned.r.props, 'chime-bridge': now.props['chime-bridge'] }).toEqual(now.props);
    // A ground turn of 0, or none, is the bridge as it is baked today: no prop changes.
    for (const [name, bridge] of [['flat', { x: 427, y: 560, scale: 1.1, ground: 0 }], ['plain', { x: 427, y: 560, scale: 1.1 }]] as const) {
      const same = await bake(name, bridge);
      expect(same.text).toMatch(/props: 0 placed\/turned\/sized/);
      expect(same.r.props).toEqual(now.props);
    }
  }, 120_000);

  it('would write a moved signpost critter (SPOT_CRITTERS) and a moved toy (a prop)', async () => {
    const file = join(dir, 'critter.json');
    const exp = JSON.parse(readFileSync('content/devmap/exports/2026-12-19.json', 'utf8')) as Record<string, unknown>;
    writeFileSync(
      file,
      JSON.stringify({
        ...exp,
        updatedAt: '2026-12-20T11:00:00.000Z',
        label: 'critter',
        trees: {},
        signs: {},
        games: {},
        critters: { 'critter-christmas-main': { x: 431, y: 662 } },
        friends: {},
        props: { 'toy-dog-2': { x: 610, y: 1270, rotation: 0, scale: 1.2 } },
        trailNodes: {},
        comments: [],
        strokes: [],
        snaps: [],
      }),
    );
    const lines: string[] = [];
    const r = await apply(file, { dry: true, log: (l) => lines.push(l) });
    expect(lines.join('\n')).toMatch(/critters: 1 moved/);
    expect(r.changedFiles).toEqual(expect.arrayContaining(['src/core/lantern/homeMap.ts', 'src/core/lantern/devMapBaked.json']));
  }, 60_000);
});
