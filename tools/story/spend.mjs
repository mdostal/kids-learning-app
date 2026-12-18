#!/usr/bin/env node
/*
 * Compute spend for the build story: docs/story/spend.json and docs/story/spend.csv, one row per day (UTC).
 *
 *   npm run story:spend [-- --transcripts <dir>] [--ref origin/dev,origin/main] [--no-prs] [--no-vercel]
 *                         [--project kids-learning-app] [--out docs/story]
 *
 * Per day:
 *   - commits and lines added and removed (non-merge commits reachable from origin/dev and
 *     origin/main; lockfiles and binary files not counted), and merged PRs (gh, if logged in)
 *   - who made them: Co-Authored-By trailers (Claude models, multica-agent), agent author names
 *     ("Pantheon <agent> (PANT-…)", read for its provider: codex, gemini, grok, kimi, qwen, glm, claude),
 *     the hive and T3 Code author names, and PR branch names (pant-* and agent/* = a Multica agent).
 *     People are counted as "person", never by name.
 *   - Claude Code tokens (input, output, cache read, cache write, per model), summed from the local
 *     Claude Code transcripts (~/.claude/projects) whose folder name or `cwd` mentions the project.
 *     Read only; only the numbers in each reply's `usage` are kept, never any message text.
 *   - Vercel deployments, through `npm run vercel -- ls` (scripts/vercel-safe.mjs). Its output is
 *     read for dates and states only and never printed: the CLI's next-page hint can carry a token.
 *     Without the CLI the counts from the last run are kept.
 *   - image generations recorded in the art provenance files (public/assets/lantern/manifest.json,
 *     art/**\/*.meta.json): shipped pictures with an image model, so a floor on what was generated
 *
 * Dollar figures are ESTIMATES at API list prices from PRICES below. Work done on a subscription
 * plan is not billed per token, so the dollars say what the same tokens would cost on the API, not
 * what was paid. Models not in the table get tokens only.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, createReadStream, existsSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { writePage } from './page.mjs';
import { isoDay, parseArgs, REPO_ROOT, STORY_DIR } from './schema.mjs';

/**
 * API list prices, USD per million tokens, from the "Model pricing" table of
 * https://platform.claude.com/docs/en/about-claude/pricing as read on 2026-12-18. Estimates only.
 * Cache writes have a 5-minute and a 1-hour price. Haiku 5.5 has a higher tier for prompts over
 * 100,000 tokens (cache reads and writes count toward it). Fast mode has its own input and output
 * price (`fast`); its cache prices are not listed, so the standard ones are used.
 */
