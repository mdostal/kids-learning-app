import { expect, test as base, type Page } from '@playwright/test';

export { expect, type Page };

/** How much longer than usual to wait on a busy machine (set by playwright.config.ts). */
export const SCALE = Number(process.env.E2E_SCALE) || 1;
/** A wait for something to happen, stretched on a busy machine. */
export const waitFor = (ms: number): number => ms * SCALE;

/** What the browser prints when the GPU refuses something (a texture, a shader, a draw call). */
const GPU_FAULT = /WebGL|GL_INVALID|GL_OUT_OF|shader/i;
/** Benign driver performance notes (e.g. ReadPixels stall during screenshots), matching scripts/deploy-check.mjs; and Firefox's two (playwright.firefox.config.ts). */
const GPU_NOTE = /GL Driver Message \([^)]*,\s*Performance,|WebGL warning: generateMipmap: .* lazy initialization|WebGL warning: texImage: Alpha-premult and y-flip are deprecated/i;

/**
 * Every browser test goes through this `test`. Two things are checked on each one, whatever it is
 * about, so that the WebGL run (playwright.webgl.config.ts) means what it says:
 *
 * - nothing the GPU refused: a rejected texture leaves a blank picture and one console warning,
 *   and every data-attribute check still passes;
 * - the game drew with the renderer the run claims (`metadata.renderer`, Canvas when unset), so a
 *   run of a few specs cannot quietly fall back to the other renderer.
 */
export const test = base.extend<{ pinLook: 'classic' | null; lookPin: void; pinVoice: 'device' | null; voicePin: void; pinTutorials: 'off' | null; tutorialPin: void; pinListen: 'off' | null; listenPin: void; gpuFaultsOk: RegExp | null; rendererWatch: void }>({
  /**
   * A game's first-time "how to play" card. The app shows it on a game's first open, over the game,
   * and it takes every tap until it is closed. Almost every spec is about a game, not its card, and
   * taps straight into the game, so the card is off unless a spec says otherwise
   * (`test.use({ pinTutorials: null })`: tutorials.spec.ts, the card's layout checks). The "?" button
   * opens the card either way. The pin is a page global only the specs set
   * (TEST_TUTORIALS_GLOBAL in src/core/tutorials.ts), gone with the page.
   */
  pinTutorials: ['off', { option: true }],
  tutorialPin: [
    async ({ page, pinTutorials }, use) => {
      if (pinTutorials) {
        await page.addInitScript((pin) => {
          (window as unknown as Record<string, unknown>).__klaTestTutorials = pin;
        }, pinTutorials);
      }
      await use();
    },
    { auto: true },
  ],
  /**
   * Listening first (src/core/listen.ts): the app holds a game's taps while the guide explains it,
   * while a sound to find is said, and after a wrong tap. Almost every spec taps straight into a game
   * the moment it opens and is about something else, so the wait is off unless a spec says otherwise
   * (`test.use({ pinListen: null })`: listen.spec.ts). The pin is a page global only the specs set
   * (TEST_LISTEN_GLOBAL), gone with the page.
   */
  pinListen: ['off', { option: true }],
  listenPin: [
    async ({ page, pinListen }, use) => {
      if (pinListen) {
        await page.addInitScript((pin) => {
          (window as unknown as Record<string, unknown>).__klaTestListen = pin;
        }, pinListen);
      }
      await use();
    },
    { auto: true },
  ],
  /**
   * The voice a fresh device speaks with in this test. The app speaks with recorded clips, but the
   * tests hear what is said through the device speech stub (helpers.ts recordSpeech) and time lines
   * by it, so they use the device voice unless they say otherwise (`test.use({ pinVoice: null })`).
   */
  pinVoice: ['device', { option: true }],
  voicePin: [
    async ({ page, pinVoice }, use) => {
      if (pinVoice) {
        await page.addInitScript((voice) => {
          try {
            if (!localStorage.getItem('kla.voice.v1')) localStorage.setItem('kla.voice.v1', voice);
          } catch {
            // No storage: the app's own default applies.
          }
        }, pinVoice);
      }
      await use();
    },
    { auto: true },
  ],
  /**
   * The look a fresh device opens in for this test. The app opens in the Lantern look, but most
   * specs were written for the classic screens, so they start there unless they say otherwise
   * (`test.use({ pinLook: null })`). The pin is a page global only the specs set, gone with the page; `?look=` in the address
   * still wins for that launch.
   */
  pinLook: ['classic', { option: true }],
  lookPin: [
    async ({ page, pinLook }, use) => {
      if (pinLook) {
        await page.addInitScript((look) => {
          (window as unknown as Record<string, unknown>).__klaTestLook = look;
        }, pinLook);
      }
      await use();
    },
    { auto: true },
  ],
  /**
   * What the browser says about the GPU that a test brings on itself and expects: a test that takes
   * the GPU context away on purpose is told the context was lost (`test.use({ gpuFaultsOk: /.../ })`:
   * jigsaw.spec.ts). Nothing by default, and anything else the GPU refuses still fails the test.
   */
  gpuFaultsOk: [null, { option: true }],
  rendererWatch: [
    async ({ page, gpuFaultsOk }, use, info) => {
      const faults: string[] = [];
      page.on('console', (m) => {
        if ((m.type() === 'warning' || m.type() === 'error') && GPU_FAULT.test(m.text()) && !GPU_NOTE.test(m.text()) && !gpuFaultsOk?.test(m.text())) faults.push(m.text());
      });
      await use();
      const want = (info.config.metadata as { renderer?: string }).renderer ?? 'canvas';
      // A test that never opened the game (or closed its page) has nothing to compare.
      const drew = await page.evaluate(() => document.getElementById('game')?.dataset.renderer ?? null).catch(() => null);
      if (drew !== null) expect(drew, 'the renderer the game drew with').toBe(want);
      expect(faults, 'the GPU refused something').toEqual([]);
    },
    { auto: true },
  ],
});
