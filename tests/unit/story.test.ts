import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addEntry, eraForDate, parseTimeline, readTimeline, STORY_DIR, type Timeline } from '../../tools/story/schema.mjs';
import {
  buildSpend,
  classifyBranch,
  classifyCommit,
  datePages,
  imagesFromProvenance,
  normDay,
  parseGitLog,
  parseVercelLs,
  priceUsage,
  toCsv,
  usageFromLines,
} from '../../tools/story/spend.mjs';

/**
 * The build story (docs/story/README.md): the timeline's schema and pictures, the spend
 * aggregator on a small fixture, and the rules that keep the story public-safe.
 */

const read = (name: string) => readFileSync(join(STORY_DIR, name), 'utf8');

function tiny(): Timeline {
  return parseTimeline({
    version: 1,
    project: 'Test',
    repo: 'o/r',
    updated: '2026-12-18',
    eras: [
      { id: 'one', title: 'One', from: '2026-11-28', to: '2026-12-02', summary: 'first' },
      { id: 'side', title: 'Side', from: '2026-12-01', to: null, summary: 'spin-off', track: 'side' },
      { id: 'two', title: 'Two', from: '2026-12-02', to: null, summary: 'second' },
    ],
    entries: [{ id: 'a', date: '2026-11-29', era: 'one', kind: 'milestone', title: 'A', what: 'first thing', prs: [1] }],
  });
}

describe('timeline.json', () => {
  const timeline = readTimeline();

  it('passes the schema', () => {
    expect(timeline.version).toBe(1);
    expect(timeline.entries.length).toBeGreaterThan(10);
  });

  it('has the eras of the story, in order', () => {
    const ids = timeline.eras.map((e) => e.id);
    for (const id of ['flat-2d', 'isometric', 'iso-3d', 'interactions', 'ariadne', 'classic']) expect(ids).toContain(id);
    expect(timeline.eras.find((e) => e.id === 'classic')?.track).toBe('side');
  });

  it('every era has at least one milestone, and every picture is a small file in docs/story/shots', () => {
    for (const era of timeline.eras) expect(timeline.entries.some((e) => e.era === era.id && e.kind === 'milestone'), era.id).toBe(true);
    for (const entry of timeline.entries)
      for (const p of entry.pictures) {
        const file = join(STORY_DIR, p.src);
        expect(existsSync(file), p.src).toBe(true);
        expect(statSync(file).size, p.src).toBeLessThanOrEqual(256 * 1024);
      }
  });

  it('rejects an unknown era, entries out of order, a milestone with no PR or commit, and a missing cover', () => {
    const base = tiny();
    expect(() => parseTimeline({ ...base, entries: [{ ...base.entries[0], era: 'nope' }] })).toThrow(/unknown era/);
    expect(() =>
      parseTimeline({ ...base, entries: [{ ...base.entries[0], id: 'b', date: '2026-12-05' }, base.entries[0]] }),
    ).toThrow(/date order/);
    expect(() => parseTimeline({ ...base, entries: [{ ...base.entries[0], prs: [] }] })).toThrow(/at least one PR or commit/);
    expect(() => parseTimeline({ ...base, eras: [{ ...base.eras[0], cover: 'shots/x/y.jpg' }, ...base.eras.slice(1)] })).toThrow(/cover/);
    expect(() => parseTimeline({ ...base, eras: [...base.eras].reverse() })).toThrow(/in order/);
    expect(() => parseTimeline({ ...base, entries: [{ ...base.entries[0], date: '12/18/2026' }] })).toThrow();
  });

  it('adds an entry in date order, replaces one with the same id, and dates a day to its main era', () => {
    const base = tiny();
    const added = addEntry(base, { id: 'b', date: '2026-11-28', era: 'one', kind: 'capture', title: 'B', what: 'shots' }, '2026-12-19');
    expect(added.entries.map((e) => e.id)).toEqual(['b', 'a']);
    expect(added.updated).toBe('2026-12-19');
    const again = addEntry(added, { id: 'b', date: '2026-11-28', era: 'one', kind: 'capture', title: 'B2', what: 'shots' });
    expect(again.entries.filter((e) => e.id === 'b')).toHaveLength(1);
    expect(eraForDate(base, '2026-12-01')).toBe('one');
    expect(eraForDate(base, '2026-12-10')).toBe('two');
  });
});