export const PRICES = {
  checked: '2026-12-18',
  source: 'https://platform.claude.com/docs/en/about-claude/pricing',
  unit: 'USD per million tokens',
  models: {
    'claude-fable-5-2': { input: 8, write5m: 10, write1h: 16, read: 0.2, output: 40, fast: { input: 16, output: 80 } },
    'claude-fable-5-1': { input: 10, write5m: 12.5, write1h: 20, read: 0.25, output: 50 },
    'claude-fable-5': { input: 10, write5m: 12.5, write1h: 20, read: 1, output: 50 },
    'claude-opus-5-5': { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20, fast: { input: 8, output: 40 } },
    'claude-opus-5': { input: 5, write5m: 6.25, write1h: 10, read: 0.5, output: 25, fast: { input: 10, output: 50 } },
    'claude-opus-4-8': { input: 5, write5m: 6.25, write1h: 10, read: 0.5, output: 25 },
    'claude-opus-4-7': { input: 5, write5m: 6.25, write1h: 10, read: 0.5, output: 25 },
    'claude-opus-4-6': { input: 5, write5m: 6.25, write1h: 10, read: 0.5, output: 25 },
    'claude-opus-4-5': { input: 5, write5m: 6.25, write1h: 10, read: 0.5, output: 25 },
    'claude-sonnet-5-5': { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
    'claude-sonnet-5': { input: 2, write5m: 2.5, write1h: 4, read: 0.2, output: 10 },
    'claude-sonnet-4-6': { input: 3, write5m: 3.75, write1h: 6, read: 0.3, output: 15 },
    'claude-sonnet-4-5': { input: 3, write5m: 3.75, write1h: 6, read: 0.3, output: 15 },
    'claude-haiku-5-5': {
      input: 0.1,
      write5m: 0.125,
      write1h: 0.2,
      read: 0.01,
      output: 0.5,
      over100k: { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 },
    },
    'claude-haiku-4-5': { input: 1, write5m: 1.25, write1h: 2, read: 0.1, output: 5 },
  },
};

/** The price row for a model id as transcripts write it (a dated suffix like -20261101 or a [1m] tag is ignored). */
export function priceRow(model) {
  const base = String(model)
    .replace(/\[.*\]$/, '')
    .replace(/-\d{8}$/, '');
  return PRICES.models[base] ?? null;
}

/** Estimated USD for one reply's usage, or null when the model has no price. */
export function priceUsage(model, u) {
  let row = priceRow(model);
  if (!row) return null;
  const prompt = (u.input ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite5m ?? 0) + (u.cacheWrite1h ?? 0);
  if (row.over100k && prompt > 100_000) row = row.over100k;
  const inRate = u.fast && row.fast ? row.fast.input : row.input;
  const outRate = u.fast && row.fast ? row.fast.output : row.output;
  const cost =
    (u.input ?? 0) * inRate +
    (u.output ?? 0) * outRate +
    (u.cacheRead ?? 0) * row.read +
    (u.cacheWrite5m ?? 0) * row.write5m +
    (u.cacheWrite1h ?? 0) * row.write1h;
  return cost / 1_000_000;
}

/* ------------------------------------------------------------------ who made a commit */

const PROVIDERS = [
  [/codex/i, 'openai-codex'],
  [/gemini/i, 'google-gemini'],
  [/grok/i, 'xai-grok'],
  [/glm/i, 'zhipu-glm'],
  [/qwen/i, 'alibaba-qwen'],
  [/kimi/i, 'moonshot-kimi'],
  [/claude/i, 'anthropic-claude'],
];

/** A Claude model name from a trailer ("Claude Opus 5.5") as an id ("claude-opus-5.5"). */
function claudeId(name) {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * Who made a commit, as a sorted list of makers:
 *   claude:<model>      a Claude model named in a Co-Authored-By trailer
 *   multica:<provider>  a Multica/Pantheon agent ("Pantheon <agent> (PANT-…)" author, or a multica-agent trailer);
 *                       the provider is read from the agent's name, "default" when it does not say
 *   hive                the hive pipeline's commits ("… (hive)" author)
 *   t3-code             a T3 Code session
 *   other-coauthor      any other co-author
 *   person              a person with no agent named on the commit
 */
export function classifyCommit({ author, coAuthors = [] }) {
  const makers = new Set();
  for (const raw of coAuthors) {
    const name = raw.replace(/<[^>]*>/g, '').trim();
    if (/^claude\b/i.test(name)) makers.add(`claude:${claudeId(name)}`);
    else if (/multica/i.test(name)) makers.add('multica:default');
    else if (name) makers.add('other-coauthor');
  }
  const a = String(author ?? '');
  const agent = a.match(/^Pantheon\s+(\S+)/);
  if (agent) {
    const provider = PROVIDERS.find(([re]) => re.test(agent[1]))?.[1] ?? 'default';
    makers.delete('multica:default');
    makers.add(`multica:${provider}`);
  } else if (/^T3 Code$/i.test(a)) {
    makers.add('t3-code');
  } else if (/\(hive\)\s*$/i.test(a)) {
    makers.add('hive');
  }
  if (!makers.size) makers.add('person');
  return [...makers].sort();
}

/** Who a PR's branch says made it. */
export function classifyBranch(branch) {
  const b = String(branch ?? '');
  if (/^pant-\d+/i.test(b) || /\bpant-\d+/i.test(b.split('/')[0]) || /^agent\//.test(b)) return 'multica';
  if (/^t3\//.test(b)) return 't3-code';
  if (/^(codex|claude|cursor|copilot|vulcan)[/-]/i.test(b)) return b.split(/[/-]/)[0].toLowerCase();
  if (b === 'dev') return 'release';
  return 'other';
}

/* ------------------------------------------------------------------ git */

const RS = '\x1e';
const US = '\x1f';
const GS = '\x1d';
export const GIT_FORMAT = `${RS}%H${US}%at${US}%an${US}%(trailers:key=Co-Authored-By,valueonly,separator=${GS})`;
const SKIP_LINES = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/;
const NUMSTAT = /^(\d+|-)\t(\d+|-)\t(.+)$/;

/** Parse `git log --numstat --format=GIT_FORMAT` into commits (day in UTC). */
export function parseGitLog(text) {
  const commits = [];
  for (const block of text.split(RS)) {
    if (!block.trim()) continue;
    const [head, ...rest] = block.split('\n');
    const [sha, at, author, trailers = ''] = head.split(US);
    let added = 0;
    let removed = 0;
    for (const line of rest) {
      const m = line.match(NUMSTAT);
      if (!m || m[1] === '-' || SKIP_LINES.test(m[3])) continue;
      added += Number(m[1]);
      removed += Number(m[2]);
    }
    const coAuthors = trailers
      .split(GS)
      .map((s) => s.trim())
      .filter(Boolean);
    commits.push({ sha, day: isoDay(new Date(Number(at) * 1000)), author, coAuthors, added, removed });
  }
  return commits;
}

/* ------------------------------------------------------------------ transcripts */

/**
 * Token records from one transcript's lines (JSON lines). Only assistant replies with `usage` count;
 * a reply written over several lines (same message id and request id) is counted once.
 * Returns `{ day, model, input, output, cacheRead, cacheWrite5m, cacheWrite1h, fast }` records and nothing else.
 */
export function usageFromLines(lines, seen = new Set()) {
  const out = [];
  for (const line of lines) {
    if (!line.includes('"usage"')) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = rec?.message;
    const u = msg?.usage;
    if (rec?.type !== 'assistant' || !u || !msg.model || msg.model === '<synthetic>') continue;
    const key = `${msg.id ?? ''}:${rec.requestId ?? ''}`;
    if (key !== ':' && seen.has(key)) continue;
    seen.add(key);
    const ts = rec.timestamp ?? null;
    if (!ts) continue;
    const write = u.cache_creation_input_tokens ?? 0;
    const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const w5m = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : write;
    out.push({
      day: isoDay(new Date(ts)),
      model: String(msg.model),
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite5m: w5m,
      cacheWrite1h: w1h,
      fast: u.speed === 'fast',
    });
  }
  return out;
}

/** Does a transcript belong to this project? Its folder name, or a `cwd` in its first 64 KB. */
export function transcriptMatches(folderName, head, project = 'kids-learning-app') {
  if (folderName.includes(project)) return true;
  for (const m of head.matchAll(/"cwd":"([^"]*)"/g)) if (m[1].includes(project)) return true;
  return false;
}

function* walkJsonl(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) yield* walkJsonl(p);
    else if (ent.isFile() && ent.name.endsWith('.jsonl')) yield p;
  }
}

function readHead(path, bytes = 65536) {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(Math.min(bytes, statSync(path).size));
    readSync(fd, buf, 0, buf.length, 0);
    return buf.toString('utf8');
  } finally {
    closeSync(fd);
  }
}

async function scanTranscripts(root, project) {
  const records = [];
  const seen = new Set();
  let files = 0;
  for (const top of readdirSync(root, { withFileTypes: true })) {
    if (!top.isDirectory()) continue;
    for (const file of walkJsonl(join(root, top.name))) {
      if (!transcriptMatches(top.name, readHead(file), project)) continue;
      files++;
      const lines = [];
      const rl = createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity });
      for await (const line of rl) if (line.includes('"usage"')) lines.push(line);
      records.push(...usageFromLines(lines, seen));
    }
  }
  return { records, files };
}

