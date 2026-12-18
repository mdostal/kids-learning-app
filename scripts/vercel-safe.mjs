#!/usr/bin/env node
/**
 * Runs the Vercel CLI only against this app's own Vercel project.
 *
 *   npm run vercel -- ls            # deployments of kids-learning-app
 *   npm run vercel -- inspect <url>
 *
 * Run bare in a folder that is not linked (a fresh worktree, for one), `vercel ... --yes` links
 * that folder to a NEW project named after the folder. On 2026-12-18 that made an empty stray
 * project called "merge-queue". This wrapper links the folder to the existing project first, or
 * refuses when the folder is linked to some other project. Use it instead of calling `vercel`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT = 'kids-learning-app';
export const SCOPE = 'mathew-dostals-projects';

/**
 * What to do with a folder, given its `.vercel/project.json` (parsed, or null when there is none):
 * "ok" when it names this project, "link" when there is no link yet, "refuse" for anything else.
 */
export function linkState(projectJson) {
  if (projectJson === null || projectJson === undefined) return 'link';
  if (typeof projectJson !== 'object') return 'refuse';
  return projectJson.projectName === PROJECT ? 'ok' : 'refuse';
}

function readLink(root) {
  const file = join(root, '.vercel', 'project.json');
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return 'unreadable';
  }
}

/**
 * The CLI prints the login token in its own hints (e.g. "run `vercel ls --token <token> --next ...`")
 * when the token comes from the environment, so every line it writes passes through this first.
 */
export function redactTokens(text) {
  return text.replace(/(--token[=\s]+)\S+/g, '$1[redacted]').replace(/\b(vc[a-z]?_[A-Za-z0-9]{16,})\b/g, '[redacted]');
}

function run(args, cwd) {
  const r = spawnSync('vercel', args, { cwd, stdio: ['inherit', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.stdout) process.stdout.write(redactTokens(r.stdout));
  if (r.stderr) process.stderr.write(redactTokens(r.stderr));
  return r.status ?? 1;
}

function main(args) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const state = linkState(readLink(root));
  if (state === 'refuse') {
    console.error(`vercel-safe: ${root}/.vercel/project.json is not linked to "${PROJECT}". Remove that folder and run again.`);
    process.exit(1);
  }
  if (state === 'link') {
    // Link only to the project that already exists; never let the CLI make a new one.
    const exists = spawnSync('vercel', ['project', 'inspect', PROJECT, '--scope', SCOPE], { cwd: root, stdio: 'ignore' }).status === 0;
    if (!exists) {
      console.error(`vercel-safe: cannot see the Vercel project "${PROJECT}" in "${SCOPE}" (logged in?). Not linking.`);
      process.exit(1);
    }
    const linked = run(['link', '--yes', '--project', PROJECT, '--scope', SCOPE], root);
    if (linked !== 0 || linkState(readLink(root)) !== 'ok') {
      console.error('vercel-safe: linking failed; nothing else was run.');
      process.exit(1);
    }
  }
  process.exit(args.length ? run(args, root) : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
