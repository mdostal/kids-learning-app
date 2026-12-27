import { expect, test, waitFor, type Page } from './test';
import { endSpeech, enterPlace, expectScene, holdDesign, recordSpeech } from './helpers';
import { ACTIVITY_BAR } from '../../src/core/layout';

/*
 * The listening cue (backlog t-117; founder, 2026-12-26: "the children need to know ... when it's
 * speaking and you can't touch things ... and there needs to be some visual cue when you can start
 * to touch ... that comes out and makes it known that you can touch it and clears that completely").
 * What a child meets (src/core/listenCue.ts):
 *
 *   - while the guide speaks and taps wait, a curtain hangs in front of each answer and the guide
 *     steps forward; a game played on a whole surface gets one curtain over that surface;
 *   - when taps open the curtains go up, "your turn" sounds once, and nothing of the cue is left;
 *   - a round's question and the hint after a wrong try get the same picture, quicker; after a
 *     wrong try the cloth fades in and never drops;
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

type Piece = { name: string; x: number; y: number; w: number; h: number; scaleY: number; rotation: number; alpha: number; depth: number };
type Watch = { frames: number; names: string[]; dropped: boolean; popGrew: boolean; soundGrew: boolean; overCard: string[]; clothMoved: boolean };
type Hooks = {
  __klaGame: {
    events: { on(e: string, f: () => void): void };
    scene: { getScene(k: string): { children: { list: (Piece & { visible: boolean; scaleX: number; displayWidth: number; getBounds(): { centerX: number; centerY: number; width: number; height: number } })[] } } };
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
        return { name: o.name, x: b.centerX, y: b.centerY, w: b.width, h: b.height, scaleY: o.scaleY, rotation: o.rotation, alpha: o.alpha, depth: o.depth };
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
    w.__cueWatch = { frames: 0, names: [], dropped: false, popGrew: false, soundGrew: false, overCard: [], clothMoved: false, last: new Map() };
    w.__klaGame.events.on('poststep', () => {
      const c = w.__cueWatch;
      c.frames++;
      for (const o of w.__klaGame.scene.getScene('activity').children.list) {
        if (typeof o.name !== 'string' || !o.name.startsWith('cue-') || !o.visible || o.alpha <= 0.01) continue;
        if (!c.names.includes(o.name)) c.names.push(o.name);
        if (o.depth >= 500 && !c.overCard.includes(o.name)) c.overCard.push(o.name);
        const was = c.last.get(o);
        if (o.name === 'cue-cloth' || o.name === 'cue-surface') {
          if (o.scaleY < 0.999) c.dropped = true;
          if (was && (Math.abs(was.x - o.x) > 0.5 || Math.abs(was.y - o.y) > 0.5 || Math.abs(was.r - o.rotation) > 0.001)) c.clothMoved = true;
        }
        if (was && Math.abs(was.w - o.displayWidth) > 0.5) {
          if (o.name === 'cue-pop') c.popGrew = true;
          if (o.name === 'cue-sound') c.soundGrew = true;
        }
        c.last.set(o, { w: o.displayWidth, x: o.x, y: o.y, r: o.rotation });
      }
    });
  });
}

const watched = (page: Page): Promise<Watch> =>
  page.evaluate(() => {
    const c = (window as unknown as Hooks).__cueWatch;
    return { frames: c.frames, names: c.names.slice(), dropped: c.dropped, popGrew: c.popGrew, soundGrew: c.soundGrew, overCard: c.overCard.slice(), clothMoved: c.clothMoved };
  });
const forget = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const w = window as unknown as Hooks;
    Object.assign(w.__cueWatch, { frames: 0, names: [], dropped: false, popGrew: false, soundGrew: false, overCard: [], clothMoved: false });
    w.__cueSeen.length = 0;
  });
const seen = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as Hooks).__cueSeen.slice());
const turns = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as Hooks).__turns);

/** Open any game by the sweeps' own hook (src/main.ts): the sound on or off, Calm on or off, heard before or not. */
async function openGame(page: Page, kind: string, o: { sound?: boolean; calm?: boolean; heard?: boolean } = {}): Promise<void> {
  const ok = await page.evaluate(
    ([k, on, calm, heard]) => {
      const w = window as unknown as Hooks;
      const svc = w.__klaGame.registry.get('services');
      svc.sound.setMuted(!on);
      if (on) svc.sound.unlock();
      svc.progress.updateChild(svc.progress.child.id, { calm: calm as boolean });
      if (heard) svc.progress.markGameHeard(k as string);
      const g = w.__klaGames().find((x) => x.kind === k);
      if (!g) return false;
      svc.progress.setLevel(g.worldId, g.activityId, g.kind, 0);
      return w.__klaOpenGame(g.worldId, g.activityId);
    },
    [kind, o.sound ?? true, o.calm ?? false, o.heard ?? false] as const,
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
    for (const c of list) expect(c.scaleY).toBeGreaterThan(0.98);
  }).toPass({ timeout: waitFor(8000), intervals: [100] });
  return list;
}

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
        expect(copy.h).toBeGreaterThan(94 * 1.2);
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
    const rings = named(await pieces(page), 'cue-sound').length;
    await forget(page);
    await holdDesign(page, cloths[1]!.x, cloths[1]!.y, 300);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect.poll(async () => named(await pieces(page), 'cue-sound').length, { timeout: waitFor(3000) }).toBeGreaterThan(rings);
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
    // A second finger, at once, is counted too.
    await holdDesign(page, cloths[0]!.x, cloths[0]!.y, 150);
    await expect(game).toHaveAttribute('data-held-taps', '2');
    await letItFinish(page);
    await nothingLeft(page);
  });

  test.describe('with the how-to card', () => {
    test.use({ pinTutorials: null });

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
