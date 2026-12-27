#!/usr/bin/env node
/*
 * The how-to-play sweep: a picture of every game's "how to play" sample, to check by eye that each one
 * shows the real way to play (docs/plan/howto-audit.md).
 *
 * For every game kind, and every level of it that is played another way, it opens the game, opens its card,
 * drives the card's own clock to just before the end of each step it has before the star (so the frames are
 * exact, however busy the machine is), and takes a picture of the card at each. Then it makes contact sheets, 24 pictures each.
 *
 * It needs the dev server running (`npm run dev -- --port 4462 --strictPort`): it reads the registry straight
 * from /src/core/tutorials.ts. Contact sheets need ImageMagick's `montage`; without it only the single
 * pictures are written. A kind that no world has a spot for (today: season-tree) is listed and skipped.
 *
 * Output (default /pantheon/scratch/kids-learning-app/howto-sweep/<date-time>/): <kind>[-L<level>]-<step>.png
 * and sheet-NN.jpg.
 *
 * Run:   npm run howto:sweep -- [--kinds leaf-sort,shell-sort] [--out <dir>] [--port 4462] [--look classic|lantern]
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const out = arg('out', `/pantheon/scratch/kids-learning-app/howto-sweep/${stamp}`);
const look = arg('look', 'classic');
const port = arg('port', '4462');
const only = arg('kinds', '');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-3d-apis', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript((look) => {
  window.__klaTapSweep = true;
  if (look === 'classic') window.__klaTestLook = 'classic';
  window.__klaTestTutorials = 'off';
  try {
    if (!localStorage.getItem('kla.voice.v1')) localStorage.setItem('kla.voice.v1', 'device');
  } catch {
    // No storage: the app falls back by itself.
  }
}, look);
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => document.getElementById('game')?.dataset.scene, null, { timeout: 180_000 });
await page.waitForTimeout(1500);
const list = await page.evaluate(async () => {
  const t = await import('/src/core/tutorials.ts');
  return t.allTutorialKinds().map((kind) => ({ kind, levels: Object.keys(t.TUTORIALS[kind].levels ?? {}).map(Number) }));
});
const todo = only ? list.filter((k) => only.split(',').includes(k.kind)) : list;
const files = [];
for (const { kind, levels } of todo) {
  const ok = await page.evaluate(async (kind) => {
    const g = window.__klaGame;
    const m = await import('/src/core/worlds.ts');
    let spot = null;
    for (const w of [...m.WORLDS, m.DRESS_UP_WORLD]) for (const a of m.allActivities(w)) if (a.kind === kind && !spot) spot = { worldId: w.id, activityId: a.id };
    if (!spot) return `no spot for ${kind}`;
    if (g.scene.isActive('activity')) g.scene.stop('activity');
    g.scene.run('activity', { ...spot, kind, noCloud: true });
    await new Promise((r) => setTimeout(r, 350));
    g.scene.bringToTop('activity');
    return 'ok';
  }, kind);
  if (ok !== 'ok') {
    console.log(kind, ok);
    continue;
  }
  for (const level of [null, ...levels]) {
    // Every step the card has before its star (the card's last step, the same on every card): two on most, three on the jigsaw's.
    for (let step = 1, steps = 1; step <= steps; step++) {
      const { info, shown } = await page.evaluate(({ level, step }) => {
        const s = window.__klaGame.scene.getScene('activity');
        if (level !== null) s.level = level;
        s.openTutorial('replay');
        const t = s.tutorial;
        t.root.setAlpha(1);
        t.clock.advance(t.stepMs * step - 70);
        t.paused = true;
        return { info: `${t.spec.demo}`, shown: t.spec.steps.length - 1 };
      }, { level, step });
      steps = shown;
      await page.waitForTimeout(140);
      const name = `${kind}${level === null ? '' : `-L${level + 1}`}-${step}`;
      const file = `${out}/${name}.png`;
      await page.screenshot({ path: file, clip: { x: 245, y: 238, width: 690, height: 400 } });
      files.push({ file, label: `${name} (${info})` });
    }
  }
  await page.evaluate(() => {
    const g = window.__klaGame;
    g.scene.getScene('activity').tutorial?.dismiss();
    g.scene.stop('activity');
  });
  await page.waitForTimeout(120);
}
await browser.close();
console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 10)));
// Contact sheets: 4 across, 6 down.
try {
  for (let i = 0, n = 0; i < files.length; i += 24, n++) {
    const part = files.slice(i, i + 24);
    const args = part.flatMap((f) => ['-label', f.label, f.file]);
    const sheet = `${out}/sheet-${String(n).padStart(2, '0')}.jpg`;
    execFileSync('montage', [...args, '-tile', '4x6', '-geometry', '460x267+6+6', '-pointsize', '15', '-background', '#f6efe0', sheet]);
    console.log(sheet, part.length);
  }
} catch (e) {
  console.log(`no contact sheets (ImageMagick "montage" did not run: ${e.message.split('\n')[0]}); the single pictures are in ${out}`);
}
if (errors.length) process.exitCode = 1;