describe('spend aggregator', () => {
  const commits = [
    { day: '2026-12-01', author: 'Someone', coAuthors: ['Claude Opus 5.5 <noreply@anthropic.com>'], added: 10, removed: 2 },
    { day: '2026-12-01', author: 'Pantheon pantheon-build-gemini (PANT-1)', coAuthors: ['multica-agent <x@y>'], added: 5, removed: 0 },
    { day: '2026-12-02', author: 'Someone', coAuthors: [], added: 1, removed: 1 },
    { day: '2026-12-02', author: 'Someone (hive)', coAuthors: ['Claude Fable 5.2 <noreply@anthropic.com>'], added: 3, removed: 3 },
  ];
  const usage = [
    { day: '2026-12-01', model: 'claude-opus-5-5', input: 1_000_000, output: 1_000_000, cacheRead: 1_000_000, cacheWrite5m: 1_000_000, cacheWrite1h: 0 },
    { day: '2026-12-02', model: 'claude-mystery-1', input: 10, output: 10, cacheRead: 0 },
  ];
  const spend = buildSpend({
    commits,
    prs: [
      { mergedAt: '2026-12-01T23:00:00Z', headRefName: 'pant-1-thing' },
      { mergedAt: '2026-12-02T01:00:00Z', headRefName: 'fix/thing' },
    ],
    usage,
    deployments: [
      { day: '2026-12-02', target: 'production', state: 'ready' },
      { day: '2026-12-02', target: 'preview', state: 'error' },
    ],
    images: [{ day: '2026-12-01', model: 'gemini-3-pro-image' }],
    generated: '2026-12-18',
  });

  it('adds up a small fixture per day', () => {
    expect(spend.days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-02']);
    const [d1, d2] = spend.days;
    expect(d1).toMatchObject({ commits: 2, linesAdded: 15, linesRemoved: 2, mergedPrs: 1, imageGenerations: 1, replies: 1 });
    expect(d1.makers).toEqual({ 'claude:claude-opus-5.5': 1, 'multica:google-gemini': 1 });
    expect(d2.makers).toEqual({ person: 1, 'claude:claude-fable-5.2': 1, hive: 1 });
    expect(d2.deployments).toEqual({ total: 2, production: 1, preview: 1, error: 1 });
    expect(spend.totals).toMatchObject({ commits: 4, mergedPrs: 2, deployments: 2, productionDeployments: 1, imageGenerations: 1 });
    expect(spend.totals.prBranches).toEqual({ multica: 1, other: 1 });
  });

  it('prices tokens only from the table, as an estimate', () => {
    // Opus 5.5: $4 in, $20 out, $0.20 cache read, $5 cache write (5 min), per million.
    expect(spend.days[0].usdEstimate).toBe(29.2);
    expect(spend.totals.usdEstimate).toBe(29.2);
    expect(spend.prices.unpricedModels).toEqual(['claude-mystery-1']);
    expect(priceUsage('claude-opus-5-5-20261101', { input: 1_000_000 })).toBe(4);
    expect(priceUsage('claude-opus-5-5', { output: 1_000_000, fast: true })).toBe(40);
    expect(priceUsage('claude-haiku-5-5', { input: 200_000 })).toBeCloseTo(0.1);
    expect(spend.notes.join(' ')).toMatch(/estimate/);
  });

  it('writes one CSV row per day', () => {
    const csv = toCsv(spend).trim().split('\n');
    expect(csv).toHaveLength(3);
    expect(csv[0].split(',')[0]).toBe('date');
    expect(csv[1]).toMatch(/^2026-12-01,2,15,2,1,0,0,1,1,/);
  });

  it('keeps only numbers from transcripts, and counts a reply written over several lines once', () => {
    const line = (id: string, text: string) =>
      JSON.stringify({
        type: 'assistant',
        requestId: `req-${id}`,
        timestamp: '2026-12-03T10:00:00Z',
        message: { id, model: 'claude-opus-5-5', content: [{ type: 'text', text }], usage: { input_tokens: 3, output_tokens: 4, cache_read_input_tokens: 5, cache_creation_input_tokens: 6, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 6 } } },
      });
    const records = usageFromLines([line('m1', 'secret words'), line('m1', 'more secret words'), line('m2', 'x'), '{"type":"user","message":{"content":"hi"}}', 'not json "usage"']);
    expect(records).toHaveLength(2);
    expect(records[0]).toEqual({ day: '2026-12-03', model: 'claude-opus-5-5', input: 3, output: 4, cacheRead: 5, cacheWrite5m: 0, cacheWrite1h: 6, fast: false });
    expect(JSON.stringify(records)).not.toMatch(/secret/);
  });

  it('reads who made a commit and a branch', () => {
    expect(classifyCommit({ author: 'Pantheon heimdall-dev-codex (PANT-9)', coAuthors: [] })).toEqual(['multica:openai-codex']);
    expect(classifyCommit({ author: 'Pantheon minerva-dev (PANT-9)', coAuthors: ['multica-agent <a@b>'] })).toEqual(['multica:default']);
    expect(classifyCommit({ author: 'T3 Code', coAuthors: [] })).toEqual(['t3-code']);
    expect(classifyCommit({ author: 'A Person', coAuthors: ['Another Person <p@q>'] })).toEqual(['other-coauthor']);
    expect(classifyBranch('agent/pantheon-build-gemini/pant-2434-x')).toBe('multica');
    expect(classifyBranch('t3/abc')).toBe('t3-code');
    expect(classifyBranch('dev')).toBe('release');
  });

  it('parses git log output with trailers and numstat, leaving out lockfiles and binaries', () => {
    const RS = '\x1e';
    const US = '\x1f';
    const GS = '\x1d';
    const text = `${RS}abc${US}1764979200${US}Someone${US}Claude Opus 5.5 <n@a>${GS}multica-agent <m@a>\n\n3\t1\tsrc/a.ts\n100\t0\tpackage-lock.json\n-\t-\tpic.png\n`;
    expect(parseGitLog(text)).toEqual([
      { sha: 'abc', day: '2025-12-06', author: 'Someone', coAuthors: ['Claude Opus 5.5 <n@a>', 'multica-agent <m@a>'], added: 3, removed: 1 },
    ]);
  });

  it('dates Vercel list rows between page cursors and never keeps the hint line', () => {
    const now = Date.parse('2026-12-18T20:00:00Z');
    const next = now - 36 * 3600_000; // 2026-12-17T08:00Z: when the last row of page 1 was made
    const page1 = parseVercelLs(
      [
        '  2h      https://a-x.vercel.app     ● Ready     Preview         31s          someone',
        '  1d      https://b-x.vercel.app     ● Error     Production      20s          someone',
        `> To display the next page, run \`vercel ls --token SECRETVALUE --next ${next}\``,
      ].join('\n'),
    );
    expect(page1.rows).toHaveLength(2);
    expect(page1.next).toBe(next);
    expect(JSON.stringify(page1)).not.toMatch(/SECRET/);
    const page2 = parseVercelLs('  3d      https://c-x.vercel.app     ● Ready     Preview         31s          someone\n');
    const dated = datePages([page1, page2], now);
    expect(dated.map((d) => d.day)).toEqual(['2026-12-18', '2026-12-17', '2026-12-15']);
    expect(dated[1]).toMatchObject({ state: 'error', target: 'production' });
  });

  it('dates image provenance from the manifest, sheets and git', () => {
    expect(normDay('20261216T204855Z')).toBe('2026-12-16');
    expect(normDay('nope')).toBe('');
    const images = imagesFromProvenance({
      manifest: {
        files: {
          'a.jpg': { model: 'gemini-3-pro-image', made: '2026-12-03' },
          'b.jpg': { model: 'gemini-3-pro-image' },
          'c.jpg': { provider: 'pillow', model: 'Pillow (original, no image model)' },
        },
      },
      metas: [{ model: 'nano', file: 'art/x.meta.json' }],
      addedOn: { 'public/assets/lantern/b.jpg': '2026-12-04', 'art/x.meta.json': '2026-12-16' },
    });
    expect(images).toEqual([
      { day: '2026-12-03', model: 'gemini-3-pro-image' },
      { day: '2026-12-04', model: 'gemini-3-pro-image' },
      { day: '2026-12-16', model: 'nano' },
    ]);
  });
});

describe('the story stays public-safe and out of the app', () => {
  it('has no email addresses, home paths, tokens or preview hosts in the story files', () => {
    for (const name of ['timeline.json', 'spend.json', 'spend.csv', 'index.html', 'README.md']) {
      const text = read(name);
      expect(text, name).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
      expect(text, name).not.toMatch(/\/home\/|\/Users\//);
      expect(text, name).not.toMatch(/--token|x-vercel-protection-bypass:|bypass=/i);
      expect(text, name).not.toMatch(/-git-dev-|mathew-dostals-projects/);
      expect(text, name).not.toMatch(/Mathew|Dostal\b/);
    }
  });

  it('the story page makes no outside requests', () => {
    const html = read('index.html');
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/@import|url\(\s*['"]?https?:/i);
    expect(html).not.toMatch(/<img[^>]+src=["']https?:/i);
    expect(html).not.toMatch(/fetch\(\s*['"`]https?:/i);
  });

  it('lives outside the folder the app build copies (public/)', () => {
    expect(STORY_DIR).not.toMatch(/[\\/]public[\\/]/);
    expect(readFileSync(join(STORY_DIR, '..', '..', 'vite.config.ts'), 'utf8')).not.toMatch(/publicDir/);
  });
});