/* ------------------------------------------------------------------ Vercel */

const AGE = /^(\d+)(s|m|h|d|w|mo|y)$/;
const AGE_MS = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5, mo: 2592e6, y: 31536e6 };

/**
 * One page of `vercel ls` output (stdout and stderr together) as rows `{ ageMs, state, target }`,
 * plus the next-page cursor (a time in ms). Nothing else is kept: the CLI's hint line can carry a token.
 */
export function parseVercelLs(text) {
  const rows = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d+(?:s|m|h|d|w|mo|y))\s+https:\/\/\S+\s+●?\s*(\w+)\s+(Production|Preview)\b/);
    if (!m) continue;
    const [, age, state, target] = m;
    const a = age.match(AGE);
    rows.push({ ageMs: Number(a[1]) * AGE_MS[a[2]], state: state.toLowerCase(), target: target.toLowerCase() });
  }
  const next = text.match(/--next (\d{10,})/);
  return { rows, next: next ? Number(next[1]) : null };
}

/**
 * Dates for listed deployments. Rows come newest first; each page's cursor is the creation time
 * of its last row. A row's time is now minus its age, kept between the page's bounds, so most
 * rows land on the right day even though the CLI shows ages like "3d".
 */
export function datePages(pages, now) {
  const out = [];
  let upper = now;
  for (const { rows, next } of pages) {
    const lower = next ?? 0;
    rows.forEach((r, i) => {
      let t = now - r.ageMs;
      if (i === rows.length - 1 && next) t = next;
      t = Math.min(upper, Math.max(lower, t));
      out.push({ day: isoDay(new Date(t)), state: r.state, target: r.target });
    });
    if (next) upper = next;
  }
  return out;
}

