import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The game is public and should be found (founder, 2026-12-23: "we want Ramble Hollow to be searchable,
// we want it to be findable"). Before that it was unlisted (PANT-1644). Only the real address is
// listed: preview builds and the host's own addresses still say "noindex".
const read = (path: string) => readFileSync(path, 'utf8');
const SITE = 'https://ramblehollow.app/';

describe('findable deploy', () => {
  it('index.html does not ask search engines to stay away, and names its one real address', () => {
    const html = read('index.html');
    expect(html).not.toMatch(/<meta name="robots"/);
    expect(html).not.toMatch(/noindex/);
    expect(html).toContain(`<link rel="canonical" href="${SITE}" />`);
    expect(html).toContain(`<meta property="og:url" content="${SITE}" />`);
    // A link preview needs the picture's full address.
    expect(html).toContain(`<meta property="og:image" content="${SITE}icons/og-share.jpg" />`);
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? '';
    // A search result cuts a description near 160 characters.
    expect(description.length).toBeGreaterThanOrEqual(120);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(html.match(/<title>([^<]+)<\/title>/)?.[1]).toMatch(/^Ramble Hollow: .{10,45}$/);
  });

  it('index.html describes the game as data, truthfully: free, for ages 3 to 7, no rating made up', () => {
    const html = read('index.html');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks).toHaveLength(1);
    const block = blocks[0][1];
    const data = JSON.parse(block!) as Record<string, unknown> & { offers: { price: string }; audience: { suggestedMinAge: number; suggestedMaxAge: number } };
    expect(data['@type']).toBe('WebApplication');
    expect(data.url).toBe(SITE);
    // One description, said the same way in both places.
    expect(data.description).toBe(html.match(/<meta name="description" content="([^"]+)"/)?.[1]);
    expect(data.isAccessibleForFree).toBe(true);
    expect(data.offers.price).toBe('0');
    expect([data.audience.suggestedMinAge, data.audience.suggestedMaxAge]).toEqual([3, 7]);
    expect(data).not.toHaveProperty('aggregateRating');
    expect(data).not.toHaveProperty('review');
  });

  it('index.html has words for a reader with scripts off, and no outside link in them', () => {
    const fallback = read('index.html').match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? '';
    expect(fallback).toContain('<h1>Ramble Hollow');
    expect(fallback).toMatch(/no ads/);
    expect(fallback).not.toMatch(/https?:\/\//);
  });

  it('robots.txt lets everyone in and points at the sitemap', () => {
    const robots = read('public/robots.txt');
    expect(robots).toMatch(/User-agent: \*\s+Allow: \//);
    expect(robots).not.toMatch(/Disallow/);
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
  });

  it('the sitemap lists the game and the privacy page, and every page it lists exists', () => {
    const locs = [...read('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([SITE, `${SITE}privacy.html`]);
    expect(() => read('public/privacy.html')).not.toThrow();
  });

  it('vercel.json keeps every host but the real one out of search, and never caches the service worker or HTML entry', () => {
    const config = JSON.parse(read('vercel.json')) as {
      outputDirectory: string;
      headers: { source: string; missing?: { type: string; value: unknown }[]; headers: { key: string; value: string }[] }[];
    };
    expect(config.outputDirectory).toBe('dist');
    const robotRules = config.headers.filter((h) => h.headers.some((x) => x.key === 'X-Robots-Tag'));
    expect(robotRules).toHaveLength(1);
    // The rule applies only when the request is NOT for the real address, and has no other
    // condition. `eq` is Vercel's exact match; a bare string is read as a pattern.
    expect(robotRules[0]).toEqual({
      source: '/(.*)',
      missing: [{ type: 'host', value: { eq: 'ramblehollow.app' } }],
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    });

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
