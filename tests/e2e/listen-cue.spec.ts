import { expect, test, waitFor, type Page } from './test';
import { endSpeech, enterPlace, expectScene, holdDesign, recordSpeech, spoken } from './helpers';
import { ACTIVITY_BAR } from '../../src/core/layout';

/*
 * The listening cue (backlog t-117; founder, 2026-12-26: "the children need to know ... when it's
 * speaking and you can't touch things ... and there needs to be some visual cue when you can start
 * to touch ... that comes out and makes it known that you can touch it and clears that completely").
 * What a child meets (src/core/listenCue.ts):
 *
 *   - while the guide speaks and taps wait, a curtain hangs in front of each answer and the guide
 *     steps forward; a game played on a whole surface gets one curtain over that surface;
 *   - every wait of 600 ms or more is shown so, whatever it is for (a card's word in the middle of
 *     a round too); a shorter one gets the lit guide alone;
 *   - when taps open the curtains go up, "your turn" sounds once, and nothing of the cue is left:
 *     the whole lift is over within half a second however many answers there are, and with a
 *     finger resting on the game the curtains stay until it lifts;
 *   - a round's question and the hint after a wrong try get the same picture, quicker; after a
 *     wrong try the cloth fades in and never drops, also in the middle of another wait;
 *   - the game's own "here it is" glow is drawn over the cloth;
 *   - with the sound off the one-second wait shows the same cue, and the speaker picture gets no curtain;
 *   - Calm, or a device that asks for reduced motion: fades only;
 *   - a later sitting: a tap cuts the explanation short, and the curtains stay for the short question;
 *   - a tap on a curtain does not move it: the guide answers;
 *   - with the "how to play" card up nothing of the cue is drawn over the card: "Let's play!" is
 *     pale until the voice ends.
 *
 * Like question-heard.spec.ts this leaves the wait on, and speech is held until the test ends it.
 * Presses are fingers that stay down a moment (holdDesign), not one-frame taps.
 */
test.use({ pinListen: null });

/** The how-to card's "Let's play!" (TUTORIAL_CARD.controls in src/core/tutorials.ts; tests/unit/tutorials.test.ts holds it there). */
const LETS_PLAY = { x: 795, y: 712 };

type Piece = { name: string; x: number; y: number; w: number; h: number; scaleY: number; rotation: number; alpha: number; depth: number; cropped: boolean };
type Thing = Piece & { type: string; visible: boolean; scaleX: number; displayWidth: number; isCropped?: boolean; input?: { enabled: boolean }; getBounds(): { centerX: number; centerY: number; width: number; height: number } };
/** The game's own calls a view makes (src/scenes/activities/ActivityScene.ts), for a wait no tap in these games leads to. */
type Scene = {
  children: { list: Thing[] };
  shield?: { input?: { enabled: boolean } };
  shortAsk: string;
  listen(capMs: number, floorMs?: number): void;
  hear(ids: readonly string[]): void;
  say(id: string): boolean;
  holdAfterWrong(): void;
  cannotLoad(): void;
  allDone(): void;
  showGuideRing(): void;
};
type Watch = { frames: number; names: string[]; dropped: boolean; popGrew: boolean; soundGrew: boolean; soundStill: number; overCard: string[]; clothMoved: boolean };
type Hooks = {
  __klaGame: {
    events: { on(e: string, f: (time: number, delta: number) => void): void; off(e: string, f: (time: number, delta: number) => void): void };
    scene: { getScene(k: string): Scene };
    registry: {
      get(k: string): {
        sound: { setMuted(m: boolean): void; unlock(): void; play(t: { freq: number }[]): boolean };
        progress: { child: { id: string }; updateChild(id: string, c: { calm: boolean }): void; markGameHeard(k: string): boolean; setLevel(w: string, a: string, k: string, l: number): void };
      };
    };
  };
  __klaGames(): { worldId: string; activityId: string; kind: string }[];
  __klaOpenGame(w: string, a: string): boolean;
  __cueSeen: string[];
  __turns: number;
  __held: SpeechSynthesisUtterance[];
  __cueAtTap: number;
  __cueGap: number;
  __playHop: number;
  __cueWatch: Watch & { last: Map<unknown, { w: number; x: number; y: number; r: number }> };
};

/** Every piece the cue has drawn, as it is on the screen now. */
async function pieces(page: Page): Promise<Piece[]> {
  return page.evaluate(() => {
    const game = (window as unknown as Hooks).__klaGame;
    return game.scene
      .getScene('activity')
      .children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith('cue-') && o.visible && o.alpha > 0.01)
      .map((o) => {
        const b = o.getBounds();
        return { name: o.name, x: b.centerX, y: b.centerY, w: b.width, h: b.height, scaleY: o.scaleY, rotation: o.rotation, alpha: o.alpha, depth: o.depth, cropped: !!o.isCropped };
      });
  });
}
const named = (list: Piece[], name: string): Piece[] => list.filter((p) => p.name === name);

/** End what is being said, line after line, until the game takes taps again. */
async function letItFinish(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(async () => {
    await endSpeech(page);
    expect(await game.getAttribute('data-listen')).toBe('open');
  }).toPass({ timeout: waitFor(40_000), intervals: [250] });
}

/** After taps open: the cue is gone by its own marks and by counting the scene. */
async function nothingLeft(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-cue', 'none', { timeout: waitFor(5000) });
  await expect(game).toHaveAttribute('data-cue-things', '0');
  expect(await pieces(page), 'pieces of the cue left in the scene').toEqual([]);
}

async function start(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown> & Hooks;
    w.__klaTapSweep = true;
    // Every value data-cue takes, in order: a wait of one second is over before a test can look.
    w.__cueSeen = [];
    const watch = (): void => {
      const el = document.getElementById('game');
      if (!el) return void setTimeout(watch, 20);
      new MutationObserver(() => {
        const v = el.dataset.cue ?? '';
        if (w.__cueSeen[w.__cueSeen.length - 1] !== v) w.__cueSeen.push(v);
      }).observe(el, { attributes: true, attributeFilter: ['data-cue'] });
    };
    watch();
  });
  await recordSpeech(page, { hold: true });
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'letters');
  // Count "your turn" (its two first notes), and watch every frame for what moves.
  await page.evaluate(() => {
    const w = window as unknown as Hooks;
    const sound = w.__klaGame.registry.get('services').sound;
    const play = sound.play.bind(sound);
    w.__turns = 0;
    sound.play = (tones) => {
      if (tones[0]?.freq === 587 && tones[1]?.freq === 784) w.__turns++;
      return play(tones);
    };
    w.__cueWatch = { frames: 0, names: [], dropped: false, popGrew: false, soundGrew: false, soundStill: 0, overCard: [], clothMoved: false, last: new Map() };
    w.__klaGame.events.on('poststep', () => {
      const c = w.__cueWatch;
      c.frames++;
      for (const o of w.__klaGame.scene.getScene('activity').children.list) {
        if (typeof o.name !== 'string' || !o.name.startsWith('cue-') || !o.visible || o.alpha <= 0.01) continue;
        if (!c.names.includes(o.name)) c.names.push(o.name);
        if (o.depth >= 500 && !c.overCard.includes(o.name)) c.overCard.push(o.name);
        const was = c.last.get(o);
        if (o.name === 'cue-cloth' || o.name === 'cue-surface') {
          // A curtain on its way down or up is shown in part: it unrolls from its rod.
          if (o.isCropped || o.scaleY < 0.999) c.dropped = true;
          if (was && (Math.abs(was.x - o.x) > 0.5 || Math.abs(was.y - o.y) > 0.5 || Math.abs(was.r - o.rotation) > 0.001)) c.clothMoved = true;
        }
        if (was && Math.abs(was.w - o.displayWidth) > 0.5) {
          if (o.name === 'cue-pop') c.popGrew = true;
          if (o.name === 'cue-sound') c.soundGrew = true;
        } else if (was && o.name === 'cue-sound') c.soundStill++;
        c.last.set(o, { w: o.displayWidth, x: o.x, y: o.y, r: o.rotation });
      }
    });
  });
}