function collectDeployments(maxPages = 200) {
  const pages = [];
  let next = null;
  const now = Date.now();
  for (let i = 0; i < maxPages; i++) {
    const r = spawnSync('node', ['scripts/vercel-safe.mjs', 'ls', ...(next ? ['--next', String(next)] : [])], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024 * 16,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
    });
    if (r.status !== 0) {
      if (!pages.length) throw new Error('the Vercel CLI did not list deployments (logged in?)');
      break;
    }
    const page = parseVercelLs(`${r.stdout}\n${r.stderr}`);
    pages.push(page);
    if (!page.next || !page.rows.length || page.next === next) break;
    next = page.next;
  }
  return datePages(pages, now);
}

/* ------------------------------------------------------------------ images */

/** A day as YYYY-MM-DD from "2026-12-16", "2026-12-16T…" or "20261216T204855Z"; '' when it is not a date. */
export function normDay(value) {
  const m = String(value ?? '').match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

/** Image records `{ day, model }` from the lantern manifest and `.meta.json` sheets; `addedOn` dates undated files. */
export function imagesFromProvenance({ manifest, metas = [], addedOn = {} }) {
  const out = [];
  const noModel = /^(none|copy|pillow)/i;
  for (const [file, f] of Object.entries(manifest?.files ?? {})) {
    const model = f.model ?? null;
    if (!model || noModel.test(String(f.provider ?? '')) || /no image model|^none$/i.test(model)) continue;
    const day = normDay(f.made ?? f.date ?? addedOn[`public/assets/lantern/${file}`]);
    if (day) out.push({ day, model: String(model) });
  }
  for (const m of metas) {
    const day = normDay(m.date ?? m.made ?? (m.file ? addedOn[m.file] : ''));
    if (m.model && day) out.push({ day, model: String(m.model) });
  }
  return out;
}

/* ------------------------------------------------------------------ the per-day table */

function emptyDay(date) {
  return {
    date,
    commits: 0,
    linesAdded: 0,
    linesRemoved: 0,
    mergedPrs: 0,
    makers: {},
    prBranches: {},
    tokens: {},
    tokenTotals: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    replies: 0,
    usdEstimate: 0,
    deployments: { total: 0, production: 0, preview: 0, error: 0 },
    imageGenerations: 0,
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Build spend.json's content from already-collected inputs. Pure; tested on a fixture. */
export function buildSpend({ commits = [], prs = [], usage = [], deployments = [], images = [], sources = {}, generated = isoDay(new Date()) }) {
  const days = new Map();
  const day = (d) => {
    if (!days.has(d)) days.set(d, emptyDay(d));
    return days.get(d);
  };
  for (const c of commits) {
    const d = day(c.day);
    d.commits++;
    d.linesAdded += c.added;
    d.linesRemoved += c.removed;
    for (const m of classifyCommit(c)) d.makers[m] = (d.makers[m] ?? 0) + 1;
  }
  for (const p of prs) {
    const d = day(isoDay(new Date(p.mergedAt)));
    d.mergedPrs++;
    const who = classifyBranch(p.headRefName ?? '');
    d.prBranches[who] = (d.prBranches[who] ?? 0) + 1;
  }
  const unpriced = new Set();
  let fastReplies = 0;
  for (const u of usage) {
    const d = day(u.day);
    const t = (d.tokens[u.model] ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, replies: 0 });
    const write = (u.cacheWrite5m ?? 0) + (u.cacheWrite1h ?? 0);
    t.input += u.input;
    t.output += u.output;
    t.cacheRead += u.cacheRead;
    t.cacheWrite += write;
    t.replies++;
    d.replies++;
    d.tokenTotals.input += u.input;
    d.tokenTotals.output += u.output;
    d.tokenTotals.cacheRead += u.cacheRead;
    d.tokenTotals.cacheWrite += write;
    if (u.fast) fastReplies++;
    const usd = priceUsage(u.model, u);
    if (usd === null) unpriced.add(u.model);
    else d.usdEstimate += usd;
  }
  for (const dep of deployments) {
    const d = day(dep.day).deployments;
    d.total++;
    if (dep.target === 'production') d.production++;
    else d.preview++;
    if (dep.state === 'error') d.error++;
  }
  for (const img of images) day(img.day).imageGenerations++;

  const list = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const d of list) d.usdEstimate = round2(d.usdEstimate);
  const sum = (f) => list.reduce((n, d) => n + f(d), 0);
  const byModel = {};
  for (const d of list)
    for (const [m, t] of Object.entries(d.tokens)) {
      const b = (byModel[m] ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, replies: 0 });
      for (const k of Object.keys(b)) b[k] += t[k];
    }
  const tally = (pick) => {
    const out = {};
    for (const d of list) for (const [k, n] of Object.entries(pick(d))) out[k] = (out[k] ?? 0) + n;
    return out;
  };
  const imageModels = {};
  for (const i of images) imageModels[i.model] = (imageModels[i.model] ?? 0) + 1;
  return {
    version: 1,
    generated,
    notes: [
      'Days are UTC.',
      'Dollar figures are estimates at API list prices (see prices). Work on a subscription plan is not billed per token, so they say what the same tokens would cost on the API, not what was paid.',
      'Tokens are Claude Code replies only, from transcripts on the build machine. Multica agents on other providers, T3 Code sessions on other providers and the image tools are counted as commits and pictures, not tokens.',
      'A commit can have more than one maker (an agent author with a Claude co-author), so makers add up to more than commits.',
      'Lines leave out lockfiles and binary files; merge commits are not counted as commits.',
      'Deployment days come from the Vercel CLI list, whose ages are rounded; a few deployments near midnight may sit on the next day.',
      'Image generations are shipped pictures with a recorded image model: a floor, not every attempt.',
    ],
    sources,
    prices: { ...PRICES, unpricedModels: [...unpriced].sort() },
    totals: {
      days: list.length,
      from: list[0]?.date ?? null,
      to: list.at(-1)?.date ?? null,
      commits: sum((d) => d.commits),
      linesAdded: sum((d) => d.linesAdded),
      linesRemoved: sum((d) => d.linesRemoved),
      mergedPrs: sum((d) => d.mergedPrs),
      deployments: sum((d) => d.deployments.total),
      productionDeployments: sum((d) => d.deployments.production),
      imageGenerations: sum((d) => d.imageGenerations),
      replies: sum((d) => d.replies),
      fastReplies,
      tokens: {
        input: sum((d) => d.tokenTotals.input),
        output: sum((d) => d.tokenTotals.output),
        cacheRead: sum((d) => d.tokenTotals.cacheRead),
        cacheWrite: sum((d) => d.tokenTotals.cacheWrite),
      },
      tokensByModel: byModel,
      usdEstimate: round2(sum((d) => d.usdEstimate)),
      makers: tally((d) => d.makers),
      prBranches: tally((d) => d.prBranches),
      imageModels,
    },
    days: list,
  };
}

