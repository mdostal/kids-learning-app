import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildMulticaArgs,
  decodeDataUrl,
  parseBundle,
  severityToPriority,
  unpackBundles,
} from '../../tools/feedback/import.mjs';

const SCRATCH = join(tmpdir(), 'kla-feedback-import-test');
const TINY_JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64')}`;

afterEach(() => {
  if (existsSync(SCRATCH)) rmSync(SCRATCH, { recursive: true, force: true });
});

describe('tools/feedback/import.mjs', () => {
  it('decodes image data URLs and maps severities to Multica priorities', () => {
    const dec = decodeDataUrl(TINY_JPEG);
    expect(dec?.ext).toBe('jpg');
    expect(dec?.bytes[0]).toBe(0xff);
    expect(decodeDataUrl('not-a-data-url')).toBeNull();
    expect(severityToPriority('blocker')).toBe('urgent');
    expect(severityToPriority('major')).toBe('high');
    expect(severityToPriority('minor')).toBe('medium');
  });

  it('unpacks multiple bundles, deduplicates IDs, writes screenshots and Markdown/HTML indexes, and builds Multica args', () => {
    mkdirSync(SCRATCH, { recursive: true });
    const item1 = {
      id: 'fb-001',
      createdAt: '2026-12-13T16:00:00.000Z',
      updatedAt: '2026-12-13T16:00:00.000Z',
      comment: 'Tile join still visible at c0r1',
      category: 'visual',
      severity: 'major',
      screenshot: TINY_JPEG,
      annotated: true,
      context: { build: '8bfec8c', url: '/?debug=1', scene: 'home', worldTile: 'c0r1', renderer: 'webgl', viewport: '1180x820', recentErrors: [] },
      exportedAt: null,
    };
    const item2 = {
      id: 'fb-002',
      createdAt: '2026-12-13T16:01:00.000Z',
      updatedAt: '2026-12-13T16:01:00.000Z',
      comment: 'Audio clipped at end of word',
      category: 'audio',
      severity: 'blocker',
      screenshot: TINY_JPEG,
      annotated: false,
      context: { build: '8bfec8c', url: '/?debug=1', scene: 'activity', world: 'letters', activity: 'abc-train', renderer: 'webgl', viewport: '1180x820', recentErrors: ['Audio err'] },
      exportedAt: null,
    };

    const f1 = join(SCRATCH, 'b1.json');
    const f2 = join(SCRATCH, 'b2.json');
    writeFileSync(f1, JSON.stringify({ version: 1, exportedAt: '2026-12-13T16:05:00.000Z', build: '8bfec8c', count: 1, items: [item1] }));
    // Second bundle overlaps item1 to verify deduplication.
    writeFileSync(f2, JSON.stringify({ version: 1, exportedAt: '2026-12-13T16:06:00.000Z', build: '8bfec8c', count: 2, items: [item1, item2] }));

    expect(parseBundle(readFileSync(f1, 'utf8')).items).toHaveLength(1);

    const outDir = join(SCRATCH, 'out');
    const records = unpackBundles([f1, f2], outDir);
    expect(records).toHaveLength(2);
    expect(existsSync(records[0]!.imagePath!)).toBe(true);
    expect(existsSync(join(outDir, 'index.md'))).toBe(true);
    expect(existsSync(join(outDir, 'index.html'))).toBe(true);
    expect(existsSync(join(outDir, 'issues.json'))).toBe(true);

    const md = readFileSync(join(outDir, 'index.md'), 'utf8');
    expect(md).toContain('Tile join still visible at c0r1');
    expect(md).toContain('letters/abc-train');

    const args = buildMulticaArgs(item2, records[1]!.imagePath, { status: 'backlog', parent: 'PANT-1768' });
    expect(args).toContain('--priority');
    expect(args).toContain('urgent');
    expect(args).toContain('--parent');
    expect(args).toContain('PANT-1768');
    expect(args).toContain('--attachment');
    expect(args).toContain(records[1]!.imagePath);
  });
});
