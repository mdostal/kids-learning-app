import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { spoken } from '../../tests/e2e/helpers';

/** One step of a walk-through: what was done, what was said aloud because of it, and the picture after. */
export interface WalkStep {
  n: number;
  id: string;
  did: string;
  /** Lines spoken since the step before, in order. */
  heard: string[];
  shot: string;
  /** Anything the step wants a reader to know (a state read from the page, a count). */
  note?: string;
  /** The step could not be done as written. */
  error?: string;
}

/**
 * A walk-through recorder. `step` runs one action, waits, takes a picture and notes the new spoken
 * lines; a step that throws is written down with its error and the walk goes on. `done` writes
 * steps.json and steps.md beside the pictures.
 */
export function walk(page: Page, out: string, title: string) {
  mkdirSync(out, { recursive: true });
  const steps: WalkStep[] = [];
  let heardSoFar = 0;
  async function step(id: string, did: string, act: () => Promise<string | void>, settleMs = 900): Promise<void> {
    const n = steps.length + 1;
    const shot = `${String(n).padStart(2, '0')}-${id}.jpg`;
    let note: string | undefined;
    let error: string | undefined;
    try {
      note = (await act()) || undefined;
    } catch (e) {
      error = String(e instanceof Error ? e.message : e).split('\n')[0];
    }
    await page.waitForTimeout(settleMs);
    await page.screenshot({ path: join(out, shot), type: 'jpeg', quality: 82 });
    const all = await spoken(page).catch(() => [] as string[]);
    steps.push({ n, id, did, heard: all.slice(heardSoFar), shot, note, error });
    heardSoFar = all.length;
  }
  function done(): void {
    writeFileSync(join(out, 'steps.json'), JSON.stringify({ title, steps }, null, 2));
    const md = [`# ${title}`, '', '| # | What was done | What was said aloud | Picture | Note |', '|---|---|---|---|---|'];
    for (const s of steps) {
      const heard = s.heard.length ? s.heard.map((h) => `"${h}"`).join(' / ') : '(nothing)';
      md.push(`| ${s.n} | ${s.did} | ${heard} | ${s.shot} | ${[s.note, s.error && `COULD NOT: ${s.error}`].filter(Boolean).join(' ')} |`);
    }
    writeFileSync(join(out, 'steps.md'), md.join('\n') + '\n');
  }
  return { step, done, steps };
}
