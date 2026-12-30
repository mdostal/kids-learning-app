/*
 * How a sweep opens a game (tools/motion/sweep.mjs, tools/hold/sweep.mjs): the list of games and the test hook
 * that starts one over the home map (src/main.ts: __klaGames, __klaOpenGame; only a test browser has them).
 */

/** Things on a game's bar that leave the game or restart it: hammering them only closes what is being checked. */
export const LEAVES = /^(activity-close|mode-)/;

/** Every game a sign opens, one entry per kind: the same game at another sign runs the same code. */
export async function gamesByKind(page) {
  const all = await page.evaluate(() => window.__klaGames());
  return [...new Map(all.map((g) => [g.kind, g])).values()];
}

/**
 * Open a game's play screen on visit `v` ({ page, h }). `listen` true keeps the listening wait (taps wait while
 * the guide explains, src/core/listen.ts); false turns it off, which is what a tablet with the sound off does.
 */
export async function openGame(v, game, listen) {
  await v.page.evaluate((on) => {
    window.__klaTestListen = on ? undefined : 'off';
  }, listen);
  const ok = await v.page.evaluate(([w, a]) => window.__klaOpenGame(w, a), [game.worldId, game.activityId]);
  if (!ok) return false;
  return (await v.h.waitData('activity', (x) => x === `${game.kind}:play`, 20_000)) !== null;
}
