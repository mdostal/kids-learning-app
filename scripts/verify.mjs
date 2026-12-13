#!/usr/bin/env node
/*
 * The three verification tiers (PANT-2040, docs/plan/playtest.md, docs/dev.md "Verifying").
 * Founder rule (2026-12-05): keep quality guarded at PR, release and weekly, and verify the app on
 * deploy, don't just claim it is done.
 *
 *   npm run verify:pr      lint, types, unit tests (art, tile and canvas-texture rules included), the
 *                          browser specs this branch touched (Canvas and WebGL), then the deploy check
 *                          on this branch's Vercel preview
 *   npm run verify:epic    lint, types, unit tests, the full Canvas and WebGL browser suites, then the
 *                          deploy check on dev's preview and on production
 *   npm run verify:weekly  the full tile audit, every SimMan walk (each game's opening screen judged,
 *                          every sign named) on production, and a timing run (deploy check x3)
 *
 * Every step runs even when an earlier one failed, so one run shows everything that is wrong; the
 * tier exits 1 when any step failed. A step that cannot run yet (its tool is not built) is listed as
 * SKIPPED with the reason, never as passed.
 *
 * Options: --no-deploy (skip the deploy checks, e.g. before the branch is pushed; reported as
 * skipped), --base <ref> (what "touched" is measured against; default origin/dev).
 * SimMan output for the weekly tier goes to $DEPLOY_CHECK_OUT/../simman/<date> (default
 * /pantheon/scratch/kids-learning-app/simman/<date>).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROD = 'https://kids-learning-app-jade.vercel.app';
const SIMMAN = 'simman@0.2.0';

const tier = process.argv[2];
const opts = process.argv.slice(3);
const noDeploy = opts.includes('--no-deploy');
const base = opts.includes('--base') ? opts[opts.indexOf('--base') + 1] : 'origin/dev';

/** @type {{ name: string, status: 'pass' | 'fail' | 'skip', detail?: string, ms?: number }[]} */
const results = [];

function run(name, cmd, args, extra = {}) {
  console.log(`\n=== ${name}: ${cmd} ${args.join(' ')}`);
  const t = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: extra.stdout ? ['inherit', 'pipe', 'inherit'] : 'inherit', env: { ...process.env, ...extra.env } });
  if (extra.stdout) writeFileSync(extra.stdout, r.stdout ?? '');
  const ok = r.status === 0;
  results.push({ name, status: ok ? 'pass' : 'fail', detail: ok ? undefined : `exit ${r.status ?? r.signal}`, ms: Date.now() - t });
  return ok;
}

function skip(name, detail) {
  console.log(`\n=== ${name}: SKIPPED (${detail})`);
  results.push({ name, status: 'skip', detail });
}

/** Browser specs (tests/e2e/*.spec.ts) added or changed on this branch since it left `base`. */
export function touchedSpecs(ref = base) {
  let files;
  try {
    execFileSync('git', ['fetch', '-q', 'origin'], { cwd: ROOT, stdio: 'ignore' });
    const mb = execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    files = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', mb], { cwd: ROOT, encoding: 'utf8' }).split('\n');
  } catch {
    return null;
  }
  return files.filter((f) => /^tests\/e2e\/.+\.spec\.ts$/.test(f) && existsSync(join(ROOT, f)));
}

function deploy(target, extra = []) {
  if (noDeploy) return skip(`deploy check (${target})`, '--no-deploy');
  run(`deploy check (${target})`, 'node', ['scripts/deploy-check.mjs', '--target', target, ...extra]);
}

function basics() {
  run('lint', 'npm', ['run', 'lint']);
  run('types', 'npm', ['run', 'typecheck']);
  run('unit tests (art, tile, canvas-texture and frame-check rules included)', 'npm', ['run', 'test:unit']);
}

