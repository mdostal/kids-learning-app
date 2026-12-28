import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creditsFor } from '../../src/parent/credits';

// The overview site (website/, served at ramblehollow.com) is the page a parent finds in search
// (founder, 2026-12-23: "we want it to be findable ... Same with RambleHollow.com").
const SITE = 'https://ramblehollow.com/';
const PAGES = [
  'index.html',
  'stories.html',
  'engineering.html',
  'press.html',
  'privacy.html',
  'terms.html',
  'accessibility.html',
  'licenses.html',
  'contact.html',
];
const read = (path: string) => readFileSync(`website/${path}`, 'utf8');
const attr = (html: string, pattern: RegExp) => pattern.exec(html)?.[1] ?? '';
const unescape = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

describe('findable overview site', () => {
  it.each(PAGES)('%s names its address and carries a description and a share picture', (page) => {
    const html = read(page);
    const url = page === 'index.html' ? SITE : SITE + page;
    expect(html).not.toMatch(/noindex/);
    expect(html).toContain(`<link rel="canonical" href="${url}" />`);
    expect(html).toContain(`<meta property="og:url" content="${url}" />`);
    expect(html).toContain(`<meta property="og:image" content="${SITE}assets/og-share.jpg" />`);
    expect(html).toContain(`<meta name="twitter:image" content="${SITE}assets/og-share.jpg" />`);
    expect(attr(html, /name="description"\s+content="([^"]*)"/).length).toBeGreaterThan(80);
    expect(attr(html, /<title>([^<]*)<\/title>/)).toMatch(/Ramble Hollow/);
  });

  it('the home page title and description fit a search result', () => {
    const html = read('index.html');
    const title = unescape(attr(html, /<title>([^<]*)<\/title>/));
    const description = unescape(attr(html, /name="description"\s+content="([^"]*)"/));
    expect(title).toMatch(/^Ramble Hollow: /);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThanOrEqual(120);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/free/i);
    expect(description).toMatch(/ages 3 to 7/);
  });

  it('robots.txt lets search engines in and the sitemap lists every page', () => {
    const robots = read('robots.txt');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).not.toMatch(/Disallow/);
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
    const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(PAGES.map((p) => (p === 'index.html' ? SITE : SITE + p)));
  });

  it('the structured description is true to the page: free, ages 3 to 7, no ratings, same questions', () => {
    const html = read('index.html');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks).toHaveLength(1);
    const graph = (JSON.parse(blocks[0][1]) as { '@graph': Record<string, unknown>[] })['@graph'];
    const game = graph.find((g) => Array.isArray(g['@type']) && (g['@type'] as string[]).includes('SoftwareApplication'));
    expect(game).toMatchObject({
      name: 'Ramble Hollow',
      url: 'https://ramblehollow.app/',
      isAccessibleForFree: true,
      offers: { price: '0' },
      audience: { suggestedMinAge: 3, suggestedMaxAge: 7 },
    });
    expect(blocks[0][1]).not.toMatch(/aggregateRating|"review"/);

    // Every question and answer in the data is on the page in the same words.
    const faq = graph.find((g) => g['@type'] === 'FAQPage') as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const shown = [...html.matchAll(/<summary>([^<]*)<\/summary>\s*<p>([^<]*)<\/p>/g)].map((m) => [
      unescape(m[1]),
      unescape(m[2]),
    ]);
    const inData = faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
    expect(inData.length).toBeGreaterThanOrEqual(5);
    expect(shown).toEqual(inData);
  });

  it('what the page says about the store apps is what the data feed says', () => {
    const html = read('index.html');
    const urls = (JSON.parse(read('data/ramble-hollow.json')) as { project: { urls: Record<string, string> } }).project.urls;
    // When a store approves the app, the feed, the card and the answer about devices change together.
    for (const [status, card, answer] of [
      [urls.googlePlayStatus, 'In review at Google', 'in review at Google'],
      [urls.appStoreStatus, 'In review at Apple', 'in review at Apple'],
    ]) {
      const inReview = /^in review/.test(status);
      expect(html.includes(`<span class="get-status">${card}</span>`), `${card} card vs feed "${status}"`).toBe(inReview);
      expect(html.includes(answer), `"${answer}" vs feed "${status}"`).toBe(inReview);
    }
    // A store that has approved the app gets a real link on its card, to the address in the feed.
    const playCard = /<li class="get-card" data-store="google-play">[\s\S]*?<\/li>/.exec(html)?.[0] ?? '';
    expect(playCard.includes(`href="${urls.googlePlay}"`), 'the Google Play card links to the listing').toBe(!/^in review/.test(urls.googlePlayStatus));
  });

  // Both store listings give ramblehollow.com as the support address, and Apple's review rule 1.5
  // asks that the support page has an easy way to reach the developer.
  it('the home page has a help part with a way to write to us, linked from the footer', () => {
    const html = read('index.html');
    const support = /<section id="support"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    expect(support).toMatch(/Help and contact/);
    const mail = attr(support, /href="mailto:([^"]+)"/);
    expect(mail).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
    // The same address the site's privacy page gives.
    expect(read('privacy.html')).toContain(`href="mailto:${mail}"`);
    expect(support).toContain('href="privacy.html"');
    const footer = /<footer[\s\S]*?<\/footer>/.exec(html)?.[0] ?? '';
    expect(footer).toContain('href="#support"');
  });

  // The prelaunch compliance check (PANT-3751) looks for these from the home page.
  it('the footer links the terms, accessibility, licences and contact pages', () => {
    for (const page of PAGES) {
      const footer = /<footer[\s\S]*?<\/footer>/.exec(read(page))?.[0] ?? '';
      for (const legal of ['terms.html', 'accessibility.html', 'licenses.html', 'contact.html', 'privacy.html']) {
        expect(footer, `${page} footer links ${legal}`).toContain(`href="${legal}"`);
      }
    }
    expect(read('contact.html')).toContain('href="mailto:me@mdostal.com"');
  });

  it('the licences page carries every notice the app shows in a browser', () => {
    const text = unescape(read('licenses.html'));
    for (const { heading, paragraphs } of creditsFor('web')) {
      expect(text).toContain(heading);
      for (const line of paragraphs) expect(text).toContain(line);
    }
  });
});