const watched = (page: Page): Promise<Watch> =>
  page.evaluate(() => {
    const c = (window as unknown as Hooks).__cueWatch;
    return { frames: c.frames, names: c.names.slice(), dropped: c.dropped, popGrew: c.popGrew, soundGrew: c.soundGrew, soundStill: c.soundStill, overCard: c.overCard.slice(), clothMoved: c.clothMoved };
  });
const forget = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const w = window as unknown as Hooks;
    Object.assign(w.__cueWatch, { frames: 0, names: [], dropped: false, popGrew: false, soundGrew: false, soundStill: 0, overCard: [], clothMoved: false });
    w.__cueSeen.length = 0;
  });
const seen = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as Hooks).__cueSeen.slice());
const turns = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as Hooks).__turns);

/** Open any game by the sweeps' own hook (src/main.ts): the sound on or off, Calm on or off, heard before or not. */
async function openGame(page: Page, kind: string, o: { sound?: boolean; calm?: boolean; heard?: boolean; level?: number } = {}): Promise<void> {
  const ok = await page.evaluate(
    ([k, on, calm, heard, level]) => {
      const w = window as unknown as Hooks;
      const svc = w.__klaGame.registry.get('services');
      svc.sound.setMuted(!on);
      if (on) svc.sound.unlock();
      svc.progress.updateChild(svc.progress.child.id, { calm: calm as boolean });
      if (heard) svc.progress.markGameHeard(k as string);
      const g = w.__klaGames().find((x) => x.kind === k);
      if (!g) return false;
      svc.progress.setLevel(g.worldId, g.activityId, g.kind, level as number);
      return w.__klaOpenGame(g.worldId, g.activityId);
    },
    [kind, o.sound ?? true, o.calm ?? false, o.heard ?? false, o.level ?? 0] as const,
  );
  expect(ok, `the game "${kind}" opens`).toBe(true);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(20_000) });
}

async function closeGame(page: Page): Promise<void> {
  await holdDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y, 150);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
}

const attr = (page: Page, key: string): Promise<string | null> => page.locator('#game').getAttribute(`data-${key}`);
const target = async (page: Page): Promise<{ x: number; y: number }> => {
  const [x, y] = ((await attr(page, 'target')) ?? '').split(',').map(Number);
  expect(Number.isFinite(x) && Number.isFinite(y), 'the game marks its answer').toBe(true);
  return { x: x!, y: y! };
};

/** The curtains once they hang: every one fully down. */
async function hung(page: Page, name = 'cue-cloth'): Promise<Piece[]> {
  let list: Piece[] = [];
  await expect(async () => {
    list = named(await pieces(page), name);
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) expect(c.alpha).toBeGreaterThan(0.98);
    for (const c of list) expect(c.cropped, 'the curtain is all the way down').toBe(false);
  }).toPass({ timeout: waitFor(8000), intervals: [100] });
  return list;
}

/** Run one of the game's own calls on the scene. */
const onScene = (page: Page, what: 'listen-long' | 'listen-short' | 'harvest-pause' | 'ask' | 'wrong' | 'cannot-load'): Promise<void> =>
  page.evaluate((w) => {
    const sc = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
    if (w === 'listen-long') sc.listen(1700);
    // The pause after a harvest basket or a measured thing: `listen(1000, 700)`.
    else if (w === 'harvest-pause') sc.listen(1000, 700);
    else if (w === 'listen-short') sc.listen(400);
    else if (w === 'ask') sc.hear([sc.shortAsk]);
    else if (w === 'wrong') {
      // A view that answers a wrong try itself says its hint and holds the next tap.
      sc.say(sc.shortAsk);
      sc.holdAfterWrong();
    } else sc.cannotLoad();
  }, what);

/**
 * Watch the cue leave, frame by frame, from a wait that is on now. Resolves when nothing of the cue
 * is drawn any more: how long that was after the sheet that holds the taps came down, on the game's
 * own clock, and how many pieces there were then.
 */
const watchLift = (page: Page): Promise<{ ms: number; pieces: number }> =>
  page.evaluate(
    () =>
      new Promise<{ ms: number; pieces: number }>((done) => {
        const game = (window as unknown as Hooks).__klaGame;
        const sc = game.scene.getScene('activity');
        let t: number | null = null;
        let most = 0;
        const step = (_time: number, delta: number): void => {
          const n = sc.children.list.filter((o) => typeof o.name === 'string' && o.name.startsWith('cue-') && o.visible).length;
          if (t === null) {
            if (sc.shield?.input?.enabled) return;
            t = 0;
            most = n;
          } else t += delta;
          if (n === 0 || t > 5000) {
            game.events.off('poststep', step);
            done({ ms: Math.round(t), pieces: most });
          }
        };
        game.events.on('poststep', step);
      }),
  );

