#!/usr/bin/env node
/*
 * Rebuild a past commit and capture it with the story shot list, so an era with no screenshots
 * from the time still gets pictures.
 *
 *   npm run story:then -- <commit> --label <era-name> [--era <era-id>] [--port 4398] [--query "?look=lantern"]
 *        [--slow 2] [--title <text>] [--what <text>] [--install link|ci] [--only 01-first-load,02-home] [--keep] [--dry-run]
 *
 * 1. Checks the commit out into a temporary worktree under the story scratch folder
 *    ($STORY_SCRATCH, default /pantheon/scratch/kids-learning-app/story/worktrees/<sha>).
 * 2. Installs: by default it links this checkout's node_modules (no download; the app's
 *    dependencies have barely moved). If the build then fails, or with --install ci, it runs
 *    `npm ci` with the npm cache and temp files kept in the scratch folder.
 * 3. Builds with `npm run build`, falling back to a bare `vite build`.
 * 4. Serves dist/ with `vite preview` on 127.0.0.1:<port>, runs the shot list (first load and home
 *    at least; later screens where that build has them), and stops the server.
 * 5. Adds a `rebuild` entry dated on the commit's day to docs/story/timeline.json, with the pictures
 *    in docs/story/shots/<commit-day>-<label>/. If the commit does not build, the entry says so and
 *    has no pictures, so the era falls back to archive images.
 * 6. Removes the worktree (unless --keep).
 *
 * Run one at a time: it builds a whole old copy of the app.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { writePage } from './page.mjs';
import { addEntry, captureToStory, DEFAULT_SCRATCH, eraForDate, isoDay, parseArgs, readTimeline, REPO_ROOT, slug, writeTimeline } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const commit = args._[0];
if (!commit || !args.label || args.label === true) {
  console.error('usage: npm run story:then -- <commit> --label <era-name> [--era <id>] [--port 4398] [--install link|ci] [--keep]');
  process.exit(2);
}
const port = Number(args.port ?? 4398);
const query = typeof args.query === 'string' ? args.query : '?look=lantern';
const slow = Number(args.slow ?? 2) || 2;
const only = typeof args.only === 'string' ? args.only.split(',') : null;

const git = (...a) => {
  const r = spawnSync('git', a, { cwd: REPO_ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr.trim()}`);
  return r.stdout.trim();
};
const sha = git('rev-parse', '--verify', `${commit}^{commit}`);
const short = sha.slice(0, 8);
const day = git('show', '-s', '--format=%cs', sha);
const subject = git('show', '-s', '--format=%s', sha);

const scratch = DEFAULT_SCRATCH;
const tree = join(scratch, 'worktrees', short);
const logs = join(scratch, 'logs');
mkdirSync(logs, { recursive: true });
const env = {
  ...process.env,
  TMPDIR: process.env.TMPDIR ?? join(scratch, 'tmp'),
  npm_config_cache: join(scratch, 'npm-cache'),
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
  CI: '1',
  BUILD_ID: short,
};
mkdirSync(env.TMPDIR, { recursive: true });

/** Run a command in the worktree with its output in a log file; true when it worked. */
function run(name, cmd, cmdArgs) {
  const logFile = join(logs, `${short}-${name}.log`);
  const fd = openSync(logFile, 'w');
  console.log(`  ${name}: ${cmd} ${cmdArgs.join(' ')} (log: ${logFile})`);
  const r = spawnSync(cmd, cmdArgs, { cwd: tree, env, stdio: ['ignore', fd, fd], timeout: 45 * 60_000 });
  return r.status === 0;
}

function build() {
  return run('build', 'npm', ['run', 'build']) || run('vite-build', 'node', ['node_modules/vite/bin/vite.js', 'build']);
}

async function waitForServer(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

console.log(`then-and-now: ${short} (${day}) "${subject}"`);
if (existsSync(tree)) git('worktree', 'remove', '--force', tree);
git('worktree', 'add', '--detach', tree, sha);

let server;
let entry;
const timeline = readTimeline();
const era = typeof args.era === 'string' ? args.era : eraForDate(timeline, day);
const label = String(args.label);
try {
  let built = false;
  let how = '';
  if (args.install !== 'ci' && existsSync(join(REPO_ROOT, 'node_modules'))) {
    symlinkSync(join(REPO_ROOT, 'node_modules'), join(tree, 'node_modules'), 'dir');
    built = build();
    how = 'with the current node_modules';
    if (!built) rmSync(join(tree, 'node_modules'));
  }
  let installed = true;
  if (!built) {
    installed = run('install', 'npm', existsSync(join(tree, 'package-lock.json')) ? ['ci', '--no-audit', '--no-fund'] : ['install', '--no-audit', '--no-fund']);
    built = installed && build();
    how = 'with its own npm ci';
  }
  if (!built) {
    entry = {
      id: `rebuild-${day}-${slug(label)}`,
      date: day,
      era,
      kind: 'rebuild',
      title: typeof args.title === 'string' ? args.title : `Rebuild of ${short}: did not build`,
      what: typeof args.what === 'string' ? args.what : subject,
      prs: [],
      commits: [short],
      pictures: [],
      target: 'local',
      note: `Commit ${short} did not ${installed ? 'build' : 'install'} on ${isoDay(new Date())}, so this era uses archive images.`,
    };
  } else {
    const logFd = openSync(join(logs, `${short}-preview.log`), 'w');
    server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
      cwd: tree,
      env,
      detached: true,
      stdio: ['ignore', logFd, logFd],
    });
    const base = `http://127.0.0.1:${port}/`;
    if (!(await waitForServer(base, 60_000))) throw new Error(`the preview server did not answer on ${base}`);
    ({ entry } = await captureToStory({
      url: `${base}${query}`,
      label,
      date: day,
      kind: 'rebuild',
      era,
      title: typeof args.title === 'string' ? args.title : `Rebuilt: ${label}`,
      what: typeof args.what === 'string' ? args.what : subject,
      commits: [short],
      source: 'rebuilt',
      slow,
      only,
    }));
    entry.note = [`Built from ${short} ${how} and captured on ${isoDay(new Date())}, not at the time.`, entry.note].filter(Boolean).join(' ');
  }
} finally {
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
  if (!args.keep) {
    try {
      git('worktree', 'remove', '--force', tree);
    } catch (err) {
      console.error(`could not remove the worktree ${tree}: ${err.message}`);
    }
  }
}

if (args['dry-run']) console.log(JSON.stringify(entry, null, 2));
else if (entry) {
  writeTimeline(addEntry(readTimeline(), entry));
  writePage();
  console.log(`added ${entry.id} to docs/story/timeline.json (${entry.pictures.length} pictures)`);
}
