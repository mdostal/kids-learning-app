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

  it('vercel.json sends X-Robots-Tag noindex on every path and never caches the service worker', () => {
    const config = JSON.parse(read('vercel.json')) as {
      outputDirectory: string;
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    expect(config.outputDirectory).toBe('dist');
    const all = config.headers.find((h) => h.source === '/(.*)');
    expect(all?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' });
    const sw = config.headers.find((h) => h.source === '/sw.js');
    expect(sw?.headers.find((h) => h.key === 'Cache-Control')?.value).toContain('no-cache');
  });
});
