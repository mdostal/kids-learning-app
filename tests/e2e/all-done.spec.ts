import { readFileSync, writeFileSync } from 'node:fs';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { expect, SCALE, test, type Page, waitFor } from './test';
import { endTimes, isFinishSound, recordTimeline, spokenFrom, SPOKEN_PACE, timeline, type SpeechPace, type TimelineEvent } from './endTimeline';
import { enterPlace, expectScene, openSign, playToEnd, tapDesign, walkToZone, type PlaceId } from './helpers';

/*
 * The end of a game (founder play-test 2026-12-22: "when you finish something, good job, that's
 * all of them ... right now there's a pause in there and it makes it really uncertain"). The last
 * right answer brings an "All done!" banner and the finish sound at once, whatever the game still
 * reads out; then the star, "Good job! All done!", the game's own closing line, and the world's star.
 * Times are read on the page's own clock (endTimeline.ts), so the test runner's delays do not count.
 */

const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')].text;
};
const ALL_DONE = said('activity.all-done');
const LEVEL_UP = said('activity.level-up');
/** The cue must be up this soon after the last right answer (stretched on a busy machine, like every wait). */
const PROMPT_MS = 300 * SCALE;
/** Quick stand-in speech, so a game's closing lines end long before the panel's 12 second backstop. */
const QUICK: SpeechPace = { base: 150, word: 40 };

interface Game {
  place: PlaceId;
  kind: string;
  at: { x: number; y: number };
  zones?: string[];
  done: string;
}
const RHYME_TIME: Game = { place: 'letters', kind: 'rhyme-time', at: { x: 380, y: 700 }, zones: ['world:letters:sprout-patch', 'world:letters:block-bridge', 'world:letters:picture-pond'], done: 'letters.rhyme.done' };
const COUNT_TAP: Game = { place: 'numbers', kind: 'count-tap', at: { x: 190, y: 690 }, done: 'cove.count-tap.done' };
const LETTER_LEAVES: Game = { place: 'woods', kind: 'letter-leaves', at: { x: 272, y: 560 }, done: 'woods.letter-leaves.done' };
const XMAS_COUNT: Game = { place: 'christmas', kind: 'count', at: { x: 540, y: 660 }, done: 'christmas.count.done' };
const SCAVENGER: Game = { place: 'woods', kind: 'scavenger-list', at: { x: 330, y: 620 }, zones: ['world:woods:firefly-glen'], done: 'woods.scavenger-list.done' };
const TREASURE: Game = { place: 'shore', kind: 'treasure-map', at: { x: 880, y: 650 }, zones: ['world:shore:tide-rocks'], done: 'shore.treasure-map.done' };
const TIDE_POOLS: Game = { place: 'shore', kind: 'tide-pool-count', at: { x: 600, y: 600 }, zones: ['world:shore:tide-rocks'], done: 'shore.tide-pool-count.done' };
const BUILD_HOUSE: Game = { place: 'maker', kind: 'build-house', at: { x: 560, y: 520 }, done: 'maker.block-house.done' };
const FREE_DRAW: Game = { place: 'calm', kind: 'free-draw', at: { x: 520, y: 520 }, done: 'maker.saved' };
const COLORING: Game = { place: 'calm', kind: 'calm-coloring', at: { x: 190, y: 690 }, done: 'maker.saved' };

async function open(page: Page, g: Game, speech: SpeechPace): Promise<void> {
  await recordTimeline(page, { speech });
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, g.place);
  for (const zone of g.zones ?? []) await walkToZone(page, zone);
  await openSign(page, g.at, g.kind);
}

/** Play to the end and read the stopwatch; the world's star must arrive. */
async function playOut(page: Page, g: Game): Promise<{ events: TimelineEvent[]; times: ReturnType<typeof endTimes> }> {
  const game = page.locator('#game');
  await playToEnd(page, g.kind, 200);
  await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
  await expect(game).toHaveAttribute('data-all-done', '');
  const events = await timeline(page);
  return { events, times: endTimes(events, g.kind) };
}

/** What every ending shares: the cue with its sound before or with the star, the closing words in order, and a close that did not wait for the backstop. */
function expectEnding(g: Game, events: TimelineEvent[], times: ReturnType<typeof endTimes>): void {
  expect(times.cue, 'the "all done" cue came up').not.toBeNull();
  expect(times.star, 'the star came').not.toBeNull();
  expect(times.sound, 'the finish sound played').not.toBeNull();
  expect(Math.abs(times.sound! - times.cue!), 'the finish sound comes with the cue').toBeLessThan(120);
  expect(times.cue!, 'the cue is never later than the star').toBeLessThanOrEqual(times.star!);
  // The finish sound is the game's own: it is not heard for a right answer along the way.
  expect(events.filter(isFinishSound)).toHaveLength(1);
  // From the star on: "Good job! All done!", a cheer for going up a level if there is one, the game's closing line. Nothing else cuts in.
  const closing = spokenFrom(events, times.starAt).filter((t) => t !== LEVEL_UP);
  expect(closing.slice(0, 2), 'the closing words').toEqual([ALL_DONE, said(g.done)]);
  // Nothing more is asked once the game says it is done: no tap on a marked answer after the cue.
  expect(events.filter((e) => e.type === 'tap' && e.value && e.t > times.cueAt), 'answers asked for after the cue').toEqual([]);
  // The panel closed after its closing words, not at the 12 second backstop.
  expect(times.closed! - times.star!, 'the panel closed by itself').toBeLessThan(10_000);
}