function tileAudit() {
  const world = 'tools/lantern/world';
  const worlds = 'public/assets/lantern/worlds';
  run('tile audit C2 (every tile close to its painting, no 8 x 8 blocks)', 'python3', [`${world}/audit.py`]);
  run('tile audit C3 (no smeared joins, every tile)', 'python3', [`${world}/c3.py`, worlds]);
}

function simmanWalks() {
  const root = process.env.DEPLOY_CHECK_OUT ? join(process.env.DEPLOY_CHECK_OUT, '..', 'simman') : '/pantheon/scratch/kids-learning-app/simman';
  const out = join(root, new Date().toISOString().slice(0, 10));
  mkdirSync(out, { recursive: true });
  for (const dir of ['walk', 'signs']) {
    const files = readdirSync(join(ROOT, 'tests/simman', dir)).filter((f) => f.endsWith('.yaml')).sort();
    let failed = 0;
    for (const f of files) {
      const r = spawnSync('npx', [SIMMAN, 'run', `tests/simman/${dir}/${f}`, '--base-url', PROD, '--json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
      writeFileSync(join(out, f.replace(/\.yaml$/, '.json')), r.stdout ?? '');
      if (r.status !== 0) failed++;
    }
    results.push({ name: `SimMan ${dir} walks (${files.length})`, status: failed ? 'fail' : 'pass', detail: failed ? `${failed} walks failed; results in ${out}` : `results in ${out}` });
  }
  run('every game opening screen (SimMan walk report)', 'node', ['scripts/simman-walk.mjs', 'report', out]);
  run('every sign named (SimMan name-it score)', 'node', ['scripts/simman-walk.mjs', 'score', out]);
}

if (tier === 'pr') {
  basics();
  const specs = touchedSpecs();
  if (specs === null) skip('touched browser specs', `could not diff against ${base}`);
  else if (specs.length === 0) skip('touched browser specs', `no tests/e2e spec changed since ${base}`);
  else {
    run(`touched browser specs, Canvas (${specs.length})`, 'npx', ['playwright', 'test', ...specs]);
    run(`touched browser specs, WebGL (${specs.length})`, 'npx', ['playwright', 'test', '-c', 'playwright.webgl.config.ts', ...specs]);
  }
  deploy('preview');
} else if (tier === 'epic') {
  basics();
  run('browser suite, Canvas', 'npm', ['run', 'test:e2e']);
  run('browser suite, WebGL', 'npm', ['run', 'test:webgl']);
  run('update check (a device with a saved copy moves on to a newer build)', 'npm', ['run', 'update-check']);
  deploy('dev');
  deploy('prod');
  // Pictures of every place, taken the way the founder looks (desktop window, mouse). They are for looking at:
  // a release is not ready until someone has opened the contact sheet (docs/dev.md).
  if (noDeploy) skip("founder's-eye pass", '--no-deploy');
  else for (const target of ['dev', 'prod']) run(`founder's-eye pass (${target})`, 'node', ['scripts/founders-eye.mjs', '--target', target]);
  if (noDeploy) skip('join sheet', '--no-deploy');
  else for (const target of ['dev', 'prod']) run(`join sheet (${target})`, 'node', ['scripts/join-sheet.mjs', '--target', target, '--out', `${process.env.JOIN_SHEET_OUT ?? '/pantheon/scratch/kids-learning-app/join-sheet'}/${target}`]);
} else if (tier === 'weekly') {
  tileAudit();
  simmanWalks();
  deploy('prod', ['--runs', '3']);
} else {
  console.error('usage: node scripts/verify.mjs pr|epic|weekly [--no-deploy] [--base <ref>]');
  process.exit(2);
}

const failed = results.filter((r) => r.status === 'fail');
console.log(`\n=== verify:${tier}: ${failed.length ? `${failed.length} FAILED` : 'passed'}`);
for (const r of results) console.log(`  ${r.status.toUpperCase().padEnd(4)} ${r.name}${r.detail ? ` (${r.detail})` : ''}${r.ms ? ` ${Math.round(r.ms / 1000)}s` : ''}`);
process.exit(failed.length ? 1 : 0);
