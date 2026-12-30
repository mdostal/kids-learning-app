// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { stripVoicePacks } from '../../scripts/store-web.mjs';

/**
 * The tablet apps run no service worker, so the voice packs in their copy of the web build are a
 * second copy of every clip that nothing reads (about 27 MB a store build, backlog t-103).
 * scripts/store-web.mjs takes them out, and never the only copy of a voice.
 */
const made: string[] = [];
function app(files: Record<string, number>): string {
  const dir = mkdtempSync(join(tmpdir(), 'store-web-'));
  made.push(dir);
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), Buffer.alloc(bytes));
  }
  return dir;
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the voice packs in a tablet app', () => {
  it('removes each pack folder whose voice has its single clips, and says how much', () => {
    const dir = app({
      'index.html': 10,
      'audio/voice/leda/00aa11bb.ogg': 100,
      'audio/voice/leda/22cc33dd.ogg': 100,
      'audio/voice/leda.packs/0-abc.pack': 150,
      'audio/voice/leda.packs/index.json': 20,
      'audio/voice/leda-later.packs/2-def.pack': 60,
      'audio/voice/founder/44ee55ff.ogg': 30,
      'audio/voice/founder.packs/4-123.pack': 30,
      'audio/music/home.ogg': 500,
    });
    const { removed, kept } = stripVoicePacks(dir);
    expect(kept).toEqual([]);
    expect(removed.map((r) => [r.name, r.bytes]).sort()).toEqual([
      ['founder.packs', 30],
      ['leda-later.packs', 60],
      ['leda.packs', 170],
    ]);
    for (const gone of ['leda.packs', 'leda-later.packs', 'founder.packs']) expect(existsSync(join(dir, 'audio/voice', gone))).toBe(false);
    // What the app plays is untouched.
    for (const stays of ['audio/voice/leda/00aa11bb.ogg', 'audio/voice/leda/22cc33dd.ogg', 'audio/voice/founder/44ee55ff.ogg', 'audio/music/home.ogg', 'index.html']) {
      expect(existsSync(join(dir, stays)), stays).toBe(true);
    }
  });

  it('keeps a pack folder that is the only copy of its voice, and reports it', () => {
    const dir = app({
      'index.html': 10,
      'audio/voice/kore.packs/1-abc.pack': 40,
      'audio/voice/leda/00aa11bb.ogg': 100,
      'audio/voice/leda.packs/0-abc.pack': 150,
    });
    const { removed, kept } = stripVoicePacks(dir);
    expect(removed.map((r) => r.name)).toEqual(['leda.packs']);
    expect(kept).toEqual([{ name: 'kore.packs', why: 'no single clips in audio/voice/kore/' }]);
    expect(existsSync(join(dir, 'audio/voice/kore.packs/1-abc.pack'))).toBe(true);
  });

  it('does nothing in a folder with no voice', () => {
    expect(stripVoicePacks(app({ 'index.html': 10 }))).toEqual({ removed: [], kept: [] });
  });
});
