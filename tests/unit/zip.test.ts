// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, zipBytes, zipParts } from '../../src/core/zip';
// @ts-expect-error a plain script, no types
import { readZip } from '../../tools/voice/import-takes.mjs';

const hasUnzip = spawnSync('unzip', ['-v']).status === 0;

describe('zip writer (Voice Studio export)', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  const entries = [
    { name: 'a1b2c3d4.wav', data: Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256) },
    { name: 'manifest.json', data: new TextEncoder().encode('{"voice":"founder","lines":[]}\n') },
    { name: 'empty.txt', data: new Uint8Array() },
  ];

  it('reads back byte for byte', () => {
    const files = readZip(Buffer.from(zipBytes(entries, new Date(2026, 11, 19, 10, 30))));
    expect([...files.keys()]).toEqual(entries.map((e) => e.name));
    for (const e of entries) expect(Buffer.compare(files.get(e.name), Buffer.from(e.data))).toBe(0);
  });

  it('the parts are the same bytes as the whole', () => {
    const now = new Date(2026, 11, 19);
    const joined = Buffer.concat(zipParts(entries, now).map((p) => Buffer.from(p)));
    expect(Buffer.compare(joined, Buffer.from(zipBytes(entries, now)))).toBe(0);
  });

  it.skipIf(!hasUnzip)('passes unzip -t', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-test-'));
    try {
      const file = join(dir, 'takes.zip');
      writeFileSync(file, zipBytes(entries));
      const r = spawnSync('unzip', ['-t', file], { encoding: 'utf8' });
      expect(r.stdout).toContain('No errors detected');
      expect(r.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
