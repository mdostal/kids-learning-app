import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { CORE_BLOCK, tilesOutside } from '../../src/core/lantern/tileBlocks';
import { describe, expect, it } from 'vitest';
import { BUDGET, budgetProblems, budgetReport, KINDS, kindOf, precacheUrls, tally } from '../../scripts/budget.mjs';

/**
 * The install budget (scripts/budget.mjs, PANT-2667): the precache list is read from the built
 * sw.js, added up once per file, and held to 55 MB, with each hub's arrival assets held to 2 MB.
 */
const MB = 1024 * 1024;

describe('install budget', () => {
  it('reads every precache url once from a built sw.js', () => {
    const sw = 'precacheAndRoute([{url:"index.html",revision:"a"},{url:"assets/index-x1.js",revision:null},{url:"index.html",revision:"a"}])';
    expect(precacheUrls(sw)).toEqual(['index.html', 'assets/index-x1.js']);
  });

  it('is exactly 55 MB and 2 MB per hub', () => {
    expect(BUDGET.maxBytes).toBe(57_671_680);
    expect(BUDGET.maxArrivalBytesPerHub).toBe(2 * MB);
  });

  it('adds up the arrival assets of each hub on their own', () => {
    const t = tally([
      { url: 'index.html', bytes: 1000 },
      { url: 'assets/lantern/arrival/lantern-hollow.mp4', bytes: 1_363_149 },
      { url: 'assets/lantern/arrival/landing.webp', bytes: 83_886 },
      { url: 'assets/lantern/worlds/tiles/c0r0.webp', bytes: 2 * MB },
    ]);
    expect(t.files).toBe(4);
    expect(t.bytes).toBe(1000 + 1_363_149 + 83_886 + 2 * MB);
    expect(t.arrival).toEqual({ lantern: 1_363_149 + 83_886 });
    expect(budgetProblems(t)).toEqual([]);
  });

  it('fails an empty precache list instead of passing it as a 0-byte install', () => {
    expect(budgetProblems(tally(precacheUrls('precacheAndRoute(self.__WB_MANIFEST)').map((url) => ({ url, bytes: 0 }))))).toEqual([
      'no precache urls found in sw.js',
    ]);
  });

  it('passes at the cap and fails one byte over it', () => {
    expect(budgetProblems({ files: 1, bytes: BUDGET.maxBytes, arrival: {} })).toEqual([]);
    expect(budgetProblems({ files: 1, bytes: BUDGET.maxBytes + 1, arrival: {} })).toHaveLength(1);
  });

  it('fails a hub whose arrival assets are over 2 MB, even with room left overall', () => {
    const problems = budgetProblems({ files: 3, bytes: 10 * MB, arrival: { lantern: 1.85 * MB, frost: 2.1 * MB } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('frost');
  });

  it('names the kind of every file in the first download', () => {
    expect(kindOf('audio/voice/leda.packs/3-0123456789.pack')).toBe('voice');
    expect(kindOf('audio/voice/founder.packs/index.json')).toBe('voice');
    expect(kindOf('assets/lantern/places/letter-garden.webp')).toBe('place pictures');
    expect(kindOf('assets/lantern/worlds/tiles/c0r0.webp')).toBe('map tiles');
    expect(kindOf('assets/lantern/worlds/tiles2x/c0r0.webp')).toBe('map tiles');
    expect(kindOf('assets/lantern/plush/fox.webp')).toBe('plush');
    expect(kindOf('assets/lantern/signs/cove.webp')).toBe('signs');
    expect(kindOf('assets/lantern/sticker-play/page-1.webp')).toBe('sticker pages');
    expect(kindOf('assets/lantern/arrival/lantern-hollow.mp4')).toBe('the fly-in');
    expect(kindOf('audio/music/home.ogg')).toBe('music');
    expect(kindOf('assets/index-AbCd1234.js')).toBe('code');
    expect(kindOf('assets/index-AbCd1234.css')).toBe('code');
    expect(kindOf('index.html')).toBe('code');
    expect(kindOf('sw-update.js')).toBe('code');
    expect(kindOf('icons/icon-512.png')).toBe('icons');
    expect(kindOf('favicon.ico')).toBe('icons');
    expect(kindOf('assets/badge-fox-AbCd1234.svg')).toBe('other');
    expect(kindOf('assets/lantern/critters/owl.webp')).toBe('other');
    // Every kind it can name is one the print-out lists.
    for (const url of ['audio/voice/x.pack', 'assets/lantern/places/a.webp', 'x.js', 'icons/a.png', 'anything/else.bin']) expect(KINDS).toContain(kindOf(url));
  });

  it('adds the first download up by kind, and the kinds add up to the total', () => {
    const t = tally([
      { url: 'index.html', bytes: 1000 },
      { url: 'assets/index-x1.js', bytes: 3 * MB },
      { url: 'audio/voice/leda.packs/0-aa.pack', bytes: 9 * MB },
      { url: 'audio/voice/leda.packs/1-bb.pack', bytes: 9 * MB },
      { url: 'assets/lantern/places/cove.webp', bytes: 11 * MB },
      { url: 'assets/lantern/worlds/tiles/c0r0.webp', bytes: 2 * MB },
      { url: 'assets/art-x.svg', bytes: 500 },
    ]);
    expect(t.kinds.voice).toEqual({ files: 2, bytes: 18 * MB });
    expect(t.kinds['place pictures']).toEqual({ files: 1, bytes: 11 * MB });
    expect(t.kinds['map tiles']).toEqual({ files: 1, bytes: 2 * MB });
    expect(t.kinds.code).toEqual({ files: 2, bytes: 3 * MB + 1000 });
    expect(t.kinds.other).toEqual({ files: 1, bytes: 500 });
    expect(Object.values(t.kinds).reduce((n, k) => n + k.bytes, 0)).toBe(t.bytes);
    expect(Object.values(t.kinds).reduce((n, k) => n + k.files, 0)).toBe(t.files);
  });

  it('prints each kind, the total and the room left under the limit', () => {
    const t = tally([
      { url: 'assets/index-x1.js', bytes: 3 * MB },
      { url: 'audio/voice/leda.packs/0-aa.pack', bytes: 18 * MB },
      { url: 'audio/music/home.ogg', bytes: 1.5 * MB },
      { url: 'icons/icon-512.png', bytes: 0.5 * MB },
      { url: 'assets/lantern/places/cove.webp', bytes: 11 * MB },
      { url: 'assets/lantern/worlds/tiles/c0r0.webp', bytes: 9 * MB },
      { url: 'assets/art-x.svg', bytes: 10 * MB },
    ]);
    const lines = budgetReport(t);
    const text = lines.join('\n');
    // Biggest first, one line a kind, every kind the story names.
    expect(lines.findIndex((l) => l.includes('voice'))).toBeLessThan(lines.findIndex((l) => l.includes('place pictures')));
    for (const kind of ['voice', 'place pictures', 'map tiles', 'code', 'music', 'icons', 'other']) expect(text, kind).toMatch(new RegExp(`${kind} +\\d+ files? +\\d+\\.\\d\\d MB`));
    expect(lines[1]).toBe('budget:   voice            1 file  18.00 MB');
    expect(text).toContain('total 7 files, 55574528 bytes (53.00 MB) of 55.00 MB');
    expect(text).toContain('room left 2.00 MB');
    // Over the limit there is no room, and the print-out says by how much.
    expect(budgetReport({ ...t, bytes: BUDGET.maxBytes + MB }).join('\n')).toContain('over the limit by 1.00 MB');
  });
});

/*
 * Every sharp map tile is in the install or in the pack, and only one of them (ow-07 AC8). `node scripts/budget.mjs <dist>`
 * is run as the build runs it, on a small made-up build. It knows the pack from the list in the code (src/core/packList.ts).
 */
describe('the map tiles\' packs in the build', () => {
  const TILES = 'assets/lantern/worlds/tiles2x';
  const NORMAL = 'assets/lantern/worlds/tiles';
  const real = readdirSync(`public/${TILES}`);
  const normal = readdirSync(`public/${NORMAL}`);
  /** The install holds the core's normal tiles. */
  const core = normal.filter((f) => !tilesOutside(CORE_BLOCK, [f]).length && f.endsWith('.webp'));

  function check({ installed = [] as string[], extra = [] as string[], missing = [] as string[], alsoNormal = [] as string[], notNormal = [] as string[], gone = [] as string[] }) {
    const dist = mkdtempSync(join(tmpdir(), 'budget-packs-'));
    try {
      mkdirSync(join(dist, TILES), { recursive: true });
      for (const f of real.filter((f) => !missing.includes(f))) symlinkSync(resolve('public', TILES, f), join(dist, TILES, f));
      for (const f of extra) writeFileSync(join(dist, TILES, f), 'a new tile');
      mkdirSync(join(dist, NORMAL), { recursive: true });
      for (const f of normal.filter((f) => !gone.includes(f))) symlinkSync(resolve('public', NORMAL, f), join(dist, NORMAL, f));
      writeFileSync(join(dist, 'index.html'), 'the game');
      const urls = ['index.html', ...installed.map((f) => `${TILES}/${f}`), ...[...core.filter((f) => !notNormal.includes(f)), ...alsoNormal].map((f) => `${NORMAL}/${f}`)];
      writeFileSync(join(dist, 'sw.js'), `precacheAndRoute([${urls.map((url) => `{url:"${url}",revision:"a"}`).join(',')}])`);
      const run = spawnSync(process.execPath, ['scripts/budget.mjs', dist], { encoding: 'utf8' });
      return { code: run.status, out: run.stdout + run.stderr };
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  }

  it('prints each pack with its files and size', () => {
    const { code, out } = check({});
    expect(code, out).toBe(0);
    const bytes = real.reduce((n, f) => n + statSync(`public/${TILES}/${f}`).size, 0);
    const line = out.split('\n').find((l) => l.includes('sharp')) ?? '';
    expect(line).toMatch(/\b36 files\b/);
    expect(line).toContain(`${(bytes / MB).toFixed(2)} MB`);
    expect(out).toMatch(/"land", after the first download: 16 files/);
  });

  it.each([
    ['is in the install and the pack', { installed: ['c0r0.webp'] }, 'c0r0.webp'],
    ['is in neither', { extra: ['c-3r0.webp'] }, 'c-3r0.webp'],
    ['is in the pack but not on the site', { missing: ['c1r2.webp'] }, 'c1r2.webp'],
    ['of the land is in the install and the pack', { alsoNormal: ['c4r1.webp'] }, 'tiles/c4r1.webp'],
    ['of the core is in neither', { notNormal: ['c2r1.webp'] }, 'tiles/c2r1.webp'],
    ['of the core is not on the site', { notNormal: ['c2r1.webp'], gone: ['c2r1.webp'] }, 'tiles/c2r1.webp'],
    ['of the land is in the pack but not on the site', { gone: ['c6r2.webp'] }, 'tiles/c6r2.webp'],
  ])('fails when a tile %s, and names it', (_, build, name) => {
    const { code, out } = check(build);
    expect(code, out).toBe(1);
    expect(out).toContain(name);
  });
});