/** One CSV row per day. */
export function toCsv(spend) {
  const head = [
    'date',
    'commits',
    'lines_added',
    'lines_removed',
    'merged_prs',
    'deployments',
    'production_deployments',
    'image_generations',
    'claude_replies',
    'tokens_input',
    'tokens_output',
    'tokens_cache_read',
    'tokens_cache_write',
    'usd_estimate',
    'makers',
  ];
  const rows = spend.days.map((d) =>
    [
      d.date,
      d.commits,
      d.linesAdded,
      d.linesRemoved,
      d.mergedPrs,
      d.deployments.total,
      d.deployments.production,
      d.imageGenerations,
      d.replies,
      d.tokenTotals.input,
      d.tokenTotals.output,
      d.tokenTotals.cacheRead,
      d.tokenTotals.cacheWrite,
      d.usdEstimate.toFixed(2),
      `"${Object.entries(d.makers)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => `${k}=${v}`)
        .join(' ')}"`,
    ].join(','),
  );
  return `${head.join(',')}\n${rows.join('\n')}\n`;
}

/* ------------------------------------------------------------------ collecting (the CLI) */

function run(cmd, cmdArgs) {
  const r = spawnSync(cmd, cmdArgs, { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 1024 * 1024 * 512 });
  return r.status === 0 ? r.stdout : null;
}

function collectGit(refs) {
  const have = refs.filter((r) => run('git', ['rev-parse', '--verify', '--quiet', r]) !== null);
  const use = have.length ? have : ['HEAD'];
  const out = run('git', ['log', ...use, '--no-merges', '--numstat', `--format=${GIT_FORMAT}`]);
  return { commits: out ? parseGitLog(out) : [], refs: use };
}