test.describe('the end of a game', () => {
  test.setTimeout(waitFor(240_000));

  // A failure keeps the stopwatch's record beside its other output: every tap, mark, line and sound with its time.
  test.afterEach(async ({ page }, info) => {
    if (info.status === info.expectedStatus) return;
    const events = await timeline(page).catch(() => []);
    writeFileSync(info.outputPath('timeline.json'), JSON.stringify(events, null, 1));
  });

  test('rhyme time: "All done!" shows with the last right answer, the rhyme is still read out, then the star and the closing words', async ({ page }) => {
    await open(page, RHYME_TIME, QUICK);
    const { events, times } = await playOut(page, RHYME_TIME);
    expectEnding(RHYME_TIME, events, times);
    expect(times.cue!, 'the cue is prompt').toBeLessThan(PROMPT_MS);
    // The two rhyming words are read between the cue and the star: the cue does not cut the teaching short.
    const between = events.filter((e) => e.type === 'tts' && e.t > times.tap && e.t < times.starAt);
    expect(between.length, 'the rhyme is read out before the star').toBeGreaterThanOrEqual(2);
    expect(between.map((e) => e.what)).not.toContain(ALL_DONE);
  });

  test('Christmas counting: the cue, the finish sound and the star all come with the last right card', async ({ page }) => {
    await open(page, XMAS_COUNT, QUICK);
    const { events, times } = await playOut(page, XMAS_COUNT);
    expectEnding(XMAS_COUNT, events, times);
    expect(times.cue!, 'the cue is prompt').toBeLessThan(PROMPT_MS);
    expect(times.star!, 'the star is prompt').toBeLessThan(PROMPT_MS);
  });

  test('letter leaves (a walk in Whisper Woods): the cue comes with the last leaf, before the word is spelled out', async ({ page }) => {
    await open(page, LETTER_LEAVES, QUICK);
    const { events, times } = await playOut(page, LETTER_LEAVES);
    expectEnding(LETTER_LEAVES, events, times);
    // The word is spelled letter by letter between the cue and the star.
    const between = events.filter((e) => e.type === 'tts' && e.t > times.cueAt && e.t < times.starAt);
    expect(between.map((e) => e.what), 'the spelling is read out after the cue').toContain(said('letters.spin.spelled'));
  });

  test('count and tap: a quick answer no longer brings "How many crabs?" back over the closing words', async ({ page }) => {
    // At the pace of talk the last crab's number is still being said when the answer is tapped: the late question used to follow.
    await open(page, COUNT_TAP, SPOKEN_PACE);
    const { events, times } = await playOut(page, COUNT_TAP);
    expectEnding(COUNT_TAP, events, times);
    expect(spokenFrom(events, times.cueAt), 'nothing is asked after the end').not.toContain(said('cove.count-tap.ask'));
  });

  // t-158: her drawing hangs on the easel, and she waited through three sentences to see it.
  test('free draw: the star comes with the check; two sentences, where the picture went the first time and praise after that', async ({ page }) => {
    await open(page, FREE_DRAW, QUICK);
    const { events, times } = await playOut(page, FREE_DRAW);
    expectEnding(FREE_DRAW, events, times);
    expect(times.star!, 'the star is prompt').toBeLessThan(PROMPT_MS);
    // Two sentences, then the map's own word: nothing else holds her back from seeing it.
    expect(spokenFrom(events, times.tap).slice(0, 3), 'the first drawing').toEqual([ALL_DONE, said('maker.saved'), said('worlds.calm.star')]);

    await openSign(page, FREE_DRAW.at, FREE_DRAW.kind);
    await playToEnd(page, FREE_DRAW.kind, 200);
    const second = (await timeline(page)).filter((e) => e.t > times.tap + times.closed!);
    const again = endTimes(second, FREE_DRAW.kind);
    expect(spokenFrom(second, again.tap).slice(0, 3), 'the second drawing').toEqual([ALL_DONE, said('calm.free-draw.done'), said('worlds.calm.again')]);
  });

  test('tap to color: the star comes with the last part of the page', async ({ page }) => {
    await open(page, COLORING, QUICK);
    const { events, times } = await playOut(page, COLORING);
    expectEnding(COLORING, events, times);
    expect(times.star!, 'the star is prompt').toBeLessThan(PROMPT_MS);
    await openSign(page, COLORING.at, COLORING.kind);
    await playToEnd(page, COLORING.kind, 200);
    const second = (await timeline(page)).filter((e) => e.t > times.tap + times.closed!);
    expect(spokenFrom(second, endTimes(second, COLORING.kind).tap).slice(0, 3), 'the second page').toEqual([ALL_DONE, said('calm.coloring.done'), said('worlds.calm.again')]);
  });

  test('build a house: the build step being done is not the end; the cue waits for the green done button', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await open(page, BUILD_HOUSE, QUICK);
    const { events, times } = await playOut(page, BUILD_HOUSE);
    expectEnding(BUILD_HOUSE, events, times);
    // Many answers came before the done button; none of them raised the cue (expectEnding: no answer was asked for after it).
    expect(events.filter((e) => e.type === 'tap' && e.value && e.t < times.tap).length).toBeGreaterThan(3);
  });

  test('the picture list (Whisper Woods) ends when all four things are ticked, not at the first', async ({ page }) => {
    await open(page, SCAVENGER, QUICK);
    const { events, times } = await playOut(page, SCAVENGER);
    expectEnding(SCAVENGER, events, times);
    const lines = JSON.parse(readFileSync('content/lines/woods.json', 'utf8')).lines as Record<string, { text: string }>;
    const found = new Set(Object.entries(lines).filter(([id]) => id.startsWith('scavenger-list.found.')).map(([, l]) => l.text));
    const ticked = events.filter((e) => e.type === 'tts' && found.has(e.what ?? '') && e.t < times.starAt);
    expect(ticked, 'things found before the end').toHaveLength(4);
  });

  test('the treasure map on Hard ends at its second mound, after the note in the first', async ({ page }) => {
    await open(page, TREASURE, QUICK);
    const game = page.locator('#game');
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'treasure-map:play');
    const { events, times } = await playOut(page, TREASURE);
    expectEnding(TREASURE, events, times);
    const before = events.filter((e) => e.type === 'tts' && e.t < times.cueAt).map((e) => e.what);
    expect(before, 'the first mound holds a note with the next step').toContain(said('shore.treasure-map.clue'));
    // The second mound is dug while the note's clue is still being read out: the clue stops there, it does not run on past the treasure.
    const after = events.filter((e) => e.type === 'tts' && e.t > times.cueAt && e.t < times.starAt).map((e) => e.what);
    expect(after, 'no clue is read out once the treasure is found').toEqual([]);
  });

  test('tide pool count on Hard: the last creature is not the end; the cue waits for "which pool had the most?"', async ({ page }) => {
    await open(page, TIDE_POOLS, QUICK);
    const game = page.locator('#game');
    await tapDesign(page, ACTIVITY_BAR.hard.x, ACTIVITY_BAR.hard.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'tide-pool-count:play');
    const { events, times } = await playOut(page, TIDE_POOLS);
    // expectEnding: no answer was asked for after the cue, so the cue did not come with the last creature.
    expectEnding(TIDE_POOLS, events, times);
    const before = events.filter((e) => e.type === 'tts' && e.t < times.cueAt).map((e) => e.what);
    expect(before, 'the last question is asked before the cue').toContain(said('shore.tide-pool-count.most'));
  });

  test('closing the panel once "All done!" is up still gives the star', async ({ page }) => {
    // Slow speech: the rhyme is still being read out when the close button is tapped.
    await open(page, RHYME_TIME, { base: 4_000, word: 0 });
    const game = page.locator('#game');
    for (let i = 0; i < 200 && !(await game.getAttribute('data-all-done')); i++) {
      const target = await game.getAttribute('data-target');
      if (target) {
        const [x, y] = target.split(',').map(Number);
        await tapDesign(page, x!, y!);
      }
      await page.waitForTimeout(300);
    }
    await expect(game).toHaveAttribute('data-all-done', 'rhyme-time');
    await expect(game).toHaveAttribute('data-activity', 'rhyme-time:play');
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
  });

  test('with Calm on the banner and the star are still: nothing is left moving', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] }));
    });
    // Held speech keeps the ending on screen to look at.
    await open(page, XMAS_COUNT, { base: 60_000, word: 0 });
    const game = page.locator('#game');
    for (let i = 0; i < 60 && (await game.getAttribute('data-activity')) === 'count:play'; i++) {
      const target = await game.getAttribute('data-target');
      if (target) {
        const [x, y] = target.split(',').map(Number);
        await tapDesign(page, x!, y!);
      }
      await page.waitForTimeout(350);
    }
    await expect(game).toHaveAttribute('data-all-done', 'count');
    await expect(game).toHaveAttribute('data-activity', 'count:done');
    // Looked at straight away: with motion allowed the banner drops for a quarter of a second and the stars turn and drift for a second.
    const moving = await page.evaluate(() =>
      (window as unknown as { __klaTweens(): { scene: string; targets: string[]; texture?: string }[] })
        .__klaTweens()
        .filter((t) => t.scene === 'activity' && (t.targets.includes('all-done') || t.texture !== undefined)),
    );
    expect(moving, 'the banner and the stars are still').toEqual([]);
    // The last right card does not pop and the box does not bounce: no number is left scaling (PANT-3322).
    const popping = await page.evaluate(() =>
      (window as unknown as { __klaTweens(): { scene: string; targets: string[]; props: string[] }[] })
        .__klaTweens()
        .filter((t) => t.scene === 'activity' && t.targets.includes('Text') && t.props.includes('scale')),
    );
    expect(popping, 'no activity Text scales at the Calm ending').toEqual([]);
  });
});