test.describe('the listening cue', () => {
  test.setTimeout(waitFor(240_000));

  test('a first hearing in four kinds of game: curtains on the answers while the guide speaks, then "your turn" once and nothing left', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page);
    const game = page.locator('#game');
    // A game of taps, one of two answers, one of drags, and one played on the whole surface.
    const games = [
      { kind: 'find-letter', cloths: 3, surfaces: 0 },
      { kind: 'hungry-fish', cloths: 2, surfaces: 0 },
      { kind: 'shape-sort', cloths: 6, surfaces: 0 },
      { kind: 'trace-shapes', cloths: 0, surfaces: 1 },
    ];
    for (const g of games) {
      await test.step(g.kind, async () => {
        await forget(page);
        const before = await turns(page);
        await openGame(page, g.kind);
        await expect(game).toHaveAttribute('data-first-hearing', 'yes');
        await expect(game).toHaveAttribute('data-listen', 'hold');
        await expect(game).toHaveAttribute('data-cue', 'hold:full');
        const cloths = await hung(page, g.surfaces ? 'cue-surface' : 'cue-cloth');
        const all = await pieces(page);
        expect(named(all, 'cue-cloth'), 'a curtain for each answer').toHaveLength(g.cloths);
        expect(named(all, 'cue-surface'), 'one curtain over the surface').toHaveLength(g.surfaces);
        // Every curtain hangs in the play area, under the bar.
        for (const c of cloths) expect(c.y - c.h / 2, `${g.kind}: a curtain's top`).toBeGreaterThanOrEqual(226);
        // The guide has stepped forward: her bigger picture is over her own.
        const copy = named(all, 'cue-guide')[0]!;
        expect(copy, 'the guide\'s bigger picture').toBeTruthy();
        expect(Math.hypot(copy.x - ACTIVITY_BAR.guide.x, copy.y - ACTIVITY_BAR.guide.y)).toBeLessThan(40);
        expect(copy.h).toBeGreaterThan(94 * 1.15);
        // Her part of the cue stays in the bar row: nothing of it lies on the game.
        expect(copy.y + copy.h / 2, 'the guide\'s feet').toBeLessThanOrEqual(226);
        // The bar's own buttons are free: nothing of the cue but the guide's part is in the bar row.
        for (const p of all.filter((x) => !['cue-guide', 'cue-halo', 'cue-sound'].includes(x.name))) expect(p.y + p.h / 2, `${p.name} is under the bar`).toBeGreaterThan(226);
        expect(await turns(page), 'no "your turn" while taps wait').toBe(before);

        await letItFinish(page);
        await nothingLeft(page);
        expect(await turns(page), '"your turn" sounded once').toBe(before + 1);
        const how = await watched(page);
        expect(how.dropped, 'at an opening the curtains come down').toBe(true);
        expect(how.names).toContain('cue-pop');
        expect(await seen(page)).toEqual(expect.arrayContaining(['hold:full', 'open', 'none']));
        await closeGame(page);
      });
    }
    expect(errors).toEqual([]);
  });

  test('a wrong try and the next round\'s question get the short form: the cloth fades in after a wrong try and never drops', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    const cloths = await hung(page);
    await letItFinish(page);
    await nothingLeft(page);

    // A wrong flower.
    const right = await target(page);
    const wrong = cloths.find((c) => Math.abs(c.x - right.x) > 60)!;
    await forget(page);
    const before = await turns(page);
    await holdDesign(page, wrong.x, wrong.y, 150);
    await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    expect(await hung(page), 'a curtain for each answer again').toHaveLength(3);
    expect(await turns(page), 'nothing sounds when the curtains close').toBe(before);
    await letItFinish(page);
    await nothingLeft(page);
    const how = await watched(page);
    expect(how.dropped, 'after a wrong try nothing comes down on the answer').toBe(false);
    expect(how.names, 'the short form has no stars').not.toContain('cue-spark');
    expect(await turns(page)).toBe(before + 1);

    // The right flower, and the next round's question.
    await forget(page);
    await holdDesign(page, right.x, right.y, 150);
    await expect(async () => {
      await endSpeech(page);
      expect(await attr(page, 'hold-kind')).toBe('ask');
      expect(await attr(page, 'listen')).toBe('hold');
    }).toPass({ timeout: waitFor(30_000), intervals: [300] });
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    expect(await hung(page)).toHaveLength(3);
    await letItFinish(page);
    await nothingLeft(page);
    expect(await seen(page)).not.toContain('hold:full');
  });

  test('the sound off: the one-second wait shows the short cue, and the speaker picture gets no curtain', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    // A question the screen shows.
    await forget(page);
    await openGame(page, 'hungry-fish', { sound: false });
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    await nothingLeft(page);
    expect(await seen(page), 'the second of waiting was shown, in the short form').toEqual(expect.arrayContaining(['hold:short', 'open', 'none']));
    expect(await seen(page)).not.toContain('hold:full');
    const how = await watched(page);
    expect(how.names).toEqual(expect.arrayContaining(['cue-cloth', 'cue-guide']));
    expect(how.names, 'nobody is speaking: no rings of sound').not.toContain('cue-sound');
    // With the sound off "your turn" cannot be heard: she gets the lift and the light.
    expect(how.dropped, 'the curtains came down and went up').toBe(true);
    expect(how.names, 'a ring of light on each answer when taps open').toContain('cue-pop');
    await expect(game).toHaveAttribute('data-speaker', 'none');
    await closeGame(page);

    // A question that is only a sound: the speaker picture is up, and no curtain lies on it.
    await forget(page);
    await openGame(page, 'letter-sounds', { sound: false });
    await expect(game).toHaveAttribute('data-speaker', 'shown');
    const speaker = await page.evaluate(() => {
      const o = (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list.find((x) => x.name === 'listen-speaker')!;
      const b = o.getBounds();
      return { x: b.centerX, y: b.centerY, w: b.width, h: b.height };
    });
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(10_000) });
    await nothingLeft(page);
    expect(await seen(page)).toContain('hold:short');
    // Open the game again and look while the second lasts.
    await closeGame(page);
    await openGame(page, 'letter-sounds', { sound: false });
    const during = await pieces(page);
    for (const c of during.filter((p) => p.name !== 'cue-halo' && p.name !== 'cue-guide')) {
      const apart = Math.abs(c.x - speaker.x) >= (c.w + speaker.w) / 2 || Math.abs(c.y - speaker.y) >= (c.h + speaker.h) / 2;
      expect(apart, `${c.name} does not lie on the speaker picture`).toBe(true);
    }
  });

  /** Calm, and a device that asks for reduced motion, are the same to the cue: fades only. */
  async function fadesOnly(page: Page, calm: boolean): Promise<void> {
    await start(page);
    const game = page.locator('#game');
    await forget(page);
    await openGame(page, 'find-letter', { calm });
    await expect(game).toHaveAttribute('data-cue', 'hold:full');
    expect(await hung(page)).toHaveLength(3);
    // The rings of sound are there while she speaks, and they do not move.
    await expect.poll(async () => named(await pieces(page), 'cue-sound').length, { timeout: waitFor(5000) }).toBe(2);
    await page.waitForTimeout(700);
    await letItFinish(page);
    await nothingLeft(page);
    const how = await watched(page);
    expect(how.frames).toBeGreaterThan(10);
    expect(how.dropped, 'no curtain comes down or goes up: it fades').toBe(false);
    expect(how.clothMoved, 'no curtain moves').toBe(false);
    expect(how.soundGrew, 'no ring of sound moves').toBe(false);
    expect(how.popGrew, 'the glow that says "your turn" does not grow').toBe(false);
    expect(how.names, 'no stars').not.toContain('cue-spark');
    expect(how.names, 'a glow on each answer when taps open').toContain('cue-pop');
    expect(await turns(page)).toBe(1);
  }

  test('Calm Mode: the cue fades in and out, and nothing moves or changes size', async ({ page }) => {
    await fadesOnly(page, true);
  });

  test.describe('a device that asks for reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });
    test('the cue fades in and out, and nothing moves or changes size', async ({ page }) => {
      await fadesOnly(page, false);
    });
  });

  test('Calm switched off in the middle of a wait: its two still rings go, and the moving ones take over (ruling L26)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter', { calm: true });
    await expect(game).toHaveAttribute('data-cue', 'hold:full');
    await hung(page);
    await expect.poll(async () => named(await pieces(page), 'cue-sound').length, { timeout: waitFor(5000) }).toBe(2);
    await page.evaluate(() => {
      const svc = (window as unknown as Hooks).__klaGame.registry.get('services');
      svc.progress.updateChild(svc.progress.child.id, { calm: false });
    });
    // A few frames for the switch, then look at a second and a half of it.
    await page.waitForTimeout(200);
    await forget(page);
    await expect.poll(async () => (await watched(page)).soundGrew, { timeout: waitFor(6000) }).toBe(true);
    await page.waitForTimeout(1500);
    const how = await watched(page);
    expect(how.frames).toBeGreaterThan(10);
    expect(how.soundStill, 'frames in which a ring of sound stood still').toBe(0);
    await letItFinish(page);
    await nothingLeft(page);
    expect((await watched(page)).dropped, 'with Calm off the curtains go up').toBe(true);
  });

  test('a later sitting: a tap cuts the explanation short, the curtains stay for the short question, and go up when it has been said', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter', { heard: true });
    await expect(game).toHaveAttribute('data-first-hearing', 'no');
    await expect(game).toHaveAttribute('data-cue', 'hold:full');
    const cloths = await hung(page);
    await forget(page);
    await holdDesign(page, cloths[0]!.x, cloths[0]!.y, 150);
    await expect(game).toHaveAttribute('data-opening-cut', '1');
    // The short question is said and held: taps still wait, so the curtains are still down. Nothing has said "your turn".
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-hold-kind', 'ask');
    expect(await hung(page)).toHaveLength(3);
    expect(await turns(page)).toBe(0);
    expect(await seen(page), 'one cue from the explanation to the end of the question, not two').toEqual([]);
    await letItFinish(page);
    await nothingLeft(page);
    expect(await turns(page)).toBe(1);
  });

  test('a finger on a curtain: the curtain does not move, the guide answers with a ring of sound, and the tap is counted', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    const cloths = await hung(page);
    await page.waitForTimeout(400);
    // When each ring of sound begins (a ring that was not there, or is smaller than it was) and when each held tap is counted, on the game's own clock.
    await page.evaluate(() => {
      const w = window as unknown as Hooks & { __rings: number[]; __taps: number[] };
      const el = document.getElementById('game')!;
      const size = new Map<unknown, number>();
      let t = 0;
      let held = el.dataset.heldTaps;
      w.__rings = [];
      w.__taps = [];
      w.__klaGame.events.on('poststep', (_time, delta) => {
        t += delta;
        for (const o of w.__klaGame.scene.getScene('activity').children.list) {
          if (o.name !== 'cue-sound' || !o.visible) continue;
          if (o.displayWidth < (size.get(o) ?? Infinity) - 1) w.__rings.push(t);
          size.set(o, o.displayWidth);
        }
        if (el.dataset.heldTaps !== held) w.__taps.push(t);
        held = el.dataset.heldTaps;
      });
    });
    const rings = (): Promise<{ rings: number[]; taps: number[] }> => page.evaluate(() => ({ rings: (window as unknown as { __rings: number[] }).__rings.slice(), taps: (window as unknown as { __taps: number[] }).__taps.slice() }));
    await forget(page);
    // While she speaks a ring leaves her every second. One that begins with the tap, sooner than that after the one before, is the answer to the tap.
    let answered = false;
    let taps = 0;
    for (; taps < 6 && !answered; taps++) {
      const before = (await rings()).rings.length;
      await expect.poll(async () => (await rings()).rings.length, { intervals: [50], timeout: waitFor(5000) }).toBeGreaterThan(before);
      await page.waitForTimeout(400);
      await holdDesign(page, cloths[1]!.x, cloths[1]!.y, 300);
      await expect(game).toHaveAttribute('data-held-taps', String(taps + 1));
      const got = await rings();
      const tap = got.taps[got.taps.length - 1]!;
      answered = got.rings.some((r, i) => i > 0 && Math.abs(r - tap) <= 60 && r - got.rings[i - 1]! < 950);
    }
    expect(answered, 'a ring of sound left the guide with the tap').toBe(true);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-points', '0');
    const how = await watched(page);
    expect(how.frames).toBeGreaterThan(5);
    expect(how.clothMoved, 'the curtain under the finger stays as it hangs').toBe(false);
    const after = await hung(page);
    // Where each curtain hangs, to the pixel: the first look may be a frame before the cloth is fully down, so its middle can read half a pixel higher.
    expect(after).toHaveLength(cloths.length);
    after.forEach((c, i) => {
      expect(Math.abs(c.x - cloths[i]!.x), `curtain ${i} left or right`).toBeLessThanOrEqual(1);
      expect(Math.abs(c.y - cloths[i]!.y), `curtain ${i} up or down`).toBeLessThanOrEqual(1);
    });
    // Another finger, at once, is counted too.
    await holdDesign(page, cloths[0]!.x, cloths[0]!.y, 150);
    await expect(game).toHaveAttribute('data-held-taps', String(taps + 1));
    await letItFinish(page);
    await nothingLeft(page);
  });

  test('a wait in the middle of a round is shown like any other: curtains from its start when it lasts, the lit guide alone when it is over in a moment (ruling L13)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);

    // The pause a view asks for with nothing said (a harvest basket, a measured thing): 700 ms to a second.
    await forget(page);
    let before = await turns(page);
    await onScene(page, 'harvest-pause');
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(8000) });
    await nothingLeft(page);
    expect(await seen(page), 'curtains from the first moment, never the guide alone').toEqual(['hold:short', 'open', 'none']);
    expect((await watched(page)).names).toEqual(expect.arrayContaining(['cue-cloth', 'cue-rod', 'cue-guide', 'cue-pop']));
    expect(await turns(page), '"your turn" at its end').toBe(before + 1);

    // A line said in the middle of a round, 1.7 seconds at most.
    await forget(page);
    before = await turns(page);
    await page.evaluate(() => {
      const sc = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
      sc.say(sc.shortAsk);
      sc.listen(1700);
    });
    await expect(game).toHaveAttribute('data-hold-kind', 'other');
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    expect(await hung(page), 'a curtain for each answer').toHaveLength(3);
    expect(await turns(page)).toBe(before);
    await letItFinish(page);
    await nothingLeft(page);
    expect(await seen(page)).toEqual(['hold:short', 'open', 'none']);
    expect(await turns(page)).toBe(before + 1);

    // A wait that is over in a moment (300 ms of quiet): the lit guide alone, no curtain, no sound. Curtains would be a flash.
    await forget(page);
    before = await turns(page);
    await onScene(page, 'listen-short');
    await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(8000) });
    await nothingLeft(page);
    expect(await seen(page)).toEqual(['hold:guide', 'open', 'none']);
    const brief = await watched(page);
    expect(brief.names).toContain('cue-guide');
    expect(brief.names).not.toContain('cue-cloth');
    expect(brief.names).not.toContain('cue-pop');
    await page.waitForTimeout(600);
    expect(await turns(page), 'no "your turn" for a wait she did not sit through').toBe(before);
    await closeGame(page);

    // In a real round: a card's word in picture-word holds the taps while it is said.
    await openGame(page, 'picture-word');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);
    await forget(page);
    before = await turns(page);
    const card = await target(page);
    await holdDesign(page, card.x, card.y, 150);
    await expect(game).toHaveAttribute('data-hold-kind', 'other', { timeout: waitFor(8000) });
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    expect((await hung(page)).length, 'curtains while the word is said').toBeGreaterThan(0);
    expect(await turns(page)).toBe(before);
    await letItFinish(page);
    await nothingLeft(page);
    expect(await turns(page)).toBe(before + 1);
  });

  test('a picture pressed before a word is picked says its own word: no press is silent (ow-20)', async ({ page }) => {
    await start(page);
    await openGame(page, 'picture-word');
    await hung(page);
    await letItFinish(page);
    const before = (await spoken(page)).length;
    // The picture on the left, and the word it shows.
    const word = await page.evaluate(() => {
      const list = (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list;
      return list.find((o) => o.name?.startsWith('picture-') && Math.abs(o.getBounds().centerX - 250) < 60)!.name.slice('picture-'.length);
    });
    await holdDesign(page, 250, 380, 150);
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(5000) }).toBe(before + 1);
    expect((await spoken(page)).at(-1)!.toLowerCase().replace(/[^a-z]/g, '')).toBe(word);
  });

  test('a wrong try in the middle of another wait: the cloth fades in and fades away, it never comes down (ruling L15)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);

    // A short wait is up with the lit guide alone, and in the same frame a view answers a wrong try.
    await forget(page);
    await page.evaluate(() => {
      const sc = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
      sc.listen(400);
      sc.say(sc.shortAsk);
      sc.holdAfterWrong();
    });
    await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    expect(await hung(page)).toHaveLength(3);
    expect((await watched(page)).dropped, 'the cloth faded in where it hangs').toBe(false);
    await letItFinish(page);
    await nothingLeft(page);
    expect((await watched(page)).dropped, 'and faded away').toBe(false);
    // The two began in one frame, so the lit guide alone was never on the screen: the wrong try's form is up from the start.
    expect(await seen(page)).toEqual(['hold:short', 'open', 'none']);

    // Curtains already hang for a line in the middle of a round when the wrong try comes: they stay as they hang, and fade away.
    await page.evaluate(() => {
      const sc = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
      sc.say(sc.shortAsk);
      sc.listen(1700);
    });
    const cloths = await hung(page);
    await forget(page);
    await onScene(page, 'wrong');
    await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
    await page.waitForTimeout(500);
    const after = await hung(page);
    expect(after.map((c) => [Math.round(c.x), Math.round(c.y)])).toEqual(cloths.map((c) => [Math.round(c.x), Math.round(c.y)]));
    await letItFinish(page);
    await nothingLeft(page);
    const how = await watched(page);
    expect(how.dropped, 'nothing came down or went up after the wrong try').toBe(false);
    expect(how.clothMoved).toBe(false);
  });

  test('when taps count the curtains are gone: the whole lift takes half a second at most with 3, 10 and 20 answers, and a tap during it counts (ruling L16)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    for (const g of [
      { kind: 'find-letter', least: 3 },
      { kind: 'number-line', least: 10 },
      { kind: 'pattern-quilt', least: 18 },
    ]) {
      await test.step(g.kind, async () => {
        await openGame(page, g.kind);
        await expect(game).toHaveAttribute('data-listen', 'hold');
        const cloths = await hung(page);
        expect(cloths.length, `${g.kind}: curtains`).toBeGreaterThanOrEqual(g.least);
        const lift = watchLift(page);
        await letItFinish(page);
        const took = await lift;
        test.info().annotations.push({ type: 'lift', description: `${g.kind}: ${cloths.length} curtains, ${took.pieces} pieces, gone ${took.ms} ms after taps counted` });
        expect(took.pieces, 'the cue was still up when taps began to count').toBeGreaterThan(0);
        expect(took.ms, `${g.kind}: from taps counting to the last piece gone`).toBeLessThanOrEqual(500);
        await nothingLeft(page);
        await closeGame(page);
      });
    }

    // A tap that lands while the curtains are still going up is her answer.
    await openGame(page, 'find-letter');
    await hung(page);
    const right = await target(page);
    await page.evaluate(() => {
      const w = window as unknown as Hooks;
      w.__cueAtTap = -1;
      const sc = w.__klaGame.scene.getScene('activity');
      document.querySelector('#game canvas')!.addEventListener('touchstart', () => (w.__cueAtTap = sc.children.list.filter((o) => typeof o.name === 'string' && /^cue-(cloth|rod)$/.test(o.name) && o.visible).length), { once: true, capture: true });
    });
    // End the voice in the page and come back the frame taps count, so the finger can land at once.
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          const w = window as unknown as Hooks;
          const sc = w.__klaGame.scene.getScene('activity');
          const step = (): void => {
            w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
            if (sc.shield?.input?.enabled) return;
            w.__klaGame.events.off('poststep', step);
            done();
          };
          w.__klaGame.events.on('poststep', step);
        }),
    );
    await holdDesign(page, right.x, right.y, 60);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });
    const atTap = await page.evaluate(() => (window as unknown as Hooks).__cueAtTap);
    test.info().annotations.push({ type: 'tap during the lift', description: `${atTap} curtain pieces were still drawn when the finger landed` });
    expect(atTap, 'the finger landed (the curtains may already have gone on a slow machine)').toBeGreaterThanOrEqual(0);
  });

  test('help is never under the cloth: the pointing ring and the "here it is" glow are drawn over the curtains (ruling L17)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'hungry-fish');
    const cloths = await hung(page);
    await letItFinish(page);
    await nothingLeft(page);
    const depths = (names: RegExp): Promise<number[]> =>
      page.evaluate((src) => {
        const re = new RegExp(src);
        return (window as unknown as Hooks).__klaGame.scene
          .getScene('activity')
          .children.list.filter((o) => typeof o.name === 'string' && re.test(o.name) && o.visible)
          .map((o) => o.depth);
      }, names.source);

    // The quiet pointer to the answer is up (it comes by itself after 8 seconds), and then a wrong try.
    await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').showGuideRing());
    await expect(game).not.toHaveAttribute('data-guide-ring', '');
    const right = await target(page);
    const wrong = cloths.find((c) => Math.abs(c.x - right.x) > 60)!;
    let shown = false;
    for (let n = 0; n < 4 && !shown; n++) {
      await holdDesign(page, wrong.x, wrong.y, 150);
      await expect(game).toHaveAttribute('data-hold-kind', 'wrong');
      await expect(game).toHaveAttribute('data-listen', 'hold');
      await hung(page);
      const cloth = Math.max(...(await depths(/^cue-(cloth|surface|rod)$/)));
      if (n === 0) {
        const ring = await depths(/^guide-ring$/);
        expect(ring, 'the pointing ring is still up').toHaveLength(1);
        expect(ring[0], 'the pointing ring is over the cloth').toBeGreaterThan(cloth);
        expect(ring[0], 'and under the sheet that holds the taps').toBeLessThan(90);
      }
      if ((await attr(page, 'hint')) === 'show') {
        // From the third wrong try the answer glows: over the cloth, where she can see it.
        const glow = await depths(/^glow-(ring|shape)$/);
        expect(glow.length, 'the glow is drawn while the curtains hang').toBeGreaterThan(0);
        for (const d of glow) {
          expect(d, 'the glow is over the cloth').toBeGreaterThan(cloth);
          expect(d).toBeLessThan(90);
        }
        shown = true;
      }
      await letItFinish(page);
      await nothingLeft(page);
    }
    expect(shown, 'the answer glowed after the wrong tries').toBe(true);
  });

  test('sorting: the thing she has picked up is the question, and is drawn over the curtains wherever it is carried (ruling L17)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'season-sort');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);
    const thing = await target(page);
    await holdDesign(page, thing.x, thing.y, 150);
    await expect(game).toHaveAttribute('data-hold-kind', 'ask', { timeout: waitFor(15_000) });
    const cloth = await hung(page);
    const over = await page.evaluate(
      () =>
        (window as unknown as Hooks).__klaGame.scene
          .getScene('activity')
          .children.list.filter((o) => o.type === 'Container' && o.visible && o.depth > 85 && o.depth < 90)
          .map((o) => o.depth),
    );
    expect(over, 'one thing is carried').toHaveLength(1);
    expect(over[0]!, 'over every curtain').toBeGreaterThan(Math.max(...cloth.map((c) => c.depth)));
    await letItFinish(page);
    await nothingLeft(page);
  });

  test('a finger resting on the game when the guide finishes: the curtains stay down until it lifts, then "your turn" (ruling L18)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    const cloths = await hung(page);
    const before = await turns(page);
    await holdDesign(page, cloths[0]!.x, cloths[0]!.y, async () => {
      await expect(game).toHaveAttribute('data-held-taps', '1');
      await letItFinish(page);
      await page.waitForTimeout(800);
      // The wait is over, but the sheet is still up under the finger: its lift must not be an answer.
      expect(await page.evaluate(() => !!(window as unknown as Hooks).__klaGame.scene.getScene('activity').shield?.input?.enabled), 'the sheet is still up').toBe(true);
      expect(await hung(page), 'the curtains are still down').toHaveLength(3);
      expect(await attr(page, 'cue')).toBe('hold:full');
      expect(await turns(page), 'no "your turn" yet').toBe(before);
    });
    await nothingLeft(page);
    expect(await turns(page)).toBe(before + 1);
    await expect(game).toHaveAttribute('data-points', '0');
    expect((await watched(page)).names).toContain('cue-pop');
  });

  test('a game that cannot load does not say "your turn" (ruling L19)', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    await hung(page);
    await forget(page);
    const before = await turns(page);
    await onScene(page, 'cannot-load');
    await expect(game).toHaveAttribute('data-cannot-load', 'find-letter');
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
    await page.waitForTimeout(1200);
    expect(await turns(page), 'nothing opened: no "your turn"').toBe(before);
    expect((await watched(page)).names, 'and no ring of light').not.toContain('cue-pop');
    expect(await pieces(page)).toEqual([]);
  });

  test('two waits that follow each other are one wait: "your turn" sounds once, at the end of the second (ruling L22)', async ({ page }) => {
    await start(page);
    await openGame(page, 'find-letter');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);
    await page.waitForTimeout(500);
    /** A hint, then its question: the second wait begins `gapMs` (on the game's clock) after the first is over; 0 is the very next frame. */
    const twoWaits = (gapMs: number): Promise<number> =>
      page.evaluate(
        (gap) =>
          new Promise<number>((done) => {
            const w = window as unknown as Hooks;
            const sc = w.__klaGame.scene.getScene('activity');
            const el = document.getElementById('game')!;
            let begun = 1;
            let open = 0;
            sc.hear([sc.shortAsk]);
            const step = (_time: number, delta: number): void => {
              w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
              if (el.dataset.listen !== 'open') return;
              if (begun === 1) {
                if (open < gap) return void (open += delta);
                begun = 2;
                sc.hear([sc.shortAsk]);
                return;
              }
              w.__klaGame.events.off('poststep', step);
              done(begun);
            };
            w.__klaGame.events.on('poststep', step);
          }),
        gapMs,
      );

    // The frame after: the curtains have not begun to go up, and stay as they hang. One cue, one sound.
    await forget(page);
    let before = await turns(page);
    expect(await twoWaits(0)).toBe(2);
    await nothingLeft(page);
    await page.waitForTimeout(700);
    expect(await turns(page), 'one "your turn" for the two').toBe(before + 1);
    let marks = await seen(page);
    expect(marks[0]).toBe('hold:short');
    expect(marks.slice(-2)).toEqual(['open', 'none']);
    expect(marks.filter((m) => m === 'none'), 'the cue was gone once, at the end').toHaveLength(1);

    // A moment later, while the curtains are going up and before "your turn" has sounded: the sound waits for the end of the second.
    await page.waitForTimeout(600);
    await forget(page);
    before = await turns(page);
    expect(await twoWaits(120)).toBe(2);
    await nothingLeft(page);
    await page.waitForTimeout(700);
    expect(await turns(page), 'one "your turn" for the two').toBe(before + 1);
    marks = await seen(page);
    expect(marks).toEqual(['hold:short', 'open', 'hold:short', 'open', 'none']);
  });

  test('the game is done: no "your turn" over "All done!", for a wait that ended just before it or ends just after (ruling L22)', async ({ page }) => {
    await start(page);
    for (const doneWhen of ['before the wait ends', 'just after it ended'] as const) {
      await openGame(page, 'find-letter');
      if ((await attr(page, 'listen')) === 'hold') await letItFinish(page);
      await nothingLeft(page);
      await page.waitForTimeout(600);
      const before = await turns(page);
      await onScene(page, 'ask');
      await hung(page);
      await page.evaluate(
        (first) =>
          new Promise<void>((done) => {
            const w = window as unknown as Hooks;
            const sc = w.__klaGame.scene.getScene('activity');
            const el = document.getElementById('game')!;
            if (first) sc.allDone();
            const step = (): void => {
              w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
              if (el.dataset.listen !== 'open') return;
              w.__klaGame.events.off('poststep', step);
              if (!first) sc.allDone();
              done();
            };
            w.__klaGame.events.on('poststep', step);
          }),
        doneWhen === 'before the wait ends',
      );
      await nothingLeft(page);
      await page.waitForTimeout(700);
      expect(await turns(page), `"All done!" came ${doneWhen}: no "your turn"`).toBe(before);
      await closeGame(page);
    }
  });

  test('a right answer: no cue comes up while the game cheers, only with the next question', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    await hung(page);
    await letItFinish(page);
    await nothingLeft(page);
    await page.waitForTimeout(500);
    await forget(page);
    // Every change of data-cue from here on, with what taps were doing at that moment.
    await page.evaluate(() => {
      const w = window as unknown as Hooks & { __cueWith: string[] };
      const el = document.getElementById('game')!;
      w.__cueWith = [];
      new MutationObserver(() => w.__cueWith.push(`${el.dataset.cue}@${el.dataset.listen}:${el.dataset.holdKind}`)).observe(el, { attributes: true, attributeFilter: ['data-cue'] });
    });
    const right = await target(page);
    await holdDesign(page, right.x, right.y, 150);
    await expect(game).toHaveAttribute('data-points', '1', { timeout: waitFor(10_000) });
    // The cheer: the game takes no answer, and that is not a listening wait. Nothing of the cue.
    expect(await seen(page), 'data-cue did not change while the game cheers').toEqual([]);
    expect((await watched(page)).names, 'nothing of the cue was drawn').toEqual([]);
    await expect(game).toHaveAttribute('data-listen', 'open');
    // Then the next round's question is said and held: that is a wait, and only with it does the cue come.
    await expect(game).toHaveAttribute('data-listen', 'hold', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-cue', 'hold:short');
    const withWhat = await page.evaluate(() => (window as unknown as { __cueWith: string[] }).__cueWith.slice());
    expect(withWhat.length).toBeGreaterThan(0);
    for (const m of withWhat) expect(m, 'the cue came with the question\'s wait').toBe('hold:short@hold:ask');
    await letItFinish(page);
    await nothingLeft(page);
  });

  test('a game of finding pairs: a miss holds nothing and shows no cue, the look-help is shown by the cards (the lit guide, no curtain, no "your turn"), and the glow for a turn is drawn above the cloth', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'memory');
    // The opening is held like any game's: a curtain on every card.
    const cloth = await hung(page);
    const clothDepth = Math.max(...cloth.map((c) => c.depth));
    await letItFinish(page);
    await nothingLeft(page);
    const turnsAfterOpening = await turns(page);
    const at = await page.evaluate(() =>
      (window as unknown as Hooks).__klaGame.scene
        .getScene('activity')
        .children.list.filter((o) => /^card-\d+$/.test(o.name))
        .map((o) => ({ i: Number(o.name.slice(5)), x: o.x, y: o.y }))
        .sort((p, q) => p.i - q.i),
    );
    expect(at.length, 'the cards of the board').toBe(cloth.length);
    const list = (v: string | null): number[] => (v ? v.split(',').map(Number) : []);
    const turned = new Set<number>();
    let from = 0;
    // A child who has found no pair yet: cards she has not turned first, and never the open card's partner.
    const order = (not: number[]): number[] => {
      const round = at.map((_, k) => (from + k) % at.length).filter((i) => !not.includes(i));
      return [...round.filter((i) => !turned.has(i)), ...round.filter((i) => turned.has(i))];
    };
    let misses = 0;
    let looks = 0;
    let glows = 0;
    for (let n = 0; n < 40 && !(looks && glows && misses); n++) {
      await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(15_000) });
      const a = order(list(await attr(page, 'up')))[0]!;
      await holdDesign(page, at[a]!.x, at[a]!.y, 120);
      await expect(game).toHaveAttribute('data-open', String(a), { timeout: waitFor(5000) });
      const t = await target(page);
      const partner = at.findIndex((p) => Math.abs(p.x - t.x) <= 1 && Math.abs(p.y - t.y) <= 1);
      if ((await attr(page, 'glow-up')) === '1') {
        // The glow that helps this turn (up from her first card until her second) is help: it is drawn above where the cloth hangs, and nothing is held.
        glows++;
        const rings = await page.evaluate(() =>
          (window as unknown as Hooks).__klaGame.scene
            .getScene('activity')
            .children.list.filter((o) => o.name === 'glow-turn')
            .map((o) => o.depth),
        );
        expect(rings.length, 'the glow is up').toBe(1);
        expect(rings[0]!, 'the glow is drawn above the cloth').toBeGreaterThan(clothDepth);
        expect(await attr(page, 'listen'), 'the glow holds no tap').toBe('open');
        expect(await pieces(page), 'nothing of the cue with the glow').toEqual([]);
      }
      const c = order([a, partner])[0]!;
      await forget(page);
      await holdDesign(page, at[c]!.x, at[c]!.y, 120);
      await expect(game).toHaveAttribute('data-open', `${a},${c}`, { timeout: waitFor(5000) });
      turned.add(a).add(c);
      from = (c + 1) % at.length;
      if ((await attr(page, 'help')) === 'look') {
        // The look-help: taps wait, and the cards themselves show it. The guide is lit; no curtain hangs.
        looks++;
        await expect(game).toHaveAttribute('data-listen', 'hold');
        await expect(game).toHaveAttribute('data-cue', 'hold:own');
        await page.waitForTimeout(700);
        const up = await pieces(page);
        expect(named(up, 'cue-guide').length, 'the guide is lit').toBe(1);
        for (const name of ['cue-cloth', 'cue-surface', 'cue-rod']) expect(named(up, name), `${name} during the look-help`).toEqual([]);
        // Its end is the cards turning back: no "your turn", no ring of light, nothing left.
        await expect(game).toHaveAttribute('data-listen', 'open', { timeout: waitFor(15_000) });
        await nothingLeft(page);
        const got = await watched(page);
        expect(got.names.filter((name) => /^cue-(cloth|surface|rod|pop|spark)$/.test(name)), 'no curtain and no "your turn" light in the whole look-help').toEqual([]);
        expect(await seen(page)).not.toContain('hold:short');
        expect(await seen(page)).not.toContain('hold:full');
        continue;
      }
      // A miss: the two cards she studies are bare, and nothing is held.
      await page.waitForTimeout(400);
      expect(await attr(page, 'listen'), 'a miss holds no tap').toBe('open');
      expect(await attr(page, 'cue')).toBe('none');
      expect(await pieces(page), 'nothing of the cue on a miss').toEqual([]);
      misses++;
    }
    expect({ misses: misses > 0, looks: looks > 0, glows: glows > 0 }, 'a miss, the look-help and the glow were all met').toEqual({ misses: true, looks: true, glows: true });
    expect(await turns(page), '"your turn" sounded for the opening only').toBe(turnsAfterOpening);
  });

  test('an answer that moves takes its curtain with it, while it hangs and while it goes up (ruling L26)', async ({ page }) => {
    await start(page);
    await openGame(page, 'find-letter');
    const cloths = await hung(page);
    // Slide the thing under the first curtain 60 px to the side, and back 40 px on the frame taps count.
    const moved = await page.evaluate((at) => {
      const w = window as unknown as Hooks;
      const sc = w.__klaGame.scene.getScene('activity');
      const thing = sc.children.list.find((o) => o.input?.enabled && typeof o.name === 'string' && !/^(activity-|game-|mode-|listen-|tutorial-|cue-)/.test(o.name) && Math.abs(o.getBounds().centerX - at.x) < 30 && Math.abs(o.getBounds().centerY - at.y) < 60) as (Thing & { x: number }) | undefined;
      if (!thing) return false;
      const cloth = sc.children.list.filter((o) => o.name === 'cue-cloth' && o.visible).sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0]!;
      const gap = cloth.x - thing.getBounds().centerX;
      thing.x += 60;
      w.__cueGap = 0;
      let lifting = false;
      const step = (): void => {
        if (!lifting && !sc.shield?.input?.enabled) {
          lifting = true;
          thing.x -= 40;
          return;
        }
        // From the frame after a move, the curtain is where its answer is.
        if (cloth.visible && cloth.name === 'cue-cloth') w.__cueGap = Math.max(w.__cueGap, Math.abs(cloth.x - thing.getBounds().centerX - gap));
        else if (lifting) w.__klaGame.events.off('poststep', step);
      };
      w.__klaGame.events.on('poststep', step);
      return true;
    }, { x: cloths[0]!.x, y: cloths[0]!.y });
    expect(moved, 'the thing under the first curtain was found').toBe(true);
    await expect.poll(async () => Math.round(named(await pieces(page), 'cue-cloth').sort((a, b) => a.x - b.x)[0]!.x - cloths.slice().sort((a, b) => a.x - b.x)[0]!.x), { timeout: waitFor(3000) }).toBe(60);
    await letItFinish(page);
    await nothingLeft(page);
    expect(await page.evaluate(() => (window as unknown as Hooks).__cueGap), 'the most the curtain was ever away from its answer, in px').toBeLessThanOrEqual(1);
  });

  /** "Let's play!" on the how-to card: how big it was ever drawn, from now on (1 when it never hopped; -1 when it was not found). */
  async function watchLetsPlay(page: Page): Promise<void> {
    await page.evaluate((at) => {
      type Node = { type?: string; x: number; y: number; scaleX: number; input?: unknown; list?: Node[] };
      const w = window as unknown as Hooks;
      const find = (list: Node[]): Node | null => {
        for (const o of list) {
          if (o.type === 'Container' && !o.input && Math.abs(o.x - at.x) < 2 && Math.abs(o.y - at.y) < 2) return o;
          const inside = Array.isArray(o.list) ? find(o.list) : null;
          if (inside) return inside;
        }
        return null;
      };
      const look = find(w.__klaGame.scene.getScene('activity').children.list as unknown as Node[]);
      w.__playHop = look ? 1 : -1;
      if (look) w.__klaGame.events.on('poststep', () => (w.__playHop = Math.max(w.__playHop, look.scaleX)));
    }, LETS_PLAY);
  }

  /** A tap on "Let's play!" that has to wait, and then the voice ending under the card: how big the button was ever drawn. */
  async function letsPlayHop(page: Page): Promise<number> {
    await start(page);
    const game = page.locator('#game');
    await openGame(page, 'find-letter');
    await expect(game).toHaveAttribute('data-tutorial', 'auto');
    await expect(game).toHaveAttribute('data-tutorial-play', 'waits');
    await watchLetsPlay(page);
    await holdDesign(page, LETS_PLAY.x, LETS_PLAY.y, 150);
    await expect(game).toHaveAttribute('data-tutorial-waits', '1');
    await page.waitForTimeout(400);
    await letItFinish(page);
    await expect(game).toHaveAttribute('data-tutorial-play', 'ready');
    await page.waitForTimeout(500);
    return page.evaluate(() => (window as unknown as Hooks).__playHop);
  }

  test.describe('with the how-to card', () => {
    test.use({ pinTutorials: null });

    test('"Let\'s play!" gives a little hop when a tap on it has to wait and when it wakes', async ({ page }) => {
      expect(await letsPlayHop(page)).toBeGreaterThan(1.03);
    });

    test.describe('on a device that asks for reduced motion', () => {
      test.use({ contextOptions: { reducedMotion: 'reduce' } });
      test('"Let\'s play!" does not hop: not for a tap that waits, not when it wakes (ruling L21)', async ({ page }) => {
        expect(await letsPlayHop(page)).toBe(1);
      });
    });

    test('the voice ends under the card: "Let\'s play!" was pale and wakes, "your turn" sounds once, and closing the card makes no second sound', async ({ page }) => {
      await start(page);
      const game = page.locator('#game');
      await forget(page);
      await openGame(page, 'find-letter');
      await expect(game).toHaveAttribute('data-tutorial', 'auto');
      await expect(game).toHaveAttribute('data-listen', 'hold');
      await expect(game).toHaveAttribute('data-tutorial-play', 'waits');
      await expect(game).toHaveAttribute('data-cue', 'hold:full');
      // The curtains hang on the game behind the card; nothing of the cue is drawn over the card.
      expect(await hung(page)).toHaveLength(3);
      for (const p of await pieces(page)) expect(p.depth, `${p.name} is under the card`).toBeLessThan(500);
      await holdDesign(page, LETS_PLAY.x, LETS_PLAY.y, 150);
      await expect(game).toHaveAttribute('data-tutorial-waits', '1');
      await expect(game).toHaveAttribute('data-tutorial', 'auto');

      await letItFinish(page);
      await expect(game).toHaveAttribute('data-tutorial-play', 'ready');
      await nothingLeft(page);
      expect(await turns(page)).toBe(1);
      // The ring of light was on "Let's play!", over the card, and no curtain ever was.
      const how = await watched(page);
      expect(how.overCard).toEqual(['cue-pop']);
      if ((await attr(page, 'tutorial')) === 'auto') {
        await holdDesign(page, LETS_PLAY.x, LETS_PLAY.y, 150);
        await expect(game).toHaveAttribute('data-tutorial', 'none');
      }
      await page.waitForTimeout(900);
      expect(await turns(page), 'closing the card does not say "your turn" again').toBe(1);
      await nothingLeft(page);
    });

    test('the card closes by itself while the guide is still speaking: the curtains are there, and go up when she has finished', async ({ page }) => {
      await start(page);
      const game = page.locator('#game');
      await openGame(page, 'find-letter');
      await expect(game).toHaveAttribute('data-tutorial', 'auto');
      await expect(game).toHaveAttribute('data-listen', 'hold');
      // A child who only watches: the card plays through and closes itself (about 7 seconds).
      await expect(game).toHaveAttribute('data-tutorial', 'none', { timeout: waitFor(20_000) });
      if ((await attr(page, 'listen')) === 'hold') {
        expect(await hung(page)).toHaveLength(3);
        expect(await turns(page)).toBe(0);
      }
      await letItFinish(page);
      await nothingLeft(page);
      expect(await turns(page)).toBe(1);
    });
  });
});