function collectPrs(repo) {
  const out = run('gh', ['pr', 'list', '--repo', repo, '--state', 'merged', '--limit', '2000', '--json', 'number,mergedAt,headRefName']);
  return out ? JSON.parse(out) : null;
}

function collectImages() {
  const manifestPath = join(REPO_ROOT, 'public/assets/lantern/manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  const addedOn = {};
  const log = run('git', ['log', '--diff-filter=A', '--name-only', '--format=@%as', '--', 'public/assets/lantern', 'art']) ?? '';
  let d = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) d = line.slice(1);
    else if (line && !(line in addedOn)) addedOn[line] = d;
  }
  const metaFiles = (run('git', ['ls-files', '*.meta.json']) ?? '').split('\n').filter(Boolean);
  const metas = metaFiles.map((f) => ({ ...JSON.parse(readFileSync(join(REPO_ROOT, f), 'utf8')), file: f }));
  return imagesFromProvenance({ manifest, metas, addedOn });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = typeof args.out === 'string' ? args.out : STORY_DIR;
  const project = typeof args.project === 'string' ? args.project : 'kids-learning-app';
  const sources = {};

  const refs = typeof args.ref === 'string' ? args.ref.split(',') : ['origin/dev', 'origin/main'];
  const { commits, refs: used } = collectGit(refs);
  sources.git = `non-merge commits on ${used.join(' + ')}`;
  console.log(`git: ${commits.length} commits`);

  let prs = [];
  if (!args['no-prs']) {
    prs = collectPrs(typeof args.repo === 'string' ? args.repo : 'mdostal/kids-learning-app') ?? [];
    sources.prs = prs.length ? 'gh pr list --state merged' : 'not available (gh not logged in)';
    console.log(`prs: ${prs.length} merged`);
  }

  const root = typeof args.transcripts === 'string' ? args.transcripts : (process.env.CLAUDE_PROJECTS_DIR ?? join(homedir(), '.claude', 'projects'));
  let usage = [];
  if (existsSync(root)) {
    const r = await scanTranscripts(root, project);
    usage = r.records;
    sources.tokens = `${r.files} Claude Code transcript files on the build machine (numbers only)`;
    console.log(`tokens: ${usage.length} replies from ${r.files} transcripts`);
  } else sources.tokens = 'no transcripts found';

  let deployments = [];
  if (!args['no-vercel']) {
    try {
      deployments = collectDeployments();
      sources.deployments = `Vercel CLI list of project ${project}, as of ${isoDay(new Date())}`;
      console.log(`vercel: ${deployments.length} deployments`);
    } catch (err) {
      sources.deployments = `not available (${err.message})`;
      console.log(`vercel: ${sources.deployments}`);
    }
  }
  if (!deployments.length) {
    // Keep the last known deployment counts rather than wiping them when the CLI is not at hand.
    const prev = join(outDir, 'spend.json');
    if (existsSync(prev)) {
      const old = JSON.parse(readFileSync(prev, 'utf8'));
      for (const d of old.days ?? []) {
        const dep = d.deployments ?? {};
        for (let i = 0; i < (dep.production ?? 0); i++) deployments.push({ day: d.date, target: 'production', state: 'ready' });
        for (let i = 0; i < (dep.preview ?? 0); i++) deployments.push({ day: d.date, target: 'preview', state: i < (dep.error ?? 0) ? 'error' : 'ready' });
      }
      if (deployments.length) sources.deployments = `${String(old.sources?.deployments ?? 'Vercel').replace(/ \(kept from the last run\)$/, '')} (kept from the last run)`;
    }
    sources.deployments ??= 'not available';
  }

  const images = collectImages();
  sources.images = 'public/assets/lantern/manifest.json and art/**/*.meta.json';
  console.log(`images: ${images.length}`);

  const spend = buildSpend({ commits, prs, usage, deployments, images, sources });
  writeFileSync(join(outDir, 'spend.json'), `${JSON.stringify(spend, null, 2)}\n`);
  writeFileSync(join(outDir, 'spend.csv'), toCsv(spend));
  if (existsSync(join(outDir, 'timeline.json'))) writePage(outDir);
  const t = spend.totals;
  const tokens = t.tokens.input + t.tokens.output + t.tokens.cacheRead + t.tokens.cacheWrite;
  console.log(
    `wrote spend.json and spend.csv: ${t.days} days, ${t.commits} commits, ${t.mergedPrs} PRs, ${t.deployments} deployments, ${tokens.toLocaleString('en-US')} tokens, ~$${t.usdEstimate} (estimate)`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
