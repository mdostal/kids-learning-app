import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/**
 * The Voice Studio on Firefox's engine: the founder records in Firefox (12-20), so its specs run there
 * too. `npx playwright install firefox` once, then `npx playwright test -c playwright.firefox.config.ts`.
 * Firefox's fake microphone (a tone) comes from prefs, so no permission prompt and no Chrome flags.
 */
export default defineConfig({
  ...base,
  testMatch: /voice-studio.*\.spec\.ts$/,
  // Firefox keeps WebGL (turning it off makes it warn on every page): the game draws with it here (tests/e2e/test.ts).
  metadata: { ...base.metadata, renderer: 'webgl' },
  use: {
    ...base.use,
    isMobile: undefined,
    launchOptions: {
      firefoxUserPrefs: {
        'media.navigator.streams.fake': true,
        'media.navigator.permission.disabled': true,
        'media.autoplay.default': 0,
      },
    },
  },
  projects: [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1180, height: 820 }, hasTouch: true } }],
});
