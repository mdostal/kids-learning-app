import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No hand-made there-and-back tweens (founder, 2026-12-25: a stone "keeps increasing in size slowly as
 * she plays"). A tween with `yoyo` comes back to wherever the thing was when the tween began; begun
 * while an earlier one is still in the air, that is a place part of the way out, and the thing stays
 * there. src/scenes/steady.ts (thereAndBack, bounce, wiggle, hop) remembers the rest value instead.
 *
 * Allowed without it:
 *  - a move that never ends by itself (`repeat: -1`): it has no "back" to get wrong. Starting one twice
 *    on the same thing is still a fault; the motion sweep (tools/motion/sweep.mjs) catches that;
 *  - the how-to samples, which run on their own clock and are never tapped;
 *  - a line marked `// steady-ok: <why>` (a thing made for this one move and destroyed when it ends).
 */
const ROOT = join(__dirname, '../..');
const EXEMPT = new Set(['src/scenes/steady.ts', 'src/core/tutorialClock.ts', 'src/scenes/activities/tutorialDemos.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

/** The `{ ... }` a position sits in, and where it starts. */
function literalAround(text: string, at: number): { literal: string; start: number } {
  let depth = 0;
  let start = at;
  for (; start >= 0; start--) {
    if (text[start] === '}') depth++;
    else if (text[start] === '{') {
      if (depth === 0) break;
      depth--;
    }
  }
  depth = 0;
  let end = at;
  for (; end < text.length; end++) {
    if (text[end] === '{') depth++;
    else if (text[end] === '}') {
      if (depth === 0) break;
      depth--;
    }
  }
  return { literal: text.slice(Math.max(0, start), end + 1), start: Math.max(0, start) };
}

export function handMadeMoves(text: string): number[] {
  const lines: number[] = [];
  for (const m of text.matchAll(/\byoyo\s*:(?!\s*false\b)/g)) {
    const at = m.index;
    const { literal, start } = literalAround(text, at);
    if (/\brepeat\s*:\s*-1\b/.test(literal)) continue;
    // The mark sits on the line above the tween (or on the tween's own lines).
    const firstLine = text.lastIndexOf('\n', start) + 1;
    const lineAbove = text.lastIndexOf('\n', firstLine - 2) + 1;
    const lastLine = text.indexOf('\n', at);
    if (/steady-ok:\s*\S/.test(text.slice(lineAbove, lastLine === -1 ? text.length : lastLine))) continue;
    lines.push(text.slice(0, at).split('\n').length);
  }
  return lines;
}

describe('there-and-back moves are made in one place', () => {
  it('finds a hand-made one, and lets the allowed ones by', () => {
    expect(handMadeMoves(`this.tweens.add({ targets: a, scale: a.scale * 1.2, duration: 90, yoyo: true });`)).toEqual([1]);
    expect(handMadeMoves(`x;\nthis.tweens.add({\n  targets: a,\n  y: 5,\n  yoyo: !still,\n});`)).toEqual([5]);
    expect(handMadeMoves(`this.tweens.add({ targets: a, alpha: 0.4, yoyo: true, repeat: -1 });`)).toEqual([]);
    expect(handMadeMoves(`// steady-ok: the ring is made here and destroyed when it ends\nthis.tweens.add({ targets: ring, scale: 2, yoyo: true });`)).toEqual([]);
    expect(handMadeMoves(`this.tweens.add({ targets: a, x: 5, yoyo: false });`)).toEqual([]);
    expect(handMadeMoves(`// steady-ok: guarded by hand above\nthis.tweens.add({\n  targets: a,\n  scaleY: 0,\n  yoyo: true,\n});`)).toEqual([]);
    expect(handMadeMoves(`// steady-ok: only the first\nthis.tweens.add({ targets: ring, scale: 2, yoyo: true });\nthis.tweens.add({ targets: b, scale: 2, yoyo: true });`)).toEqual([3]);
  });

  it('no file in src/ makes its own', () => {
    const found: string[] = [];
    for (const path of files(join(ROOT, 'src'))) {
      const name = relative(ROOT, path);
      if (EXEMPT.has(name)) continue;
      for (const line of handMadeMoves(readFileSync(path, 'utf8'))) found.push(`${name}:${line}`);
    }
    expect(found, 'use thereAndBack / bounce / wiggle / hop from src/scenes/steady.ts, or mark the line `// steady-ok: <why>`').toEqual([]);
  });
});
