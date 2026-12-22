import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// PANT-1644: the Vercel deploy stays unlisted (no-index) until the founder says it is public.
const read = (path: string) => readFileSync(path, 'utf8');

describe('unlisted deploy', () => {
  it('index.html asks search engines not to index', () => {
    expect(read('index.html')).toMatch(/<meta name="robots" content="noindex, nofollow" \/>/);
  });

  it('robots.txt disallows everything', () => {
    expect(read('public/robots.txt')).toMatch(/User-agent: \*\s+Disallow: \/\s*$/);
  });

  it('vercel.json sends X-Robots-Tag noindex on every path and never caches the service worker or HTML entry', () => {
    const config = JSON.parse(read('vercel.json')) as {
      outputDirectory: string;
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    expect(config.outputDirectory).toBe('dist');
    const all = config.headers.find((h) => h.source === '/(.*)');
    expect(all?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' });

    for (const path of ['/', '/index.html', '/sw.js', '/sw-update.js']) {
      const rule = config.headers.find((h) => h.source === path);
      expect(rule?.headers.find((h) => h.key === 'Cache-Control')?.value, path).toContain('no-cache');
    }
  });

  it('vercel.json never marks unhashed /assets/lantern/* art as immutable', () => {
    const config = JSON.parse(read('vercel.json')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    expect(config.headers.find((h) => h.source === '/assets/(.*)')).toBeUndefined();
    const hashed = config.headers.find((h) => h.source === '/assets/:file');
    expect(hashed?.headers.find((h) => h.key === 'Cache-Control')?.value).toContain('immutable');
    const lantern = config.headers.find((h) => h.source === '/assets/lantern/(.*)');
    const cc = lantern?.headers.find((h) => h.key === 'Cache-Control')?.value ?? '';
    expect(cc).toContain('max-age=0');
    expect(cc).toContain('must-revalidate');
    expect(cc).not.toContain('immutable');
  });

  it('vite.config.ts hashes public/assets/lantern/** revisions and bumps cacheId for returning devices', () => {
    const vite = read('vite.config.ts');
    expect(vite).toContain("cacheId: 'kla-v2'");
    const match = vite.match(/dontCacheBustURLsMatching:\s*(\/.+?\/),/);
    expect(match).not.toBeNull();
    const re = new RegExp(match![1].slice(1, -1));
    expect(re.test('assets/index-DYHTt8ML.js')).toBe(true);
    expect(re.test('assets/home-door--mayt2-V.svg')).toBe(true);
    expect(re.test('assets/lantern/characters/bramble/head.png')).toBe(false);
    expect(re.test('assets/lantern/worlds/tiles/c0r0.webp')).toBe(false);
  });

  it('public/sw-update.js purges legacy pre-kla-v2 caches on activate', () => {
    const sw = read('public/sw-update.js');
    expect(sw).toContain("const CACHE_PREFIX = 'kla-v2-';");
    expect(sw).toContain("self.addEventListener('activate'");
    expect(sw).toContain('caches.delete');
    expect(sw).toContain('self.clients.claim()');
  });
});
